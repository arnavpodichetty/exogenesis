import { describe, expect, it } from 'vitest';
import { MuseError, tokenize } from '@exogenesis/core';

const kinds = (src: string) =>
  tokenize(src)
    .filter((t) => t.type !== 'eof')
    .map((t) => (t.type === 'keyword' ? `K:${t.value}` : t.type === 'newline' ? 'NL' : `${t.type}:${t.value}`));

describe('lexer: multi-word keywords', () => {
  it('recognises a multi-word title as one token', () => {
    expect(kinds('The Dark Side x')).toEqual(['K:THE_DARK_SIDE', 'identifier:x']);
    expect(kinds('Time Is Running Out')).toEqual(['K:TIME_IS_RUNNING_OUT']);
    expect(kinds('Take a Bow')).toEqual(['K:TAKE_A_BOW']);
  });

  it('matches keywords case-insensitively', () => {
    expect(kinds('showbiz')).toEqual(['K:SHOWBIZ']);
    expect(kinds('the DARK side')).toEqual(['K:THE_DARK_SIDE']);
    expect(kinds('TAKE A BOW')).toEqual(['K:TAKE_A_BOW']);
  });

  it('allows several spaces or tabs between words of a title', () => {
    expect(kinds('Take   a \t Bow')).toEqual(['K:TAKE_A_BOW']);
  });

  it('does not join title words across lines', () => {
    expect(() => tokenize('Take a\nBow')).not.toThrow();
    expect(kinds('Take a\nBow')).toEqual(['identifier:Take', 'identifier:a', 'NL', 'identifier:Bow']);
  });

  it('uses longest match for overlapping prefixes', () => {
    expect(kinds('Map of Your Head')).toEqual(['K:MAP_OF_YOUR_HEAD']);
    expect(kinds('Map of the Problematique')).toEqual(['K:MAP_OF_THE_PROBLEMATIQUE']);
    expect(kinds('The Void')).toEqual(['K:THE_VOID']);
    expect(kinds('The Globalist')).toEqual(['K:THE_GLOBALIST']);
  });

  it('keeps identifiers case-sensitive and distinct', () => {
    expect(kinds('score Score')).toEqual(['identifier:score', 'identifier:Score']);
  });

  it('respects identifier boundaries', () => {
    expect(kinds('Showbizz')).toEqual(['identifier:Showbizz']);
    expect(kinds('Blissful')).toEqual(['identifier:Blissful']);
    expect(kinds('Bliss_1')).toEqual(['identifier:Bliss_1']);
    expect(kinds('Uprisings')).toEqual(['identifier:Uprisings']);
  });

  it('lets single words of multi-word titles be identifiers', () => {
    expect(kinds('Big Time Map')).toEqual(['identifier:Big', 'identifier:Time', 'identifier:Map']);
  });

  it('handles titles with apostrophes, ampersands, digits and hyphens', () => {
    expect(kinds("Hate This & I'll Love You")).toEqual(['K:HATE_THIS_AND_ILL_LOVE_YOU']);
    expect(kinds('Hate This & I’ll Love You')).toEqual(['K:HATE_THIS_AND_ILL_LOVE_YOU']);
    expect(kinds("Hate This and I'll Love You")).toEqual(['K:HATE_THIS_AND_ILL_LOVE_YOU']);
    expect(kinds('Random 1-8(1, 6)')).toEqual(['K:RANDOM_1_8', 'lparen:(', 'number:1', 'comma:,', 'number:6', 'rparen:)']);
  });

  it('never matches keywords inside strings', () => {
    expect(kinds('"Showbiz The Dark Side Take a Bow"')).toEqual(['string:Showbiz The Dark Side Take a Bow']);
  });

  it('treats The Small Print as a comment to end of line', () => {
    expect(kinds('Showbiz 1 The Small Print Showbiz 2\nShowbiz 3')).toEqual(['K:SHOWBIZ', 'number:1', 'NL', 'K:SHOWBIZ', 'number:3']);
    const withComments = tokenize('The Small Print hello', { comments: true });
    expect(withComments[0]!.type).toBe('comment');
  });

  it('does not see keywords inside comments', () => {
    expect(kinds('The Small Print Take a Bow')).toEqual([]);
  });

  it('decodes string escapes', () => {
    const t = tokenize('"a\\n\\t\\"b\\\\ \\u{1F3B8}"')[0]!;
    expect(t.value).toBe('a\n\t"b\\ \u{1F3B8}');
  });

  it('tracks line and column', () => {
    const toks = tokenize('Showbiz 1\n  New Born x');
    const nb = toks.find((t) => t.value === 'NEW_BORN')!;
    expect(nb.span.line).toBe(2);
    expect(nb.span.column).toBe(3);
    const x = toks.find((t) => t.value === 'x')!;
    expect([x.span.line, x.span.column, x.span.endColumn]).toEqual([2, 12, 13]);
  });

  it('parses integers and decimals', () => {
    const t = tokenize('42 3.25')!;
    expect(t[0]!.num).toBe(42);
    expect(t[1]!.num).toBe(3.25);
  });

  it('rejects symbolic operators with a helpful hint', () => {
    try {
      tokenize('x + 1');
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(MuseError);
      expect((e as MuseError).code).toBe('E_SYNTAX');
      expect((e as MuseError).hint).toContain('Fillip');
    }
    expect(() => tokenize('a == b')).toThrowError(/Unexpected character '=='/);
  });

  it('reports unterminated strings', () => {
    expect(() => tokenize('"abc\nShowbiz 1')).toThrowError(/Unterminated/);
    try {
      tokenize('"abc');
    } catch (e) {
      expect((e as MuseError).code).toBe('E_EOF');
    }
  });

  it('collapses blank lines', () => {
    expect(kinds('\n\nShowbiz 1\n\n\nShowbiz 2\n')).toEqual(['K:SHOWBIZ', 'number:1', 'NL', 'K:SHOWBIZ', 'number:2', 'NL']);
  });
});
