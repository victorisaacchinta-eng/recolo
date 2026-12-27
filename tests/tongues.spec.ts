import { expect, test } from '@playwright/test';
import { SAY } from '../src/ui/speech.js';

// The invented Sarvam behind this page puts every question into the same Tamil one.
test.use({ baseURL: 'http://localhost:5175', locale: 'en-IN' });

test('somebody chooses Tamil, is told that nobody checked it yet, and is asked in Tamil', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the book' }).click();
  await page.getByRole('combobox', { name: SAY.moreLanguages.en }).selectOption('ta');
  await expect(page.locator('.spoken')).toContainText('not yet checked by a native speaker');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Close the book' }).click();
  await page.getByRole('button', { name: 'Ask me' }).click();
  await expect(page.locator('.asks')).toHaveText('காகம் எதைப் பார்த்தது?');
  await expect(page.locator('.asks')).toHaveAttribute('lang', 'ta');
  // On a small phone the languages come back when the lamp is on again.
  await page.getByRole('button', { name: SAY.forgot.en }).click();
  await page.getByRole('button', { name: SAY.done.en }).click();
  // Whoever goes back to English gets everything in English again.
  await page.getByRole('radio', { name: 'English' }).check();
  await expect(page.locator('.more')).toContainText(SAY.moreLanguages.en);
});

test('practice does not offer what it cannot do', async ({ page }) => {
  await page.goto('http://localhost:5174/');
  await expect(page.locator('.practice')).toBeVisible();
  await expect(page.locator('.more')).toHaveCount(0);
});
