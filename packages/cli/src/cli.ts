import {
  type Diagnostic,
  type Limits,
  type MuseErrorInfo,
  type RunResult,
  Session,
  VERSION,
  check,
  formatError,
  run,
  searchRegistry,
} from '@exogenesis/core';

/** Everything the CLI touches in the outside world. Injected so it can be tested. */
export interface CliIO {
  stdout(text: string): void;
  stderr(text: string): void;
  /** Read a source file. Throws NodeJS-style errors with `code`. */
  readFile(path: string): Promise<Uint8Array>;
  /** Pull the next line of standard input, or null at end of input. */
  nextLine(): Promise<string | null>;
  isTTY: boolean;
  color: boolean;
}

export const EXIT = {
  OK: 0,
  RUNTIME_ERROR: 1,
  SYNTAX_ERROR: 2,
  LIMIT_EXCEEDED: 3,
  USAGE: 64,
  NO_INPUT: 66,
} as const;

const MAX_SOURCE_BYTES = 1_000_000;

const HELP = `Exogenesis ${VERSION} — a programming language built from the discography of Muse.

Usage:
  exo run <file.exo> [options]   Run a program (interpreter: Origin of Symmetry)
  exo check <file.exo>           Check syntax and warnings without running
  exo repl                       Start the interactive terminal (Screenager)
  exo reference [query]          Search the keyword reference (e.g. "exo reference while")
  exo <file.exo>                 Shorthand for "exo run"
  exo --help | -h                Show this help
  exo --version | -v             Show the version

Run options:
  --max-instructions <n>   Instruction budget (default 50000000)
  --max-time <ms>          Execution time limit in ms (default 15000)
  --max-depth <n>          Maximum recursion depth (default 400)
  --max-output <n>         Maximum output characters (default 2000000)
  --profile                Print execution statistics (Time Is Running Out) to stderr
  --no-color               Disable coloured error output

Programs read input with Screenager from standard input, and write with Showbiz
to standard output. Debug traces (Execution Commentary) go to standard error.
Exogenesis programs have no access to files, the network or the shell.

Exit codes: 0 success, 1 runtime error, 2 syntax error, 3 resource limit exceeded,
64 usage error, 66 file not found or unreadable.
`;

const LIMIT_FLAGS: Record<string, keyof Limits> = {
  '--max-instructions': 'maxInstructions',
  '--max-time': 'maxTimeMs',
  '--max-depth': 'maxCallDepth',
  '--max-output': 'maxOutputChars',
};

interface Parsed {
  command: 'run' | 'check' | 'repl' | 'help' | 'version' | 'reference';
  file?: string;
  query?: string;
  limits: Partial<Limits>;
  profile: boolean;
  color: boolean;
}

class UsageError extends Error {}

export function parseArgs(argv: string[], defaultColor: boolean): Parsed {
  const parsed: Parsed = { command: 'help', limits: {}, profile: false, color: defaultColor };
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--help' || a === '-h') return { ...parsed, command: 'help' };
    if (a === '--version' || a === '-v') return { ...parsed, command: 'version' };
    if (a === '--profile') parsed.profile = true;
    else if (a === '--no-color') parsed.color = false;
    else if (a in LIMIT_FLAGS) {
      const v = argv[++i];
      const n = Number(v);
      if (v === undefined || !Number.isInteger(n) || n <= 0) throw new UsageError(`${a} needs a positive whole number.`);
      parsed.limits[LIMIT_FLAGS[a]!] = n;
    } else if (a.startsWith('-')) throw new UsageError(`Unknown option ${a}.`);
    else positional.push(a);
  }
  const [cmd, ...rest] = positional;
  if (cmd === undefined) return parsed;
  if (cmd === 'run' || cmd === 'check') {
    if (rest.length !== 1) throw new UsageError(`exo ${cmd} needs exactly one file.`);
    return { ...parsed, command: cmd, file: rest[0]! };
  }
  if (cmd === 'repl') return { ...parsed, command: 'repl' };
  if (cmd === 'reference') return { ...parsed, command: 'reference', query: rest.join(' ') };
  if (cmd === 'help') return { ...parsed, command: 'help' };
  if (cmd.endsWith('.exo') && rest.length === 0) return { ...parsed, command: 'run', file: cmd };
  throw new UsageError(`Unknown command '${cmd}'.`);
}

const paint = (on: boolean, code: string, s: string): string => (on ? `\x1b[${code}m${s}\x1b[0m` : s);

export function renderError(err: MuseErrorInfo | Diagnostic, source: string | undefined, color: boolean, file?: string): string {
  const text = formatError(err, source);
  const [title, ...rest] = text.split('\n');
  const isWarning = 'severity' in err && err.severity === 'warning';
  const where = file && err.span ? `${file}:${err.span.line}:${err.span.column}\n` : '';
  return `${paint(color, isWarning ? '1;33' : '1;35', title!)}\n${paint(color, '2', where)}${rest.join('\n')}\n`;
}

async function loadSource(io: CliIO, file: string): Promise<string> {
  if (!file.endsWith('.exo')) throw new UsageError(`'${file}' is not a .exo file.`);
  let bytes: Uint8Array;
  try {
    bytes = await io.readFile(file);
  } catch (e) {
    const code = (e as { code?: string }).code;
    throw Object.assign(new Error(code === 'ENOENT' ? `File not found: ${file}` : `Cannot read ${file}${code ? ` (${code})` : ''}.`), { exit: EXIT.NO_INPUT });
  }
  if (bytes.length > MAX_SOURCE_BYTES) throw Object.assign(new Error(`${file} is larger than ${MAX_SOURCE_BYTES} bytes.`), { exit: EXIT.NO_INPUT });
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw Object.assign(new Error(`${file} is not valid UTF-8 text.`), { exit: EXIT.NO_INPUT });
  }
  if (text.includes('\0')) throw Object.assign(new Error(`${file} looks like a binary file.`), { exit: EXIT.NO_INPUT });
  return text;
}

function exitFor(result: RunResult): number {
  if (result.status !== 'error') return EXIT.OK;
  const code = result.error!.code;
  if (code === 'E_SYNTAX' || code === 'E_EOF' || code === 'E_PERMISSION' || code === 'E_IMPORT') {
    return result.stats.instructions === 0 ? EXIT.SYNTAX_ERROR : EXIT.RUNTIME_ERROR;
  }
  if (code === 'E_INSTRUCTION_LIMIT' || code === 'E_TIMEOUT' || code === 'E_RECURSION' || code === 'E_MEMORY') return EXIT.LIMIT_EXCEEDED;
  return EXIT.RUNTIME_ERROR;
}

function profileReport(result: RunResult): string {
  const s = result.stats;
  const calls = Object.entries(s.calls).sort((a, b) => b[1] - a[1]);
  const lines = [
    '── Time Is Running Out (profile) ──',
    `status        ${result.status}`,
    `time          ${s.elapsedMs.toFixed(1)} ms`,
    `instructions  ${s.instructions.toLocaleString('en-US')}`,
    `max depth     ${s.maxDepth}`,
  ];
  if (calls.length) {
    lines.push('calls:');
    for (const [name, n] of calls.slice(0, 15)) lines.push(`  ${String(n).padStart(9)}  ${name}`);
  }
  return lines.join('\n') + '\n';
}

export async function main(argv: string[], io: CliIO): Promise<number> {
  let args: Parsed;
  try {
    args = parseArgs(argv, io.color);
  } catch (e) {
    if (e instanceof UsageError) {
      io.stderr(`exo: ${e.message}\nRun "exo --help" for usage.\n`);
      return EXIT.USAGE;
    }
    throw e;
  }

  try {
    switch (args.command) {
      case 'help':
        io.stdout(HELP);
        return EXIT.OK;
      case 'version':
        io.stdout(`Exogenesis ${VERSION} (Origin of Symmetry interpreter)\n`);
        return EXIT.OK;
      case 'reference':
        return reference(io, args.query ?? '');
      case 'check': {
        const source = await loadSource(io, args.file!);
        const result = check(source);
        for (const d of result.diagnostics) io.stderr(renderError(d, source, args.color, args.file));
        if (result.ok) io.stdout(`${args.file}: OK${result.diagnostics.length ? ` (${result.diagnostics.length} warning${result.diagnostics.length === 1 ? '' : 's'})` : ''}\n`);
        return result.ok ? EXIT.OK : EXIT.SYNTAX_ERROR;
      }
      case 'run': {
        const source = await loadSource(io, args.file!);
        const result = await run(source, {
          write: (t) => io.stdout(t),
          trace: (t) => io.stderr(t + '\n'),
          readLine: () => io.nextLine(),
        }, { limits: args.limits });
        for (const w of result.warnings) io.stderr(renderError(w, source, args.color, args.file));
        if (result.error) io.stderr(renderError(result.error, source, args.color, args.file));
        if (args.profile) io.stderr(profileReport(result));
        return exitFor(result);
      }
      case 'repl':
        return await repl(io, args.limits, args.color);
    }
  } catch (e) {
    if (e instanceof UsageError) {
      io.stderr(`exo: ${e.message}\n`);
      return EXIT.USAGE;
    }
    const exit = (e as { exit?: number }).exit;
    if (exit !== undefined) {
      io.stderr(`exo: ${(e as Error).message}\n`);
      return exit;
    }
    throw e;
  }
}

function reference(io: CliIO, query: string): number {
  const hits = searchRegistry(query);
  if (hits.length === 0) {
    io.stdout(`No Muse title matches '${query}'.\n`);
    return EXIT.OK;
  }
  const width = Math.max(...hits.map((h) => h.title.length));
  for (const h of hits) io.stdout(`${h.title.padEnd(width)}  ${h.equivalent}  (${h.release.name}${h.release.year ? `, ${h.release.year}` : ''})\n`);
  return EXIT.OK;
}

const REPL_HELP = `Screenager commands:
  .help            Show this help
  .exit            Leave (or press Ctrl+D)
  .reset           Forget all variables and functions
  .ref <query>     Search the keyword reference
Type Exogenesis statements. Blocks continue until their Take a Bow.
`;

/** The interactive terminal: Screenager. */
export async function repl(io: CliIO, limits: Partial<Limits>, color: boolean): Promise<number> {
  const prompt = (cont: boolean) => {
    if (io.isTTY) io.stdout(paint(color, '36', cont ? '....> ' : 'exo> '));
  };
  const host = {
    write: (t: string) => io.stdout(t),
    trace: (t: string) => io.stderr(t + '\n'),
    readLine: () => io.nextLine(),
  };
  let session = new Session(host, limits);
  io.stdout(`Screenager — Exogenesis ${VERSION} REPL. Type .help for help, .exit to leave.\n`);
  let buffer: string[] = [];
  for (;;) {
    prompt(buffer.length > 0);
    const line = await io.nextLine();
    if (line === null) {
      io.stdout('\n');
      return EXIT.OK;
    }
    if (buffer.length === 0) {
      const cmd = line.trim();
      if (cmd === '') continue;
      if (cmd === '.exit' || cmd === '.quit') return EXIT.OK;
      if (cmd === '.help') {
        io.stdout(REPL_HELP);
        continue;
      }
      if (cmd === '.reset') {
        session = new Session(host, limits);
        io.stdout('Session reset.\n');
        continue;
      }
      if (cmd.startsWith('.ref')) {
        reference(io, cmd.slice(4).trim());
        continue;
      }
    }
    buffer.push(line);
    const source = buffer.join('\n');
    const syntax = check(source);
    const first = syntax.diagnostics.find((d) => d.severity === 'error');
    // An unfinished block or expression: keep reading lines.
    if (first && first.code === 'E_EOF') continue;
    buffer = [];
    const result = await session.submit(source);
    if (result.error) io.stderr(renderError(result.error, source, color));
    else if (result.status === 'halted') {
      io.stdout('Blackout.\n');
      return EXIT.OK;
    } else if (result.value !== undefined) io.stdout(paint(color, '2', `=> ${result.value}`) + '\n');
  }
}
