import { describe, expect, it } from 'vitest';
import { BRANDING, ERROR_THEMES, REGISTRY, VERIFICATION, searchRegistry } from '@exogenesis/core';

const norm = (t: string) => t.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ');

describe('central keyword registry', () => {
  it('has no duplicate titles, aliases or ids', () => {
    const titles = REGISTRY.flatMap((e) => [e.title, ...(e.aliases ?? [])]).map(norm);
    expect(new Set(titles).size).toBe(titles.length);
    const ids = REGISTRY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every entry the required metadata', () => {
    for (const e of REGISTRY) {
      expect(e.title, e.id).toBeTruthy();
      expect(e.equivalent, e.id).toBeTruthy();
      expect(e.description, e.id).toBeTruthy();
      expect(e.example, e.id).toBeTruthy();
      expect(e.release.name, e.id).toBeTruthy();
      expect(e.source, e.id).toMatch(/^https:\/\/musewiki\.org\/[^\s]+$/);
    }
  });

  it('defines precedence and associativity for every operator', () => {
    for (const e of REGISTRY.filter((x) => x.category === 'operator' && x.id !== 'FOLLOW_ME')) {
      expect(e.operator, e.title).toBeDefined();
      expect(e.operator!.precedence).toBeGreaterThan(0);
      expect(['left', 'right', 'none']).toContain(e.operator!.associativity);
    }
  });

  it('defines arity for every builtin', () => {
    for (const e of REGISTRY.filter((x) => x.category === 'builtin')) {
      expect(e.builtin, e.title).toBeDefined();
      expect(e.builtin!.minArgs).toBeLessThanOrEqual(e.builtin!.maxArgs);
    }
  });

  it('never lets one title be a word-prefix of another with the same meaning collision', () => {
    // A shorter title that is a strict word-prefix of a longer title would be shadowed
    // by longest-match only when the longer title is present; make sure such pairs are intentional.
    const titles = REGISTRY.map((e) => norm(e.title));
    const prefixPairs = titles.flatMap((a) => titles.filter((b) => b !== a && b.startsWith(a + ' ')).map((b) => [a, b]));
    expect(prefixPairs).toEqual([]);
  });

  it('uses only titles that do not appear in the rejected list', () => {
    const rejected = VERIFICATION.rejected.map((r) => norm(r.title));
    for (const t of [...REGISTRY.map((e) => e.title), ...ERROR_THEMES.map((e) => e.title), ...BRANDING.map((b) => b.title)]) {
      expect(rejected).not.toContain(norm(t));
    }
  });

  it('has unique stable error codes', () => {
    const codes = ERROR_THEMES.map((e) => e.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('searches by Muse title or conventional equivalent', () => {
    expect(searchRegistry('while')[0]!.title).toBe('Hysteria');
    expect(searchRegistry('print')[0]!.title).toBe('Showbiz');
    expect(searchRegistry('if')[0]!.title).toBe('Resistance');
    expect(searchRegistry('length')[0]!.title).toBe('Megalomania');
    expect(searchRegistry('hyster')[0]!.title).toBe('Hysteria');
    expect(searchRegistry('&&')[0]!.title).toBe('Be With You');
  });
});
