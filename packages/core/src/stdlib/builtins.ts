import type { Span } from '../errors/errors.js';
import type { Gen, Interpreter } from '../interpreter/interpreter.js';
import { REGISTRY } from '../registry/registry.js';
import {
  type KeyValue,
  type MuseArray,
  type SetElement,
  type Value,
  encodeKey,
  equals,
  makeArray,
  makeDict,
  makeSet,
  show,
  typeName,
} from '../runtime/values.js';

export interface BuiltinImpl {
  arity: { min: number; max: number };
  signature: string;
  call(interp: Interpreter, args: Value[], span: Span): Gen<Value>;
}

type Impl = (interp: Interpreter, args: Value[], span: Span) => Gen<Value>;

/** Implementations keyed by registry id. Arity and signature come from the registry. */
const IMPLS: Record<string, Impl> = {
  *SCREENAGER(interp, [prompt], span) {
    const p = prompt === undefined || prompt === null ? null : show(prompt);
    if (p !== null) interp.write(p, span);
    return yield* interp.readInput(p);
  },

  *DRONES(interp, args, span) {
    interp.checkSize(args.length, span, 'array');
    return makeArray([...args]);
  },

  *MAP_OF_THE_PROBLEMATIQUE(interp, args, span) {
    if (args.length % 2 !== 0) {
      throw interp.fail('E_RUNTIME', 'Map of the Problematique needs keys and values in pairs.', span, 'Example: Map of the Problematique("a", 1, "b", 2)');
    }
    const d = makeDict();
    for (let i = 0; i < args.length; i += 2) {
      const k = args[i]!;
      const enc = dictKey(interp, k, span);
      d.entries.set(enc, { key: k as KeyValue, value: args[i + 1]! });
    }
    return d;
  },

  *ANIMALS(interp, args, span) {
    const s = makeSet();
    for (const v of args) addToSet(interp, s.items, v, span);
    interp.checkSize(s.items.size, span, 'set');
    return s;
  },

  *PRESSURE(interp, [coll, value], span) {
    if (isKind(coll, 'array')) {
      interp.checkSize(coll.items.length + 1, span, 'array');
      coll.items.push(value!);
      return coll;
    }
    if (isKind(coll, 'set')) {
      addToSet(interp, coll.items, value!, span);
      interp.checkSize(coll.items.size, span, 'set');
      return coll;
    }
    throw interp.fail('E_RUNTIME', `Pressure can add to an array or set, not a ${typeName(coll!)}.`, span, isKind(coll, 'dict') ? 'For dictionaries write: d[key] Follow Me value' : undefined);
  },

  *REAPERS(interp, [coll, key], span) {
    if (isKind(coll, 'array')) {
      const i = interp.arrayIndex(coll.items.length, key!, span);
      return coll.items.splice(i, 1)[0]!;
    }
    if (isKind(coll, 'dict')) {
      const enc = dictKey(interp, key!, span);
      const hit = coll.entries.get(enc);
      if (!hit) throw interp.fail('E_INDEX', `The key ${show(key!, true)} is not in the dictionary.`, span);
      coll.entries.delete(enc);
      return hit.value;
    }
    if (isKind(coll, 'set')) {
      const enc = encodeKey(key!);
      return enc !== null && coll.items.delete(enc);
    }
    throw interp.fail('E_RUNTIME', `Reapers can remove from an array, dictionary or set, not a ${typeName(coll!)}.`, span);
  },

  *ESCAPE(interp, [coll], span) {
    if (!isKind(coll, 'array')) throw interp.fail('E_RUNTIME', `Escape needs an array, not a ${typeName(coll!)}.`, span);
    if (coll.items.length === 0) throw interp.fail('E_INDEX', 'Cannot Escape from an empty array.', span, 'Check Megalomania(array) Supremacy 0 first.');
    return coll.items.pop()!;
  },

  *MEGALOMANIA(interp, [v], span) {
    if (typeof v === 'string') return [...v].length;
    if (isKind(v, 'array')) return v.items.length;
    if (isKind(v, 'dict')) return v.entries.size;
    if (isKind(v, 'set')) return v.items.size;
    throw interp.fail('E_RUNTIME', `Megalomania measures strings and collections, not a ${typeName(v!)}.`, span);
  },

  *ORIGIN_OF_SYMMETRY(interp, [coll, cmp], span) {
    const items = toList(interp, coll!, span, 'Origin of Symmetry');
    if (cmp === undefined || cmp === null) {
      const allNum = items.every((x) => typeof x === 'number');
      const allStr = items.every((x) => typeof x === 'string');
      if (!allNum && !allStr) {
        throw interp.fail('E_RUNTIME', 'Origin of Symmetry can only sort all-number or all-string collections without a comparator.', span, 'Pass a comparator: Origin of Symmetry(items, Algorithm(a, b) … Take a Bow)');
      }
      const copy = [...items] as Array<number | string>;
      copy.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      return makeArray(copy);
    }
    // Stable merge sort that can call back into Exogenesis.
    const compare = function* (a: Value, b: Value): Gen<number> {
      const r = yield* interp.callValue(cmp, [a, b], span);
      if (typeof r !== 'number') throw interp.fail('E_RUNTIME', `The comparator must return a number, not a ${typeName(r)}.`, span);
      return r;
    };
    const sorted = yield* mergeSort(items, compare);
    return makeArray(sorted);
  },

  *EXPLORERS(interp, [coll, needle], span) {
    if (typeof coll === 'string') {
      if (typeof needle !== 'string') throw interp.fail('E_RUNTIME', 'Explorers can only search a string for another string.', span);
      const idx = coll.indexOf(needle);
      return idx === -1 ? null : [...coll.slice(0, idx)].length;
    }
    if (isKind(coll, 'array')) {
      const i = coll.items.findIndex((x) => equals(x, needle!));
      return i === -1 ? null : i;
    }
    if (isKind(coll, 'set')) {
      const k = encodeKey(needle!);
      return k !== null && coll.items.has(k);
    }
    if (isKind(coll, 'dict')) {
      const k = encodeKey(needle!);
      return k !== null && coll.entries.has(k);
    }
    throw interp.fail('E_RUNTIME', `Explorers cannot search a ${typeName(coll!)}.`, span);
  },

  *UNITED_STATES_OF_EURASIA(interp, [coll, sep], span) {
    const items = toList(interp, coll!, span, 'United States of Eurasia');
    if (sep !== undefined && typeof sep !== 'string') throw interp.fail('E_RUNTIME', 'The separator must be a string.', span);
    return interp.checkString(items.map((x) => show(x)).join(sep ?? ''), span);
  },

  *UNRAVELLING(interp, [text, sep], span) {
    if (typeof text !== 'string') throw interp.fail('E_RUNTIME', `Unravelling needs a string, not a ${typeName(text!)}.`, span);
    if (sep !== undefined && typeof sep !== 'string') throw interp.fail('E_RUNTIME', 'The separator must be a string.', span);
    const parts = sep === undefined || sep === '' ? [...text] : text.split(sep);
    interp.checkSize(parts.length, span, 'array');
    return makeArray(parts);
  },

  *SOMETHING_HUMAN(interp, [v], span) {
    return interp.checkString(show(v!), span);
  },

  *UNO(interp, [v], span) {
    if (typeof v === 'number') return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string') {
      const t = v.trim();
      if (!/^-?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(t)) return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    }
    throw interp.fail('E_RUNTIME', `Uno cannot convert a ${typeName(v!)} to a number.`, span);
  },

  *DIG_DOWN(interp, [v], span) {
    return Math.floor(num(interp, v!, span, 'Dig Down'));
  },

  *ABSOLUTION(interp, [v], span) {
    return Math.abs(num(interp, v!, span, 'Absolution'));
  },

  *RANDOM_1_8(interp, args, span) {
    if (args.length === 0) return interp.random();
    if (args.length !== 2) throw interp.fail('E_RUNTIME', 'Random 1-8 takes no arguments, or a low and a high integer.', span);
    const lo = num(interp, args[0]!, span, 'Random 1-8');
    const hi = num(interp, args[1]!, span, 'Random 1-8');
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi) {
      throw interp.fail('E_RUNTIME', 'Random 1-8 needs whole numbers with low ≤ high.', span);
    }
    return lo + Math.floor(interp.random() * (hi - lo + 1));
  },

  *UNINTENDED(interp, [coll], span) {
    const items = typeof coll === 'string' ? [...coll] : toList(interp, coll!, span, 'Unintended');
    if (items.length === 0) throw interp.fail('E_INDEX', 'Unintended cannot choose from an empty collection.', span);
    return items[Math.floor(interp.random() * items.length)]!;
  },

  *HEXAGONS(interp, [v], span) {
    if (typeof v === 'number') {
      if (!Number.isInteger(v)) throw interp.fail('E_RUNTIME', 'Hexagons can only convert whole numbers.', span);
      return v < 0 ? '-' + (-v).toString(16) : v.toString(16);
    }
    if (typeof v === 'string') {
      const t = v.trim().replace(/^(-?)0x/i, '$1');
      if (!/^-?[0-9a-fA-F]+$/.test(t)) return null;
      return parseInt(t, 16);
    }
    throw interp.fail('E_RUNTIME', `Hexagons converts numbers or hex strings, not a ${typeName(v!)}.`, span);
  },

  *MAP_OF_YOUR_HEAD(interp, [coll, fn], span) {
    const items = toList(interp, coll!, span, 'Map of Your Head');
    const passIndex = isKind(fn, 'function') && fn.node.params.length === 2;
    const out: Value[] = [];
    for (let i = 0; i < items.length; i++) {
      out.push(yield* interp.callValue(fn!, passIndex ? [items[i]!, i] : [items[i]!], span));
    }
    return makeArray(out);
  },

  *HATE_THIS_AND_ILL_LOVE_YOU(interp, [coll, fn], span) {
    const items = toList(interp, coll!, span, "Hate This & I'll Love You");
    const out: Value[] = [];
    for (const item of items) {
      const keep = yield* interp.callValue(fn!, [item], span);
      if (typeof keep !== 'boolean') throw interp.fail('E_RUNTIME', `The filter function must return Bliss or Dead Inside, not a ${typeName(keep)}.`, span);
      if (keep) out.push(item);
    }
    return makeArray(out);
  },

  *EXECUTION_COMMENTARY(interp, args, span) {
    const frame = interp.callStack[interp.callStack.length - 1];
    const where = `line ${span.line}${frame ? ` in ${frame.name}` : ''}`;
    interp.trace(`[Execution Commentary] ${where}: ${args.map((a) => show(a, true)).join(', ')}`);
    return args[0] ?? null;
  },

  *PANIC_STATION(interp, [cond, message], span) {
    if (typeof cond !== 'boolean') throw interp.fail('E_RUNTIME', `Panic Station needs Bliss or Dead Inside, not a ${typeName(cond!)}.`, span);
    if (!cond) {
      throw interp.fail('E_ASSERTION', message === undefined ? 'Assertion failed.' : `Assertion failed: ${show(message)}`, span);
    }
    return null;
  },
};

function isKind<K extends 'array' | 'dict' | 'set' | 'function'>(v: Value | undefined, kind: K): v is Extract<Value, { kind: K }> {
  return v !== null && v !== undefined && typeof v === 'object' && v.kind === kind;
}

function num(interp: Interpreter, v: Value, span: Span, title: string): number {
  if (typeof v !== 'number') throw interp.fail('E_RUNTIME', `${title} needs a number, not a ${typeName(v)}.`, span, typeof v === 'string' ? 'Convert text with Uno(…).' : undefined);
  return v;
}

function dictKey(interp: Interpreter, k: Value, span: Span): string {
  const enc = k === null ? null : encodeKey(k);
  if (enc === null) throw interp.fail('E_RUNTIME', `Dictionary keys must be strings, numbers or booleans, not ${typeName(k)}.`, span);
  return enc;
}

function addToSet(interp: Interpreter, items: Map<string, SetElement>, v: Value, span: Span): void {
  const enc = encodeKey(v);
  if (enc === null) throw interp.fail('E_RUNTIME', `Sets can hold strings, numbers, booleans and The Void, not a ${typeName(v)}.`, span);
  items.set(enc, v as SetElement);
}

function toList(interp: Interpreter, coll: Value, span: Span, title: string): Value[] {
  if (isKind(coll, 'array')) return [...(coll as MuseArray).items];
  if (isKind(coll, 'set')) return [...coll.items.values()];
  throw interp.fail('E_RUNTIME', `${title} needs an array or set, not a ${typeName(coll)}.`, span);
}

function* mergeSort(items: Value[], cmp: (a: Value, b: Value) => Gen<number>): Gen<Value[]> {
  if (items.length <= 1) return items;
  const mid = items.length >> 1;
  const left = yield* mergeSort(items.slice(0, mid), cmp);
  const right = yield* mergeSort(items.slice(mid), cmp);
  const out: Value[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if ((yield* cmp(right[j]!, left[i]!)) < 0) out.push(right[j++]!);
    else out.push(left[i++]!);
  }
  while (i < left.length) out.push(left[i++]!);
  while (j < right.length) out.push(right[j++]!);
  return out;
}

export const BUILTINS: Readonly<Record<string, BuiltinImpl>> = Object.freeze(
  Object.fromEntries(
    REGISTRY.filter((e) => e.builtin).map((e) => {
      const impl = IMPLS[e.id];
      if (!impl) throw new Error(`Builtin ${e.id} has no implementation`);
      return [e.id, { arity: { min: e.builtin!.minArgs, max: e.builtin!.maxArgs }, signature: e.builtin!.signature, call: impl }];
    }),
  ),
);
