import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { RATE, toWav } from '../src/shared/wav.js';
import { NO_EARS, SAY } from '../src/ui/speech.js';
import { HEARD } from './heard.js';

/** Something that sounds a little like a voice: a low tone with its overtones, in syllables. */
function voice(parts: [seconds: number, loud: boolean][]): Uint8Array {
  const all: number[] = [];
  for (const [seconds, loud] of parts) {
    for (let i = 0; i < seconds * RATE; i++) {
      const t = i / RATE;
      const syllable = Math.max(0, Math.sin(2 * Math.PI * 3.5 * t)) ** 0.5;
      const pitch = 130 + 25 * Math.sin(2 * Math.PI * 0.9 * t);
      let sum = 0;
      for (let k = 1; k <= 12; k++) sum += Math.sin(2 * Math.PI * pitch * k * t) / k;
      all.push(loud ? 0.22 * syllable * sum : 0.0006 * (Math.random() - 0.5));
    }
  }
  return toWav(new Float32Array(all));
}

const file = fileURLToPath(new URL('../test-results/voice.wav', import.meta.url));
mkdirSync(fileURLToPath(new URL('../test-results', import.meta.url)), { recursive: true });
writeFileSync(
  file,
  // Five sentences with a pause between them, seven seconds of silence, one answer.
  voice([[3, false], ...Array.from({ length: 5 }, () => [[2, true], [1.3, false]] as [number, boolean][]).flat(), [6.5, false], [1.5, true], [30, false]]),
);

test.use({
  baseURL: 'http://localhost:5175',
  locale: 'en-IN',
  permissions: ['microphone'],
  launchOptions: {
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${file}%noloop`],
  },
});

test('speaks for a while, is asked, answers, and the lamp comes on', async ({ page }) => {
  const lang = 'en';
  const pieces: number[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/tell')) pieces.push(request.postDataBuffer()?.length ?? 0);
  });
  await page.goto('/');
  await expect(page.getByText(SAY.yourVoice[lang])).toBeVisible();
  await page.getByRole('button', { name: SAY.open[lang] }).click();
  await page.getByRole('button', { name: SAY.close[lang] }).click();
  await expect(page.locator('.listening')).toBeVisible();
  await expect(page.locator('[data-light=lit]')).toHaveCount(6, { timeout: 30_000 });
  await expect(page.getByText('రాళ్లు వేయడానికి ముందు, కాకి ఏం చేయడానికి ప్రయత్నించింది?')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(SAY.whole[lang])).toBeVisible({ timeout: 20_000 });
  expect(pieces).toHaveLength(HEARD.length);
});

test('without a microphone the page says what to do, and typing works', async ({ browser }) => {
  const lang = 'en';
  const context = await browser.newContext({ baseURL: 'http://localhost:5175' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await page.goto('/');
  await expect(page.getByText(SAY.yourVoice[lang])).toBeVisible();
  await page.getByRole('button', { name: SAY.open[lang] }).click();
  await page.getByRole('button', { name: SAY.close[lang] }).click();
  await expect(page.getByRole('alert')).toContainText(NO_EARS['not-allowed'][lang]);
  await page.locator('#words').fill('కాకి తాగేసింది.');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-light=lit]')).toHaveCount(1);
  await context.close();
});
