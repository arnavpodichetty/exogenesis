import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runSync } from '@exogenesis/core';
import { EXIT, main, parseArgs, type CliIO } from '../src/cli.js';

const examples = path.resolve(__dirname, '../../../examples');

function fakeIO(files: Record<string, string | Uint8Array> = {}, input: string[] = []) {
  let stdout = '';
  let stderr = '';
  const lines = [...input];
  const io: CliIO = {
    stdout: (t) => void (stdout += t),
    stderr: (t) => void (stderr += t),
    readFile: async (p) => {
      if (p in files) {
        const f = files[p]!;
        return typeof f === 'string' ? new TextEncoder().encode(f) : f;
      }
      if (fs.existsSync(p)) return fs.readFileSync(p);
      throw Object.assign(new Error('nope'), { code: 'ENOENT' });
    },
    nextLine: async () => lines.shift() ?? null,
    isTTY: false,
    color: false,
  };
  return { io, out: () => stdout, err: () => stderr };
}

describe('exo CLI', () => {
  it('prints help and version', async () => {
    const a = fakeIO();
    expect(await main(['--help'], a.io)).toBe(EXIT.OK);
    expect(a.out()).toContain('exo run <file.exo>');
    const b = fakeIO();
    expect(await main(['--version'], b.io)).toBe(0);
    expect(b.out()).toMatch(/Exogenesis \d+\.\d+\.\d+/);
  });

  it('runs a program', async () => {
    const t = fakeIO({ 'hello.exo': 'Showbiz "Hello"' });
    expect(await main(['run', 'hello.exo'], t.io)).toBe(0);
    expect(t.out()).toBe('Hello\n');
  });

  it('accepts the shorthand exo file.exo', async () => {
    const t = fakeIO({ 'a.exo': 'Showbiz 1' });
    expect(await main(['a.exo'], t.io)).toBe(0);
  });

  it('reads standard input for Screenager', async () => {
    const t = fakeIO({ 'in.exo': 'Showbiz "Hi", Screenager()' }, ['Chris']);
    await main(['run', 'in.exo'], t.io);
    expect(t.out()).toBe('Hi Chris\n');
  });

  it('uses meaningful exit codes', async () => {
    expect(await main(['run', 'x.exo'], fakeIO({ 'x.exo': 'Showbiz nope' }).io)).toBe(EXIT.RUNTIME_ERROR);
    expect(await main(['run', 'x.exo'], fakeIO({ 'x.exo': 'Showbiz (' }).io)).toBe(EXIT.SYNTAX_ERROR);
    expect(await main(['run', '--max-instructions', '100', 'x.exo'], fakeIO({ 'x.exo': 'Endlessly\nTake a Bow' }).io)).toBe(EXIT.LIMIT_EXCEEDED);
    expect(await main(['run', 'missing.exo'], fakeIO().io)).toBe(EXIT.NO_INPUT);
    expect(await main(['frobnicate'], fakeIO().io)).toBe(EXIT.USAGE);
    expect(await main(['run', '--max-time', 'soon', 'x.exo'], fakeIO().io)).toBe(EXIT.USAGE);
    expect(await main(['run', 'x.exo'], fakeIO({ 'x.exo': 'Blackout' }).io)).toBe(EXIT.OK);
  });

  it('prints themed, located errors to stderr', async () => {
    const t = fakeIO({ 'x.exo': 'New Born n Follow Me 1\nShowbiz n Micro Cuts 0' });
    await main(['run', 'x.exo'], t.io);
    expect(t.err()).toContain('The Void\nx.exo:2:9\nDivisionByZeroError\nLine 2, Column 9');
    expect(t.err()).toContain('^^^^^^^^^^^^^^');
  });

  it('validates files', async () => {
    expect(await main(['run', 'notes.txt'], fakeIO({ 'notes.txt': 'x' }).io)).toBe(EXIT.USAGE);
    const bin = fakeIO({ 'b.exo': new Uint8Array([0xff, 0xfe, 0x00]) });
    expect(await main(['run', 'b.exo'], bin.io)).toBe(EXIT.NO_INPUT);
    expect(bin.err()).toContain('UTF-8');
    const big = fakeIO({ 'big.exo': 'x'.repeat(1_000_001) });
    expect(await main(['run', 'big.exo'], big.io)).toBe(EXIT.NO_INPUT);
  });

  it('check validates without running', async () => {
    const ok = fakeIO({ 'p.exo': 'Showbiz "would print"' });
    expect(await main(['check', 'p.exo'], ok.io)).toBe(0);
    expect(ok.out()).toBe('p.exo: OK\n');
    const bad = fakeIO({ 'p.exo': 'Hysteria Bliss\n' });
    expect(await main(['check', 'p.exo'], bad.io)).toBe(EXIT.SYNTAX_ERROR);
    expect(bad.err()).toContain('Eternally Missed');
    const warn = fakeIO({ 'p.exo': 'Endlessly\nBreak It to Me\nShowbiz 1\nTake a Bow' });
    expect(await main(['check', 'p.exo'], warn.io)).toBe(0);
    expect(warn.err()).toContain('Dead Star');
  });

  it('prints a profile', async () => {
    const t = fakeIO({ 'p.exo': 'Algorithm f()\nTake a Bow\nf()\nf()' });
    await main(['run', '--profile', 'p.exo'], t.io);
    expect(t.err()).toContain('Time Is Running Out (profile)');
    expect(t.err()).toMatch(/2\s+f/);
  });

  it('searches the reference', async () => {
    const t = fakeIO();
    await main(['reference', 'while'], t.io);
    expect(t.out().split('\n')[0]).toContain('Hysteria');
  });

  it('parses limit flags', () => {
    expect(parseArgs(['run', '--max-depth', '10', '--max-output', '5', 'a.exo'], false).limits).toEqual({ maxCallDepth: 10, maxOutputChars: 5 });
  });
});

describe('Screenager REPL', () => {
  it('keeps state, supports multi-line blocks and echoes values', async () => {
    const t = fakeIO({}, ['New Born x Follow Me 20', 'Algorithm double(n)', '  Survival n Thought Contagion 2', 'Take a Bow', 'double(x) Fillip 2', '.exit']);
    expect(await main(['repl'], t.io)).toBe(0);
    expect(t.out()).toContain('=> 42');
  });
  it('shows themed errors and keeps going', async () => {
    const t = fakeIO({}, ['Showbiz ghost', 'Showbiz "still alive"']);
    expect(await main(['repl'], t.io)).toBe(0);
    expect(t.err()).toContain('Citizen Erased');
    expect(t.out()).toContain('still alive');
  });
  it('supports interactive input inside the REPL', async () => {
    const t = fakeIO({}, ['Showbiz "Hi", Screenager()', 'Matt']);
    await main(['repl'], t.io);
    expect(t.out()).toContain('Hi Matt');
  });
  it('exits on end of input and on Blackout', async () => {
    expect(await main(['repl'], fakeIO({}, []).io)).toBe(0);
    const t = fakeIO({}, ['Blackout', 'Showbiz "unreachable"']);
    await main(['repl'], t.io);
    expect(t.out()).not.toContain('unreachable');
  });
  it('.reset clears the session', async () => {
    const t = fakeIO({}, ['New Born a Follow Me 1', '.reset', 'Showbiz a']);
    await main(['repl'], t.io);
    expect(t.err()).toContain('Citizen Erased');
  });
});

describe('CLI and core consistency', () => {
  for (const file of fs.readdirSync(examples).filter((f) => f.endsWith('.exo') && !fs.existsSync(path.join(examples, f.replace('.exo', '.input'))))) {
    it(`${file}: CLI output equals core output`, async () => {
      const src = fs.readFileSync(path.join(examples, file), 'utf8');
      const t = fakeIO();
      await main(['run', path.join(examples, file)], t.io);
      expect(t.out()).toBe(runSync(src).output);
    });
  }
});
