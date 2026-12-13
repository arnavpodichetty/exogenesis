/// <reference lib="webworker" />
/**
 * Runs Exogenesis programs off the main thread. The page can always stop a
 * program by terminating this worker, even in the middle of an infinite loop.
 */
import { type DebugCommand, run } from '@exogenesis/core';
import type { FromWorker, ToWorker } from './protocol';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (msg: FromWorker) => ctx.postMessage(msg);

let outBuffer = '';
let lastFlush = 0;
let inputResolver: ((v: string | null) => void) | null = null;
let debugResolver: ((c: DebugCommand) => void) | null = null;
let running = false;

function flush(): void {
  if (outBuffer) {
    post({ type: 'output', text: outBuffer });
    outBuffer = '';
  }
  lastFlush = performance.now();
}

ctx.onmessage = async (event: MessageEvent<ToWorker>) => {
  const msg = event.data;
  if (msg.type === 'input') {
    inputResolver?.(msg.value);
    inputResolver = null;
    return;
  }
  if (msg.type === 'debug') {
    debugResolver?.(msg.command);
    debugResolver = null;
    return;
  }
  if (msg.type !== 'run' || running) return;
  running = true;
  try {
    const result = await run(
      msg.source,
      {
        write(text) {
          outBuffer += text;
          // The interpreter runs synchronously between suspensions, so flush on a time
          // budget (not a timer, not a size) to stream output without flooding the page.
          if (performance.now() - lastFlush > 50) flush();
        },
        trace(text) {
          flush();
          post({ type: 'trace', text });
        },
        now: () => performance.now(),
        readLine(prompt) {
          flush();
          post({ type: 'input-request', prompt });
          return new Promise((resolve) => (inputResolver = resolve));
        },
        onPause(info) {
          flush();
          post({ type: 'paused', info });
          return new Promise((resolve) => (debugResolver = resolve));
        },
      },
      { ...(msg.limits ? { limits: msg.limits } : {}), ...(msg.debug ? { debug: { breakpoints: msg.debug.breakpoints } } : {}) },
    );
    flush();
    post({ type: 'done', result });
  } catch (e) {
    flush();
    post({ type: 'crash', message: e instanceof Error ? e.message : String(e) });
  } finally {
    running = false;
  }
};
