/**
 * Types for the central Exogenesis keyword registry.
 *
 * The registry is the single source of truth for every reserved title in the
 * language: the lexer, parser operator table, syntax highlighting,
 * autocomplete, hover documentation, the language reference and the source
 * verification record are all derived from it.
 */

export type Category =
  | 'structure'
  | 'declaration'
  | 'statement'
  | 'control-flow'
  | 'function'
  | 'operator'
  | 'literal'
  | 'exception'
  | 'builtin'
  | 'comment'
  | 'reserved';

export type ReleaseKind = 'album track' | 'B-side' | 'EP' | 'album' | 'single';

export interface Release {
  /** Album, EP or era the title is associated with on MuseWiki. */
  name: string;
  kind: ReleaseKind;
  /** Release year, only where MuseWiki gives it. */
  year: number | null;
}

export interface OperatorInfo {
  /** binary, prefix (unary) or both (e.g. Shrinking Universe). */
  arity: 'binary' | 'prefix' | 'both';
  /** Binding power of the binary form. Higher binds tighter. */
  precedence: number;
  /** Binding power of the prefix form, when different. */
  prefixPrecedence?: number;
  associativity: 'left' | 'right' | 'none';
  /** Which operation the parser/interpreter performs. */
  op: BinaryOpName | UnaryOpName;
  prefixOp?: UnaryOpName;
}

export type BinaryOpName =
  | 'add'
  | 'sub'
  | 'mul'
  | 'div'
  | 'mod'
  | 'pow'
  | 'gt'
  | 'lt'
  | 'eq'
  | 'neq'
  | 'and'
  | 'or';

export type UnaryOpName = 'neg' | 'not';

export interface BuiltinInfo {
  /** Human-readable signature using the canonical title. */
  signature: string;
  minArgs: number;
  maxArgs: number; // Infinity for variadic
  returns: string;
}

export interface RegistryEntry {
  /** Canonical title, exactly as it is written in Exogenesis source. */
  title: string;
  /** Stable token identifier, e.g. NEW_BORN. */
  id: string;
  category: Category;
  /** Conventional programming equivalent, e.g. "while loop". */
  equivalent: string;
  /** Extra search terms (conventional names). */
  tags: string[];
  description: string;
  release: Release;
  /** MuseWiki song/album page URL, as linked from the MuseWiki index pages. */
  source: string;
  example: string;
  /** Alternate spellings accepted by the lexer (e.g. curly apostrophes are always accepted). */
  aliases?: string[];
  operator?: OperatorInfo;
  builtin?: BuiltinInfo;
}

export interface ErrorTheme {
  /** Stable internal error code. Never changes, even if the display title does. */
  code: string;
  /** Technical category name. */
  name: string;
  /** Themed display title (a Muse song). */
  title: string;
  description: string;
  release: Release;
  source: string;
}

export interface BrandingEntry {
  component: string;
  title: string;
  release: Release;
  source: string;
}
