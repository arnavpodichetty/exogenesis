import { describe, expect, it } from 'vitest';
import { MuseError, parse, type AST } from '@exogenesis/core';
import { out } from './helpers.js';

/** Render an expression AST as a fully parenthesised string. */
function sexpr(e: AST.Expr): string {
  switch (e.type) {
    case 'Number':
      return String(e.value);
    case 'Identifier':
      return e.name;
    case 'Boolean':
      return String(e.value);
    case 'Binary':
    case 'Logical':
      return `(${sexpr(e.left)} ${e.op} ${sexpr(e.right)})`;
    case 'Unary':
      return `(${e.op} ${sexpr(e.operand)})`;
    case 'Call':
      return `${sexpr(e.callee)}(${e.args.map(sexpr).join(',')})`;
    case 'Index':
      return `${sexpr(e.object)}[${sexpr(e.index)}]`;
    default:
      return e.type;
  }
}

const expr = (src: string): string => {
  const p = parse(`Showbiz ${src}`);
  return sexpr((p.body[0] as AST.PrintStmt).args[0]!);
};

describe('parser: operator precedence', () => {
  it('multiplication binds tighter than addition', () => {
    expect(expr('1 Fillip 2 Thought Contagion 3')).toBe('(1 add (2 mul 3))');
  });
  it('addition and subtraction are left-associative', () => {
    expect(expr('10 Shrinking Universe 3 Shrinking Universe 2')).toBe('((10 sub 3) sub 2)');
    expect(out('Showbiz 10 Shrinking Universe 3 Shrinking Universe 2')).toBe('5\n');
  });
  it('division and modulo are left-associative', () => {
    expect(expr('100 Micro Cuts 10 Micro Cuts 5')).toBe('((100 div 10) div 5)');
  });
  it('exponentiation is right-associative', () => {
    expect(expr('2 Hyper Music 3 Hyper Music 2')).toBe('(2 pow (3 pow 2))');
    expect(out('Showbiz 2 Hyper Music 3 Hyper Music 2')).toBe('512\n');
  });
  it('exponentiation binds tighter than unary negation', () => {
    expect(expr('Shrinking Universe 2 Hyper Music 2')).toBe('(neg (2 pow 2))');
    expect(out('Showbiz Shrinking Universe 2 Hyper Music 2')).toBe('-4\n');
  });
  it('allows a negated exponent', () => {
    expect(expr('2 Hyper Music Shrinking Universe 1')).toBe('(2 pow (neg 1))');
    expect(out('Showbiz 2 Hyper Music Shrinking Universe 1')).toBe('0.5\n');
  });
  it('negation binds tighter than multiplication', () => {
    expect(expr('Shrinking Universe 2 Thought Contagion 3')).toBe('((neg 2) mul 3)');
  });
  it('comparison binds tighter than equality', () => {
    expect(expr('a Minimum b Compliance c Supremacy d')).toBe('((a lt b) eq (c gt d))');
  });
  it('arithmetic binds tighter than comparison', () => {
    expect(expr('i Space Debris 15 Compliance 0')).toBe('((i mod 15) eq 0)');
  });
  it('NOT binds looser than equality', () => {
    expect(expr('The Dark Side a Compliance b')).toBe('(not (a eq b))');
  });
  it('AND binds tighter than OR', () => {
    expect(expr('a Kill or Be Killed b Be With You c')).toBe('(a or (b and c))');
  });
  it('NOT binds tighter than AND', () => {
    expect(expr('The Dark Side a Be With You b')).toBe('((not a) and b)');
    expect(expr('a Be With You The Dark Side b')).toBe('(a and (not b))');
  });
  it('parentheses override precedence', () => {
    expect(expr('(1 Fillip 2) Thought Contagion 3')).toBe('((1 add 2) mul 3)');
  });
  it('calls and indexing are postfix and chain left to right', () => {
    expect(expr('f(1)[2](3)')).toBe('f(1)[2](3)');
    expect(expr('Shrinking Universe a[0] Hyper Music 2')).toBe('(neg (a[0] pow 2))');
  });
  it('allows expressions to span lines inside parentheses', () => {
    expect(expr('(1 Fillip\n 2)')).toBe('(1 add 2)');
    expect(out('Showbiz Drones(1,\n  2,\n  3)')).toBe('[1, 2, 3]\n');
  });
});

describe('parser: statements', () => {
  it('parses an if / else-if / else chain', () => {
    const p = parse('Resistance a\n Showbiz 1\nUnnatural Selection b\n Showbiz 2\nDefector\n Showbiz 3\nTake a Bow');
    const s = p.body[0] as AST.IfStmt;
    expect(s.branches).toHaveLength(2);
    expect(s.otherwise).toHaveLength(1);
  });

  it('distinguishes counting and for-each loops', () => {
    expect(parse('Time Is Running Out i Follow Me 1, 3\nTake a Bow').body[0]!.type).toBe('ForRange');
    expect(parse('Time Is Running Out x Follow Me xs\nTake a Bow').body[0]!.type).toBe('ForEach');
  });

  it('indentation does not matter', () => {
    expect(out('Resistance Bliss\nShowbiz 1\n        Take a Bow')).toBe('1\n');
  });

  it('accepts Prelude only at the start', () => {
    expect(() => parse('Prelude\nShowbiz 1')).not.toThrow();
    expect(() => parse('Showbiz 1\nPrelude')).toThrowError(/first line/);
  });
});

describe('parser: syntax errors', () => {
  const syntax = (src: string) => {
    try {
      parse(src);
    } catch (e) {
      expect(e).toBeInstanceOf(MuseError);
      return e as MuseError;
    }
    throw new Error('expected a syntax error');
  };

  it('reports a missing Take a Bow as Eternally Missed', () => {
    const e = syntax('Hysteria Bliss\n  Showbiz 1\n');
    expect(e.code).toBe('E_EOF');
    expect(e.title).toBe('Eternally Missed');
    expect(e.message).toContain('line 1');
  });
  it('reports a stray Take a Bow', () => {
    expect(syntax('Showbiz 1\nTake a Bow').message).toContain('does not close');
  });
  it('rejects Break It to Me outside a loop', () => {
    expect(syntax('Break It to Me').message).toContain('inside a loop');
  });
  it('rejects break inside a function nested in a loop', () => {
    expect(syntax('Endlessly\nAlgorithm f()\nBreak It to Me\nTake a Bow\nTake a Bow').message).toContain('inside a loop');
  });
  it('rejects Survival outside a function', () => {
    expect(syntax('Survival 1').message).toContain('inside an Algorithm');
  });
  it('rejects keywords as variable names', () => {
    expect(syntax('New Born Bliss Follow Me 1').message).toContain('reserved Muse title');
  });
  it('rejects a constant without a value', () => {
    expect(syntax('Big Freeze x').message).toContain('needs a value');
  });
  it('rejects unused expressions outside the REPL', () => {
    expect(syntax('1 Fillip 2').message).toContain('never used');
    expect(() => parse('1 Fillip 2', { repl: true })).not.toThrow();
  });
  it('rejects assignment to a non-target', () => {
    expect(syntax('1 Follow Me 2').message).toContain('Only variables');
  });
  it('reports operators missing their operand', () => {
    expect(syntax('Showbiz 1 Fillip').message).toContain('Expected a value');
  });
  it('rejects Undisclosed Desires as reserved', () => {
    expect(syntax('Undisclosed Desires').code).toBe('E_PERMISSION');
  });
  it('gives accurate locations', () => {
    const e = syntax('Showbiz 1\nShowbiz 2 3');
    expect(e.span).toMatchObject({ line: 2, column: 11 });
  });
  it('requires Mercy or Aftermath after Save Me', () => {
    expect(syntax('Save Me\nShowbiz 1\nTake a Bow').message).toContain('Mercy');
  });
});
