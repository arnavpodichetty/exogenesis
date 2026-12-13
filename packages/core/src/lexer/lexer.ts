import { MuseError, type Span } from '../errors/errors.js';
import { REGISTRY } from '../registry/registry.js';
import type { RegistryEntry } from '../registry/types.js';
import type { Token } from './tokens.js';

interface CompiledTitle {
  entry: RegistryEntry;
  /** Lower-cased words, apostrophes normalised. */
  words: string[];
  length: number;
}

const normaliseChar = (c: string): string => {
  if (c === '’' || c === '‘' || c === 'ʼ') return "'";
  return c.toLowerCase();
};

const isIdentStart = (c: string | undefined): boolean => c !== undefined && /[A-Za-z_]/.test(c);
const isIdentChar = (c: string | undefined): boolean => c !== undefined && /[A-Za-z0-9_]/.test(c);
const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9';
const isInlineSpace = (c: string | undefined): boolean => c === ' ' || c === '\t' || c === ' ';

/** Titles grouped by the lower-cased first character, longest first. */
const TITLE_INDEX: Map<string, CompiledTitle[]> = (() => {
  const index = new Map<string, CompiledTitle[]>();
  for (const entry of REGISTRY) {
    for (const title of [entry.title, ...(entry.aliases ?? [])]) {
      const words = title
        .split(/\s+/)
        .map((w) => [...w].map(normaliseChar).join(''));
      const compiled: CompiledTitle = { entry, words, length: words.join(' ').length };
      const first = words[0]?.[0];
      if (first === undefined) continue;
      const list = index.get(first) ?? [];
      list.push(compiled);
      index.set(first, list);
    }
  }
  for (const list of index.values()) list.sort((a, b) => b.length - a.length || b.words.length - a.words.length);
  return index;
})();

/** Conventional symbols mapped to the Muse title that replaces them, for helpful errors. */
const SYMBOL_HINTS: Record<string, string> = (() => {
  const hints: Record<string, string> = {};
  for (const e of REGISTRY) {
    for (const t of e.tags) {
      if (/^[^A-Za-z0-9\s]+$/.test(t) && !(t in hints)) hints[t] = e.title;
    }
  }
  return hints;
})();

export interface LexOptions {
  /** Keep comment tokens (useful for editors). Default false. */
  comments?: boolean;
}

export class Lexer {
  private pos = 0;
  private line = 1;
  private col = 1;
  private readonly tokens: Token[] = [];

  constructor(
    private readonly src: string,
    private readonly options: LexOptions = {},
  ) {}

  tokenize(): Token[] {
    const src = this.src;
    while (this.pos < src.length) {
      const c = src[this.pos]!;
      if (isInlineSpace(c) || c === '\r' || c === '﻿') {
        this.advance(1);
        continue;
      }
      if (c === '\n') {
        this.pushNewline();
        continue;
      }
      if (c === '"' || c === '“' || c === '”') {
        this.lexString();
        continue;
      }
      if (isDigit(c)) {
        this.lexNumber();
        continue;
      }
      if (isIdentStart(c)) {
        const kw = this.matchKeyword();
        if (kw) {
          if (kw.entry.id === 'THE_SMALL_PRINT') {
            this.lexComment();
          } else {
            const startPos = this.mark();
            this.advance(kw.consumed);
            this.tokens.push({ type: 'keyword', value: kw.entry.id, text: src.slice(startPos.pos, this.pos), span: this.span(startPos) });
          }
          continue;
        }
        this.lexIdentifier();
        continue;
      }
      const single: Record<string, Token['type']> = {
        '(': 'lparen',
        ')': 'rparen',
        '[': 'lbracket',
        ']': 'rbracket',
        ',': 'comma',
      };
      const t = single[c];
      if (t) {
        const start = this.mark();
        this.advance(1);
        this.tokens.push({ type: t, value: c, text: c, span: this.span(start) });
        continue;
      }
      this.unexpectedCharacter();
    }
    const start = this.mark();
    this.tokens.push({ type: 'eof', value: '', text: '', span: this.span(start) });
    return this.tokens;
  }

  private mark(): { pos: number; line: number; col: number } {
    return { pos: this.pos, line: this.line, col: this.col };
  }

  private span(start: { pos: number; line: number; col: number }): Span {
    return {
      line: start.line,
      column: start.col,
      endLine: this.line,
      endColumn: this.col,
      start: start.pos,
      end: this.pos,
    };
  }

  private advance(n: number): void {
    for (let i = 0; i < n; i++) {
      const c = this.src[this.pos];
      this.pos++;
      if (c === '\n') {
        this.line++;
        this.col = 1;
      } else {
        this.col++;
      }
    }
  }

  private pushNewline(): void {
    const start = this.mark();
    this.advance(1);
    const last = this.tokens[this.tokens.length - 1];
    // Collapse blank lines and skip leading newlines.
    if (last === undefined || last.type === 'newline') return;
    this.tokens.push({ type: 'newline', value: '\n', text: '\n', span: this.span(start) });
  }

  /** Longest-match keyword recognition with exact token boundaries. */
  private matchKeyword(): { entry: RegistryEntry; consumed: number } | null {
    const src = this.src;
    const first = normaliseChar(src[this.pos]!);
    const candidates = TITLE_INDEX.get(first);
    if (!candidates) return null;
    for (const cand of candidates) {
      let p = this.pos;
      let ok = true;
      for (let w = 0; w < cand.words.length && ok; w++) {
        if (w > 0) {
          // At least one inline space between words.
          if (!isInlineSpace(src[p])) {
            ok = false;
            break;
          }
          while (isInlineSpace(src[p])) p++;
        }
        const word = cand.words[w]!;
        for (let i = 0; i < word.length; i++) {
          const ch = src[p];
          if (ch === undefined || normaliseChar(ch) !== word[i]) {
            ok = false;
            break;
          }
          p++;
        }
      }
      if (!ok) continue;
      // Boundary: the title must not run into an identifier character.
      const lastChar = cand.words[cand.words.length - 1]!.slice(-1);
      if (isIdentChar(lastChar) && isIdentChar(src[p])) continue;
      return { entry: cand.entry, consumed: p - this.pos };
    }
    return null;
  }

  private lexComment(): void {
    const start = this.mark();
    while (this.pos < this.src.length && this.src[this.pos] !== '\n') this.advance(1);
    if (this.options.comments) {
      this.tokens.push({ type: 'comment', value: '', text: this.src.slice(start.pos, this.pos), span: this.span(start) });
    }
  }

  private lexIdentifier(): void {
    const start = this.mark();
    while (isIdentChar(this.src[this.pos])) this.advance(1);
    const name = this.src.slice(start.pos, this.pos);
    this.tokens.push({ type: 'identifier', value: name, text: name, span: this.span(start) });
  }

  private lexNumber(): void {
    const start = this.mark();
    while (isDigit(this.src[this.pos])) this.advance(1);
    if (this.src[this.pos] === '.' && isDigit(this.src[this.pos + 1])) {
      this.advance(1);
      while (isDigit(this.src[this.pos])) this.advance(1);
    }
    const text = this.src.slice(start.pos, this.pos);
    if (isIdentStart(this.src[this.pos])) {
      while (isIdentChar(this.src[this.pos])) this.advance(1);
      throw new MuseError(
        'E_SYNTAX',
        `'${this.src.slice(start.pos, this.pos)}' is not a valid number or name.`,
        this.span(start),
        'Names must start with a letter or underscore.',
      );
    }
    this.tokens.push({ type: 'number', value: text, text, num: Number(text), span: this.span(start) });
  }

  private lexString(): void {
    const start = this.mark();
    this.advance(1);
    let value = '';
    for (;;) {
      const c = this.src[this.pos];
      if (c === undefined) {
        throw new MuseError('E_EOF', 'The file ended inside a string literal.', this.span(start), 'Close the string with a double quote (").');
      }
      if (c === '\n') {
        throw new MuseError('E_SYNTAX', 'Unterminated string literal.', this.span(start), 'Strings must close with " on the same line. Use \\n for a line break.');
      }
      if (c === '"' || c === '“' || c === '”') {
        this.advance(1);
        break;
      }
      if (c === '\\') {
        const escStart = this.mark();
        const n = this.src[this.pos + 1];
        const simple: Record<string, string> = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '0': '\0' };
        if (n !== undefined && n in simple) {
          value += simple[n];
          this.advance(2);
          continue;
        }
        if (n === 'u' && this.src[this.pos + 2] === '{') {
          const close = this.src.indexOf('}', this.pos + 3);
          const hex = close === -1 ? '' : this.src.slice(this.pos + 3, close);
          if (/^[0-9A-Fa-f]{1,6}$/.test(hex) && parseInt(hex, 16) <= 0x10ffff) {
            value += String.fromCodePoint(parseInt(hex, 16));
            this.advance(close + 1 - this.pos);
            continue;
          }
        }
        this.advance(2);
        throw new MuseError('E_SYNTAX', `Unknown escape sequence '\\${n ?? ''}'.`, this.span(escStart), 'Valid escapes: \\n \\t \\r \\" \\\\ \\0 \\u{hex}.');
      }
      value += c;
      this.advance(1);
    }
    this.tokens.push({ type: 'string', value, text: this.src.slice(start.pos, this.pos), span: this.span(start) });
  }

  private unexpectedCharacter(): never {
    const start = this.mark();
    // Group runs of symbols such as "==" or "&&" for a better hint.
    let sym = '';
    while (this.pos < this.src.length && /[^\sA-Za-z0-9_"(),[\]]/.test(this.src[this.pos]!) && sym.length < 3) {
      sym += this.src[this.pos];
      this.advance(1);
    }
    if (sym === '') {
      sym = this.src[this.pos]!;
      this.advance(1);
    }
    const replacement = SYMBOL_HINTS[sym] ?? SYMBOL_HINTS[sym[0]!];
    throw new MuseError(
      'E_SYNTAX',
      `Unexpected character '${sym}'.`,
      this.span(start),
      replacement
        ? `Exogenesis has no symbolic operators. Did you mean ${replacement}?`
        : 'Exogenesis is written with Muse titles, names, numbers, strings and ( ) [ ] , only.',
    );
  }
}

export function tokenize(source: string, options?: LexOptions): Token[] {
  return new Lexer(source, options).tokenize();
}
