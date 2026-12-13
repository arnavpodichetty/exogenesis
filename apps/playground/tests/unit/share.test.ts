import { describe, expect, it } from 'vitest';
import { compressToEncodedURIComponent } from 'lz-string';
import { decodeShare, encodeShare, MAX_SHARE_PAYLOAD, shareUrl } from '../../src/lib/share';
import { readMuseFile } from '../../src/lib/files';

describe('shared URLs', () => {
  it('round-trips a program', () => {
    const src = 'Showbiz "Hello, World!"\nThe Small Print ünïcödé 🎸';
    const r = decodeShare('#code=' + encodeShare(src));
    expect(r).toEqual({ ok: true, source: src });
  });
  it('builds a URL with the program in the hash', () => {
    const url = shareUrl('Showbiz 1', { origin: 'https://example.org', pathname: '/exogenesis/' });
    expect(url.startsWith('https://example.org/exogenesis/#code=')).toBe(true);
    expect(decodeShare(new URL(url).hash)).toEqual({ ok: true, source: 'Showbiz 1' });
  });
  it('returns null when there is no shared program', () => {
    expect(decodeShare('')).toBeNull();
    expect(decodeShare('#doc-intro')).toBeNull();
  });
  it('rejects malformed payloads', () => {
    expect(decodeShare('#code=')).toMatchObject({ ok: false });
    expect(decodeShare('#code=%%%')).toMatchObject({ ok: false });
    expect(decodeShare('#code=<script>alert(1)</script>')).toMatchObject({ ok: false });
    expect(decodeShare('#code=AAAAAAAAAAAAAAAA')).toMatchObject({ ok: false });
    expect(decodeShare('#code=' + 'A'.repeat(MAX_SHARE_PAYLOAD + 1))).toMatchObject({ ok: false, reason: expect.stringContaining('too large') });
  });
  it('rejects programs that decompress to something too large', () => {
    const huge = compressToEncodedURIComponent('Showbiz 1\n'.repeat(20_000));
    expect(huge.length).toBeLessThan(MAX_SHARE_PAYLOAD);
    expect(decodeShare('#code=' + huge)).toMatchObject({ ok: false, reason: expect.stringContaining('too large') });
  });
  it('rejects binary content', () => {
    expect(decodeShare('#code=' + compressToEncodedURIComponent('a\0b'))).toMatchObject({ ok: false });
  });
});

const file = (name: string, content: string | Uint8Array) => {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  return { name, size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
};

describe('uploaded files', () => {
  it('accepts .exo files and strips a BOM', async () => {
    expect(await readMuseFile(file('a.exo', '﻿Showbiz 1'))).toEqual({ ok: true, name: 'a.exo', source: 'Showbiz 1' });
  });
  it('rejects other extensions, oversized, binary and invalid UTF-8 files', async () => {
    expect((await readMuseFile(file('a.exe', 'x'))).ok).toBe(false);
    expect((await readMuseFile(file('a.exo', 'x'.repeat(1_000_001)))).ok).toBe(false);
    expect((await readMuseFile(file('a.exo', 'a\0b'))).ok).toBe(false);
    expect((await readMuseFile(file('a.exo', new Uint8Array([0xc3, 0x28])))).ok).toBe(false);
  });
});
