/** Resource limits. Every Exogenesis program is treated as untrusted. */
export interface Limits {
  /** Maximum evaluated statements + expressions (Stockholm Syndrome). */
  maxInstructions: number;
  /** Maximum nested function calls (Space Dementia). */
  maxCallDepth: number;
  /** Maximum active execution time in ms, excluding time spent waiting for input (Time Is Running Out). */
  maxTimeMs: number;
  /** Maximum characters written by Showbiz (Supermassive Black Hole). */
  maxOutputChars: number;
  /** Maximum elements in one array, dictionary or set (Supermassive Black Hole). */
  maxCollectionSize: number;
  /** Maximum characters in one string (Supermassive Black Hole). */
  maxStringLength: number;
}

export const DEFAULT_LIMITS: Readonly<Limits> = Object.freeze({
  maxInstructions: 50_000_000,
  maxCallDepth: 400,
  maxTimeMs: 15_000,
  maxOutputChars: 2_000_000,
  maxCollectionSize: 1_000_000,
  maxStringLength: 1_000_000,
});

export function resolveLimits(partial?: Partial<Limits>): Limits {
  const out: Limits = { ...DEFAULT_LIMITS };
  if (partial) {
    for (const key of Object.keys(DEFAULT_LIMITS) as Array<keyof Limits>) {
      const v = partial[key];
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[key] = Math.floor(v);
    }
  }
  return out;
}
