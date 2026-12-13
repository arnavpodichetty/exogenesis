import { describe, expect, it } from 'vitest';
import { REGISTRY } from '@exogenesis/core';
import { hoverMarkdown, monarchLanguage } from '../../src/editor/museLanguage';

describe('Monaco grammar generated from the registry', () => {
  const rules = monarchLanguage().tokenizer.root as Array<[RegExp, unknown]>;
  const keywordRules = rules.filter((r) => r[0] instanceof RegExp && typeof r[1] === 'string' && /keyword|operator|constant|support/.test(r[1] as string));

  it('highlights every registry title (case-insensitively)', () => {
    for (const e of REGISTRY.filter((x) => x.category !== 'comment')) {
      const hit = keywordRules.find(([re]) => new RegExp(`^(?:${re.source})`, 'i').exec(e.title)?.[0] === e.title);
      expect(hit, e.title).toBeDefined();
    }
  });
  it('does not highlight titles that run into a longer name', () => {
    for (const [re] of keywordRules) expect(new RegExp(`^(?:${re.source})`, 'i').test('Showbizz')).toBe(false);
  });
  it('treats The Small Print as a comment', () => {
    const [re, token] = rules[0]!;
    expect(token).toBe('comment');
    expect(re.test('The Small Print anything here')).toBe(true);
  });
  it('produces hover documentation with song metadata', () => {
    const md = hoverMarkdown(REGISTRY.find((e) => e.title === 'Hysteria')!);
    expect(md).toContain('while loop');
    expect(md).toContain('Absolution');
    expect(md).toContain('https://musewiki.org/Hysteria_(song)');
  });
});
