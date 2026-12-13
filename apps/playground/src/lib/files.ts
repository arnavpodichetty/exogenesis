export const MAX_UPLOAD_BYTES = 1_000_000;

export type UploadResult = { ok: true; name: string; source: string } | { ok: false; reason: string };

/** Validate and decode an uploaded .exo file. */
export async function readMuseFile(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<UploadResult> {
  if (!/\.(exo|muse|txt)$/i.test(file.name)) return { ok: false, reason: `${file.name} is not a .exo file.` };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, reason: `${file.name} is larger than 1 MB.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, reason: `${file.name} is not valid UTF-8 text.` };
  }
  if (text.includes('\0')) return { ok: false, reason: `${file.name} looks like a binary file.` };
  return { ok: true, name: file.name, source: text.replace(/^\ufeff/, '') };
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const STORAGE_KEY = 'exogenesis.source.v1';
/** Key used before the language was renamed from MuseScript; read once so autosaved work survives. */
const LEGACY_STORAGE_KEY = 'musescript.source.v1';

export function loadSaved(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function save(source: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, source);
  } catch {
    // Storage full or disabled: autosave is best-effort.
  }
}
