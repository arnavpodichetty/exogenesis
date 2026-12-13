import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { check, runSync } from '@exogenesis/core';

const root = path.resolve(__dirname, '../../..');
const examplesDir = path.join(root, 'examples');

/** Examples that are expected to end with a specific error. */
const EXPECTED_ERRORS: Record<string, string> = { 'themed-errors.exo': 'E_UNHANDLED' };

describe('Showbiz: example programs', () => {
  const files = fs.readdirSync(examplesDir).filter((f) => f.endsWith('.exo'));
  it('has at least 20 examples', () => expect(files.length).toBeGreaterThanOrEqual(20));

  for (const file of files) {
    it(`${file} produces its expected output`, () => {
      const src = fs.readFileSync(path.join(examplesDir, file), 'utf8');
      const expected = fs.readFileSync(path.join(examplesDir, file.replace(/\.exo$/, '.expected')), 'utf8');
      const inputFile = path.join(examplesDir, file.replace(/\.exo$/, '.input'));
      const input = fs.existsSync(inputFile) ? fs.readFileSync(inputFile, 'utf8').replace(/\n$/, '').split('\n') : [];
      const r = runSync(src, { input, random: () => 0.5 });
      expect(r.output).toBe(expected);
      if (EXPECTED_ERRORS[file]) expect(r.error?.code).toBe(EXPECTED_ERRORS[file]);
      else expect(r.status, r.error?.message).not.toBe('error');
      expect(r.warnings).toEqual([]);
    });
  }
});

/**
 * Every ```exo block in the documentation that is followed by an ```output block
 * is executed and compared. Other ```exo blocks must at least parse.
 */
describe('The 2nd Law: documented examples', () => {
  const docs = [path.join(root, 'README.md'), ...fs.readdirSync(path.join(root, 'docs')).filter((f) => f.endsWith('.md')).map((f) => path.join(root, 'docs', f))];
  for (const doc of docs.filter((d) => fs.existsSync(d))) {
    const text = fs.readFileSync(doc, 'utf8');
    const re = /```exo\n([\s\S]*?)```(?:\s*```output\n([\s\S]*?)```)?/g;
    let m: RegExpExecArray | null;
    let n = 0;
    while ((m = re.exec(text))) {
      n++;
      const src = m[1]!;
      const expected = m[2];
      const name = `${path.basename(doc)} example #${n}`;
      if (expected !== undefined) {
        it(`${name} matches its documented output`, () => {
          const r = runSync(src, { random: () => 0.5 });
          expect(r.output).toBe(expected);
        });
      } else {
        it(`${name} parses`, () => {
          const c = check(src);
          expect(c.diagnostics.filter((d) => d.severity === 'error'), src).toEqual([]);
        });
      }
    }
  }
});
