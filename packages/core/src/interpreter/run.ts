import type * as A from '../ast/ast.js';
import { type Diagnostic, MuseError, type MuseErrorInfo } from '../errors/errors.js';
import { parse } from '../parser/parser.js';
import { show } from '../runtime/values.js';
import { analyze } from './analyzer.js';
import { Interpreter, type InterpreterHost, type Stats } from './interpreter.js';
import type { Limits } from './limits.js';
import { type DebugCommand, type DebugOptions, HaltSignal, type PauseInfo, type Resume, type Suspend } from './signals.js';

export interface RunHost extends InterpreterHost {
  /** Provide one line of input. Return null at end of input. */
  readLine?(prompt: string | null): Promise<string | null> | string | null;
  /** Debugger pause handler ("The Handler"). */
  onPause?(info: PauseInfo): Promise<DebugCommand> | DebugCommand;
}

export interface RunOptions {
  limits?: Partial<Limits>;
  debug?: DebugOptions;
}

export interface RunResult {
  /** success: ran to the end. halted: stopped by Blackout or the debugger. error: failed. */
  status: 'success' | 'halted' | 'error';
  error?: MuseErrorInfo;
  warnings: Diagnostic[];
  stats: Stats;
}

const EMPTY_STATS: Stats = { instructions: 0, elapsedMs: 0, calls: {}, maxDepth: 0 };

function parseOrError(source: string): { program: A.Program } | { error: MuseErrorInfo } {
  try {
    return { program: parse(source) };
  } catch (e) {
    if (e instanceof MuseError) return { error: e.toInfo() };
    throw e;
  }
}

function finish(interp: Interpreter, warnings: Diagnostic[], e?: unknown): RunResult {
  const stats = interp.stats();
  if (e === undefined) return { status: 'success', warnings, stats };
  const err = interp.normaliseError(e);
  if (err instanceof HaltSignal) return { status: 'halted', warnings, stats };
  return { status: 'error', error: err.toInfo(), warnings, stats };
}

/** Run a program asynchronously. Input and debugger pauses are awaited from the host. */
export async function run(source: string, host: RunHost, options: RunOptions = {}): Promise<RunResult> {
  const parsed = parseOrError(source);
  if ('error' in parsed) return { status: 'error', error: parsed.error, warnings: [], stats: EMPTY_STATS };
  const warnings = analyze(parsed.program);
  const blocking = warnings.find((w) => w.severity === 'error');
  if (blocking) {
    return { status: 'error', error: { code: blocking.code as MuseErrorInfo['code'], name: blocking.name, title: blocking.title, message: blocking.message, span: blocking.span, ...(blocking.hint ? { hint: blocking.hint } : {}), stack: [] }, warnings: warnings.filter((w) => w !== blocking), stats: EMPTY_STATS };
  }
  const interp = new Interpreter(host, options.limits);
  if (options.debug) interp.enableDebugger(options.debug);
  return drive(interp, interp.run(parsed.program), host, warnings);
}

/** Drive an interpreter generator to completion, awaiting the host on each suspension. */
export async function drive(interp: Interpreter, gen: Generator<Suspend, void, Resume>, host: RunHost, warnings: Diagnostic[] = []): Promise<RunResult> {
  let resume: Resume = undefined;
  try {
    for (;;) {
      const step = gen.next(resume);
      if (step.done) return finish(interp, warnings);
      resume = await answer(step.value, host);
    }
  } catch (e) {
    return finish(interp, warnings, e);
  }
}

async function answer(s: Suspend, host: RunHost): Promise<Resume> {
  if (s.type === 'input') return host.readLine ? await host.readLine(s.prompt) : null;
  return host.onPause ? await host.onPause(s.info) : { action: 'continue' };
}

export interface SyncRunOptions extends RunOptions {
  /** Lines returned by Screenager, in order. After they run out Screenager returns The Void. */
  input?: string[];
  random?: () => number;
}

export interface SyncRunResult extends RunResult {
  output: string;
  trace: string[];
}

/** Run a program synchronously with pre-supplied input. Ideal for tests and the CLI `run` command with piped input. */
export function runSync(source: string, options: SyncRunOptions = {}): SyncRunResult {
  let output = '';
  const trace: string[] = [];
  const inputs = [...(options.input ?? [])];
  const host: InterpreterHost = {
    write: (t) => {
      output += t;
    },
    trace: (t) => {
      trace.push(t);
    },
    ...(options.random ? { random: options.random } : {}),
  };
  const parsed = parseOrError(source);
  if ('error' in parsed) return { status: 'error', error: parsed.error, warnings: [], stats: EMPTY_STATS, output, trace };
  const warnings = analyze(parsed.program);
  const blocking = warnings.find((w) => w.severity === 'error');
  if (blocking) {
    return { status: 'error', error: { code: blocking.code as MuseErrorInfo['code'], name: blocking.name, title: blocking.title, message: blocking.message, span: blocking.span, stack: [] }, warnings, stats: EMPTY_STATS, output, trace };
  }
  const interp = new Interpreter(host, options.limits);
  const gen = interp.run(parsed.program);
  let resume: Resume = undefined;
  try {
    for (;;) {
      const step = gen.next(resume);
      if (step.done) break;
      resume = step.value.type === 'input' ? (inputs.length ? inputs.shift()! : null) : { action: 'continue' };
    }
  } catch (e) {
    return { ...finish(interp, warnings, e), output, trace };
  }
  return { ...finish(interp, warnings), output, trace };
}

export interface CheckResult {
  ok: boolean;
  diagnostics: Diagnostic[];
}

/** Parse and statically analyse a program without running it. */
export function check(source: string): CheckResult {
  try {
    const program = parse(source);
    const diagnostics = analyze(program);
    return { ok: !diagnostics.some((d) => d.severity === 'error'), diagnostics };
  } catch (e) {
    if (!(e instanceof MuseError)) throw e;
    const span = e.span ?? { line: 1, column: 1, endLine: 1, endColumn: 2, start: 0, end: 1 };
    return {
      ok: false,
      diagnostics: [{ severity: 'error', code: e.code, title: e.title, name: e.errorName, message: e.message, span, ...(e.hint ? { hint: e.hint } : {}) }],
    };
  }
}

/**
 * A persistent session for the REPL ("Screenager"): variables and functions
 * survive between submissions.
 */
export class Session {
  readonly interp: Interpreter;
  constructor(
    readonly host: RunHost,
    limits?: Partial<Limits>,
  ) {
    this.interp = new Interpreter(host, limits);
  }

  async submit(source: string): Promise<RunResult & { value?: string }> {
    let program: A.Program;
    try {
      program = parse(source, { repl: true });
    } catch (e) {
      if (e instanceof MuseError) return { status: 'error', error: e.toInfo(), warnings: [], stats: EMPTY_STATS };
      throw e;
    }
    const result = await drive(this.interp, this.interp.run(program, { repl: true }), this.host, analyze(program));
    const last = this.interp.lastValue;
    if (result.status === 'success' && last !== undefined) {
      return { ...result, value: show(last, true) };
    }
    return result;
  }
}
