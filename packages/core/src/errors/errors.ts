import { errorTheme } from '../registry/registry.js';

/** A position range in the source text. Lines and columns are 1-based. */
export interface Span {
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  /** 0-based offsets into the source. */
  start: number;
  end: number;
}

export interface StackFrame {
  name: string;
  line: number;
  column: number;
}

export type ErrorCode =
  | 'E_RUNTIME'
  | 'E_SYNTAX'
  | 'E_UNDEFINED'
  | 'E_DIV_ZERO'
  | 'E_MEMORY'
  | 'E_RECURSION'
  | 'E_INSTRUCTION_LIMIT'
  | 'E_TIMEOUT'
  | 'E_ASSERTION'
  | 'E_CONST_REASSIGN'
  | 'E_INDEX'
  | 'E_IMPORT'
  | 'E_PERMISSION'
  | 'E_EOF'
  | 'E_UNHANDLED';

/** Errors produced by resource limits cannot be caught by Mercy. */
const UNCATCHABLE: ReadonlySet<ErrorCode> = new Set(['E_RECURSION', 'E_INSTRUCTION_LIMIT', 'E_TIMEOUT', 'E_MEMORY']);

/** Plain, serialisable description of an error (crosses Web Worker boundaries). */
export interface MuseErrorInfo {
  code: ErrorCode;
  name: string;
  title: string;
  message: string;
  hint?: string;
  span?: Span;
  stack: StackFrame[];
}

export class MuseError extends Error {
  readonly code: ErrorCode;
  readonly title: string;
  readonly errorName: string;
  readonly hint: string | undefined;
  span: Span | undefined;
  stackFrames: StackFrame[] = [];

  constructor(code: ErrorCode, message: string, span?: Span, hint?: string) {
    super(message);
    const theme = errorTheme(code);
    this.code = code;
    this.title = theme.title;
    this.errorName = theme.name;
    this.span = span;
    this.hint = hint;
  }

  get catchable(): boolean {
    return !UNCATCHABLE.has(this.code);
  }

  toInfo(): MuseErrorInfo {
    const info: MuseErrorInfo = {
      code: this.code,
      name: this.errorName,
      title: this.title,
      message: this.message,
      stack: this.stackFrames,
    };
    if (this.hint !== undefined) info.hint = this.hint;
    if (this.span !== undefined) info.span = this.span;
    return info;
  }
}

export interface Diagnostic {
  severity: 'error' | 'warning';
  code: string;
  title: string;
  name: string;
  message: string;
  span: Span;
  hint?: string;
}

/**
 * Render an error in the themed format:
 *
 *   Citizen Erased
 *   UndefinedVariableError
 *   Line 4, Column 9
 *   Variable 'counter' has not been declared.
 *   4 | Showbiz counter
 *               ^^^^^^^
 *   Declare it using New Born before accessing it.
 */
export function formatError(err: MuseErrorInfo | Diagnostic, source?: string): string {
  const lines: string[] = [err.title, err.name];
  const span = err.span;
  if (span) lines.push(`Line ${span.line}, Column ${span.column}`);
  lines.push(err.message);
  if (span && source !== undefined) {
    const snippet = codeFrame(source, span);
    if (snippet) lines.push(snippet);
  }
  if (err.hint) lines.push(err.hint);
  if ('stack' in err && err.stack.length > 0) {
    lines.push('Call stack (most recent call first):');
    for (const f of [...err.stack].reverse()) lines.push(`  at ${f.name} (line ${f.line}, column ${f.column})`);
  }
  return lines.join('\n');
}

export function codeFrame(source: string, span: Span): string {
  const srcLines = source.split(/\r?\n/);
  const text = srcLines[span.line - 1];
  if (text === undefined) return '';
  const prefix = `${span.line} | `;
  const endCol = span.endLine === span.line ? Math.max(span.endColumn, span.column + 1) : text.length + 1;
  const width = Math.max(1, Math.min(endCol, text.length + 1) - span.column);
  const caret = ' '.repeat(prefix.length + span.column - 1) + '^'.repeat(width);
  return `${prefix}${text}\n${caret}`;
}
