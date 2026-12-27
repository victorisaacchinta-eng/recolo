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

/** What the server says about a page of somebody's own book, without a server. */
const OWN: { text: string; idea: string }[] = [
  { text: 'बूढ़ी दादी हर शाम नीम के पेड़ के नीचे बैठती थी।', idea: 'the grandmother sat under a neem tree' },
  { text: 'పిల్లలు ఆమె చుట్టూ చేరి కథలు వినేవారు.', idea: 'the children listened to stories' },
  { text: 'One evening a peacock walked into the yard.', idea: 'a peacock came into the yard' },
  { text: 'It opened its tail and nobody said a word.', idea: 'it opened its tail' },
];

test('a page of my own book: its words are cut out of paper, and nobody can read them before', async ({ page }) => {
  const own = {
    id: 'own',
    title: 'The Peacock',
    credit: '',
    keyterms: ['peacock'],
    passages: OWN.map((one) => ({ ...one, question: { te: 'ఏమిటి?', hi: 'क्या?', en: 'What?' } })),
  };
  const reply = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const state = { mode: 'live', maySpeak: false, voices: '' };
  await page.route('**/api/state', (route) => route.fulfill(reply(state)));
  await page.route('**/api/read*', (route) => route.fulfill(reply({ job: 'job' })));
  await page.route('**/api/page', (route) => route.fulfill(reply({ page: own, own: 'sealed' })));
  await page.route('**/api/open', (route) => route.fulfill(reply({ ...state, ticket: 'ticket' })));
  await page.route('**/api/tell', (route) => {
    const { text } = route.request().postDataJSON() as { text: string };
    return route.fulfill(reply({ text, lit: text === 'peacock' ? [2] : [0, 1, 3], best: {}, wait: false, unknown: false }));
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the book' }).click();
  await page.locator('input[type=file]').first().setInputFiles('public/old-page.webp');
  await page.getByRole('button', { name: 'Close the book' }).click({ timeout: 30_000 });
  await expect(table(page)).toHaveAttribute('data-stage', 'true');
  await page.waitForTimeout(2_500);
  const empty = await stage(page);
  await tell(page, 'peacock');
  await page.waitForTimeout(3_500);
  const one = await stage(page);
  expect(await changed(page, empty, one)).toBeGreaterThan(0.08);
  await tell(page, 'everything else');
  await page.waitForTimeout(6_000);
  expect(await changed(page, one, await stage(page))).toBeGreaterThan(0.1);
  await page.screenshot({ path: 'test-results/own-page.png' });
  expect(errors).toEqual([]);
});

test('on a very small phone the question stands above the field, not behind it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await closeTheBook(page);
  await expect(table(page)).toHaveAttribute('data-stage', 'true');
  await tell(page, TOLD.thirsty);
  await expect(lit(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'I am done' }).click();
  await expect(page.locator('.asks')).toBeVisible();
  const hidden = () => page.evaluate(() => {
    const [question, bar] = ['.asks', '.now .handy'].map((one) => document.querySelector(one)!.getBoundingClientRect());
    return question!.bottom - bar!.top;
  });
  await expect.poll(hidden).toBeLessThan(1);
});
