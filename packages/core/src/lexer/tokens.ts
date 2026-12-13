import type { Span } from '../errors/errors.js';

export type TokenType =
  | 'keyword' // any registry title (value = registry id)
  | 'identifier'
  | 'number'
  | 'string'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'comma'
  | 'newline'
  | 'comment'
  | 'eof';

export interface Token {
  type: TokenType;
  /** For keywords: the registry id. For identifiers: the name. For strings: the decoded value. */
  value: string;
  /** The exact source text. */
  text: string;
  /** Parsed numeric value for number tokens. */
  num?: number;
  span: Span;
}
