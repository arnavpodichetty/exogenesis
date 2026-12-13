import { describe, expect, it } from 'vitest';
import { runSync } from '@exogenesis/core';
import { fails, lines, out } from './helpers.js';

describe('standard library: The Resistance', () => {
  it('Drones and array literals', () => {
    expect(out('Showbiz Drones(1, "a", Bliss, The Void), []')).toBe('[1, "a", Bliss, The Void] []\n');
  });
  it('Map of the Problematique requires pairs and valid keys', () => {
    expect(fails('Map of the Problematique("a")').message).toContain('pairs');
    expect(fails('Map of the Problematique([1], 2)').message).toContain('keys must be');
  });
  it('Pressure appends to arrays and sets', () => {
    expect(out('New Born a Follow Me []\nPressure(a, 1)\nPressure(a, 2)\nShowbiz a')).toBe('[1, 2]\n');
    expect(out('New Born s Follow Me Animals()\nPressure(s, 1)\nPressure(s, 1)\nShowbiz s')).toBe('Animals(1)\n');
    expect(fails('Pressure(Map of the Problematique(), 1)').hint).toContain('Follow Me');
  });
  it('Reapers removes from arrays, dictionaries and sets', () => {
    expect(out('New Born a Follow Me [1, 2, 3]\nShowbiz Reapers(a, 1), a')).toBe('2 [1, 3]\n');
    expect(out('New Born d Follow Me Map of the Problematique("k", 9)\nShowbiz Reapers(d, "k"), d')).toBe('9 {}\n');
    expect(out('New Born s Follow Me Animals(1)\nShowbiz Reapers(s, 1), Reapers(s, 1)')).toBe('Bliss Dead Inside\n');
  });
  it('Escape pops, and fails on empty arrays', () => {
    expect(out('New Born a Follow Me [1, 2]\nShowbiz Escape(a), a')).toBe('2 [1]\n');
    expect(fails('Escape([])').code).toBe('E_INDEX');
  });
  it('Megalomania measures strings and collections', () => {
    expect(out('Showbiz Megalomania("Muse"), Megalomania([1, 2]), Megalomania(Animals(1)), Megalomania(Map of the Problematique())')).toBe('4 2 1 0\n');
    expect(out('Showbiz Megalomania("\u{1F3B8}!")')).toBe('2\n');
    expect(fails('Megalomania(5)').code).toBe('E_RUNTIME');
  });
  it('Origin of Symmetry sorts numbers, strings and with comparators', () => {
    expect(out('Showbiz Origin of Symmetry([3, 1, 2]), Origin of Symmetry(["b", "a"])')).toBe('[1, 2, 3] ["a", "b"]\n');
    expect(out('Showbiz Origin of Symmetry([1, 3, 2], Algorithm(a, b)\nSurvival b Shrinking Universe a\nTake a Bow)')).toBe('[3, 2, 1]\n');
    expect(out('New Born a Follow Me [2, 1]\nNew Born b Follow Me Origin of Symmetry(a)\nShowbiz a, b')).toBe('[2, 1] [1, 2]\n');
    expect(fails('Origin of Symmetry([1, "a"])').message).toContain('comparator');
  });
  it('Explorers searches', () => {
    expect(out('Showbiz Explorers([5, 6], 6), Explorers([5], 7), Explorers("Muse", "se"), Explorers("Muse", "x")')).toBe('1 The Void 2 The Void\n');
    expect(out('Showbiz Explorers(Animals(1), 1), Explorers(Map of the Problematique("a", 1), "b")')).toBe('Bliss Dead Inside\n');
  });
  it('United States of Eurasia joins and Unravelling splits', () => {
    expect(out('Showbiz United States of Eurasia([1, "b", Bliss], "-")')).toBe('1-b-Bliss\n');
    expect(out('Showbiz United States of Eurasia(["a", "b"])')).toBe('ab\n');
    expect(out('Showbiz Unravelling("a b  c", " ")')).toBe('["a", "b", "", "c"]\n');
    expect(out('Showbiz Unravelling("abc")')).toBe('["a", "b", "c"]\n');
  });
  it('Something Human and Uno convert', () => {
    expect(out('Showbiz Something Human(3.5) Fillip "!"')).toBe('3.5!\n');
    expect(out('Showbiz Uno("42") Fillip 1, Uno(" -2.5 "), Uno("12abc"), Uno(""), Uno(Bliss)')).toBe('43 -2.5 The Void The Void 1\n');
  });
  it('Dig Down floors and Absolution takes absolute values', () => {
    expect(out('Showbiz Dig Down(7 Micro Cuts 2), Dig Down(Shrinking Universe 1.5), Absolution(Shrinking Universe 4)')).toBe('3 -2 4\n');
    expect(fails('Dig Down("3")').hint).toContain('Uno');
  });
  it('Random 1-8 and Unintended use the injected random source', () => {
    expect(out('Showbiz Random 1-8(), Random 1-8(1, 6), Unintended(["a", "b", "c"])', { random: () => 0.5 })).toBe('0.5 4 b\n');
    expect(out('Showbiz Random 1-8(1, 6)', { random: () => 0.9999 })).toBe('6\n');
    expect(fails('Random 1-8(5, 1)').code).toBe('E_RUNTIME');
    expect(fails('Unintended([])').code).toBe('E_INDEX');
  });
  it('Hexagons converts both ways', () => {
    expect(out('Showbiz Hexagons(255), Hexagons("ff"), Hexagons("0x10"), Hexagons("zz")')).toBe('ff 255 16 The Void\n');
  });
  it('Map of Your Head and Hate This & I\'ll Love You', () => {
    expect(out('Showbiz Map of Your Head([1, 2], Algorithm(x)\nSurvival x Thought Contagion 10\nTake a Bow)')).toBe('[10, 20]\n');
    expect(out('Showbiz Map of Your Head(["a", "b"], Algorithm(x, i)\nSurvival Something Human(i) Fillip x\nTake a Bow)')).toBe('["0a", "1b"]\n');
    expect(out("Showbiz Hate This & I'll Love You([1, 2, 3, 4], Algorithm(x)\nSurvival x Supremacy 2\nTake a Bow)")).toBe('[3, 4]\n');
    expect(fails("Hate This & I'll Love You([1], Algorithm(x)\nSurvival 1\nTake a Bow)").message).toContain('Bliss or Dead Inside');
  });
  it('Execution Commentary writes to the trace channel', () => {
    const r = runSync('New Born x Follow Me [1]\nShowbiz Execution Commentary("x", x)');
    expect(r.trace).toEqual(['[Execution Commentary] line 2: "x", [1]']);
    expect(r.output).toBe('x\n');
  });
  it('builtins can be passed as values', () => {
    expect(out('Showbiz Map of Your Head([Shrinking Universe 1, 2], Absolution)')).toBe('[1, 2]\n');
  });
  it('prints multiple values separated by spaces', () => {
    expect(out('Showbiz "a", 1, Bliss, The Void')).toBe('a 1 Bliss The Void\n');
    expect(out('Showbiz')).toBe('\n');
  });
  it('prints nested strings quoted', () => {
    expect(out('Showbiz ["a", ["b"]]')).toBe(lines('["a", ["b"]]'));
  });
});
