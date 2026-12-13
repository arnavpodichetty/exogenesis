#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { main, type CliIO } from './cli.js';

/** Lines from standard input, pulled on demand. */
function stdinLines(): () => Promise<string | null> {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });
  const queue: string[] = [];
  const waiters: Array<(v: string | null) => void> = [];
  let closed = false;
  rl.on('line', (line) => {
    const w = waiters.shift();
    if (w) w(line);
    else queue.push(line);
  });
  rl.on('close', () => {
    closed = true;
    for (const w of waiters.splice(0)) w(null);
  });
  // Do not keep the process alive just because stdin is open.
  rl.pause();
  return () => {
    if (queue.length) return Promise.resolve(queue.shift()!);
    if (closed) return Promise.resolve(null);
    rl.resume();
    return new Promise((resolve) =>
      waiters.push((v) => {
        if (!closed && waiters.length === 0) rl.pause();
        resolve(v);
      }),
    );
  };
}

const io: CliIO = {
  stdout: (t) => process.stdout.write(t),
  stderr: (t) => process.stderr.write(t),
  readFile: (p) => readFile(p),
  nextLine: stdinLines(),
  isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
  color: Boolean(process.stderr.isTTY) && !process.env.NO_COLOR,
};

main(process.argv.slice(2), io).then(
  (code) => {
    process.exitCode = code;
    process.stdin.destroy();
  },
  (err: unknown) => {
    process.stderr.write(`exo: internal error: ${err instanceof Error ? err.stack : String(err)}\n`);
    process.exitCode = 70;
    process.stdin.destroy();
  },
);
