/**
 * Origin of Symmetry — the Exogenesis interpreter.
 *
 * Host-independent: no DOM, no Node APIs. Hosts inject output, input,
 * randomness and time through interfaces.
 */
export * from './registry/types.js';
export {
  REGISTRY,
  ERROR_THEMES,
  BRANDING,
  MODULES,
  PRECEDENCE,
  VERIFICATION,
  entry,
  errorTheme,
  searchRegistry,
  conventionalHint,
} from './registry/registry.js';
export { MuseError, formatError, codeFrame } from './errors/errors.js';
export type { Span, StackFrame, ErrorCode, MuseErrorInfo, Diagnostic } from './errors/errors.js';
export { tokenize, Lexer } from './lexer/lexer.js';
export type { Token, TokenType } from './lexer/tokens.js';
export { parse, Parser } from './parser/parser.js';
export type * as AST from './ast/ast.js';
export { Interpreter, levenshtein } from './interpreter/interpreter.js';
export type { InterpreterHost, Stats } from './interpreter/interpreter.js';
export { DEFAULT_LIMITS, resolveLimits } from './interpreter/limits.js';
export type { Limits } from './interpreter/limits.js';
export { analyze } from './interpreter/analyzer.js';
export { run, runSync, check, drive, Session } from './interpreter/run.js';
export type { RunHost, RunOptions, RunResult, SyncRunOptions, SyncRunResult, CheckResult } from './interpreter/run.js';
export type { PauseInfo, DebugCommand, DebugAction, DebugOptions, ScopeSnapshot } from './interpreter/signals.js';
export { show, formatNumber, equals, typeName } from './runtime/values.js';
export type { Value } from './runtime/values.js';

export const VERSION = '1.0.0';
