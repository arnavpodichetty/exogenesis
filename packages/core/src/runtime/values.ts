import type * as A from '../ast/ast.js';
import type { Environment } from './environment.js';

/**
 * Runtime values. Host objects are never exposed: every value is one of these
 * tagged shapes, and dictionaries/sets use Map internally, so prototype keys
 * like "__proto__" are ordinary data.
 */
export type Value = null | boolean | number | string | MuseArray | MuseDict | MuseSet | MuseFunction | MuseBuiltin;

export interface MuseArray {
  kind: 'array';
  items: Value[];
}

/** Dictionary keys are strings, numbers or booleans; stored by an encoded key. */
export type KeyValue = string | number | boolean;
export interface MuseDict {
  kind: 'dict';
  entries: Map<string, { key: KeyValue; value: Value }>;
}

export type SetElement = string | number | boolean | null;
export interface MuseSet {
  kind: 'set';
  items: Map<string, SetElement>;
}

export interface MuseFunction {
  kind: 'function';
  name: string;
  node: A.FunctionExpr;
  closure: Environment;
}

export interface MuseBuiltin {
  kind: 'builtin';
  id: string;
  title: string;
}

export const makeArray = (items: Value[]): MuseArray => ({ kind: 'array', items });
export const makeDict = (): MuseDict => ({ kind: 'dict', entries: new Map() });
export const makeSet = (): MuseSet => ({ kind: 'set', items: new Map() });

export function typeName(v: Value): string {
  if (v === null) return 'The Void';
  switch (typeof v) {
    case 'boolean':
      return 'boolean';
    case 'number':
      return 'number';
    case 'string':
      return 'string';
    default:
      switch (v.kind) {
        case 'array':
          return 'array';
        case 'dict':
          return 'dictionary';
        case 'set':
          return 'set';
        case 'function':
        case 'builtin':
          return 'function';
      }
  }
}

/** Encoded key for dictionaries and sets; distinguishes 1 from "1". */
export function encodeKey(v: Value): string | null {
  if (v === null) return 'v:';
  switch (typeof v) {
    case 'string':
      return `s:${v}`;
    case 'number':
      return `n:${Object.is(v, -0) ? 0 : v}`;
    case 'boolean':
      return v ? 'b:1' : 'b:0';
    default:
      return null;
  }
}

/** Number formatting: integers without decimals, floats rounded to 15 significant digits to hide binary noise. */
export function formatNumber(n: number): string {
  if (Number.isNaN(n)) return 'NaN';
  if (!Number.isFinite(n)) return n > 0 ? 'Infinity' : '-Infinity';
  if (Number.isInteger(n) && Math.abs(n) < 1e21) return Object.is(n, -0) ? '0' : String(n);
  return String(Number(n.toPrecision(15)));
}

/** The printed form of a value (used by Showbiz and Something Human). */
export function show(v: Value, nested = false, seen: Set<object> = new Set()): string {
  if (v === null) return 'The Void';
  switch (typeof v) {
    case 'boolean':
      return v ? 'Bliss' : 'Dead Inside';
    case 'number':
      return formatNumber(v);
    case 'string':
      return nested ? JSON.stringify(v) : v;
    default:
      break;
  }
  if (v.kind === 'function') return `<Algorithm ${v.name}>`;
  if (v.kind === 'builtin') return `<${v.title}>`;
  if (seen.has(v)) return '[…]';
  seen.add(v);
  let out: string;
  if (v.kind === 'array') {
    out = `[${v.items.map((x) => show(x, true, seen)).join(', ')}]`;
  } else if (v.kind === 'set') {
    out = `Animals(${[...v.items.values()].map((x) => show(x, true, seen)).join(', ')})`;
  } else {
    const parts = [...v.entries.values()].map(({ key, value }) => `${show(key, true, seen)}: ${show(value, true, seen)}`);
    out = `{${parts.join(', ')}}`;
  }
  seen.delete(v);
  return out;
}

/** Structural equality without type coercion. */
export function equals(a: Value, b: Value, depth = 0): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a !== 'object' || typeof b !== 'object') {
    // NaN is never produced by Exogenesis arithmetic (it raises instead), so === is enough.
    return false;
  }
  if (depth > 200) return false;
  if (a.kind !== b.kind) return false;
  if (a.kind === 'array' && b.kind === 'array') {
    if (a.items.length !== b.items.length) return false;
    return a.items.every((x, i) => equals(x, b.items[i]!, depth + 1));
  }
  if (a.kind === 'set' && b.kind === 'set') {
    if (a.items.size !== b.items.size) return false;
    for (const k of a.items.keys()) if (!b.items.has(k)) return false;
    return true;
  }
  if (a.kind === 'dict' && b.kind === 'dict') {
    if (a.entries.size !== b.entries.size) return false;
    for (const [k, e] of a.entries) {
      const other = b.entries.get(k);
      if (!other || !equals(e.value, other.value, depth + 1)) return false;
    }
    return true;
  }
  if (a.kind === 'builtin' && b.kind === 'builtin') return a.id === b.id;
  return false; // functions compare by identity
}

/** A JSON-friendly snapshot of a value for debugger variable inspection. */
export function inspect(v: Value): string {
  return show(v, true);
}
