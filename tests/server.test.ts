import { createServer } from 'node:http';
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { OpenReply, PageReply, ReadReply, StateReply, TellReply } from '../src/shared/api.js';
import type { Block, Outline } from '../src/shared/text.js';
import { RATE, toWav } from '../src/shared/wav.js';
import { CounterDown, counterFrom, type Counter } from '../src/server/counter.js';
import { crash, openBook, ownPage, pulse, read, say as sayAloud, state, tell, VOICES, type World } from '../src/server/recolo.js';
import { Problem } from '../src/server/problem.js';
import { sarvam, type Sarvam } from '../src/server/sarvam.js';
import { OLD_PAGE } from '../src/shared/pages.js';
import { POSTER } from './heard.js';
import { redis } from './redis.js';

const store = redis();
afterAll(() => store.close());

/** Said by a stranger. Must never turn up in a log, an alarm or an error. */
const MARK = 'zebra-marker-word';
const HOST = 'recolo.test';

const BLOCKS: Block[] = [
  { tag: 'header', order: 1, text: 'THE RIVER BANK 7' },
  { tag: 'section-title', order: 2, text: 'The Mole' },
  { tag: 'paragraph', order: 3, text: `The Mole had been working very hard all the morning, spring-clean-\ning his little home. First with brooms, then with dusters; then on ladders and steps and chairs, with a brush and a pail of whitewash.` },
  { tag: 'image', order: 4, text: 'A drawing of a mole with a brush' },
  { tag: 'paragraph', order: 5, text: 'Suddenly he flung down his brush on the floor. He bolted out of the house without even waiting to put on his coat.' },
  { tag: 'page-number', order: 6, text: '7' },
];
const about1 = (idea: string) => ({ idea, te: 'మోల్ ఏం చేశాడు?', hi: 'मोल ने क्या किया?', en: 'What did the Mole do?' });
const OUTLINE: Outline = {
  isProse: true,
  lines: ['the Mole was cleaning his home', 'he used brooms', 'he used a brush', 'he threw down his brush', 'he ran out without his coat'].map(about1),
  names: ['Mole', 'మోల్'],
};

const hears: Sarvam = {
  hear: async () => ({ words: `the crow drank ${MARK}`, language: 'en-IN' }),
  startReading: async () => 'job-1',
  reading: async () => BLOCKS,
  outline: async () => OUTLINE,
  judge: async (_state, questions) => Object.fromEntries(Object.keys(questions).map((name) => [name, name === 'idea_6' || name === 'gate' ? 0.97 : 0.03])),
  say: async (text) => new TextEncoder().encode(text),
};

let world: World;
let logged: string[];
let clock = Date.parse('2026-12-25T06:00:00Z');

beforeEach(async () => {
  await store.run('FLUSHDB');
  // The settings are kept for five seconds. Here every look at the clock is six later.
  world = { sarvam: hears, counter: store, version: 'test', now: () => (clock += 6_000) };
  await store.run('HSET', 'recolo:settings', 'live', 'on');
  logged = [];
  for (const way of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, way).mockImplementation((...all) => void logged.push(all.join(' ')));
  }
});

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const isForm = body instanceof FormData;
  return new Request(`https://${HOST}/api/${path}`, {
    method: 'POST',
    headers: {
      host: HOST,
      origin: `https://${HOST}`,
      'sec-fetch-site': 'same-origin',
      'x-real-ip': '203.0.113.7',
      ...(isForm ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    body: isForm ? body : JSON.stringify(body),
  });
}

async function look(headers = {}, link = '') {
  const reply = await state(world, new Request(`https://${HOST}/api/state${link && `?for=${link}`}`, { headers: { host: HOST, 'x-real-ip': '203.0.113.7', ...headers } }));
  expect(reply.headers.get('set-cookie')).toBeNull();
  return (await reply.json()) as StateReply;
}

async function close(page = 'crow', headers = {}, link?: string) {
  const reply = await openBook(world, post('open', { page, ...(link ? { link } : {}) }, headers));
  const cookie = reply.headers.get('set-cookie')?.split(';')[0] ?? '';
  return { status: reply.status, cookie, body: (await reply.json()) as OpenReply & { error?: string } };
}

const ALL = [0, 1, 2, 3, 4, 5, 6];
const about = (ticket: string, more = {}) => ({ ticket, before: '', lang: 'te', dark: ALL, ...more });

async function say(ticket: string, more: object) {
  const reply = await tell(world, post('tell', about(ticket, more)));
  return { status: reply.status, body: (await reply.json()) as TellReply & { error?: string } };
}

function spoken(ticket: string, seconds = 1, sound?: Uint8Array<ArrayBuffer>) {
  const form = new FormData();
  form.set('sound', new Blob([sound ?? toWav(new Float32Array(RATE * seconds))]));
  form.set('about', JSON.stringify(about(ticket)));
  return post('tell', form);
}

describe('practice mode', () => {
  beforeEach(() => {
    world = { version: 'test', now: Date.now };
  });

  test('works without key and counter, and says that it is practice', async () => {
    expect(await look()).toEqual({ mode: 'practice', maySpeak: false, voices: '' } satisfies StateReply);
    const { body } = await close();
    expect((await say(body.ticket, { text: 'కాకి తాగేసింది.' })).body).toMatchObject({ lit: [6], unknown: false });
    expect((await say(body.ticket, { text: 'హా, ఏంటి?' })).body).toMatchObject({ lit: [], unknown: false });
  });

  test('joins two pieces', async () => {
    const { body } = await close();
    const first = 'కాకి కుండలో';
    const reply = await say(body.ticket, { text: 'నీళ్లు అందలేదు.', before: 'దానికి ఒక కుండ కనిపించింది.' });
    expect(reply.body.lit).toEqual([1]);
    expect((await say(body.ticket, { text: `${first} ${MARK}` })).body).toMatchObject({ lit: [], unknown: true });
  });

  test('a question and then "yes" lights nothing', async () => {
    const { body } = await close();
    expect((await say(body.ticket, { text: 'అవును.', before: 'కాకి రాళ్లు వేసిందా?' })).body).toMatchObject({ lit: [], unknown: false });
  });

  test('judges a recorded answer', async () => {
    const { body } = await close();
    const answering = { idea: 3, shy: false };
    expect((await say(body.ticket, { text: 'తోసింది, కానీ చాలా బరువుగా ఉంది.', answering })).body).toMatchObject({ verdict: 'right', lit: [3] });
    expect((await say(body.ticket, { text: 'తోసింది.', answering })).body).toMatchObject({ verdict: 'more', lit: [] });
  });
});

describe('real calls stop when they should', () => {
  test('nothing is called until somebody switches it on in the counter', async () => {
    await store.run('DEL', 'recolo:settings');
    expect(await look()).toMatchObject({ mode: 'practice' });
  });

  test('the emergency switch', async () => {
    const { body } = await close();
    await store.run('HSET', 'recolo:settings', 'live', 'out');
    expect((await say(body.ticket, { text: 'the crow drank' })).body).toEqual({ error: 'lamp-out' });
    expect((await close()).body).toEqual({ error: 'lamp-out' });
  });

  test('no counter, no real call', async () => {
    const down: Counter = { run: async () => Promise.reject(new CounterDown()) };
    const judge = vi.fn(hears.judge);
    for (const counter of [down, undefined]) {
      world = { ...world, counter, sarvam: { ...hears, judge } };
      expect((await close()).body).toEqual({ error: 'lamp-out' });
      expect((await say('practice.crow', { text: 'the crow drank' })).body).toEqual({ error: 'lamp-out' });
      expect((await pulse(world)).status).toBe(503);
    }
    expect(judge).not.toHaveBeenCalled();
  });

  test('page six of one person is refused, the next person still gets one', async () => {
    await store.run('HSET', 'recolo:settings', 'visitorsPages', 5);
    let cookie = '';
    for (let i = 0; i < 5; i++) {
      const page = await close('crow', { cookie });
      expect(page.status).toBe(200);
      cookie = page.cookie;
    }
    expect(await close('crow', { cookie })).toMatchObject({ status: 429, body: { error: 'your-limit' } });
    expect((await close('crow')).status).toBe(200);
  });

  test('forty pages for one address, however many people say they are new', async () => {
    await store.run('HSET', 'recolo:settings', 'addressPages', 40);
    for (let i = 0; i < 40; i++) expect((await close()).status).toBe(200);
    expect((await close()).body).toEqual({ error: 'address-limit' });
    expect((await close('crow', { 'x-real-ip': '203.0.113.8' })).status).toBe(200);
  });

  test('a house with thousands of long addresses counts as one', async () => {
    await store.run('HSET', 'recolo:settings', 'addressPages', 3);
    for (const end of ['1', '2:3', 'ffff:1:2:3']) {
      expect((await close('crow', { 'x-real-ip': `2001:db8:1:2:0:${end}`.replace(':0:ffff', ':ffff') })).status).toBe(200);
    }
    expect((await close('crow', { 'x-real-ip': '2001:db8:1:2::9' })).body).toEqual({ error: 'address-limit' });
    expect((await close('crow', { 'x-real-ip': '2001:db8:1:3::9' })).status).toBe(200);
  });

  test('an empty purse of the visitors leaves the judges alone', async () => {
    const link = 'a-long-random-name-for-the-judges';
    await store.run('SET', `recolo:link:${link}`, 'judges');
    await store.run('SET', 'recolo:day:2026-12-25:visitors', 60_000_000);
    expect((await close()).body).toEqual({ error: 'lamp-out' });
    const judge = await close('crow', {}, link);
    expect(judge.status).toBe(200);
    expect((await say(judge.body.ticket, { text: 'the crow drank' })).body.lit).toEqual([6]);
    expect(Number(await store.run('GET', 'recolo:all:judges'))).toBeGreaterThan(0);
  });

  test('the daily total stops everybody', async () => {
    const { body } = await close();
    await store.run('SET', 'recolo:day:2026-12-25:total', 200_000_000);
    expect((await say(body.ticket, { text: 'the crow drank' })).body).toEqual({ error: 'lamp-out' });
  });

  test('speaking stops before typing does', async () => {
    const { body } = await close();
    await store.run('SET', 'recolo:day:2026-12-25:visitors', 54_000_000);
    expect(await (await tell(world, spoken(body.ticket))).json()).toEqual({ error: 'voice-rests' });
    expect((await say(body.ticket, { text: 'the crow drank' })).body.lit).toEqual([6]);
    expect((await close()).body).toMatchObject({ mode: 'live', maySpeak: false });
  });

  test('two hundred people at once cannot take more than there is', async () => {
    await store.run('HSET', 'recolo:settings', 'visitorsDay', 1);
    const pages = await Promise.all(Array.from({ length: 30 }, (_, i) => close('crow', { 'x-real-ip': `198.51.100.${i}` })));
    const all = await Promise.all(
      Array.from({ length: 200 }, (_, i) => tell(world, spoken(pages[i % 30]!.body.ticket, 3)).then((one) => one.status)),
    );
    const spent = Number(await store.run('GET', 'recolo:day:2026-12-25:visitors'));
    expect(all).toContain(429);
    expect(spent).toBeGreaterThan(500_000);
    expect(spent).toBeLessThanOrEqual(1_000_000);
  });

  test('a page cannot talk for ever', async () => {
    const { body } = await close();
    for (let i = 0; i < 9; i++) expect((await tell(world, spoken(body.ticket, 12))).status).toBe(200);
    expect(await (await tell(world, spoken(body.ticket, 12))).json()).toEqual({ error: 'page-limit' });
  });
});

describe('only our own page, only our own fields', () => {
  test('another website is refused', async () => {
    const foreign: Record<string, string>[] = [
      { origin: 'https://example.com' },
      { 'sec-fetch-site': 'cross-site' },
      { origin: 'null' },
      { origin: `https://${HOST}.example.com` },
    ];
    for (const headers of foreign) {
      expect((await openBook(world, post('open', { page: 'crow' }, headers))).status).toBe(400);
      expect((await tell(world, post('tell', about('x', { text: 'a b' }), headers))).status).toBe(400);
      expect((await crash(world, post('crash', { job: 'hear' }, headers))).status).toBe(400);
    }
  });

  test('a changed ticket or cookie is worth nothing', async () => {
    const { body, cookie } = await close();
    const [content, seal] = body.ticket.split('.') as [string, string];
    const changed = Buffer.from(Buffer.from(content, 'base64url').toString().replace('visitors', 'judges')).toString('base64url');
    expect((await say(`${changed}.${seal}`, { text: 'the crow drank' })).body).toEqual({ error: 'again' });
    expect((await say('practice.crow', { text: 'the crow drank' })).body).toEqual({ error: 'again' });

    const [inside, mark] = cookie.slice('recolo='.length).split('.') as [string, string];
    const other = Buffer.from(Buffer.from(inside, 'base64url').toString().replace('visitors', 'judges')).toString('base64url');
    const again = await close('crow', { cookie: `recolo=${other}.${mark}` });
    expect(Buffer.from(again.body.ticket.split('.')[0]!, 'base64url').toString()).toContain('visitors');
    // A guest seal is no page seal.
    expect((await say(cookie.slice('recolo='.length), { text: 'the crow drank' })).body).toEqual({ error: 'again' });
  });

  test('unknown, wrong and huge fields are refused', async () => {
    const { body } = await close();
    const wrong: object[] = [
      { text: 'a b', extra: 1 },
      { text: 'a b', lang: 'xx' },
      { text: 'a b', dark: [7] },
      { text: 'a b', dark: [1, 1] },
      { text: 'a b', dark: [] },
      { text: 'a b', dark: 'all' },
      { text: '   ' },
      { text: 12 },
      { text: 'a '.repeat(300) },
      { text: 'a b', before: 'x'.repeat(900) },
      { text: 'a b', answering: { idea: 3, shy: false, more: 1 } },
      { text: 'a b', answering: { idea: 9, shy: false } },
      { text: 'x'.repeat(20_000) },
    ];
    for (const one of wrong) expect((await say(body.ticket, one)).body, JSON.stringify(one).slice(0, 80)).toEqual({ error: 'refused' });
    expect((await openBook(world, post('open', { page: '__proto__' }))).status).toBe(400);
    expect((await openBook(world, post('open', [1]))).status).toBe(400);
  });

  test('sound has to be sound', async () => {
    const { body } = await close();
    const exe = new Uint8Array(4_000).fill(7);
    exe.set([0x4d, 0x5a]);
    expect((await tell(world, spoken(body.ticket, 1, exe))).status).toBe(400);
    expect((await tell(world, spoken(body.ticket, 13))).status).toBe(400);
    expect((await tell(world, spoken(body.ticket, 20))).status).toBe(400);
    expect((await tell(world, spoken(body.ticket, 2))).status).toBe(200);
  });
});

describe('a page from somebody\'s own book', () => {
  const JPEG = new Uint8Array(2_000).fill(1);
  JPEG.set([0xff, 0xd8, 0xff]);
  const photo = (bytes = JPEG, headers = {}, link = '') =>
    new Request(`https://${HOST}/api/read${link && `?for=${link}`}`, {
      method: 'POST',
      headers: { host: HOST, origin: `https://${HOST}`, 'x-real-ip': '203.0.113.7', 'content-type': 'application/octet-stream', ...headers },
      body: bytes,
    });
  const start = async (headers = {}, link = '') => {
    const reply = await read(world, photo(JPEG, headers, link));
    return { status: reply.status, cookie: reply.headers.get('set-cookie')?.split(';')[0] ?? '', body: (await reply.json()) as ReadReply & { error?: string } };
  };
  const fetchPage = async (job: string) => (await (await ownPage(world, post('page', { job }))).json()) as PageReply & { error?: string };
  const openOwn = async (own: string) => (await (await openBook(world, post('open', { page: 'own', own }))).json()) as OpenReply & { error?: string };

  test('from the photo to a line that lights up', async () => {
    let waits = 2;
    world = { ...world, sarvam: { ...hears, reading: async () => (waits-- > 0 ? undefined : BLOCKS), judge: async (_said, questions) => {
      // A page of somebody's own book is judged beside its own words.
      expect(questions.idea_3).toContain('supported by this line: "Suddenly he flung down his brush on the floor."?');
      return { gate: 0.98, idea_3: 0.97 };
    } } };
    const { job } = (await start()).body;
    expect(await fetchPage(job)).toEqual({});
    expect(await fetchPage(job)).toEqual({});
    const { page, own } = await fetchPage(job);
    expect(page!.title).toBe('The Mole');
    expect(page!.passages.map((one) => one.text)).toEqual([
      'The Mole had been working very hard all the morning, spring-cleaning his little home.',
      'First with brooms, then with dusters; then on ladders and steps and chairs,',
      'with a brush and a pail of whitewash.',
      'Suddenly he flung down his brush on the floor.',
      'He bolted out of the house without even waiting to put on his coat.',
    ]);
    const { ticket } = await openOwn(own!);
    const reply = await tell(world, post('tell', { ticket, own, text: 'He threw the brush down', before: '', lang: 'en', dark: [0, 1, 2, 3, 4] }));
    expect(((await reply.json()) as TellReply).lit).toEqual([3]);
    const aloud = await sayAloud(world, post('say', { ticket, own, idea: 2, lang: 'te', shy: false }));
    expect(await aloud.text()).toBe('మోల్ ఏం చేశాడు?');
  });

  test('an answer is judged beside the English question, and only against what was asked', async () => {
    const judge = vi.fn(async (_said: string, _questions: Record<string, string>): Promise<Record<string, number>> => ({ answer: 0.95 }));
    world = { ...world, sarvam: { ...hears, judge } };
    const { body } = await close();
    const text = 'కుండని తోసింది.';
    expect((await say(body.ticket, { text, dark: [3], answering: { idea: 3, shy: false } })).body).toMatchObject({ verdict: 'right', heard: 'te', lit: [3] });
    const [said, questions] = judge.mock.calls[0]!;
    expect(said).toBe(`Question: What did the crow try first, before the stones?\nAnswer: ${text}`);
    expect(questions.answer).toContain('the crow tried to push or tip the pot over?');
    await say(body.ticket, { text, dark: [3, 4], answering: { idea: 3, shy: true } });
    expect(judge.mock.calls.some(([state]) => state.startsWith('Question: What did the crow try first?\n'))).toBe(true);
  });

  test('an answer that tells more than was asked lights that too', async () => {
    world = { ...world, sarvam: { ...hears, judge: async (_said, questions): Promise<Record<string, number>> => {
      if (questions.answer) return { answer: 0.2 };
      expect(questions.idea_3).toBeUndefined();
      return { gate: 0.9, idea_4: 0.95 };
    } } };
    const { body } = await close();
    const reply = await say(body.ticket, { text: 'I forgot, but then it dropped stones', answering: { idea: 3, shy: false } });
    expect(reply.body).toMatchObject({ verdict: 'dark', lit: [4] });
  });

  test('the model gets a second try, but only one, and without it there is still a page', async () => {
    const gaps: Outline = { ...OUTLINE, lines: OUTLINE.lines.map((one, i) => (i === 1 ? undefined : one)) };
    const outline = vi.fn().mockResolvedValueOnce(gaps).mockResolvedValue(OUTLINE);
    world = { ...world, sarvam: { ...hears, outline } };
    const first = await fetchPage((await start()).body.job);
    expect(first.page!.passages[1]!.question.en).toBe('What did the Mole do?');
    outline.mockRejectedValue(new Problem('no-page')).mockClear();
    world = { ...world, sarvam: { ...hears, outline, startReading: async () => 'job-2' } };
    const second = await fetchPage((await start()).body.job);
    expect(outline).toHaveBeenCalledTimes(2);
    expect(second.page!.passages.map((one) => one.text)).toEqual(first.page!.passages.map((one) => one.text));
    expect(second.page!.passages[1]!.question.en).toBe('Do you remember what stood here?');
  });

  test('an empty purse is not hidden behind a plain page', async () => {
    world = { ...world, sarvam: { ...hears, outline: async () => { throw new Problem('lamp-out', 'credits'); } } };
    expect(await fetchPage((await start()).body.job)).toEqual({ error: 'lamp-out' });
  });

  test('a page that somebody made up or changed is refused', async () => {
    const { own } = await fetchPage((await start()).body.job);
    const { ticket } = await openOwn(own!);
    const [content, seal] = own!.split('.') as [string, string];
    const changed = Buffer.from(Buffer.from(content, 'base64url').toString().replace('The Mole had been working', 'anything I want to ask')).toString('base64url');
    for (const other of [`${changed}.${seal}`, 'x', undefined]) {
      expect((await openOwn(other as string)).error).toMatch(/again|refused/);
      const reply = await tell(world, post('tell', { ticket, own: other, text: 'a b', before: '', lang: 'en', dark: [0] }));
      expect(reply.status).toBeGreaterThanOrEqual(400);
    }
    // A sealed job is no sealed page.
    expect((await openOwn((await start()).body.job)).error).toBe('again');
  });

  test('every photo is counted before it is read, and the page knows beforehand how many are left', async () => {
    await store.run('HSET', 'recolo:settings', 'visitorsPhotos', 2);
    const startReading = vi.fn(async () => 'job-1');
    world = { ...world, sarvam: { ...hears, startReading } };
    expect((await look()).ownLeft).toBe(2);
    const { cookie } = await start();
    expect((await look({ cookie })).ownLeft).toBe(1);
    expect((await start({ cookie })).status).toBe(200);
    expect((await look({ cookie })).ownLeft).toBe(0);
    expect(await start({ cookie })).toMatchObject({ status: 429, body: { error: 'photo-limit' } });
    expect(startReading).toHaveBeenCalledTimes(2);
    expect(Number(await store.run('GET', 'recolo:all:visitors'))).toBe(1_120_000);
  });

  /** Nobody sends these many photos in one evening. Whoever judges Recolo must never stand before a closed door. */
  test('a judge: forty photos with the link, ten without it, whatever everybody else has used', async () => {
    const link = 'a-long-random-name-for-the-judges';
    await store.run('SET', `recolo:link:${link}`, 'judges');
    expect([(await look()).ownLeft, (await look({}, link)).ownLeft]).toEqual([10, 40]);
    // Visitors and we have used up everything that is ours for this day.
    await store.run('SET', 'recolo:day:2026-12-25:visitors', 60_000_000);
    await store.run('SET', 'recolo:day:2026-12-25:us', 32_000_000);
    await store.run('SET', 'recolo:day:2026-12-25:total', 92_000_000);
    expect([(await look()).ownLeft, (await look({}, link)).ownLeft]).toEqual([0, 40]);
    let cookie = '';
    for (let i = 0; i < 40; i++) {
      const one = await start({ cookie }, link);
      expect(one.status).toBe(200);
      cookie = one.cookie;
    }
    // The next judge at the same address.
    expect((await start({}, link)).status).toBe(200);
    expect(await start()).toMatchObject({ status: 429, body: { error: 'photo-limit' } });
  });

  test('a photo that is no page of a book does not count, five times a day', async () => {
    let job = 0;
    world = { ...world, sarvam: { ...hears, startReading: async () => `job-${++job}`, outline: async () => ({ ...OUTLINE, isProse: false }) } };
    let cookie = '';
    const left: (number | undefined)[] = [];
    for (let i = 0; i < 7; i++) {
      const one = await start({ cookie });
      cookie = one.cookie;
      // Asking twice gives it back once.
      for (let again = 0; again < 2; again++) expect(await fetchPage(one.body.job)).toEqual({ error: 'no-page' });
      left.push((await look({ cookie })).ownLeft);
    }
    expect(left).toEqual([10, 10, 10, 10, 10, 9, 8]);
    // The purse has paid for every one of them.
    expect(Number(await store.run('GET', 'recolo:all:visitors'))).toBe(7 * 560_000);
  });

  test('a photo that never reached Sarvam does not count, and neither does the old page that lies ready', async () => {
    world = { ...world, sarvam: { ...hears, startReading: async () => { throw new Problem('busy'); } } };
    const first = await read(world, photo());
    expect(await first.json()).toEqual({ error: 'busy' });
    const old = OLD_PAGE.passages.map((one) => one.text).join(' ');
    world = { ...world, sarvam: { ...hears, reading: async () => [{ tag: 'paragraph', order: 1, text: `DOWN THE RABBIT-HOLE. ${old}` }] } };
    const { cookie, body } = await start();
    expect((await look({ cookie })).ownLeft).toBe(9);
    expect((await fetchPage(body.job)).page).toBeDefined();
    expect((await look({ cookie })).ownLeft).toBe(10);
  });

  test('one photo gives one page, not a hundred', async () => {
    const outline = vi.fn(async () => OUTLINE);
    world = { ...world, sarvam: { ...hears, outline } };
    const { job } = (await start()).body;
    for (let i = 0; i < 6; i++) await fetchPage(job);
    expect(outline).toHaveBeenCalledTimes(3);
  });

  test('only pictures, and not too big ones', async () => {
    const exe = new Uint8Array(2_000).fill(7);
    exe.set([0x4d, 0x5a]);
    expect((await read(world, photo(exe))).status).toBe(400);
    const huge = new Uint8Array(4 * 1024 * 1024 + 1);
    huge.set([0xff, 0xd8, 0xff]);
    expect((await read(world, photo(huge))).status).toBe(400);
    expect((await read(world, photo(JPEG, { origin: 'https://example.com' }))).status).toBe(400);
  });

  test.each<[string, Partial<Sarvam>]>([
    ['a bill', { outline: async () => ({ ...OUTLINE, isProse: false }) }],
    ['a page in Hindi', { reading: async () => [{ tag: 'paragraph', order: 1, text: 'यह कहानी एक छोटे गाँव की है जहाँ एक बूढ़ा किसान रहता था। '.repeat(6) }] }],
    ['a poster', { reading: async () => [{ tag: 'paragraph', order: 1, text: POSTER }] }],
    ['hardly any words', { reading: async () => BLOCKS.slice(0, 2) }],
    ['a photo that cannot be read', { reading: async () => { throw new Problem('no-page'); } }],
  ])('%s: the page says kindly what it can read', async (_name, other) => {
    world = { ...world, sarvam: { ...hears, ...other } };
    expect(await fetchPage((await start()).body.job)).toEqual({ error: 'no-page' });
  });
});

test('nobody has to say which language they speak', async () => {
  const hear = vi.fn(hears.hear);
  world = { ...world, sarvam: { ...hears, hear } };
  const { body } = await close();
  const form = new FormData();
  form.set('sound', new Blob([toWav(new Float32Array(RATE))]));
  form.set('about', JSON.stringify({ ...about(body.ticket), lang: 'any' }));
  expect(await (await tell(world, post('tell', form))).json()).toMatchObject({ heard: 'en', lit: [6] });
  expect(hear.mock.calls[0]![1]).toBe('unknown');
  const typed = (text: string) => say(body.ticket, { text, lang: 'any' });
  expect((await typed('కాకి తాగేసింది.')).body.heard).toBe('te');
  expect((await typed('kaki tagesindi')).body.heard).toBeUndefined();
});

describe('questions read aloud', () => {
  const link = 'a-long-random-name-for-ourselves';
  const speaker = VOICES.te[0];
  const ask = (ticket: string, more = {}) => sayAloud(world, post('say', { ticket, idea: 3, lang: 'te', shy: false, speaker, ...more }));

  test('only for us, only our own questions, only our voices', async () => {
    await store.run('SET', `recolo:link:${link}`, 'us');
    const ours = (await close('crow', {}, link)).body.ticket;
    expect(await (await ask(ours)).text()).toBe('రాళ్లు వేయడానికి ముందు, కాకి ఏం చేయడానికి ప్రయత్నించింది?');
    expect(await (await ask(ours, { shy: true })).text()).toBe('కాకి మొదట ఏం ప్రయత్నించింది?');
    expect(Number(await store.run('GET', 'recolo:all:us'))).toBeGreaterThan(100_000);
    for (const more of [{ text: 'anything' }, { speaker: 'other' }, { idea: 0, shy: true }, { idea: 9 }]) {
      expect((await ask(ours, more)).status, JSON.stringify(more)).toBe(400);
    }
    expect((await ask((await close()).body.ticket)).status).toBe(400);
  });

  test('a whole page for the sound file: only for us, and only where the page is there in this language', async () => {
    await store.run('SET', `recolo:link:${link}`, 'us');
    const ours = (await close('crow', {}, link)).body.ticket;
    const text = await (await ask(ours, { whole: true })).text();
    expect(text).toMatch(/^కాకి, కుండ\. ఆ రోజు ఎండ బాగా ఉంది\..*ఎగిరిపోయింది\.$/);
    const alice = (await close('alice', {}, link)).body.ticket;
    expect((await ask(alice, { whole: true })).status).toBe(400);
    expect((await ask(alice, { whole: true, lang: 'en', speaker: VOICES.en[0] })).status).toBe(200);
    expect((await ask((await close()).body.ticket, { whole: true })).status).toBe(400);
  });
});

describe('nothing slips out', () => {
  const answers = (status: number) => async () => new Response(`{"error":"${MARK} provider text"}`, { status });
  const kinds: [string, typeof fetch, string, string | undefined][] = [
    ['key refused', answers(403), 'lamp-out', 'key'],
    ['no credits', answers(402), 'lamp-out', 'credits'],
    ['too many calls', answers(429), 'busy', undefined],
    ['Sarvam is full', answers(503), 'busy', undefined],
    ['Sarvam does not like it', answers(422), 'unheard', 'sarvam'],
    ['Sarvam is broken', answers(500), 'broken', 'sarvam'],
    ['no network', async () => Promise.reject(new Error(MARK)), 'slow', undefined],
    ['not JSON', async () => new Response(MARK), 'slow', undefined],
  ];

  test.each(kinds)('%s: only our own word goes out', async (_name, send, trouble, alarm) => {
    const { body } = await close();
    world = { ...world, sarvam: sarvam('secret-key-value', send) };
    for (const request of [post('tell', about(body.ticket, { text: `the crow ${MARK}` })), spoken(body.ticket)]) {
      const reply = await (await tell(world, request)).text();
      expect(JSON.parse(reply)).toEqual({ error: trouble });
    }
    const kept = JSON.stringify([
      ...(await Promise.all(((await store.run('KEYS', '*')) as string[]).filter((key) => key.startsWith('recolo:crash')).map(async (key) => (key === 'recolo:crashes' ? store.run('LRANGE', key, 0, -1) : store.run('GET', key))))),
      logged,
    ]);
    for (const secret of [MARK, 'secret-key-value', '203.0.113.7']) expect(kept).not.toContain(secret);
    expect(await (await pulse(world)).text()).toBe(alarm ? 'look' : 'ok');
    if (alarm) {
      const [line] = (await store.run('LRANGE', 'recolo:crashes', 0, 0)) as string[];
      expect(Object.keys(JSON.parse(line!))).toEqual(['time', 'job', 'word', 'version', 'count']);
      expect(JSON.parse(line!)).toMatchObject({ word: alarm, version: 'test' });
    }
  });

  test('a crash inside our own code', async () => {
    const { body } = await close();
    world = { ...world, sarvam: { ...hears, judge: async () => { throw new TypeError(MARK); } } };
    expect((await say(body.ticket, { text: `the crow ${MARK}` })).body).toEqual({ error: 'broken' });
    expect(logged.join()).not.toContain(MARK);
    expect(await (await pulse(world)).text()).toBe('look');
  });

  test('the counter keeps no word and no internet address', async () => {
    const { body } = await close();
    await tell(world, spoken(body.ticket));
    await say(body.ticket, { text: `the crow ${MARK}` });
    const keys = (await store.run('KEYS', '*')) as string[];
    const all = await Promise.all(keys.map(async (key) => [key, key === 'recolo:settings' ? '' : await store.run('GET', key)]));
    expect(JSON.stringify(all)).not.toMatch(new RegExp(`${MARK}|crow|203\\.0\\.113`));
    expect(logged).toEqual([]);
  });

  test('a browser can ring the bell, but not all day', async () => {
    for (let i = 0; i < 9; i++) expect((await crash(world, post('crash', { job: 'hear' }))).status).toBe(200);
    const lines = (await store.run('LRANGE', 'recolo:crashes', 0, -1)) as string[];
    expect(lines).toHaveLength(5);
    expect(JSON.parse(lines[0]!)).toMatchObject({ job: 'hear', word: 'browser', count: 5 });
    expect((await crash(world, post('crash', { job: MARK }))).status).toBe(400);
  });
});

test('the counter is reached the way Upstash wants it', async () => {
  const seen: (string | undefined)[] = [];
  let status = 200;
  const upstash = createServer(async (request, response) => {
    seen.push(request.headers.authorization);
    let body = '';
    for await (const part of request) body += part;
    response.writeHead(status);
    response.end(JSON.stringify({ result: await store.run(...(JSON.parse(body) as string[])) }));
  }).listen(0);
  const { port } = upstash.address() as { port: number };
  const env = { KV_REST_API_URL: `http://localhost:${port}`, KV_REST_API_TOKEN: 'right' };
  world = { ...world, counter: counterFrom(env) };
  const { body } = await close();
  expect((await say(body.ticket, { text: 'the crow drank' })).body.lit).toEqual([6]);
  expect(new Set(seen)).toEqual(new Set(['Bearer right']));
  status = 401;
  expect((await say(body.ticket, { text: 'the crow drank' })).body).toEqual({ error: 'lamp-out' });
  upstash.close();
  expect(counterFrom({})).toBeUndefined();
  expect(counterFrom({ KV_REST_API_URL: 'x' })).toBeUndefined();
});

test('Sarvam gets what it expects', async () => {
  const calls: { url: string; headers: Headers; body: BodyInit | null | undefined }[] = [];
  const api = sarvam('the-key', async (url, init) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers), body: init?.body });
    return Response.json(String(url).endsWith('to-speech') ? { audios: ['SUQz'] } : String(url).endsWith('systemone') ? { answers: { gate: { type: 'noul', noul: 0.5 }, odd: { noul: 7 } } } : { transcript: 'కాకి', language_code: 'te-IN' });
  });
  expect(await api.judge('said', { gate: 'G', odd: 'O', missing: 'M' })).toEqual({ gate: 0.5, odd: 0, missing: 0 });
  expect(await api.hear(toWav(new Float32Array(16)), 'te-IN', ['crow'])).toEqual({ words: 'కాకి', language: 'te-IN' });
  expect(new TextDecoder().decode(await api.say('కాకి', 'te-IN', 'one'))).toBe('ID3');
  expect(JSON.parse(String(calls[2]!.body))).toMatchObject({ model: 'bulbul:v4-flash', text: 'కాకి', language_code: 'te-IN', speaker: 'one', output_audio_codec: 'mp3' });
  expect(calls[0]!.headers.get('api-subscription-key')).toBe('the-key');
  expect(JSON.parse(String(calls[0]!.body))).toEqual({
    model: 'sarvam-prism',
    state: 'said',
    questions: { gate: { type: 'noul', instructions: 'G' }, odd: { type: 'noul', instructions: 'O' }, missing: { type: 'noul', instructions: 'M' } },
  });
  const form = calls[1]!.body as FormData;
  expect(Object.fromEntries([...form].filter(([name]) => name !== 'file'))).toEqual({
    model: 'saaras:v4',
    mode: 'codemix',
    language_code: 'te-IN',
    keyterms: '["crow"]',
  });
});
