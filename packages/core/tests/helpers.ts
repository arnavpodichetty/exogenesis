import { runSync, type SyncRunOptions } from '@exogenesis/core';

/** Run a program and return its output; throws with the formatted error if it fails. */
export function out(source: string, options: SyncRunOptions = {}): string {
  const r = runSync(source, options);
  if (r.status === 'error') throw new Error(`${r.error!.title}: ${r.error!.message}`);
  return r.output;
}

/** Run a program that must fail, returning the error info. */
export function fails(source: string, options: SyncRunOptions = {}) {
  const r = runSync(source, options);
  if (r.status !== 'error' || !r.error) throw new Error(`Expected an error but got output:\n${r.output}`);
  return { ...r.error, output: r.output };
}

/** Lines helper */
export const lines = (...l: Array<string | number>): string => l.map(String).join('\n') + '\n';
