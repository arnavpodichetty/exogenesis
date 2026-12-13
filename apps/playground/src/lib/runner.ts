import type { DebugCommand, Limits, PauseInfo, RunResult } from '@exogenesis/core';
import type { FromWorker, ToWorker } from '../worker/protocol';

export interface RunnerEvents {
  output(text: string): void;
  trace(text: string): void;
  inputRequest(prompt: string | null): void;
  paused(info: PauseInfo): void;
  done(result: RunResult): void;
  stopped(): void;
  crash(message: string): void;
}

/**
 * Owns the execution worker. Stop terminates the worker outright, which is the
 * only reliable way to interrupt synchronous JavaScript, then a fresh worker is
 * created for the next run.
 */
export class Runner {
  private worker: Worker | null = null;
  private active = false;

  constructor(private readonly events: RunnerEvents) {}

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('../worker/museWorker.ts', import.meta.url), { type: 'module', name: 'origin-of-symmetry' });
    w.onmessage = (e: MessageEvent<FromWorker>) => this.handle(e.data);
    w.onerror = (e) => {
      e.preventDefault();
      this.active = false;
      this.events.crash(e.message || 'The execution worker failed.');
      this.reset();
    };
    this.worker = w;
    return w;
  }

  private handle(msg: FromWorker): void {
    switch (msg.type) {
      case 'output':
        this.events.output(msg.text);
        break;
      case 'trace':
        this.events.trace(msg.text);
        break;
      case 'input-request':
        this.events.inputRequest(msg.prompt);
        break;
      case 'paused':
        this.events.paused(msg.info);
        break;
      case 'done':
        this.active = false;
        this.events.done(msg.result);
        break;
      case 'crash':
        this.active = false;
        this.events.crash(msg.message);
        this.reset();
        break;
    }
  }

  get running(): boolean {
    return this.active;
  }

  start(source: string, options: { limits?: Partial<Limits>; breakpoints?: number[] } = {}): void {
    if (this.active) this.stop();
    const w = this.ensureWorker();
    this.active = true;
    const msg: ToWorker = {
      type: 'run',
      source,
      ...(options.limits ? { limits: options.limits } : {}),
      ...(options.breakpoints ? { debug: { breakpoints: options.breakpoints } } : {}),
    };
    w.postMessage(msg);
  }

  sendInput(value: string | null): void {
    this.worker?.postMessage({ type: 'input', value } satisfies ToWorker);
  }

  debug(command: DebugCommand): void {
    this.worker?.postMessage({ type: 'debug', command } satisfies ToWorker);
  }

  stop(): void {
    if (!this.worker) return;
    const wasActive = this.active;
    this.reset();
    if (wasActive) this.events.stopped();
  }

  private reset(): void {
    this.worker?.terminate();
    this.worker = null;
    this.active = false;
  }

  dispose(): void {
    this.reset();
  }
}
