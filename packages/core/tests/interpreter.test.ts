import { describe, expect, it } from 'vitest';
import { runSync } from '@exogenesis/core';
import { fails, lines, out } from './helpers.js';

describe('arithmetic', () => {
  it('computes the basic operators', () => {
    expect(out('Showbiz 7 Fillip 3, 7 Shrinking Universe 3, 7 Thought Contagion 3, 7 Micro Cuts 2, 7 Space Debris 3, 2 Hyper Music 8')).toBe(
      '10 4 21 3.5 1 256\n',
    );
  });
  it('uses floored modulo', () => {
    expect(out('Showbiz Shrinking Universe 1 Space Debris 3')).toBe('2\n');
    expect(out('Showbiz 7 Space Debris Shrinking Universe 3')).toBe('-2\n');
  });
  it('hides binary floating-point noise when printing', () => {
    expect(out('Showbiz 0.1 Fillip 0.2')).toBe('0.3\n');
  });
  it('raises The Void on division and modulo by zero', () => {
    expect(fails('Showbiz 1 Micro Cuts 0')).toMatchObject({ code: 'E_DIV_ZERO', title: 'The Void' });
    expect(fails('Showbiz 1 Space Debris 0').code).toBe('E_DIV_ZERO');
  });
  it('rejects mixing strings and numbers', () => {
    const e = fails('Showbiz "a" Fillip 1');
    expect(e.code).toBe('E_RUNTIME');
    expect(e.hint).toContain('Something Human');
  });
  it('concatenates strings and arrays', () => {
    expect(out('Showbiz "Mu" Fillip "se"')).toBe('Muse\n');
    expect(out('Showbiz [1] Fillip [2, 3]')).toBe('[1, 2, 3]\n');
  });
  it('rejects overflow and complex results', () => {
    expect(fails('Showbiz 10 Hyper Music 400').message).toContain('too large');
    expect(fails('Showbiz (Shrinking Universe 8) Hyper Music 0.5').message).toContain('no real result');
  });
});

describe('comparison and equality', () => {
  it('compares numbers and strings', () => {
    expect(out('Showbiz 3 Supremacy 2, 3 Minimum 2, "a" Minimum "b"')).toBe('Bliss Dead Inside Bliss\n');
  });
  it('never coerces types for equality', () => {
    expect(out('Showbiz 1 Compliance "1", 0 Compliance Dead Inside, The Void Compliance 0')).toBe('Dead Inside Dead Inside Dead Inside\n');
  });
  it('compares collections structurally', () => {
    expect(out('Showbiz [1, [2]] Compliance [1, [2]], Animals(1, 2) Compliance Animals(2, 1)')).toBe('Bliss Bliss\n');
    expect(out('Showbiz Map of the Problematique("a", 1) Compliance Map of the Problematique("a", 1)')).toBe('Bliss\n');
    expect(out('Showbiz [1] Revolt [2]')).toBe('Bliss\n');
  });
  it('rejects comparing different types', () => {
    expect(fails('Showbiz 1 Minimum "2"').code).toBe('E_RUNTIME');
  });
  it('supports >= and <= via The Dark Side', () => {
    expect(out('Showbiz The Dark Side 3 Minimum 3, The Dark Side 4 Supremacy 3')).toBe('Bliss Dead Inside\n');
  });
});

describe('booleans', () => {
  it('short-circuits Be With You', () => {
    expect(out('Showbiz Dead Inside Be With You (1 Micro Cuts 0 Compliance 1)')).toBe('Dead Inside\n');
  });
  it('short-circuits Kill or Be Killed', () => {
    expect(out('Showbiz Bliss Kill or Be Killed undefinedThing')).toBe('Bliss\n');
  });
  it('requires booleans in conditions (no truthiness)', () => {
    const e = fails('Resistance 1\nShowbiz "x"\nTake a Bow');
    expect(e.message).toContain('Bliss or Dead Inside');
    expect(fails('Showbiz The Dark Side 0').code).toBe('E_RUNTIME');
    expect(fails('Showbiz 1 Be With You Bliss').code).toBe('E_RUNTIME');
  });
});

describe('variables and scope', () => {
  it('reports undefined variables as Citizen Erased', () => {
    const e = fails('Showbiz counter');
    expect(e).toMatchObject({ code: 'E_UNDEFINED', title: 'Citizen Erased', message: "Variable 'counter' has not been declared." });
    expect(e.hint).toContain('New Born');
  });
  it('suggests similar names', () => {
    expect(fails('New Born counter Follow Me 1\nShowbiz countr').hint).toContain("'counter'");
  });
  it('suggests Muse titles for conventional keywords', () => {
    expect(fails('print(1)').hint).toContain('Showbiz');
  });
  it('block scoping and shadowing', () => {
    const src = `New Born x Follow Me "outer"
Resistance Bliss
    New Born x Follow Me "inner"
    Showbiz x
Take a Bow
Showbiz x`;
    expect(out(src)).toBe(lines('inner', 'outer'));
  });
  it('assignment updates the nearest enclosing binding', () => {
    expect(out('New Born x Follow Me 1\nResistance Bliss\n  x Follow Me 2\nTake a Bow\nShowbiz x')).toBe('2\n');
  });
  it('block variables do not leak', () => {
    expect(fails('Resistance Bliss\n  New Born y Follow Me 1\nTake a Bow\nShowbiz y').code).toBe('E_UNDEFINED');
  });
  it('rejects redeclaration in the same scope', () => {
    expect(fails('New Born x Follow Me 1\nNew Born x Follow Me 2').message).toContain('already declared');
  });
  it('defaults declarations without a value to The Void', () => {
    expect(out('New Born x\nShowbiz x')).toBe('The Void\n');
  });
  it("raises Won't Stand Down on constant reassignment", () => {
    expect(fails('Big Freeze pi Follow Me 3\npi Follow Me 4')).toMatchObject({ code: 'E_CONST_REASSIGN', title: "Won't Stand Down" });
    expect(fails('Big Freeze n Follow Me 3\nUprising n').code).toBe('E_CONST_REASSIGN');
    expect(fails('Big Freeze n Follow Me 3\nCitizen Erased n').code).toBe('E_CONST_REASSIGN');
  });
  it('allows mutating the contents of a frozen collection', () => {
    expect(out('Big Freeze xs Follow Me []\nPressure(xs, 1)\nShowbiz xs')).toBe('[1]\n');
  });
  it('declares globals from inside functions', () => {
    const src = `Algorithm setup()
    The Globalist level Follow Me 3
Take a Bow
setup()
Showbiz level
setup()
Showbiz level`;
    expect(out(src)).toBe(lines(3, 3));
  });
  it('deletes variables with Citizen Erased', () => {
    expect(fails('New Born x Follow Me 1\nCitizen Erased x\nShowbiz x').code).toBe('E_UNDEFINED');
  });
  it('increments and decrements', () => {
    expect(out('New Born n Follow Me 5\nUprising n\nUprising n\nFalling Down n\nShowbiz n')).toBe('6\n');
    expect(out('New Born a Follow Me [1, 2]\nUprising a[1]\nShowbiz a')).toBe('[1, 3]\n');
    expect(fails('New Born s Follow Me "x"\nUprising s').code).toBe('E_RUNTIME');
  });
});

describe('control flow', () => {
  it('runs nested loops with break and continue', () => {
    const src = `Time Is Running Out i Follow Me 1, 3
    Time Is Running Out j Follow Me 1, 3
        Resistance j Compliance 2
            Get Up and Fight
        Take a Bow
        Resistance i Compliance 3
            Break It to Me
        Take a Bow
        Showbiz i, j
    Take a Bow
Take a Bow`;
    expect(out(src)).toBe(lines('1 1', '1 3', '2 1', '2 3'));
  });
  it('counts with steps, including down', () => {
    expect(out('Time Is Running Out i Follow Me 10, 1, Shrinking Universe 3\nShowbiz i\nTake a Bow')).toBe(lines(10, 7, 4, 1));
    expect(out('Time Is Running Out i Follow Me 0, 1, 0.5\nShowbiz i\nTake a Bow')).toBe(lines(0, 0.5, 1));
  });
  it('runs zero times when start is past the end', () => {
    expect(out('Time Is Running Out i Follow Me 5, 1\nShowbiz i\nTake a Bow')).toBe('');
  });
  it('rejects a zero step', () => {
    expect(fails('Time Is Running Out i Follow Me 1, 5, 0\nTake a Bow').message).toContain('cannot be 0');
  });
  it('iterates arrays, strings, sets and dictionary keys', () => {
    expect(out('Time Is Running Out c Follow Me "abc"\nShowbiz c\nTake a Bow')).toBe(lines('a', 'b', 'c'));
    expect(out('Time Is Running Out k Follow Me Map of the Problematique("x", 1, "y", 2)\nShowbiz k\nTake a Bow')).toBe(lines('x', 'y'));
    expect(out('Time Is Running Out k Follow Me Animals(3, 3, 4)\nShowbiz k\nTake a Bow')).toBe(lines(3, 4));
  });
  it('iterates a snapshot when the array changes during the loop', () => {
    expect(out('New Born xs Follow Me [1, 2]\nTime Is Running Out x Follow Me xs\nPressure(xs, x)\nTake a Bow\nShowbiz xs')).toBe('[1, 2, 1, 2]\n');
  });
  it('rejects looping over a number with a hint', () => {
    expect(fails('Time Is Running Out i Follow Me 5\nTake a Bow').hint).toContain('1, 5');
  });
  it('supports Endlessly with Break It to Me', () => {
    expect(out('New Born n Follow Me 0\nEndlessly\nUprising n\nResistance n Compliance 3\nBreak It to Me\nTake a Bow\nTake a Bow\nShowbiz n')).toBe('3\n');
  });
  it('Blackout stops the program successfully', () => {
    const r = runSync('Showbiz 1\nBlackout\nShowbiz 2');
    expect(r.status).toBe('halted');
    expect(r.output).toBe('1\n');
  });
});

describe('functions', () => {
  it('supports recursion', () => {
    expect(out('Algorithm f(n)\nResistance n Minimum 2\nSurvival n\nTake a Bow\nSurvival f(n Shrinking Universe 1) Fillip f(n Shrinking Universe 2)\nTake a Bow\nShowbiz f(20)')).toBe('6765\n');
  });
  it('hoists functions within a block (mutual recursion)', () => {
    const src = `Showbiz isEven(10)
Algorithm isEven(n)
    Resistance n Compliance 0
        Survival Bliss
    Take a Bow
    Survival isOdd(n Shrinking Universe 1)
Take a Bow
Algorithm isOdd(n)
    Resistance n Compliance 0
        Survival Dead Inside
    Take a Bow
    Survival isEven(n Shrinking Universe 1)
Take a Bow`;
    expect(out(src)).toBe('Bliss\n');
  });
  it('returns The Void without Survival', () => {
    expect(out('Algorithm f()\nNew Born x Follow Me 1\nTake a Bow\nShowbiz f()')).toBe('The Void\n');
  });
  it('checks argument counts', () => {
    expect(fails('Algorithm f(a)\nTake a Bow\nf(1, 2)').message).toContain('expects 1 argument but got 2');
    expect(fails('Megalomania()').message).toContain('Megalomania expects 1 argument');
  });
  it('functions are first-class values', () => {
    expect(out('Algorithm twice(f, x)\nSurvival f(f(x))\nTake a Bow\nAlgorithm inc(n)\nSurvival n Fillip 1\nTake a Bow\nShowbiz twice(inc, 5)')).toBe('7\n');
    expect(out('Showbiz Megalomania')).toBe('<Megalomania>\n');
  });
  it('closures capture variables by reference', () => {
    const src = `New Born x Follow Me 1
Algorithm get()
    Survival x
Take a Bow
x Follow Me 2
Showbiz get()`;
    expect(out(src)).toBe('2\n');
  });
  it('anonymous functions', () => {
    expect(out('New Born sq Follow Me Algorithm(n)\n  Survival n Thought Contagion n\nTake a Bow\nShowbiz sq(9)')).toBe('81\n');
  });
  it('rejects calling non-functions', () => {
    expect(fails('New Born x Follow Me 3\nx()').message).toContain('cannot be called');
  });
  it('Space Dementia on runaway recursion', () => {
    const e = fails('Algorithm f(n)\nSurvival f(n Fillip 1)\nTake a Bow\nf(0)');
    expect(e).toMatchObject({ code: 'E_RECURSION', title: 'Space Dementia' });
    expect(e.stack.length).toBeGreaterThan(10);
  });
  it('supports deep recursion up to the configured limit', () => {
    const src = 'Algorithm depth(n)\nResistance n Compliance 0\nSurvival 0\nTake a Bow\nSurvival 1 Fillip depth(n Shrinking Universe 1)\nTake a Bow\nShowbiz depth(390)';
    expect(out(src)).toBe('390\n');
  });
  it('includes a call stack in runtime errors', () => {
    const e = fails('Algorithm inner()\nShowbiz 1 Micro Cuts 0\nTake a Bow\nAlgorithm outer()\ninner()\nTake a Bow\nouter()');
    expect(e.stack.map((f) => f.name)).toEqual(['outer', 'inner']);
    expect(e.span?.line).toBe(2);
  });
});

describe('exceptions', () => {
  it('catches thrown values of any type', () => {
    expect(out('Save Me\nApocalypse Please [1, 2]\nMercy e\nShowbiz e\nTake a Bow')).toBe('[1, 2]\n');
  });
  it('catches built-in errors as "Title: message" strings', () => {
    expect(out('Save Me\nShowbiz nope\nMercy e\nShowbiz e\nTake a Bow')).toBe("Citizen Erased: Variable 'nope' has not been declared.\n");
  });
  it('runs Aftermath on success and failure', () => {
    expect(out('Save Me\nShowbiz 1\nAftermath\nShowbiz 2\nTake a Bow')).toBe(lines(1, 2));
    const r = runSync('Save Me\nApocalypse Please "x"\nAftermath\nShowbiz "cleanup"\nTake a Bow');
    expect(r.output).toBe('cleanup\n');
    expect(r.error?.code).toBe('E_UNHANDLED');
  });
  it('runs Aftermath when Survival returns early', () => {
    expect(out('Algorithm f()\nSave Me\nSurvival 1\nAftermath\nShowbiz "finally"\nTake a Bow\nTake a Bow\nShowbiz f()')).toBe(lines('finally', 1));
  });
  it('propagates errors thrown inside Mercy', () => {
    expect(fails('Save Me\nApocalypse Please 1\nMercy e\nApocalypse Please "again"\nTake a Bow').message).toContain('again');
  });
  it('reports uncaught exceptions as We Are Fucking Fucked', () => {
    expect(fails('Apocalypse Please "boom"')).toMatchObject({ code: 'E_UNHANDLED', title: 'We Are Fucking Fucked' });
  });
  it('unwinds through functions', () => {
    expect(out('Algorithm f()\nApocalypse Please "deep"\nTake a Bow\nSave Me\nf()\nMercy e\nShowbiz e\nTake a Bow\nShowbiz "after"')).toBe(lines('deep', 'after'));
  });
  it('does not let Mercy catch resource limits', () => {
    const r = runSync('Save Me\nEndlessly\nTake a Bow\nMercy e\nShowbiz "caught"\nTake a Bow', { limits: { maxInstructions: 1000 } });
    expect(r.error?.code).toBe('E_INSTRUCTION_LIMIT');
    expect(r.output).toBe('');
  });
  it('Panic Station asserts', () => {
    expect(fails('Panic Station(1 Compliance 2, "nope")')).toMatchObject({ code: 'E_ASSERTION', title: 'Panic Station' });
    expect(out('Panic Station(Bliss)\nShowbiz "ok"')).toBe('ok\n');
  });
});

describe('collections', () => {
  it('indexes arrays and strings', () => {
    expect(out('New Born a Follow Me [10, 20]\nShowbiz a[1], "Muse"[0]')).toBe('20 M\n');
  });
  it('raises Space Debris out of bounds', () => {
    expect(fails('Showbiz [1][1]')).toMatchObject({ code: 'E_INDEX', title: 'Space Debris' });
    expect(fails('Showbiz [1][Shrinking Universe 1]').code).toBe('E_INDEX');
    expect(fails('New Born a Follow Me []\na[0] Follow Me 1').hint).toContain('Pressure');
    expect(fails('Showbiz "ab"[5]').code).toBe('E_INDEX');
  });
  it('requires whole-number indexes', () => {
    expect(fails('Showbiz [1, 2][0.5]').message).toContain('whole numbers');
  });
  it('dictionaries keep insertion order and distinguish key types', () => {
    expect(out('New Born d Follow Me Map of the Problematique(1, "one", "1", "string one")\nShowbiz d[1], d["1"]\nShowbiz d')).toBe(
      lines('one string one', '{1: "one", "1": "string one"}'),
    );
  });
  it('missing dictionary keys raise Space Debris', () => {
    expect(fails('Showbiz Map of the Problematique()["x"]').code).toBe('E_INDEX');
  });
  it('treats prototype-like keys as plain data', () => {
    expect(out('New Born d Follow Me Map of the Problematique()\nd["__proto__"] Follow Me 1\nd["constructor"] Follow Me 2\nShowbiz d, Megalomania(d)')).toBe(
      '{"__proto__": 1, "constructor": 2} 2\n',
    );
    expect(fails('Showbiz Map of the Problematique()["toString"]').code).toBe('E_INDEX');
  });
  it('sets hold unique primitives', () => {
    expect(out('New Born s Follow Me Animals(1, "1", 1, Bliss)\nShowbiz Megalomania(s), s')).toBe('3 Animals(1, "1", Bliss)\n');
    expect(fails('Animals([1])').message).toContain('Sets can hold');
  });
  it('collections are shared by reference', () => {
    expect(out('New Born a Follow Me [1]\nNew Born b Follow Me a\nPressure(b, 2)\nShowbiz a')).toBe('[1, 2]\n');
  });
  it('prints self-referencing arrays safely', () => {
    expect(out('New Born a Follow Me []\nPressure(a, a)\nShowbiz a')).toBe('[[…]]\n');
  });
  it('strings cannot be modified in place', () => {
    expect(fails('New Born s Follow Me "abc"\ns[0] Follow Me "x"').message).toContain('Strings cannot be changed');
  });
});

describe('Plug In Baby imports', () => {
  it('accepts approved modules', () => {
    expect(out('Plug In Baby "The Resistance"\nShowbiz 1')).toBe('1\n');
  });
  it('rejects anything else as Isolated System', () => {
    expect(fails('Plug In Baby "fs"')).toMatchObject({ code: 'E_IMPORT', title: 'Isolated System' });
    expect(fails('Plug In Baby "../../etc/passwd"').code).toBe('E_IMPORT');
  });
});

describe('input', () => {
  it('reads lines with Screenager and returns The Void at end of input', () => {
    expect(out('Showbiz Screenager()\nShowbiz Screenager()', { input: ['hello'] })).toBe(lines('hello', 'The Void'));
  });
  it('writes the prompt', () => {
    expect(out('New Born n Follow Me Screenager("Name? ")\nShowbiz "Hi", n', { input: ['Matt'] })).toBe('Name? Hi Matt\n');
  });
});
