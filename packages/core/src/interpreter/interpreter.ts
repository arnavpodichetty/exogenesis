import type * as A from '../ast/ast.js';
import { MuseError, type ErrorCode, type Span, type StackFrame } from '../errors/errors.js';
import { MODULES, conventionalHint } from '../registry/registry.js';
import { Environment } from '../runtime/environment.js';
import {
  type MuseFunction,
  type Value,
  encodeKey,
  equals,
  makeArray,
  show,
  typeName,
} from '../runtime/values.js';
import { BUILTINS } from '../stdlib/builtins.js';
import { type Limits, resolveLimits } from './limits.js';
import {
  type DebugCommand,
  type DebugOptions,
  HaltSignal,
  type PauseInfo,
  type Resume,
  type ScopeSnapshot,
  type Suspend,
  ThrownValue,
} from './signals.js';

/** Environment-dependent behaviour injected by the host (CLI, Web Worker, tests). */
export interface InterpreterHost {
  write(text: string): void;
  trace?(text: string): void;
  random?(): number;
  now?(): number;
}

export interface Stats {
  instructions: number;
  elapsedMs: number;
  calls: Record<string, number>;
  maxDepth: number;
}

const NORMAL = 0;
const BREAK = 1;
const CONTINUE = 2;
const RETURN = 3;
type Completion = typeof NORMAL | typeof BREAK | typeof CONTINUE | typeof RETURN;

export type Gen<T> = Generator<Suspend, T, Resume>;

const isSimple = (e: A.Expr): boolean =>
  e.type === 'Number' || e.type === 'String' || e.type === 'Boolean' || e.type === 'Void' || e.type === 'Identifier';

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

export class Interpreter {
  readonly limits: Limits;
  readonly globals = new Environment(null, 'global');
  instructions = 0;
  outputChars = 0;
  readonly callStack: StackFrame[] = [];
  readonly callCounts = new Map<string, number>();
  maxDepth = 0;
  /** Value of the last bare expression statement (REPL echo). */
  lastValue: Value | undefined = undefined;

  private startTime = 0;
  private waitedMs = 0;
  private returnValue: Value = null;
  private replMode = false;

  // Debugger state ("The Handler")
  private debug: DebugOptions | null = null;
  private breakpoints = new Set<number>();
  private stepMode: 'none' | 'into' | 'over' | 'out' = 'none';
  private stepDepth = 0;
  private lastPauseKey = '';

  constructor(
    readonly host: InterpreterHost,
    limits?: Partial<Limits>,
  ) {
    this.limits = resolveLimits(limits);
  }

  now(): number {
    return this.host.now ? this.host.now() : Date.now();
  }

  random(): number {
    return this.host.random ? this.host.random() : Math.random();
  }

  stats(): Stats {
    return {
      instructions: this.instructions,
      elapsedMs: Math.max(0, this.now() - this.startTime - this.waitedMs),
      calls: Object.fromEntries(this.callCounts),
      maxDepth: this.maxDepth,
    };
  }

  enableDebugger(options: DebugOptions): void {
    this.debug = options;
    this.breakpoints = new Set(options.breakpoints);
    this.stepMode = options.stopOnEntry ? 'into' : 'none';
  }

  /** Execute a program. Yields when input is needed or the debugger pauses. */
  *run(program: A.Program, options: { repl?: boolean } = {}): Gen<void> {
    this.replMode = options.repl ?? false;
    this.startTime = this.now();
    this.waitedMs = 0;
    this.instructions = 0;
    this.callStack.length = 0;
    this.lastValue = undefined;
    try {
      yield* this.execBlock(program.body, this.globals);
    } catch (e) {
      throw this.normaliseError(e);
    }
  }

  /** Convert internal signals and host errors into MuseErrors (or HaltSignal). */
  normaliseError(e: unknown): MuseError | HaltSignal {
    if (e instanceof HaltSignal) return e;
    if (e instanceof MuseError) return e;
    if (e instanceof ThrownValue) {
      const err = new MuseError(
        'E_UNHANDLED',
        `Unhandled exception: ${show(e.value, typeof e.value !== 'string')}`,
        e.span,
        'Wrap the code in Save Me … Mercy to handle it.',
      );
      err.stackFrames = e.stack;
      return err;
    }
    if (e instanceof RangeError && /call stack/i.test(e.message)) {
      return this.fail('E_RECURSION', 'The host ran out of stack space while calling functions.', undefined, 'Reduce the recursion depth or rewrite the recursion as a loop.');
    }
    const msg = e instanceof Error ? e.message : String(e);
    return new MuseError('E_RUNTIME', `Internal interpreter error: ${msg}`);
  }

  fail(code: ErrorCode, message: string, span?: Span, hint?: string): MuseError {
    const err = new MuseError(code, message, span, hint);
    err.stackFrames = [...this.callStack];
    return err;
  }

  // ───────────────────────────── bookkeeping ─────────────────────────────

  private tick(span: Span): void {
    this.instructions++;
    if (this.instructions > this.limits.maxInstructions) {
      throw this.fail(
        'E_INSTRUCTION_LIMIT',
        `The program exceeded its instruction budget of ${this.limits.maxInstructions.toLocaleString('en-US')} instructions.`,
        span,
        'This does not prove an infinite loop; the configured limit was reached. Check loop conditions, or raise the limit.',
      );
    }
    if ((this.instructions & 0x3fff) === 0) this.checkTime(span);
  }

  private checkTime(span: Span): void {
    const elapsed = this.now() - this.startTime - this.waitedMs;
    if (elapsed > this.limits.maxTimeMs) {
      throw this.fail('E_TIMEOUT', `The program ran for more than ${this.limits.maxTimeMs} ms.`, span, 'Check for loops that never finish, or raise the time limit.');
    }
  }

  /** Called by builtins and the interpreter whenever a collection grows. */
  checkSize(size: number, span: Span, what = 'collection'): void {
    if (size > this.limits.maxCollectionSize) {
      throw this.fail('E_MEMORY', `A ${what} grew past the limit of ${this.limits.maxCollectionSize.toLocaleString('en-US')} elements.`, span);
    }
  }

  checkString(s: string, span: Span): string {
    if (s.length > this.limits.maxStringLength) {
      throw this.fail('E_MEMORY', `A string grew past the limit of ${this.limits.maxStringLength.toLocaleString('en-US')} characters.`, span);
    }
    return s;
  }

  write(text: string, span: Span): void {
    this.outputChars += text.length;
    if (this.outputChars > this.limits.maxOutputChars) {
      throw this.fail('E_MEMORY', `Output exceeded the limit of ${this.limits.maxOutputChars.toLocaleString('en-US')} characters.`, span, 'Print less, or raise the output limit.');
    }
    this.host.write(text);
  }

  trace(text: string): void {
    if (this.host.trace) this.host.trace(text);
    else this.host.write(text + '\n');
  }

  /** Suspend for a line of input. Time spent waiting does not count against the time limit. */
  *readInput(prompt: string | null): Gen<string | null> {
    const t0 = this.now();
    const answer = yield { type: 'input', prompt };
    this.waitedMs += this.now() - t0;
    return typeof answer === 'string' ? answer : null;
  }

  // ───────────────────────────── debugger ─────────────────────────────

  private *debugHook(stmt: A.Stmt): Gen<void> {
    const depth = this.callStack.length;
    const line = stmt.span.line;
    let reason: PauseInfo['reason'] | null = null;
    if (this.stepMode === 'into') reason = 'step';
    else if (this.stepMode === 'over' && depth <= this.stepDepth) reason = 'step';
    else if (this.stepMode === 'out' && depth < this.stepDepth) reason = 'step';
    else if (this.breakpoints.has(line)) {
      const key = `${line}:${this.instructions}`;
      if (key !== this.lastPauseKey) reason = 'breakpoint';
    }
    if (!reason) return;
    this.lastPauseKey = `${line}:${this.instructions}`;
    const info: PauseInfo = {
      line,
      column: stmt.span.column,
      span: stmt.span,
      reason,
      callStack: [...this.callStack],
      scopes: this.currentScopes ? this.snapshotScopes(this.currentScopes) : [],
    };
    const t0 = this.now();
    const cmd = (yield { type: 'pause', info }) as DebugCommand | undefined;
    this.waitedMs += this.now() - t0;
    const action = cmd?.action ?? 'continue';
    if (cmd?.breakpoints) this.breakpoints = new Set(cmd.breakpoints);
    if (action === 'stop') throw new HaltSignal();
    this.stepDepth = depth;
    this.stepMode = action === 'stepInto' ? 'into' : action === 'stepOver' ? 'over' : action === 'stepOut' ? 'out' : 'none';
  }

  private currentScopes: Environment | null = null;

  private snapshotScopes(env: Environment): ScopeSnapshot[] {
    const scopes: ScopeSnapshot[] = [];
    let e: Environment | null = env;
    while (e) {
      const variables = [...e.vars.entries()].map(([name, b]) => ({
        name,
        value: show(b.value, true).slice(0, 500),
        type: typeName(b.value),
        constant: b.constant,
      }));
      scopes.push({ label: e.label, variables });
      e = e.parent;
    }
    return scopes;
  }

  // ───────────────────────────── statements ─────────────────────────────

  /** Run statements in `env`. Function declarations are hoisted to the top of their block. */
  *execBlock(stmts: A.Stmt[], env: Environment): Gen<Completion> {
    for (const s of stmts) {
      if (s.type === 'FunctionDecl' && s.fn.name) {
        if (env.hasOwn(s.fn.name) && !(this.replMode && env === this.globals)) {
          throw this.fail('E_RUNTIME', `'${s.fn.name}' is already declared in this scope.`, s.span, 'Give the Algorithm a different name.');
        }
        env.declare(s.fn.name, { kind: 'function', name: s.fn.name, node: s.fn, closure: env }, true);
      }
    }
    for (const s of stmts) {
      const c = yield* this.execStmt(s, env);
      if (c !== NORMAL) return c;
    }
    return NORMAL;
  }

  private *execStmt(s: A.Stmt, env: Environment): Gen<Completion> {
    this.tick(s.span);
    if (this.debug) {
      this.currentScopes = env;
      yield* this.debugHook(s);
    }
    switch (s.type) {
      case 'Prelude':
      case 'FunctionDecl':
        return NORMAL;
      case 'VarDecl':
        yield* this.execDecl(s, env);
        return NORMAL;
      case 'Assign': {
        const value = yield* this.evalExpr(s.value, env);
        yield* this.assign(s.target, value, env);
        return NORMAL;
      }
      case 'Step': {
        const current = yield* this.evalExpr(s.target, env);
        if (typeof current !== 'number') {
          throw this.fail('E_RUNTIME', `${s.delta > 0 ? 'Uprising' : 'Falling Down'} needs a number, but the value is a ${typeName(current)}.`, s.target.span);
        }
        yield* this.assign(s.target, current + s.delta, env);
        return NORMAL;
      }
      case 'Delete': {
        const owner = env.resolve(s.name);
        if (!owner) throw this.undefinedError(s.name, s.span, env);
        if (owner.vars.get(s.name)!.constant) {
          throw this.fail('E_CONST_REASSIGN', `'${s.name}' is a constant and cannot be erased.`, s.span);
        }
        owner.vars.delete(s.name);
        return NORMAL;
      }
      case 'Print': {
        const parts: string[] = [];
        for (const a of s.args) parts.push(show(yield* this.evalExpr(a, env)));
        this.write(parts.join(' ') + '\n', s.span);
        return NORMAL;
      }
      case 'If': {
        for (const branch of s.branches) {
          const cond = yield* this.evalExpr(branch.condition, env);
          if (this.condition(cond, branch.condition, 'Resistance')) {
            return yield* this.execBlock(branch.body, new Environment(env, 'Resistance'));
          }
        }
        if (s.otherwise) return yield* this.execBlock(s.otherwise, new Environment(env, 'Defector'));
        return NORMAL;
      }
      case 'While': {
        for (;;) {
          const cond = yield* this.evalExpr(s.condition, env);
          if (!this.condition(cond, s.condition, 'Hysteria')) break;
          const c = yield* this.execBlock(s.body, new Environment(env, 'Hysteria'));
          if (c === BREAK) break;
          if (c === RETURN) return c;
          this.tick(s.span);
        }
        return NORMAL;
      }
      case 'Loop': {
        for (;;) {
          const c = yield* this.execBlock(s.body, new Environment(env, 'Endlessly'));
          if (c === BREAK) break;
          if (c === RETURN) return c;
          this.tick(s.span);
        }
        return NORMAL;
      }
      case 'ForRange':
        return yield* this.execForRange(s, env);
      case 'ForEach':
        return yield* this.execForEach(s, env);
      case 'Break':
        return BREAK;
      case 'Continue':
        return CONTINUE;
      case 'Return':
        this.returnValue = s.value ? yield* this.evalExpr(s.value, env) : null;
        return RETURN;
      case 'Import':
        if (!MODULES.includes(s.module)) {
          throw this.fail('E_IMPORT', `'${s.module}' is not an approved standard library module.`, s.span, `Approved modules: ${MODULES.map((m) => `"${m}"`).join(', ')}. Exogenesis cannot load files or packages.`);
        }
        return NORMAL;
      case 'Try':
        return yield* this.execTry(s, env);
      case 'Throw': {
        const value = yield* this.evalExpr(s.value, env);
        throw new ThrownValue(value, s.span, [...this.callStack]);
      }
      case 'Halt':
        throw new HaltSignal();
      case 'ExprStmt': {
        const v = yield* this.evalExpr(s.expr, env);
        if (this.replMode && env === this.globals) this.lastValue = v;
        return NORMAL;
      }
    }
  }

  private *execDecl(s: A.VarDecl, env: Environment): Gen<void> {
    const value = s.init ? yield* this.evalExpr(s.init, env) : null;
    if (s.kind === 'global') {
      const root = this.globals;
      const existing = root.vars.get(s.name);
      if (existing) {
        if (existing.constant) throw this.fail('E_CONST_REASSIGN', `'${s.name}' is a global constant and cannot be redeclared.`, s.nameSpan);
        if (s.init) existing.value = value;
        return;
      }
      root.declare(s.name, value, false);
      return;
    }
    if (env.hasOwn(s.name) && !(this.replMode && env === this.globals)) {
      const existing = env.vars.get(s.name)!;
      if (existing.constant) {
        throw this.fail('E_CONST_REASSIGN', `'${s.name}' is a constant and cannot be redeclared.`, s.nameSpan);
      }
      throw this.fail('E_RUNTIME', `'${s.name}' is already declared in this scope.`, s.nameSpan, `To change its value write: ${s.name} Follow Me <value>`);
    }
    env.declare(s.name, value, s.kind === 'constant');
  }

  private *assign(target: A.AssignTarget, value: Value, env: Environment): Gen<void> {
    if (target.type === 'Identifier') {
      const binding = env.lookup(target.name);
      if (!binding) throw this.undefinedError(target.name, target.span, env, true);
      if (binding.constant) {
        throw this.fail('E_CONST_REASSIGN', `'${target.name}' is a Big Freeze constant and cannot be reassigned.`, target.span, 'Declare it with New Born if it needs to change.');
      }
      binding.value = value;
      return;
    }
    const obj = yield* this.evalExpr(target.object, env);
    const index = yield* this.evalExpr(target.index, env);
    if (obj !== null && typeof obj === 'object') {
      if (obj.kind === 'array') {
        const i = this.arrayIndex(obj.items.length, index, target.index.span, true);
        obj.items[i] = value;
        return;
      }
      if (obj.kind === 'dict') {
        const key = encodeKey(index);
        if (key === null || index === null) {
          throw this.fail('E_RUNTIME', `Dictionary keys must be strings, numbers or booleans, not ${typeName(index)}.`, target.index.span);
        }
        if (!obj.entries.has(key)) this.checkSize(obj.entries.size + 1, target.span, 'dictionary');
        obj.entries.set(key, { key: index as string | number | boolean, value });
        return;
      }
    }
    if (typeof obj === 'string') throw this.fail('E_RUNTIME', 'Strings cannot be changed in place.', target.span, 'Build a new string with Fillip instead.');
    throw this.fail('E_RUNTIME', `A ${typeName(obj)} cannot be indexed.`, target.object.span);
  }

  private *execForRange(s: A.ForRangeStmt, env: Environment): Gen<Completion> {
    const start = yield* this.evalExpr(s.start, env);
    const end = yield* this.evalExpr(s.end, env);
    const stepVal = s.step ? yield* this.evalExpr(s.step, env) : null;
    for (const [v, e] of [[start, s.start], [end, s.end]] as const) {
      if (typeof v !== 'number') throw this.fail('E_RUNTIME', `Time Is Running Out needs numbers for its range, but got a ${typeName(v)}.`, e.span);
    }
    const a = start as number;
    const b = end as number;
    let step: number;
    if (stepVal === null) step = 1;
    else if (typeof stepVal !== 'number') throw this.fail('E_RUNTIME', `The step must be a number, not a ${typeName(stepVal)}.`, s.step!.span);
    else step = stepVal;
    if (step === 0) throw this.fail('E_RUNTIME', 'The step of Time Is Running Out cannot be 0.', s.step?.span ?? s.span);
    for (let i = 0; ; i++) {
      const v = a + i * step;
      if (step > 0 ? v > b : v < b) break;
      const iter = new Environment(env, 'Time Is Running Out');
      iter.declare(s.variable, v, false);
      const c = yield* this.execBlock(s.body, iter);
      if (c === BREAK) break;
      if (c === RETURN) return c;
      this.tick(s.span);
    }
    return NORMAL;
  }

  private *execForEach(s: A.ForEachStmt, env: Environment): Gen<Completion> {
    const coll = yield* this.evalExpr(s.iterable, env);
    let items: Value[];
    if (typeof coll === 'string') items = [...coll];
    else if (coll !== null && typeof coll === 'object' && coll.kind === 'array') items = [...coll.items];
    else if (coll !== null && typeof coll === 'object' && coll.kind === 'set') items = [...coll.items.values()];
    else if (coll !== null && typeof coll === 'object' && coll.kind === 'dict') items = [...coll.entries.values()].map((e) => e.key);
    else {
      throw this.fail('E_RUNTIME', `Time Is Running Out cannot loop over a ${typeName(coll)}.`, s.iterable.span, typeof coll === 'number' ? `To count, write: Time Is Running Out ${s.variable} Follow Me 1, ${show(coll)}` : undefined);
    }
    for (const item of items) {
      const iter = new Environment(env, 'Time Is Running Out');
      iter.declare(s.variable, item, false);
      const c = yield* this.execBlock(s.body, iter);
      if (c === BREAK) break;
      if (c === RETURN) return c;
      this.tick(s.span);
    }
    return NORMAL;
  }

  private isFatal(e: unknown): boolean {
    if (e instanceof ThrownValue) return false;
    if (e instanceof MuseError) return !e.catchable;
    return true; // Blackout, host stack overflow and internal errors
  }

  private *execTry(s: A.TryStmt, env: Environment): Gen<Completion> {
    const depth = this.callStack.length;
    let completion: Completion = NORMAL;
    let pending: unknown = undefined;
    let hasPending = false;
    try {
      completion = yield* this.execBlock(s.body, new Environment(env, 'Save Me'));
    } catch (e) {
      this.callStack.length = depth;
      if (s.handler && !this.isFatal(e)) {
        const scope = new Environment(env, 'Mercy');
        if (s.catchName) {
          const caught: Value = e instanceof ThrownValue ? e.value : `${(e as MuseError).title}: ${(e as MuseError).message}`;
          scope.declare(s.catchName, caught, false);
        }
        try {
          completion = yield* this.execBlock(s.handler, scope);
        } catch (e2) {
          pending = e2;
          hasPending = true;
        }
      } else {
        pending = e;
        hasPending = true;
      }
    }
    if (s.finalizer && !(hasPending && this.isFatal(pending))) {
      const saved = this.returnValue;
      const fc = yield* this.execBlock(s.finalizer, new Environment(env, 'Aftermath'));
      if (fc !== NORMAL) return fc; // Aftermath control flow overrides
      this.returnValue = saved;
    }
    if (hasPending) throw pending;
    return completion;
  }

  private condition(v: Value, e: A.Expr, construct: string): boolean {
    if (typeof v === 'boolean') return v;
    throw this.fail(
      'E_RUNTIME',
      `${construct} needs Bliss or Dead Inside, but the condition is a ${typeName(v)} (${show(v, true).slice(0, 40)}).`,
      e.span,
      'Exogenesis has no truthiness. Compare explicitly, e.g. `x Revolt 0` or `name Revolt ""`.',
    );
  }

  undefinedError(name: string, span: Span, env: Environment, assigning = false): MuseError {
    const conventional = conventionalHint(name);
    let hint: string;
    if (conventional) hint = `Exogenesis writes '${name}' as ${conventional}.`;
    else {
      const close = env
        .visibleNames()
        .map((n) => [n, levenshtein(n.toLowerCase(), name.toLowerCase())] as const)
        .filter(([, d]) => d <= Math.max(1, Math.floor(name.length / 3)))
        .sort((x, y) => x[1] - y[1])[0];
      hint = close
        ? `Did you mean '${close[0]}'?`
        : assigning
          ? `Declare it using New Born before assigning to it.`
          : 'Declare it using New Born before accessing it.';
    }
    return this.fail('E_UNDEFINED', `Variable '${name}' has not been declared.`, span, hint);
  }

  // ───────────────────────────── expressions ─────────────────────────────

  private evalSimple(e: A.Expr, env: Environment): Value {
    switch (e.type) {
      case 'Number':
        return e.value;
      case 'String':
        return e.value;
      case 'Boolean':
        return e.value;
      case 'Void':
        return null;
      case 'Identifier': {
        const b = env.lookup(e.name);
        if (!b) throw this.undefinedError(e.name, e.span, env);
        return b.value;
      }
      default:
        throw new Error('not simple');
    }
  }

  *evalExpr(e: A.Expr, env: Environment): Gen<Value> {
    this.tick(e.span);
    switch (e.type) {
      case 'Number':
      case 'String':
      case 'Boolean':
      case 'Void':
      case 'Identifier':
        return this.evalSimple(e, env);
      case 'Builtin':
        return { kind: 'builtin', id: e.id, title: e.title };
      case 'Array': {
        const items: Value[] = [];
        for (const el of e.elements) items.push(isSimple(el) ? this.evalSimple(el, env) : yield* this.evalExpr(el, env));
        this.checkSize(items.length, e.span, 'array');
        return makeArray(items);
      }
      case 'Function':
        return { kind: 'function', name: 'anonymous', node: e, closure: env };
      case 'Unary': {
        const v = isSimple(e.operand) ? this.evalSimple(e.operand, env) : yield* this.evalExpr(e.operand, env);
        if (e.op === 'neg') {
          if (typeof v !== 'number') throw this.fail('E_RUNTIME', `Shrinking Universe can only negate a number, not a ${typeName(v)}.`, e.span);
          return -v;
        }
        if (typeof v !== 'boolean') {
          throw this.fail('E_RUNTIME', `The Dark Side needs Bliss or Dead Inside, not a ${typeName(v)}.`, e.operand.span, 'Exogenesis has no truthiness; compare explicitly.');
        }
        return !v;
      }
      case 'Logical': {
        const l = isSimple(e.left) ? this.evalSimple(e.left, env) : yield* this.evalExpr(e.left, env);
        if (typeof l !== 'boolean') throw this.fail('E_RUNTIME', `${e.opTitle} needs Bliss or Dead Inside on its left, not a ${typeName(l)}.`, e.left.span);
        if (e.op === 'and' && !l) return false;
        if (e.op === 'or' && l) return true;
        const r = isSimple(e.right) ? this.evalSimple(e.right, env) : yield* this.evalExpr(e.right, env);
        if (typeof r !== 'boolean') throw this.fail('E_RUNTIME', `${e.opTitle} needs Bliss or Dead Inside on its right, not a ${typeName(r)}.`, e.right.span);
        return r;
      }
      case 'Binary': {
        const l = isSimple(e.left) ? this.evalSimple(e.left, env) : yield* this.evalExpr(e.left, env);
        const r = isSimple(e.right) ? this.evalSimple(e.right, env) : yield* this.evalExpr(e.right, env);
        return this.binary(e, l, r);
      }
      case 'Index': {
        const obj = isSimple(e.object) ? this.evalSimple(e.object, env) : yield* this.evalExpr(e.object, env);
        const idx = isSimple(e.index) ? this.evalSimple(e.index, env) : yield* this.evalExpr(e.index, env);
        return this.index(obj, idx, e);
      }
      case 'Call': {
        const callee = yield* this.evalExpr(e.callee, env);
        const args: Value[] = [];
        for (const a of e.args) args.push(isSimple(a) ? this.evalSimple(a, env) : yield* this.evalExpr(a, env));
        return yield* this.callValue(callee, args, e.span, e.callee.span);
      }
    }
  }

  private binary(e: A.BinaryExpr, l: Value, r: Value): Value {
    const op = e.op;
    if (op === 'eq') return equals(l, r);
    if (op === 'neq') return !equals(l, r);
    if (op === 'add') {
      if (typeof l === 'number' && typeof r === 'number') return this.finite(l + r, e);
      if (typeof l === 'string' && typeof r === 'string') return this.checkString(l + r, e.span);
      if (l !== null && r !== null && typeof l === 'object' && typeof r === 'object' && l.kind === 'array' && r.kind === 'array') {
        this.checkSize(l.items.length + r.items.length, e.span, 'array');
        return makeArray([...l.items, ...r.items]);
      }
      const hint =
        typeof l === 'string' || typeof r === 'string'
          ? 'Convert the other value with Something Human(…) first, or print both with Showbiz a, b.'
          : undefined;
      throw this.fail('E_RUNTIME', `Fillip cannot combine a ${typeName(l)} and a ${typeName(r)}.`, e.opSpan, hint);
    }
    if (op === 'gt' || op === 'lt') {
      if ((typeof l === 'number' && typeof r === 'number') || (typeof l === 'string' && typeof r === 'string')) {
        return op === 'gt' ? l > r : l < r;
      }
      throw this.fail('E_RUNTIME', `${e.opTitle} cannot compare a ${typeName(l)} with a ${typeName(r)}.`, e.opSpan, 'Both sides must be numbers, or both strings.');
    }
    if (typeof l !== 'number' || typeof r !== 'number') {
      const bad = typeof l !== 'number' ? l : r;
      throw this.fail(
        'E_RUNTIME',
        `${e.opTitle} needs two numbers, but got a ${typeName(l)} and a ${typeName(r)}.`,
        e.opSpan,
        typeof bad === 'string' ? 'Convert text to a number with Uno(…).' : undefined,
      );
    }
    switch (op) {
      case 'sub':
        return this.finite(l - r, e);
      case 'mul':
        return this.finite(l * r, e);
      case 'div':
        if (r === 0) throw this.fail('E_DIV_ZERO', 'Division by zero.', e.span, 'Check the divisor with Revolt 0 before dividing.');
        return this.finite(l / r, e);
      case 'mod': {
        if (r === 0) throw this.fail('E_DIV_ZERO', 'Modulo by zero.', e.span, 'Check the divisor with Revolt 0 before using Space Debris.');
        const m = l % r;
        return m !== 0 && m < 0 !== r < 0 ? m + r : m;
      }
      case 'pow': {
        const p = Math.pow(l, r);
        if (Number.isNaN(p)) throw this.fail('E_RUNTIME', `Hyper Music cannot raise ${show(l)} to the power ${show(r)} (no real result).`, e.span);
        return this.finite(p, e);
      }
      default:
        throw this.fail('E_RUNTIME', `Unknown operator ${op}.`, e.span);
    }
  }

  private finite(n: number, e: A.BinaryExpr): number {
    if (!Number.isFinite(n)) throw this.fail('E_RUNTIME', `The result of ${e.opTitle} is too large to represent.`, e.span);
    return n;
  }

  arrayIndex(length: number, index: Value, span: Span, writing = false): number {
    if (typeof index !== 'number' || !Number.isInteger(index)) {
      throw this.fail('E_RUNTIME', `Array positions must be whole numbers, not ${typeName(index) === 'number' ? show(index) : 'a ' + typeName(index)}.`, span);
    }
    if (index < 0 || index >= length) {
      throw this.fail(
        'E_INDEX',
        `Index ${index} is outside the array (valid positions are 0 to ${length - 1}).`,
        span,
        writing && index === length ? 'To add to the end, use Pressure(array, value).' : length === 0 ? 'The array is empty.' : undefined,
      );
    }
    return index;
  }

  private index(obj: Value, idx: Value, e: A.IndexExpr): Value {
    if (typeof obj === 'string') {
      const chars = [...obj];
      if (typeof idx !== 'number' || !Number.isInteger(idx)) throw this.fail('E_RUNTIME', 'String positions must be whole numbers.', e.index.span);
      if (idx < 0 || idx >= chars.length) throw this.fail('E_INDEX', `Index ${idx} is outside the string (length ${chars.length}).`, e.index.span);
      return chars[idx]!;
    }
    if (obj !== null && typeof obj === 'object') {
      if (obj.kind === 'array') return obj.items[this.arrayIndex(obj.items.length, idx, e.index.span)]!;
      if (obj.kind === 'dict') {
        const key = encodeKey(idx);
        const hit = key === null ? undefined : obj.entries.get(key);
        if (!hit) {
          throw this.fail('E_INDEX', `The key ${show(idx, true)} is not in the dictionary.`, e.index.span, 'Check first with Explorers(dictionary, key).');
        }
        return hit.value;
      }
      if (obj.kind === 'set') throw this.fail('E_RUNTIME', 'Sets have no positions. Use Explorers(set, value) to test membership.', e.span);
    }
    throw this.fail('E_RUNTIME', `A ${typeName(obj)} cannot be indexed.`, e.object.span);
  }

  /** Call any callable value. Used by call expressions and higher-order builtins. */
  *callValue(callee: Value, args: Value[], span: Span, calleeSpan: Span = span): Gen<Value> {
    if (callee !== null && typeof callee === 'object') {
      if (callee.kind === 'builtin') {
        const impl = BUILTINS[callee.id];
        if (!impl) throw this.fail('E_RUNTIME', `${callee.title} is not implemented.`, span);
        const { min, max } = impl.arity;
        if (args.length < min || args.length > max) {
          const expected = min === max ? `${min}` : max === Infinity ? `at least ${min}` : `${min} to ${max}`;
          throw this.fail('E_RUNTIME', `${callee.title} expects ${expected} argument${expected === '1' ? '' : 's'} but got ${args.length}.`, span, `Usage: ${impl.signature}`);
        }
        this.callCounts.set(callee.title, (this.callCounts.get(callee.title) ?? 0) + 1);
        return yield* impl.call(this, args, span);
      }
      if (callee.kind === 'function') return yield* this.callFunction(callee, args, span);
    }
    throw this.fail('E_RUNTIME', `A ${typeName(callee)} cannot be called like a function.`, calleeSpan);
  }

  private *callFunction(fn: MuseFunction, args: Value[], span: Span): Gen<Value> {
    const params = fn.node.params;
    if (args.length !== params.length) {
      throw this.fail(
        'E_RUNTIME',
        `${fn.name} expects ${params.length} argument${params.length === 1 ? '' : 's'} but got ${args.length}.`,
        span,
        `Parameters: (${params.map((p) => p.name).join(', ')})`,
      );
    }
    if (this.callStack.length >= this.limits.maxCallDepth) {
      throw this.fail('E_RECURSION', `Function calls nested deeper than ${this.limits.maxCallDepth} levels.`, span, 'Check that the recursion has a base case that is always reached.');
    }
    const scope = new Environment(fn.closure, `Algorithm ${fn.name}`);
    params.forEach((p, i) => scope.declare(p.name, args[i]!, false));
    this.callStack.push({ name: fn.name, line: span.line, column: span.column });
    if (this.callStack.length > this.maxDepth) this.maxDepth = this.callStack.length;
    this.callCounts.set(fn.name, (this.callCounts.get(fn.name) ?? 0) + 1);
    this.returnValue = null;
    const c = yield* this.execBlock(fn.node.body, scope);
    this.callStack.pop();
    const result = c === RETURN ? this.returnValue : null;
    this.returnValue = null;
    return result;
  }
}
