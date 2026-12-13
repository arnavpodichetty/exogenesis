import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';

/** Largest compressed payload accepted from a URL. */
export const MAX_SHARE_PAYLOAD = 64_000;
/** Largest program accepted from a shared URL, after decompression. */
export const MAX_SHARED_SOURCE = 100_000;

export type ShareResult = { ok: true; source: string } | { ok: false; reason: string } | null;

export function encodeShare(source: string): string {
  return compressToEncodedURIComponent(source);
}

/** Build a share URL. Programs are never run automatically when the link is opened. */
export function shareUrl(source: string, location: { origin: string; pathname: string }): string {
  return `${location.origin}${location.pathname}#code=${encodeShare(source)}`;
}

/**
 * Read a program from a URL hash like `#code=...`.
 * Returns null when there is no shared program, or a validation failure.
 */
export function decodeShare(hash: string): ShareResult {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  // Parse by hand: URLSearchParams would turn lz-string's '+' into spaces.
  const part = raw.split('&').find((p) => p.startsWith('code='));
  if (part === undefined) return null;
  const payload = part.slice('code='.length);
  if (payload.length === 0) return { ok: false, reason: 'The shared link is empty.' };
  if (payload.length > MAX_SHARE_PAYLOAD) return { ok: false, reason: 'The shared program is too large.' };
  if (!/^[A-Za-z0-9+\-$_]*$/.test(payload)) return { ok: false, reason: 'The shared link is malformed.' };
  let source: string | null;
  try {
    source = decompressFromEncodedURIComponent(payload);
  } catch {
    source = null;
  }
  if (source === null || source === '') return { ok: false, reason: 'The shared link could not be decoded.' };
  if (source.length > MAX_SHARED_SOURCE) return { ok: false, reason: 'The shared program is too large.' };
  if (source.includes('\0')) return { ok: false, reason: 'The shared program contains invalid characters.' };
  return { ok: true, source };
}
