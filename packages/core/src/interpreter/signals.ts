import type { Span, StackFrame } from '../errors/errors.js';
import type { Value } from '../runtime/values.js';

/** A value raised with Apocalypse Please. */
export class ThrownValue {
  constructor(
    readonly value: Value,
    readonly span: Span,
    readonly stack: StackFrame[],
  ) {}
}

/** Raised by Blackout to end the program. */
export class HaltSignal {
  readonly halt = true;
}

/** Suspensions yielded to the host driver. */
export type Suspend = { type: 'input'; prompt: string | null } | { type: 'pause'; info: PauseInfo };

export interface ScopeSnapshot {
  label: string;
  variables: Array<{ name: string; value: string; type: string; constant: boolean }>;
}

export interface PauseInfo {
  line: number;
  column: number;
  span: Span;
  reason: 'breakpoint' | 'step';
  callStack: StackFrame[];
  scopes: ScopeSnapshot[];
}

export type DebugAction = 'continue' | 'stepInto' | 'stepOver' | 'stepOut' | 'stop';
export interface DebugCommand {
  action: DebugAction;
  /** Optionally replace the breakpoint set when resuming. */
  breakpoints?: number[];
}

export interface DebugOptions {
  breakpoints: number[];
  /** Pause before the first statement. */
  stopOnEntry?: boolean;
}

/** What the driver sends back into the interpreter after a suspension. */
export type Resume = string | null | DebugCommand | undefined;
