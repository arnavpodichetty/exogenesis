import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import lzString from 'lz-string';

const { compressToEncodedURIComponent } = lzString;

/** Open the IDE with a program loaded through a shared link (which never auto-runs). */
async function open(page: Page, source?: string) {
  await page.goto('about:blank');
  await page.goto(source === undefined ? '/' : `/#code=${compressToEncodedURIComponent(source)}`);
  await expect(page.locator('.monaco-editor')).toBeVisible();
}

const output = (page: Page) => page.getByTestId('output');
const status = (page: Page) => page.getByTestId('status');

test('runs Hello World', async ({ page }) => {
  await open(page, 'Prelude\nShowbiz "Hello, World!"\nBlackout');
  await page.getByTestId('run').click();
  await expect(output(page)).toContainText('Hello, World!');
  await expect(status(page)).toHaveText('Blackout');
  await expect(page.getByTestId('instructions')).toContainText('instructions');
});

test('runs with the keyboard shortcut', async ({ page }) => {
  await open(page, 'Showbiz 6 Thought Contagion 7');
  await page.locator('.monaco-editor').click();
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(output(page)).toContainText('42');
});

test('loads and runs example programs', async ({ page }) => {
  await open(page);
  for (const [id, expected] of [
    ['fizzbuzz', 'FizzBuzz'],
    ['n-queens', '8 queens: 92 solutions'],
    ['brainfuck', 'Hello World!'],
    ['closures', '300'],
  ] as const) {
    await page.getByTestId('example-select').selectOption(id);
    await page.getByTestId('run').click();
    await expect(output(page)).toContainText(expected);
    await expect(status(page)).toHaveText(/Finished|Blackout/);
  }
});

test('example output matches the expected file', async ({ page }) => {
  await open(page);
  await page.getByTestId('example-select').selectOption('higher-order');
  await page.getByTestId('run').click();
  await expect(status(page)).toHaveText('Finished');
  const expected = readFileSync(new URL('../../../../examples/higher-order.expected', import.meta.url), 'utf8');
  expect((await output(page).locator('pre').innerText()).trimEnd()).toBe(expected.trimEnd());
});

test('shows syntax errors in the editor and the output', async ({ page }) => {
  await open(page, 'Hysteria Bliss\n    Showbiz 1\n');
  await expect(page.locator('.squiggly-error')).toHaveCount(1);
  await page.getByTestId('run').click();
  const card = page.getByTestId('error-card');
  await expect(card).toContainText('Eternally Missed');
  await expect(card).toContainText('Line 1, Column 1');
  await expect(card).toContainText('Take a Bow');
  await expect(status(page)).toHaveText('Error');
});

test('shows themed runtime errors with location and hint', async ({ page }) => {
  await open(page, 'New Born count Follow Me 0\nShowbiz counter');
  await page.getByTestId('run').click();
  const card = page.getByTestId('error-card');
  await expect(card).toContainText('Citizen Erased');
  await expect(card).toContainText('UndefinedVariableError');
  await expect(card).toContainText("Variable 'counter' has not been declared.");
  await expect(card).toContainText("Did you mean 'count'?");
});

test('Stop terminates an infinite loop', async ({ page }) => {
  await open(page, 'New Born n Follow Me 0\nEndlessly\n    Uprising n\nTake a Bow');
  await page.getByTestId('run').click();
  await expect(status(page)).toHaveText('Running…');
  await page.waitForTimeout(500);
  await page.getByTestId('stop').click();
  await expect(status(page)).toHaveText('Stopped');
  await expect(output(page)).toContainText('Stopped');
  // A fresh worker runs the next program.
  await page.getByTestId('example-select').selectOption('hello-world');
  await page.getByTestId('run').click();
  await expect(output(page)).toContainText('Hello, World!');
});

test('Stop works while a loop is printing', async ({ page }) => {
  await open(page, 'Endlessly\n    Showbiz "Uprising"\nTake a Bow');
  await page.getByTestId('run').click();
  await expect(output(page)).toContainText('Uprising');
  await page.getByTestId('stop').click();
  await expect(status(page)).toHaveText('Stopped');
});

test('interactive input with Screenager', async ({ page }) => {
  await open(page, 'New Born name Follow Me Screenager("Name? ")\nShowbiz "Hello,", name\nNew Born n Follow Me Uno(Screenager("Number? "))\nShowbiz n Thought Contagion 2');
  await page.getByTestId('run').click();
  await expect(status(page)).toHaveText('Waiting for input');
  await page.getByTestId('program-input').fill('Matt');
  await page.getByTestId('program-input').press('Enter');
  await page.getByTestId('program-input').fill('21');
  await page.getByTestId('program-input').press('Enter');
  await expect(output(page)).toContainText('Hello, Matt');
  await expect(output(page)).toContainText('42');
  await expect(status(page)).toHaveText('Finished');
});

test('shared links load without running', async ({ page }) => {
  await open(page, 'Showbiz "shared program ran"');
  await expect(page.getByTestId('notice')).toContainText('has not been run');
  await expect(page.locator('.view-lines')).toContainText('shared program ran');
  await page.waitForTimeout(500);
  await expect(output(page)).not.toContainText('shared program ran');
  await expect(status(page)).toHaveText('Ready');
});

test('malformed shared links are rejected safely', async ({ page }) => {
  await page.goto('/#code=%3Cscript%3Ealert(1)%3C/script%3E');
  await expect(page.getByTestId('notice')).toContainText('malformed');
  await expect(page.locator('.monaco-editor')).toBeVisible();
});

test('uploads and downloads .exo files', async ({ page }) => {
  await open(page);
  await page.getByTestId('upload').setInputFiles({ name: 'song.exo', mimeType: 'text/plain', buffer: Buffer.from('Showbiz "Uploaded Uprising"') });
  await expect(page.getByTestId('notice')).toContainText('Opened song.exo');
  await expect(page.locator('.view-lines')).toContainText('Uploaded Uprising');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  expect(download.suggestedFilename()).toBe('program.exo');
  const path = await download.path();
  expect(readFileSync(path!, 'utf8')).toBe('Showbiz "Uploaded Uprising"');
  await page.getByTestId('upload').setInputFiles({ name: 'evil.exe', mimeType: 'application/octet-stream', buffer: Buffer.from([0, 1, 2]) });
  await expect(page.getByTestId('notice')).toContainText('not a .exo file');
});

test('autosaves to local storage', async ({ page }) => {
  await open(page);
  await page.getByTestId('example-select').selectOption('towers-of-hanoi');
  await page.waitForTimeout(700);
  await page.goto('about:blank');
  await page.goto('/');
  await expect(page.locator('.view-lines')).toContainText('Towers of Hanoi');
});

test('docs search finds Hysteria for "while"', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Docs' }).click();
  await page.getByTestId('docs-search').fill('while');
  await expect(page.getByTestId('docs-keyword-hits')).toContainText('Hysteria');
});

test('autocomplete offers multi-word titles', async ({ page }) => {
  await open(page, '');
  await page.locator('.monaco-editor').click();
  await page.keyboard.type('Time Is Run');
  await expect(page.locator('.suggest-widget')).toContainText('Time Is Running Out');
});

test('The Handler pauses at a breakpoint and shows variables', async ({ page }) => {
  await open(page, 'New Born x Follow Me 41\nUprising x\nShowbiz x');
  // Click in the glyph margin of line 2 to set a breakpoint.
  const line2 = page.locator('.margin-view-overlays > div').nth(1);
  const box = await line2.boundingBox();
  await page.mouse.click(box!.x + 8, box!.y + box!.height / 2);
  await expect(page.locator('.muse-breakpoint')).toHaveCount(1);
  await page.getByRole('button', { name: 'Debug' }).click();
  await expect(status(page)).toHaveText('Paused (The Handler)');
  await expect(page.getByTestId('debugger')).toContainText('line 2');
  await expect(page.getByTestId('debugger')).toContainText('41');
  await page.getByTestId('debugger').getByRole('button', { name: 'Continue' }).click();
  await expect(status(page)).toHaveText('Finished');
  await page.getByRole('tab', { name: 'Output' }).click();
  await expect(output(page)).toContainText('42');
});
