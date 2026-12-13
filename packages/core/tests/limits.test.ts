import { describe, expect, it } from 'vitest';
import { check, formatError, run, runSync, Session } from '@exogenesis/core';

describe('resource limits', () => {
  it('Stockholm Syndrome when the instruction budget runs out', () => {
    const r = runSync('Endlessly\nTake a Bow', { limits: { maxInstructions: 10_000 } });
    expect(r.error).toMatchObject({ code: 'E_INSTRUCTION_LIMIT', title: 'Stockholm Syndrome' });
    expect(r.error!.hint).toContain('does not prove an infinite loop');
  });
  it('Time Is Running Out on timeouts', () => {
    const r = runSync('Endlessly\nTake a Bow', { limits: { maxTimeMs: 50 } });
    expect(r.error).toMatchObject({ code: 'E_TIMEOUT', title: 'Time Is Running Out' });
  });
  it('Supermassive Black Hole on output overflow', () => {
    const r = runSync('Endlessly\nShowbiz "xxxxxxxxxx"\nTake a Bow', { limits: { maxOutputChars: 1000 } });
    expect(r.error).toMatchObject({ code: 'E_MEMORY', title: 'Supermassive Black Hole' });
    expect(r.output.length).toBeLessThanOrEqual(1000);
  });
  it('limits collection sizes', () => {
    const r = runSync('New Born a Follow Me []\nEndlessly\nPressure(a, 1)\nTake a Bow', { limits: { maxCollectionSize: 500 } });
    expect(r.error?.code).toBe('E_MEMORY');
    const d = runSync('New Born d Follow Me Map of the Problematique()\nNew Born i Follow Me 0\nEndlessly\nd[i] Follow Me 1\nUprising i\nTake a Bow', { limits: { maxCollectionSize: 100 } });
    expect(d.error?.code).toBe('E_MEMORY');
  });
  it('limits string sizes', () => {
    const r = runSync('New Born s Follow Me "ab"\nEndlessly\ns Follow Me s Fillip s\nTake a Bow', { limits: { maxStringLength: 10_000 } });
    expect(r.error?.code).toBe('E_MEMORY');
  });
  it('limits recursion depth', () => {
    const r = runSync('Algorithm f()\nSurvival f()\nTake a Bow\nf()', { limits: { maxCallDepth: 50 } });
    expect(r.error?.code).toBe('E_RECURSION');
    expect(r.error?.message).toContain('50');
  });
  it('reports statistics for the profiler', () => {
    const r = runSync('Algorithm f(n)\nSurvival n\nTake a Bow\nTime Is Running Out i Follow Me 1, 5\nf(i)\nTake a Bow');
    expect(r.stats.calls.f).toBe(5);
    expect(r.stats.instructions).toBeGreaterThan(10);
    expect(r.stats.maxDepth).toBe(1);
  });
});

describe('async host driver', () => {
  it('awaits input from the host', async () => {
    let output = '';
    const answers = ['Dom'];
    const r = await run('Showbiz "Hello", Screenager("Who? ")', {
      write: (t) => (output += t),
      readLine: async () => answers.shift() ?? null,
    });
    expect(r.status).toBe('success');
    expect(output).toBe('Who? Hello Dom\n');
  });

  it('does not count time spent waiting for input', async () => {
    let now = 0;
    const r = await run('New Born a Follow Me Screenager()\nShowbiz a', {
      write: () => {},
      now: () => now,
      readLine: async () => {
        now += 100_000;
        return 'x';
      },
    }, { limits: { maxTimeMs: 10 } });
    expect(r.status).toBe('success');
  });

  it('The Handler pauses at breakpoints and steps', async () => {
    const lines: number[] = [];
    const src = 'New Born x Follow Me 1\nx Follow Me 2\nx Follow Me 3\nShowbiz x';
    const r = await run(src, {
      write: () => {},
      onPause: (info) => {
        lines.push(info.line);
        return { action: lines.length === 1 ? 'stepOver' : 'continue' };
      },
    }, { debug: { breakpoints: [2] } });
    expect(r.status).toBe('success');
    expect(lines).toEqual([2, 3]);
  });

  it('The Handler exposes scopes and the call stack', async () => {
    const src = 'Algorithm f(a)\n    New Born b Follow Me a Fillip 1\n    Survival b\nTake a Bow\nShowbiz f(41)';
    let seen: unknown;
    await run(src, {
      write: () => {},
      onPause: (info) => {
        seen = info;
        return { action: 'continue' };
      },
    }, { debug: { breakpoints: [3] } });
    const info = seen as { callStack: Array<{ name: string }>; scopes: Array<{ label: string; variables: Array<{ name: string; value: string }> }> };
    expect(info.callStack.map((f) => f.name)).toEqual(['f']);
    const fnScope = info.scopes.find((s) => s.label === 'Algorithm f')!;
    expect(fnScope.variables).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'a', value: '41' }), expect.objectContaining({ name: 'b', value: '42' })]));
  });

  it('step into and step out', async () => {
    const src = 'Algorithm f()\n    Showbiz 1\n    Showbiz 2\nTake a Bow\nf()\nShowbiz 3';
    const seen: number[] = [];
    const actions = ['stepInto', 'stepOut', 'continue'] as const;
    await run(src, {
      write: () => {},
      onPause: (info) => {
        seen.push(info.line);
        return { action: actions[seen.length - 1] ?? 'continue' };
      },
    }, { debug: { breakpoints: [5] } });
    expect(seen).toEqual([5, 2, 6]);
  });

  it('stopping from the debugger halts', async () => {
    const r = await run('Showbiz 1\nShowbiz 2', { write: () => {}, onPause: () => ({ action: 'stop' }) }, { debug: { breakpoints: [], stopOnEntry: true } });
    expect(r.status).toBe('halted');
  });
});

describe('REPL session (Screenager)', () => {
  it('keeps variables and functions between submissions', async () => {
    let output = '';
    const s = new Session({ write: (t) => (output += t) });
    await s.submit('New Born x Follow Me 41');
    await s.submit('Algorithm inc(n)\n  Survival n Fillip 1\nTake a Bow');
    const r = await s.submit('inc(x)');
    expect(r.value).toBe('42');
    await s.submit('Showbiz inc(1)');
    expect(output).toBe('2\n');
  });
  it('allows redeclaring at the top level and recovers from errors', async () => {
    const s = new Session({ write: () => {} });
    await s.submit('New Born x Follow Me 1');
    expect((await s.submit('New Born x Follow Me 2')).status).toBe('success');
    expect((await s.submit('Showbiz nope')).status).toBe('error');
    expect((await s.submit('x')).value).toBe('2');
  });
});

describe('check and error formatting', () => {
  it('formats errors in the themed layout', () => {
    const src = 'New Born count Follow Me 0\nShowbiz counter';
    const r = runSync(src);
    const text = formatError(r.error!, src);
    expect(text).toBe(
      [
        'Citizen Erased',
        'UndefinedVariableError',
        'Line 2, Column 9',
        "Variable 'counter' has not been declared.",
        '2 | Showbiz counter',
        '            ^^^^^^^',
        "Did you mean 'count'?",
      ].join('\n'),
    );
  });
  it('check reports syntax errors as Map of the Problematique', () => {
    const r = check('Showbiz (1');
    expect(r.ok).toBe(false);
    expect(r.diagnostics[0]).toMatchObject({ title: 'Eternally Missed' });
    const r2 = check('Showbiz 1 2');
    expect(r2.diagnostics[0]).toMatchObject({ title: 'Map of the Problematique', code: 'E_SYNTAX' });
  });
  it('warns about unreachable code with Dead Star', () => {
    const r = check('Algorithm f()\n  Survival 1\n  Showbiz "never"\nTake a Bow');
    expect(r.ok).toBe(true);
    expect(r.diagnostics[0]).toMatchObject({ severity: 'warning', title: 'Dead Star', code: 'W_UNREACHABLE' });
    expect(r.diagnostics[0]!.span.line).toBe(3);
  });
  it('check flags unknown imports', () => {
    expect(check('Plug In Baby "net"').diagnostics[0]).toMatchObject({ title: 'Isolated System' });
  });
});
