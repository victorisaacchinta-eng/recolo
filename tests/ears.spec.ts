import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { RATE, toWav } from '../src/shared/wav.js';
import { EAR, NO_EARS, SAY, WAY_OUT } from '../src/ui/speech.js';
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
  // Five sentences with a pause between them, ten seconds of silence, one answer. The page asks after about six of them, later on a slow machine.
  voice([[3, false], ...Array.from({ length: 5 }, () => [[2, true], [1.3, false]] as [number, boolean][]).flat(), [9.5, false], [1.5, true], [30, false]]),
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
  await expect(page.locator('.state')).toHaveText(EAR.ready[lang]);
  // While somebody speaks, the page says so, and the words come back as they were understood.
  await expect(page.locator('.state')).toHaveText(EAR.hearing[lang], { timeout: 10_000 });
  await expect(page.locator('.state')).toHaveText(EAR.goOn[lang], { timeout: 30_000 });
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
  await expect(page.locator('.state')).toHaveText(NO_EARS['not-allowed'][lang]);
  await expect(page.getByText(WAY_OUT['not-allowed'][lang])).toBeVisible();
  await expect(page.getByRole('button', { name: EAR.again[lang] })).toBeVisible();
  await page.locator('#words').fill('కాకి తాగేసింది.');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-light=lit]')).toHaveCount(1);
  await context.close();
});

/** What is left of the screen while the browser shows its bars: a small Android phone, an iPhone SE, a common Android phone. */
for (const [width, height] of [[360, 560], [375, 553], [393, 680]] as const) {
  test(`${width} by ${height}: the scene, the page and the microphone stand on one screen`, async ({ browser }) => {
    const context = await browser.newContext({
      baseURL: 'http://localhost:5175', locale: 'en-IN', viewport: { width, height }, isMobile: true, hasTouch: true, permissions: ['microphone'],
    });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByText(SAY.yourVoice.en)).toBeAttached();
    await page.getByRole('button', { name: SAY.open.en }).tap();
    await page.getByRole('button', { name: SAY.close.en }).tap();
    await expect(page.locator('.table')).toHaveAttribute('data-stage', 'true');
    /** How much of the page lies behind the bar at the bottom, and where the scene begins. */
    const place = () =>
      page.evaluate(() => {
        const [stage, sheet, bar] = ['.stage', '.sheet', '.handy'].map((one) => document.querySelector(one)!.getBoundingClientRect());
        return { hidden: Math.round(sheet!.bottom - bar!.top), above: Math.round(stage!.top), bar: Math.round(bar!.bottom - innerHeight) };
      });
    const fits = async () => {
      await expect.poll(async () => (await place()).hidden, { timeout: 8_000 }).toBeLessThanOrEqual(12);
      expect((await place()).above).toBeGreaterThanOrEqual(0);
      expect(Math.abs((await place()).bar)).toBeLessThanOrEqual(1);
    };
    // On a slow machine the invented voice has begun before anybody looks. The order is tested further up, here only the room.
    await expect(page.locator('.state')).toHaveText(new RegExp([EAR.ready, EAR.goOn, EAR.hearing, EAR.heard].map((one) => one.en).join('|')));
    await expect(page.locator('.ear')).toBeInViewport({ ratio: 1 });
    await fits();
    await expect(page.locator('.said')).toBeInViewport({ ratio: 1, timeout: 15_000 });
    await expect(page.locator('.said .verdict')).toHaveText(EAR.found.en);
    await fits();
    await page.getByRole('button', { name: SAY.done.en }).tap();
    await expect(page.locator('.asks')).toBeInViewport({ ratio: 1, timeout: 15_000 });
    // The voice goes on speaking and can be quicker than the finger. Then its words were the answer, and the button is gone.
    await page.getByRole('button', { name: SAY.forgot.en }).tap({ timeout: 6_000 }).catch(() => undefined);
    await expect(page.locator('.result')).toBeInViewport({ ratio: 1, timeout: 25_000 });
    await fits();
    await context.close();
  });
}

test('the microphone is on but nothing arrives: the page says so', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'http://localhost:5175', locale: 'te-IN' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  });
  await page.goto('/');
  await page.getByRole('button', { name: SAY.open.te }).click();
  await page.getByRole('button', { name: SAY.close.te }).click();
  await expect(page.locator('.state')).toHaveText(EAR.ready.te);
  await expect(page.locator('.state')).toHaveText(EAR.nothing.te, { timeout: 15_000 });
  await expect(page.getByText(EAR.louder.te)).toBeVisible();
  await context.close();
});

test('another app holds the microphone: the page says it, and trying again works', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'http://localhost:5175', locale: 'hi-IN', permissions: ['microphone'] });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let tries = 0;
    navigator.mediaDevices.getUserMedia = (wanted) => (tries++ === 0 ? Promise.reject(new DOMException('', 'NotReadableError')) : real(wanted));
  });
  await page.goto('/');
  await page.getByRole('button', { name: SAY.open.hi }).click();
  await page.getByRole('button', { name: SAY.close.hi }).click();
  await expect(page.locator('.state')).toHaveText(NO_EARS['in-use'].hi);
  await page.getByRole('button', { name: EAR.again.hi }).click();
  await expect(page.locator('.state')).toHaveText(EAR.ready.hi);
  await context.close();
});

test('the page is heard until the book is closed', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'http://localhost:5174', locale: 'en-IN' });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: SAY.open.en }).click();
  await page.evaluate(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      (window as { voice?: HTMLMediaElement }).voice = this;
      return play.call(this);
    };
  });
  const voice = () => page.evaluate(() => { const { voice } = window as { voice?: HTMLAudioElement }; return voice && { file: new URL(voice.src).pathname, quiet: voice.paused, at: voice.currentTime }; });
  await page.getByRole('button', { name: SAY.listen.en }).click();
  await expect.poll(async () => (await voice())?.at ?? 0).toBeGreaterThan(0.2);
  expect(await voice()).toMatchObject({ file: '/voice/page/crow-en.mp3', quiet: false });
  await page.getByRole('button', { name: SAY.pause.en }).click();
  expect((await voice())!.quiet).toBe(true);
  await page.getByRole('button', { name: SAY.listen.en }).click();
  await expect.poll(async () => (await voice())!.quiet).toBe(false);
  await page.getByRole('button', { name: SAY.close.en }).click();
  await expect(page.locator('.table')).toHaveAttribute('data-phase', 'telling');
  expect((await voice())!.quiet).toBe(true);
  await context.close();
});
