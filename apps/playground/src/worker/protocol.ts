import type { DebugCommand, Limits, MuseErrorInfo, PauseInfo, RunResult } from '@exogenesis/core';

/** Messages from the page to the execution worker. */
export type ToWorker =
  | { type: 'run'; source: string; limits?: Partial<Limits>; debug?: { breakpoints: number[] } }
  | { type: 'input'; value: string | null }
  | { type: 'debug'; command: DebugCommand };

/** Messages from the execution worker to the page. */
export type FromWorker =
  | { type: 'output'; text: string }
  | { type: 'trace'; text: string }
  | { type: 'input-request'; prompt: string | null }
  | { type: 'paused'; info: PauseInfo }
  | { type: 'done'; result: RunResult }
  | { type: 'crash'; message: string };

export type { MuseErrorInfo, RunResult };
