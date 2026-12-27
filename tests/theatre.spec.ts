import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.use({ baseURL: 'http://localhost:5174', locale: 'en-IN' });

const TOLD = {
  thirsty: 'ఒక కాకికి బాగా దాహం వేసింది. దానికి ఒక కుండ కనిపించింది.',
  tooLow: 'కానీ నీళ్లు చాలా అడుగున ఉన్నాయి, అందలేదు.',
  pushed: 'ముందు కుండని తోసి చూసింది కానీ అది చాలా బరువుగా ఉంది.',
  stones: 'తర్వాత ఒక్కొక్క రాయి వేసింది, నీళ్లు పైకి వచ్చాయి.',
  drank: 'కాకి తాగేసింది.',
};

const table = (page: Page) => page.locator('.table');
const lit = (page: Page) => page.locator('[data-light="lit"]');

async function closeTheBook(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the book' }).click();
  await page.getByRole('button', { name: 'Close the book' }).click();
  await page.getByRole('button', { name: 'Type', exact: true }).click();
}

async function tell(page: Page, text: string) {
  await page.getByLabel(/Type what you remember|Your answer/).fill(text);
  await page.keyboard.press('Enter');
}

/** How different two pictures of the stage are: the share of points that changed clearly. */
const changed = (page: Page, before: string, after: string) =>
  page.evaluate(
    async ([one, two]) => {
      const points = async (source: string) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(source), (c) => c.charCodeAt(0))]));
        const canvas = new OffscreenCanvas(200, 150);
        const pen = canvas.getContext('2d')!;
        pen.drawImage(image, 0, 0, 200, 150);
        return pen.getImageData(0, 0, 200, 150).data;
      };
      const [a, b] = [await points(one!), await points(two!)];
      let count = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i]! - b[i]!) > 24) count++;
      return count / (a.length / 4);
    },
    [before, after],
  );

const stage = async (page: Page) => (await page.locator('.stage').screenshot()).toString('base64');

test('what is remembered stands up, what is forgotten stays down', async ({ page }) => {
  await closeTheBook(page);
  await expect(table(page)).toHaveAttribute('data-stage', 'true');
  await page.waitForTimeout(2_500);
  const empty = await stage(page);
  await tell(page, TOLD.thirsty);
  await expect(lit(page)).toHaveCount(2);
  await page.waitForTimeout(5_000);
  const first = await stage(page);
  expect(await changed(page, empty, first)).toBeGreaterThan(0.2);
  // Nothing happens on the stage for a sentence that is not on the page.
  await tell(page, 'కాకి ఆకులు వేసింది.');
  await page.waitForTimeout(2_500);
  await expect(lit(page)).toHaveCount(2);
  expect(await changed(page, first, await stage(page))).toBeLessThan(0.03);
});

test('no 3D on this device: the page is the same as before', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : (real as (...all: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
  await closeTheBook(page);
  await tell(page, TOLD.thirsty);
  await expect(lit(page)).toHaveCount(2);
  await expect(table(page)).toHaveAttribute('data-stage', 'false');
  await expect(page.locator('.stage')).toBeHidden();
});

test('the pictures of the theatre do not arrive: the page is the same as before', async ({ page }) => {
  await page.route('**/theatre/*', (route) => route.abort());
  await closeTheBook(page);
  await tell(page, TOLD.thirsty);
  await expect(lit(page)).toHaveCount(2);
  await expect(table(page)).toHaveAttribute('data-stage', 'false');
});

test('the graphics are lost in the middle: the lines go on lighting', async ({ page }) => {
  await closeTheBook(page);
  await expect(table(page)).toHaveAttribute('data-stage', 'true');
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas')!;
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await expect(table(page)).toHaveAttribute('data-stage', 'false');
  await tell(page, TOLD.stones);
  await expect(lit(page)).toHaveCount(2);
});

test('without motion everything stands at once, and nothing plays again at the end', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await closeTheBook(page);
  await expect(table(page)).toHaveAttribute('data-stage', 'true');
  await tell(page, TOLD.thirsty);
  await expect(lit(page)).toHaveCount(2);
  await page.waitForTimeout(1_500);
  const standing = await stage(page);
  await page.waitForTimeout(1_500);
  expect(await changed(page, standing, await stage(page))).toBeLessThan(0.01);
});

test('everything fits on one phone screen, and the picture and the film can be kept', async ({ page, browserName }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await closeTheBook(page);
  for (const text of [TOLD.thirsty, TOLD.tooLow, TOLD.stones, TOLD.drank]) {
    await tell(page, text);
    await page.waitForTimeout(400);
  }
  await expect(lit(page)).toHaveCount(6);
  await page.getByRole('button', { name: 'I am done' }).click();
  await tell(page, TOLD.pushed);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You told back the whole page.');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide).toBeLessThanOrEqual(0);

  const [picture] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save the picture' }).click()]);
  expect(picture.suggestedFilename()).toBe('recolo-crow.jpg');
  expect((await readFile(await picture.path())).length).toBeGreaterThan(60_000);

  if (browserName !== 'chromium') return;
  const [film] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.getByRole('button', { name: 'Save it as a film' }).click()]);
  expect(film.suggestedFilename()).toMatch(/^recolo-crow\.(mp4|webm)$/);
  expect((await readFile(await film.path())).length).toBeGreaterThan(150_000);
  await film.saveAs('/tmp/film-test.' + film.suggestedFilename().split('.').pop());
  await picture.saveAs('/tmp/picture-test.jpg');
});
