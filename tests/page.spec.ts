import { expect, test, type Page } from '@playwright/test';
import { TROUBLE } from '../src/shared/words.js';
import { BAD_PHOTO, EAR, SAY } from '../src/ui/speech.js';

/** Practice mode, exactly as it runs without a key. */
test.use({ baseURL: 'http://localhost:5174', locale: 'en-IN' });

let trouble: string[];
test.beforeEach(({ page }) => {
  trouble = [];
  page.on('pageerror', (error) => trouble.push(String(error)));
  // Safari does not know this word for the keyboard and says so. It goes on without it.
  page.on('console', (message) => message.type() === 'error' && !message.text().includes('interactive-widget') && trouble.push(message.text()));
  page.on('dialog', (dialog) => trouble.push(dialog.message()));
});
test.afterEach(() => expect(trouble).toEqual([]));

const UNKNOWN: Record<string, string> = SAY.unknown;

const lit = (page: Page) =>
  page.locator('[data-light=lit]').evaluateAll((all) => all.map((one) => Number((one as HTMLElement).dataset.line)));

async function type(page: Page, words: string) {
  await page.locator('#words').fill(words);
  await page.keyboard.press('Enter');
  await expect(page.locator('.now, .notes').getByText(words, { exact: true }).last()).toBeVisible();
}

/** Every visit begins with the closed book under the lamp. */
async function open(page: Page) {
  await page.goto('/');
  await page.locator('.handy .main').click();
}

async function close(page: Page) {
  await open(page);
  await page.getByRole('button', { name: 'Close the book' }).click();
  await page.getByRole('button', { name: SAY.type.en, exact: true }).click();
}

test('only what was said lights up', async ({ page }) => {
  await close(page);
  expect(await lit(page)).toEqual([]);
  await type(page, 'హా, ఏంటి?');
  expect(await lit(page)).toEqual([]);
  await type(page, 'కాకి తాగేసింది.');
  expect(await lit(page)).toEqual([6]);
});

test('in the dark no word of the page can be read, seen or heard', async ({ page }) => {
  await close(page);
  await page.waitForTimeout(1_200);
  const sheet = page.locator('.sheet');
  const colours = await sheet.evaluate((one) => {
    const canvas = one.querySelector('canvas')!;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return { open: data.filter((value, i) => i % 4 === 3 && value < 255).length, words: [...one.querySelectorAll('.text span')].map((span) => getComputedStyle(span).color) };
  });
  expect(colours.open).toBe(0);
  expect(new Set(colours.words)).toEqual(new Set(['rgba(0, 0, 0, 0)']));
  await expect(page.locator('.text span:not([aria-hidden=true])')).toHaveCount(0);
});

test('the whole way: one line is missing, the page asks for it, the lamp comes on', async ({ page }) => {
  await close(page);
  await type(page, 'ఒక కాకికి బాగా దాహం వేసింది. దానికి ఒక కుండ కనిపించింది.');
  await type(page, 'కానీ నీళ్లు చాలా అడుగున ఉన్నాయి, అందలేదు.');
  await type(page, 'తర్వాత ఒక్కొక్క రాయి వేసింది, నీళ్లు పైకి వచ్చాయి.');
  await type(page, 'కాకి తాగేసింది.');
  await page.getByRole('button', { name: 'I am done' }).click();
  await expect(page.getByText('What did the crow try first, before the stones?')).toBeVisible();
  await type(page, 'తోసింది.');
  await expect(page.getByText('Yes. Say a little more.')).toBeVisible();
  await page.locator('#words').fill('తోసింది, కానీ చాలా బరువుగా ఉంది.');
  await page.keyboard.press('Enter');
  await expect(page.getByText('You told back the whole page.')).toBeVisible();
  expect((await lit(page)).length).toBe(7);
  // The button names the next page, and that page stands there only once.
  await expect(page.getByRole('button', { name: 'How far away is the storm?' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Next: How far away is the storm?' }).click();
  await expect(page.getByRole('heading', { name: 'How far away is the storm?' })).toBeVisible();
});

test('every offered sentence of practice mode works, in every language and on every page', async ({ page }) => {
  // Nine times the whole way.
  test.slow();
  for (const title of ['The Crow and the Pitcher', 'How far away is the storm?', 'Down the Rabbit-Hole']) {
    for (const lang of ['te', 'hi', 'en']) {
      await open(page);
      if (!title.includes('Crow')) await page.getByRole('button', { name: title }).click();
      await page.locator(`input[value=${lang}]`).check();
      await page.locator('.handy .main').click();
      for (let i = 0; i < 12; i++) {
        const offers = page.locator('.recorded button');
        expect(await page.locator('.hint').allTextContents()).not.toContain(UNKNOWN[lang]);
        if ((await page.locator('.result').count()) > 0 || (await offers.count()) === 0) break;
        const words = (await offers.first().textContent())!;
        await offers.first().click();
        await expect(page.locator('.recorded button').getByText(words, { exact: true })).toHaveCount(0);
      }
      expect((await lit(page)).length, `${title}, ${lang}`).toBeGreaterThanOrEqual(3);
    }
  }
});

for (const [width, height] of [[320, 500], [360, 560], [393, 680], [820, 1100]] as const) {
  test(`${width} by ${height}: a tap anywhere on the closed book opens it`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await context.newPage();
    // The middle, the lion, near the corners, and the edge of the pages: people do not aim at a button here.
    for (const [x, y] of [[0.5, 0.5], [0.14, 0.12], [0.82, 0.1], [0.14, 0.8], [0.97, 0.5]] as const) {
      await page.goto('/');
      const book = (await page.locator('.book').boundingBox())!;
      await page.touchscreen.tap(book.x + book.width * x, book.y + book.height * y);
      await expect(page.locator('.table')).toHaveAttribute('data-phase', 'reading');
      await expect(page.getByRole('heading', { name: 'The Crow and the Pitcher' })).toBeVisible();
    }
    await context.close();
  });
}

test('the letters over a forgotten line go home when it lights, and none is left in full light', async ({ page }) => {
  await close(page);
  const letters = page.locator('.asleep b');
  await expect(letters.first()).toBeAttached();
  await expect(page.locator('.asleep')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.asleep b[data-home="true"]')).toHaveCount(0);
  await type(page, 'కాకి తాగేసింది.');
  const home = page.locator('.asleep b[data-home="true"]');
  await expect(home).not.toHaveCount(0);
  await expect(home.first()).toHaveCSS('opacity', '0');
  expect(await letters.count()).toBeGreaterThan(await home.count());
  for (let i = 0; i < 2; i++) await page.locator('.actions .second').click();
  await expect(page.locator('.table')).toHaveAttribute('data-phase', 'end');
  await expect(page.locator('.asleep')).toBeHidden();
});

/** With the bars of the browser: a small phone, a long one, and an iPhone. The last one is the smallest that we could find. */
for (const [width, height] of [[360, 640], [360, 740], [390, 780], [360, 560]] as const) {
  test(`${width} by ${height}: the first screen says what this is, and that there is more`, async ({ browser }) => {
    for (const lang of ['en', 'te', 'hi'] as const) {
      const context = await browser.newContext({ baseURL: 'http://localhost:5174', locale: `${lang}-IN`, viewport: { width, height } });
      const page = await context.newPage();
      await page.goto('/');
      await expect(page.locator('.languages')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.start')).toBeInViewport({ ratio: 1 });
      const further = page.getByRole('button', { name: SAY.others[lang] });
      const under = (one: string) => page.evaluate((one) => document.querySelector(one)!.getBoundingClientRect().bottom - document.querySelector('.handy')!.getBoundingClientRect().top, one);
      for (const name of [SAY.open[lang], SAY.others[lang]]) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.photo-button')).toBeInViewport({ ratio: 1 });
      // The buttons do not stand on the book.
      expect(await under('.book')).toBeLessThanOrEqual(1);
      await further.click();
      await expect(page.locator('.others')).toBeInViewport({ ratio: 1 });
      await page.locator('.others button').nth(1).click();
      await expect(page.locator('.sheet .title')).toHaveText('Down the Rabbit-Hole');
      await expect(page.locator('.intro h1')).toHaveText(SAY.inEnglish[lang]);
      // The first page is there from its first word to its last.
      await page.locator('.others button').first().click();
      await expect(page.locator('.sheet .title')).not.toHaveText('Down the Rabbit-Hole');
      await expect.poll(() => under('.sheet .text')).toBeLessThanOrEqual(2);
      await context.close();
    }
  });
}

test('the closed book opens with the keyboard as well', async ({ page }) => {
  for (const key of ['Enter', 'Space']) {
    await page.goto('/');
    const book = page.getByRole('button', { name: SAY.closedBook.en });
    for (let i = 0; i < 8 && !(await book.evaluate((one) => one === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(book).toBeFocused();
    await page.keyboard.press(key);
    await expect(page.locator('.table')).toHaveAttribute('data-phase', 'reading');
    await expect(page.locator('.margin h1')).toBeFocused();
    // Open, it is a page to read and not a button any more.
    await expect(book).toHaveCount(0);
  }
});

test('the closed book opens where it stood, and the lamp is a switch too', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cloth')).toBeVisible();
  await expect(page.locator('.verso')).toBeHidden();
  const shut = (await page.locator('.book').boundingBox())!;
  await page.locator('.shade').click();
  await expect(page.locator('.table')).toHaveAttribute('data-phase', 'reading');
  const open = (await page.locator('.book').boundingBox())!;
  expect(open.width).toBeGreaterThan(shut.width);
  // Quicker than the cover: the lines still have to be measured where they will lie.
  await page.locator('.handy .main').click();
  await page.getByRole('button', { name: SAY.type.en, exact: true }).click();
  await type(page, 'కాకి తాగేసింది.');
  await page.waitForTimeout(3_000);
  const seen = await page.locator('.sheet').evaluate((sheet) => {
    const canvas = sheet.querySelector('canvas')!;
    const around = sheet.getBoundingClientRect();
    const light = (line: number) => {
      const box = sheet.querySelector(`[data-line="${line}"]`)!.getClientRects()[0]!;
      const [x, y] = [(box.left + box.width / 2 - around.left) / 4, (box.top + box.height / 2 - around.top) / 4];
      return 255 - canvas.getContext('2d')!.getImageData(Math.round(x), Math.round(y), 1, 1).data[3]!;
    };
    return { lit: light(6), dark: light(1) };
  });
  expect(seen.lit).toBeGreaterThan(200);
  expect(seen.dark).toBeLessThan(10);
});

test('without motion nothing turns, and everything is still there', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.start h1')).toHaveText(SAY.todo.en);
  await page.locator('.handy .main').click();
  await expect(page.getByRole('heading', { name: 'The Crow and the Pitcher' })).toBeVisible();
  await page.locator('.handy .main').click();
  await expect(page.locator('.cover')).toBeHidden();
  await context.close();
});

test('typed code stays text', async ({ page }) => {
  await close(page);
  const code = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  await type(page, code);
  await expect(page.locator('.said .words')).toHaveText(code);
  await expect(page.locator('.margin img, .margin script')).toHaveCount(0);
});

for (const width of [1440, 1024, 768, 390, 320]) {
  test(`nothing sticks out at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 800 ? 800 : 780 });
    await page.goto('/');
    await expect(page.getByRole('button', { name: SAY.open.en })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.start h1')).toBeInViewport({ ratio: 1 });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(await wide()).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: SAY.open.en }).click();
    await expect(page.getByRole('button', { name: 'Close the book' })).toBeInViewport({ ratio: 1 });
    expect(await wide()).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Close the book' }).click();
    await page.locator('.recorded button').first().click();
    expect(await wide()).toBeLessThanOrEqual(0);
    await expect(page.getByRole('button', { name: 'I am done' })).toBeInViewport({ ratio: 1 });
  });
}

test('on a phone the result is the first thing in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page);
  await page.getByRole('button', { name: 'Close the book' }).click();
  await page.locator('.recorded button').first().click();
  await expect(page.locator('.said .words')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'I am done' }).click();
  await expect(page.locator('.asks')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'I do not remember' }).click();
  await expect(page.locator('.result')).toBeInViewport({ ratio: 1 });
});

test('everything works with the keyboard alone', async ({ page }) => {
  await page.goto('/');
  for (let i = 0; i < 8 && !(await page.getByRole('button', { name: SAY.open.en }).evaluate((one) => one === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('.margin h1')).toBeFocused();
  for (let i = 0; i < 8 && !(await page.getByRole('button', { name: 'Close the book' }).evaluate((one) => one === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: SAY.type.en, exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#words')).toBeFocused();
});

test('without the server the page still says something kind', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await open(page);
  await page.getByRole('button', { name: 'Close the book' }).click();
  await expect(page.getByRole('alert')).toHaveText('Something broke on our side, not on yours. Please try once more.');
  trouble = trouble.filter((one) => !one.includes('ERR_FAILED'));
});

/** Makes photos of the old page the way they go wrong in real life. */
async function photo(page: Page, change: { lean?: number; dark?: number; blur?: number; empty?: boolean; sideways?: boolean }) {
  const bytes = await page.evaluate(async (how) => {
    const picture = await createImageBitmap(await (await fetch('/old-page.webp')).blob());
    const [width, height] = how.sideways ? [2000, 1500] : [1500, 2000];
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#9a7a58';
    pen.fillRect(0, 0, width, height);
    pen.translate(width / 2, height / 2);
    pen.rotate(((how.lean ?? 0) * Math.PI) / 180 + (how.sideways ? Math.PI / 2 : 0));
    if (!how.empty) pen.drawImage(picture, -520, -855, 1040, 1710);
    pen.resetTransform();
    if (how.blur) {
      // Shrinking and stretching blurs in every browser.
      const small = Object.assign(document.createElement('canvas'), { width: width / how.blur, height: height / how.blur });
      small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height);
      pen.drawImage(small, 0, 0, width, height);
    }
    if (how.dark) {
      pen.fillStyle = `rgb(0 0 0 / ${how.dark})`;
      pen.fillRect(0, 0, width, height);
    }
    return [...new Uint8Array(await (await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob!), 'image/jpeg', 0.85))).arrayBuffer())];
  }, change);
  return { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(bytes) };
}

test.describe('a photo of a page', () => {
  for (const [name, change, sentence] of [
    ['straight', {}, SAY.practiceRead.en],
    ['crooked', { lean: 13 }, SAY.practiceRead.en],
    ['held sideways', { sideways: true }, SAY.practiceRead.en],
    ['taken in the dark', { dark: 0.85 }, BAD_PHOTO.dark.en],
    ['shaky', { blur: 9 }, BAD_PHOTO.blurred.en],
    ['only the table', { empty: true }, BAD_PHOTO['no-lines'].en],
  ] as const) {
    test(name, async ({ page }) => {
      await page.goto('/');
      const file = await photo(page, change);
      await page.locator('input[type=file]').first().setInputFiles(file);
      await expect(page.locator('h1').getByText(sentence)).toBeVisible({ timeout: 15_000 });
    });
  }

  test('no picture at all', async ({ page }) => {
    await open(page);
    await page.locator('input[type=file]').first().setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('MZ not a picture') });
    await expect(page.getByText(BAD_PHOTO['not-a-picture'].en)).toBeVisible();
  });

  test('the place where it was taken does not leave the phone, and nothing is sent in practice mode', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (request) => request.method() === 'POST' && sent.push(request.url()));
    await open(page);
    await page.locator('input[type=file]').first().setInputFiles(await photo(page, {}));
    await expect(page.getByText(SAY.practiceRead.en)).toBeVisible({ timeout: 15_000 });
    expect(sent).toEqual([]);
  });
});

/** A page that is connected, with an invented server. */
async function connected(page: Page, left: () => number, refuse: { error: string; status: number }) {
  const answer = (body: object, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/state', (route) => route.fulfill(answer({ mode: 'live', maySpeak: false, voices: '', ownLeft: left() })));
  await page.route('**/api/read', (route) => route.fulfill(refuse.status === 429 ? answer({ error: refuse.error }, 429) : answer({ job: 'job' })));
  await page.route('**/api/page', (route) => route.fulfill(answer({ error: refuse.error }, refuse.status)));
}

test('a poster is no page: it does not count, and our page is one press away', async ({ page }) => {
  await connected(page, () => 4, { error: 'no-page', status: 422 });
  await page.goto('/');
  await expect(page.locator('.photo-button')).toContainText('4 pages left today');
  await page.locator('input[type=file]').first().setInputFiles(await photo(page, {}));
  await expect(page.getByText(SAY.readingTakes.en)).toBeVisible();
  await expect(page.locator('h1').getByText(TROUBLE['no-page'].en)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(SAY.notCounted.en)).toBeVisible();
  await page.getByRole('button', { name: SAY.ourPage.en }).click();
  await expect(page.getByRole('heading', { name: 'The Crow and the Pitcher' })).toBeVisible();
  trouble = trouble.filter((one) => !one.includes('422'));
});

test('after the last photo of the day nobody is asked for another one', async ({ page }) => {
  let left = 1;
  await connected(page, () => left, { error: 'photo-limit', status: 429 });
  await page.goto('/');
  const file = await photo(page, {});
  await expect(page.locator('.photo-button')).toContainText('1 page left today');
  left = 0;
  await page.locator('input[type=file]').first().setInputFiles(file);
  await expect(page.locator('h1').getByText(TROUBLE['photo-limit'].en)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await page.getByRole('button', { name: SAY.ourPage.en }).click();
  await expect(page.getByText(SAY.noneLeft.en)).toBeVisible();
  trouble = trouble.filter((one) => !one.includes('429'));
});

test('from the photo of the old page to the whole page lit', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: SAY.oldPage.en }).click();
  await expect(page.getByText(SAY.readingIt.en)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Down the Rabbit-Hole' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: SAY.close.en }).click();
  for (let i = 0; i < 8 && (await page.locator('.result').count()) === 0; i++) {
    const offers = page.locator('.recorded button');
    // The first sentence lights something. Of the answers, the last one is right.
    if (await offers.count()) await ((await page.locator('.asks').count()) ? offers.last() : offers.first()).click();
    else await page.getByRole('button', { name: SAY.done.en }).click();
    await page.waitForTimeout(400);
  }
  await expect(page.getByText(SAY.whole.en)).toBeVisible();
});

test('somebody who only reads Telugu finds a way without one English sentence', async ({ page }) => {
  await open(page);
  await page.locator('input[value=te]').check();
  await expect(page.getByRole('heading', { name: 'కాకి, కుండ' })).toBeVisible();
  const words = await page.locator('.name, .above, .sheet .title, .sheet .text, .handy, .small').allInnerTexts();
  const english = words.join(' ').match(/[A-Za-z]{3,}/g) ?? [];
  expect(new Set(english.filter((one) => !['Recolo', 'English', 'Sarvam'].includes(one)))).toEqual(new Set());
  await page.getByRole('button', { name: SAY.close.te }).click();
  await page.locator('.recorded button').first().click();
  await expect(page.locator('[data-light=lit]').first()).toContainText('కాకి');
});

test('a phone in Telugu opens in Telugu, and the English page is one press away', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'te-IN', viewport: { width: 360, height: 740 } });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.start h1')).toHaveText(SAY.todo.te);
  await page.getByRole('button', { name: SAY.open.te }).click();
  await expect(page.getByRole('heading', { name: 'కాకి, కుండ' })).toBeVisible();
  const other = page.getByRole('button', { name: SAY.readEnglish.te });
  await expect(other).toBeInViewport();
  await other.click();
  await expect(page.getByRole('heading', { name: 'The Crow and the Pitcher' })).toBeVisible();

  await page.getByRole('button', { name: SAY.close.te }).click();
  await expect(page.getByText(EAR.practice.te)).toBeInViewport({ ratio: 1 });
  await page.locator('.recorded button').first().click();
  // The moment of the light is never out of sight, however small the phone.
  await expect(page.locator('[data-light=lit]').first()).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-light=lit]').last()).toBeInViewport({ ratio: 1 });
  await context.close();
});

test('stuck? the page asks one small thing', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: SAY.close.en }).click();
  await page.getByRole('button', { name: SAY.helpMe.en }).click();
  await expect(page.locator('.asks')).toBeVisible();
  await page.locator('.recorded button').last().click();
  await expect(page.locator('[data-light=lit]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: SAY.done.en })).toBeVisible();
});
