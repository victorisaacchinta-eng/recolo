import type { Mode, OpenReply, PageReply, ReadReply, StateReply, TellReply } from '../shared/api.js';
import { aloud, LANGS, OLD_PAGE, pageById, type Lang, type Page } from '../shared/pages.js';
import { isTooShort } from '../shared/rule.js';
import { FEWEST_WORDS, isLatin, langOf, linesOf, pageFrom, proseOf, runsOn, snippetsOf, type Outline } from '../shared/text.js';
import type { Trouble } from '../shared/words.js';
import { secondsOfWav } from '../shared/wav.js';
import { health, raiseAlarm } from './alarm.js';
import {
  field,
  MAX_PHOTO,
  MAX_SOUND,
  MAX_SOUND_SECONDS,
  mustBeOurPage,
  parseFields,
  readJson,
  readUpTo,
} from './check.js';
import { CounterDown, type Counter } from './counter.js';
import { judgeAnswer, judgeTelling } from './judge.js';
import { giveBack, openPage, pay, payForPhoto, photosLeft, PURSES, today, voiceHasRoom, type Guest, type Purse } from './limits.js';
import { practiceAnswer, practiceTelling } from './practice.js';
import { Problem, type Job } from './problem.js';
import type { Sarvam } from './sarvam.js';
import { newId, open, scramble, seal, secretOf } from './seal.js';
import { readSettings, type Settings } from './settings.js';

/** Everything the server touches outside itself. The tests bring their own. */
export interface World {
  sarvam?: Sarvam | undefined;
  counter?: Counter | undefined;
  version: string;
  now(): number;
}

/** Three voices for each language. One of them is chosen by ear. */
export const VOICES: Record<Lang, readonly string[]> = {
  te: ['sravani_te_companion', 'kavitha_te_conversation', 'charan_te_companion'],
  hi: ['roopa_hi_companion', 'suman_hi_companion', 'shalini_hi_companion'],
  en: ['sanchita_en_companion', 'aparna_en_companion', 'shubh_en_narration_gentle'],
};

const COOKIE = 'recolo';
const GUEST_HOURS = 24;
const PAGE_HOURS = 2;
const HOUR = 60 * 60 * 1000;

const STATUS: Partial<Record<Trouble, number>> = {
  refused: 400,
  again: 401,
  unheard: 422,
  'no-page': 422,
  'photo-limit': 429,
  'your-limit': 429,
  'address-limit': 429,
  'page-limit': 429,
  'voice-rests': 429,
  'lamp-out': 503,
  busy: 503,
  slow: 504,
};

interface PageTicket {
  id: string;
  page: string;
  purse: Purse;
  until: number;
}

/** A page from somebody's own book. Nothing of it is kept here, so it travels with the seal on it. */
interface OwnPage {
  page: Page;
  until: number;
}

interface GuestCookie {
  id: string;
  purse: Purse;
  until: number;
}

interface Now {
  mode: Mode;
  settings?: Settings;
}

/** No key: practice. Key, but the counter cannot be asked: no real call, whatever else is true. */
async function modeOf(world: World): Promise<Now> {
  if (!world.sarvam) return { mode: 'practice' };
  if (!world.counter) return { mode: 'out' };
  const settings = await readSettings(world.counter, world.now());
  return { mode: settings.live === 'on' ? 'live' : settings.live === 'out' ? 'out' : 'practice', settings };
}

function send(body: object, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

/**
 * The one place where an error leaves the server. Only our own code words go
 * out, and only the closed list of an alarm is written down.
 */
async function guarded(world: World, job: () => Job, work: () => Promise<Response>): Promise<Response> {
  let problem: Problem;
  try {
    return await work();
  } catch (error) {
    problem =
      error instanceof Problem
        ? error
        : error instanceof CounterDown
          ? new Problem('lamp-out', 'counter')
          : new Problem('broken', 'crash');
  }
  if (problem.alarm) await raiseAlarm(world.counter, job(), problem.alarm, world.version, world.now());
  return send({ error: problem.trouble }, STATUS[problem.trouble] ?? 500);
}

function cookieOf(request: Request): string {
  const all = request.headers.get('cookie') ?? '';
  return all.split('; ').find((one) => one.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
}

async function guestOf(world: World, counter: Counter, request: Request, link: string): Promise<{ guest: Guest; cookie: string }> {
  const secret = await secretOf(counter);
  const known = open<GuestCookie>(secret, 'guest', cookieOf(request));
  let id = known && known.until > world.now() ? known.id : newId();
  let purse: Purse = known && known.until > world.now() ? known.purse : 'visitors';
  if (link) {
    // The counter alone knows which purse a link belongs to.
    const found = await counter.run('GET', `recolo:link:${link}`);
    const named = PURSES.find((one) => one === found);
    if (named && named !== purse) {
      purse = named;
      id = newId();
    }
  }
  const until = world.now() + GUEST_HOURS * HOUR;
  const address = request.headers.get('x-real-ip') ?? 'none';
  const local = new URL(request.url).hostname === 'localhost' ? '' : ' Secure;';
  return {
    guest: { id, purse, address: await scramble(counter, address, today(world.now())) },
    cookie: `${COOKIE}=${seal(secret, 'guest', { id, purse, until } satisfies GuestCookie)}; Path=/api; HttpOnly;${local} SameSite=Strict; Max-Age=${GUEST_HOURS * 3600}`,
  };
}

const linkIn = (request: Request) => field.link(new URL(request.url).searchParams.get('for') ?? '');

/** GET /api/state: may we start, with what, and how many own pages are left today? */
export function state(world: World, request: Request): Promise<Response> {
  return guarded(world, () => 'judge', async () => {
    const { mode, settings } = await modeOf(world);
    const reply: StateReply = { mode, maySpeak: mode === 'live', voices: settings?.voices ?? '' };
    if (mode !== 'live') return send(reply);
    // Looking is not a visit, so no cookie is set here.
    const { guest } = await guestOf(world, world.counter!, request, linkIn(request));
    return send({ ...reply, ownLeft: await photosLeft(world.counter!, settings!, guest, world.now()) } satisfies StateReply);
  });
}

/** What a photo is known by while it is being read. */
interface PhotoJob {
  job: string;
  until: number;
  /** Who sent it and on which day, in case it has to be given back. */
  id: string;
  day: string;
}

/** The page that lies ready for people without a book. It is no page of their own. */
const isOldPage = (text: string) => OLD_PAGE.passages.some((line) => text.includes(line.text));

/** Which page is meant. An own page only counts with our seal, or strangers could use our key for their questions. */
async function pageOf(world: World, id: unknown, own: unknown): Promise<Page | undefined> {
  if (id !== 'own') return pageById(id);
  const found = open<OwnPage>(await secretOf(world.counter!), 'own', field.sealed(own));
  return found && found.until > world.now() ? found.page : undefined;
}

/** POST /api/read: a photo of a page arrives. Document AI needs a moment, so the page asks again. */
export function read(world: World, request: Request): Promise<Response> {
  return guarded(world, () => 'read', async () => {
    mustBeOurPage(request);
    const { mode, settings } = await modeOf(world);
    if (mode !== 'live') throw new Problem('lamp-out');
    const photo = await readUpTo(request, MAX_PHOTO);
    const type = field.photo(photo);
    const counter = world.counter!;
    const { guest, cookie } = await guestOf(world, counter, request, linkIn(request));
    const now = world.now();
    const refusal = await payForPhoto(counter, settings!, guest, now);
    if (refusal) throw new Problem(refusal);
    const { id } = guest;
    const day = today(now);
    let job: string;
    try {
      job = await world.sarvam!.startReading(photo, type);
    } catch (error) {
      await giveBack(counter, settings!, day, id);
      throw error;
    }
    const until = now + PAGE_HOURS * HOUR;
    return send({ job: seal(await secretOf(counter), 'job', { job, until, id, day } satisfies PhotoJob) } satisfies ReadReply, 200, { 'set-cookie': cookie });
  });
}

/** The model gets one more try. If it cannot help today, the page asks in a plainer way, but there is a page. */
async function outlined(sarvam: Sarvam, title: string, lines: string[]): Promise<Page> {
  let outline: Outline | undefined;
  for (let left = 2; left > 0; left--) {
    try {
      const next = await sarvam.outline(lines);
      outline ??= next;
      if (!next.isProse || next.lines.every(Boolean)) {
        outline = next;
        break;
      }
    } catch (error) {
      if (!(error instanceof Problem) || error.alarm) throw error;
    }
  }
  const page = pageFrom(title, lines, outline);
  if (!page) throw new Problem('no-page');
  return page;
}

/** POST /api/page: is the photo read? If it is, the lines and questions are made and the page is sealed. */
export function ownPage(world: World, request: Request): Promise<Response> {
  return guarded(world, () => 'read', async () => {
    mustBeOurPage(request);
    const fields = await readJson(request, ['job']);
    const { mode, settings } = await modeOf(world);
    if (mode !== 'live') throw new Problem('lamp-out');
    const counter = world.counter!;
    const secret = await secretOf(counter);
    const known = open<PhotoJob>(secret, 'job', field.sealed(fields.job));
    if (!known || known.until < world.now()) throw new Problem('again');

    // One photo was paid for one page. Asking again and again does not make new ones.
    const count = async (what: string) => {
      const key = `recolo:job:${known.job}:${what}`;
      const times = Number(await counter.run('INCR', key));
      await counter.run('EXPIRE', key, PAGE_HOURS * 3600);
      return times;
    };
    const doesNotCount = async () => {
      if ((await count('back')) === 1) await giveBack(counter, settings!, known.day, known.id);
    };
    if ((await count('asked')) > 120) throw new Problem('slow');
    try {
      const blocks = await world.sarvam!.reading(known.job);
      if (!blocks) return send({} satisfies PageReply);
      if ((await count('made')) > 3) throw new Problem('slow');

      const { title, text } = proseOf(blocks);
      if (text.split(' ').length < FEWEST_WORDS || !isLatin(text) || !runsOn(text)) throw new Problem('no-page');
      const { snippets, shortened } = snippetsOf(text);
      const page = await outlined(world.sarvam!, title, linesOf(snippets));
      if (isOldPage(text)) await doesNotCount();
      const own = seal(secret, 'own', { page, until: world.now() + GUEST_HOURS * HOUR } satisfies OwnPage);
      return send({ page, own, shortened } satisfies PageReply);
    } catch (error) {
      if (error instanceof Problem && error.trouble === 'no-page') await doesNotCount();
      throw error;
    }
  });
}

/** POST /api/open: somebody closed the book. Counts one page and gives a ticket for it. */
export function openBook(world: World, request: Request): Promise<Response> {
  return guarded(world, () => 'judge', async () => {
    mustBeOurPage(request);
    const fields = await readJson(request, ['page', 'own', 'link']);
    const link = field.link(fields.link);
    const { mode, settings } = await modeOf(world);
    if (mode === 'out') throw new Problem('lamp-out');
    const voices = settings?.voices ?? '';
    if (mode === 'practice') {
      return send({ mode, maySpeak: false, voices, ticket: `practice.${field.page(fields.page).id}` } satisfies OpenReply);
    }
    const page = await pageOf(world, fields.page, fields.own);
    if (!page) throw new Problem(fields.page === 'own' ? 'again' : 'refused');

    const counter = world.counter!;
    const { guest, cookie } = await guestOf(world, counter, request, link);
    const refusal = await openPage(counter, settings!, guest, world.now());
    if (refusal) throw new Problem(refusal);
    const maySpeak =
      (guest.purse !== 'visitors' || settings!.visitorsMaySpeak) &&
      (await voiceHasRoom(counter, settings!, guest.purse, world.now()));
    const ticket = seal(await secretOf(counter), 'page', {
      id: newId(),
      page: page.id,
      purse: guest.purse,
      until: world.now() + PAGE_HOURS * HOUR,
    } satisfies PageTicket);
    return send({ mode, maySpeak, voices, ticket } satisfies OpenReply, 200, { 'set-cookie': cookie });
  });
}

interface Told {
  ticket: string;
  text?: string;
  sound?: Uint8Array<ArrayBuffer>;
  fields: Record<string, unknown>;
}

const TELL_FIELDS = ['ticket', 'own', 'text', 'before', 'lang', 'dark', 'answering'];

/** Typed words come as JSON. Sound comes as a form with the same fields beside it. */
async function readTold(request: Request): Promise<Told> {
  if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
    const bytes = await readUpTo(request, MAX_SOUND);
    let form: FormData;
    try {
      form = await new Response(bytes, { headers: { 'content-type': request.headers.get('content-type')! } }).formData();
    } catch {
      throw new Problem('refused');
    }
    const [sound, about] = [form.get('sound'), form.get('about')];
    if (!(sound instanceof Blob) || typeof about !== 'string' || [...form.keys()].length !== 2) throw new Problem('refused');
    const fields = parseFields(about, TELL_FIELDS);
    if (fields.text !== undefined) throw new Problem('refused');
    return { ticket: field.ticket(fields.ticket), sound: new Uint8Array(await sound.arrayBuffer()), fields };
  }
  const fields = await readJson(request, TELL_FIELDS);
  return { ticket: field.ticket(fields.ticket), text: field.words(fields.text), fields };
}

/** POST /api/tell: one sentence, spoken or typed. Says which lines light up. */
export function tell(world: World, request: Request): Promise<Response> {
  let job: Job = 'judge';
  return guarded(world, () => job, async () => {
    mustBeOurPage(request);
    const told = await readTold(request);
    let lang = field.langOrAny(told.fields.lang);
    const { mode, settings } = await modeOf(world);
    if (mode === 'out') throw new Problem('lamp-out');

    let page: Page | undefined;
    let ticket: PageTicket | undefined;
    if (mode === 'practice') {
      page = pageById(told.ticket.replace(/^practice\./, ''));
    } else {
      ticket = open<PageTicket>(await secretOf(world.counter!), 'page', told.ticket);
      if (ticket && ticket.until > world.now()) page = await pageOf(world, ticket.page, told.fields.own);
    }
    if (!page) throw new Problem('again');

    const before = field.before(told.fields.before);
    const dark = field.dark(told.fields.dark, page.passages.length);
    const answering = field.answering(told.fields.answering, page.passages.length);

    let text = told.text ?? '';
    if (told.sound) {
      job = 'hear';
      const seconds = secondsOfWav(told.sound);
      if (!seconds || seconds > MAX_SOUND_SECONDS) throw new Problem('refused');
      if (!ticket) throw new Problem('voice-rests');
      const refusal = await pay(world.counter!, settings!, ticket, { seconds }, world.now());
      if (refusal) throw new Problem(refusal);
      const heard = await world.sarvam!.hear(told.sound, lang === 'any' ? 'unknown' : `${lang}-IN`, page.keyterms);
      text = field.before(heard.words.slice(0, 400));
      if (lang === 'any') lang = LANGS.find((one) => heard.language === `${one}-IN`) ?? 'any';
      if (!text) throw new Problem('unheard');
      job = 'judge';
    } else if (ticket) {
      const refusal = await pay(world.counter!, settings!, ticket, {}, world.now());
      if (refusal) throw new Problem(refusal);
      if (lang === 'any') lang = langOf(text) ?? 'any';
    }

    const nothing: TellReply = { text, ...(lang === 'any' ? {} : { heard: lang }), lit: [], best: {}, wait: false, unknown: false };

    if (answering) {
      const { idea, shy } = answering;
      const passage = page.passages[idea]!;
      const question = (shy ? passage.shyQuestion?.question : undefined) ?? passage.question;
      const answer = field.before(`${before} ${text}`);
      // Somebody who answers may tell more of the page in the same breath. That counts too.
      const others = dark.filter((line) => line !== idea);
      const more = others.length > 0 && !isTooShort(text);
      const [verdict, told] = ticket
        ? await Promise.all([
            judgeAnswer(world.sarvam!, passage.answer ?? passage.idea, question.en, answer),
            more ? judgeTelling(world.sarvam!, page, text, '', others, false) : undefined,
          ])
        : [await practiceAnswer(page, idea, text), more ? await practiceTelling(page, text, '', others, false) : undefined];
      return send({
        ...nothing,
        verdict: verdict ?? 'dark',
        unknown: verdict === undefined && told === undefined,
        lit: [...(verdict === 'right' ? [idea] : []), ...(told?.lit ?? [])],
        best: told?.best ?? {},
      } satisfies TellReply);
    }

    const short = isTooShort(text);
    if (short && !before && ticket) return send({ ...nothing, wait: true } satisfies TellReply);
    const judged = ticket
      ? await judgeTelling(world.sarvam!, page, text, before, dark, short)
      : await practiceTelling(page, text, before, dark, short);
    if (!judged) return send({ ...nothing, wait: short, unknown: !short } satisfies TellReply);
    return send({ ...nothing, ...judged, wait: short && judged.lit.length === 0 } satisfies TellReply);
  });
}

/**
 * POST /api/say: reads one of the questions aloud. For a page from somebody's
 * own book everybody may ask. The questions of our own pages were spoken
 * before, so there it is only for us, and only we can ask for one of our whole
 * pages, once, for the sound file. It never reads a text that somebody sends.
 */
export function say(world: World, request: Request): Promise<Response> {
  return guarded(world, () => 'ask', async () => {
    mustBeOurPage(request);
    const fields = await readJson(request, ['ticket', 'own', 'idea', 'lang', 'shy', 'speaker', 'whole']);
    const lang = field.lang(fields.lang);
    const { mode, settings } = await modeOf(world);
    if (mode !== 'live') throw new Problem('lamp-out');
    const ticket = open<PageTicket>(await secretOf(world.counter!), 'page', field.ticket(fields.ticket));
    const page = ticket && ticket.until > world.now() ? await pageOf(world, ticket.page, fields.own) : undefined;
    if (!ticket || !page) throw new Problem('again');
    if (ticket.purse !== 'us' && page.id !== 'own') throw new Problem('refused');

    const { idea, shy } = field.answering({ idea: fields.idea, shy: fields.shy }, page.passages.length)!;
    const passage = page.passages[idea]!;
    const question = (shy ? passage.shyQuestion?.question : passage.question)?.[lang];
    const text = fields.whole === true ? (ticket.purse === 'us' && page.id !== 'own' ? aloud(page, lang) : undefined) : question;
    const speaker = fields.speaker === undefined ? VOICES[lang][0] : VOICES[lang].find((one) => one === fields.speaker);
    if (!text || !speaker) throw new Problem('refused');
    const refusal = await pay(world.counter!, settings!, ticket, { letters: text.length }, world.now());
    if (refusal) throw new Problem(refusal);
    const sound = await world.sarvam!.say(text, `${lang}-IN`, speaker);
    return new Response(sound, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
  });
}

/** POST /api/crash: something broke in somebody's browser. Only which job. */
export function crash(world: World, request: Request): Promise<Response> {
  return guarded(world, () => 'judge', async () => {
    mustBeOurPage(request);
    const fields = await readJson(request, ['job']);
    const job = field.job(fields.job);
    if (world.counter) {
      // One person cannot ring the bell all day.
      const address = await scramble(world.counter, request.headers.get('x-real-ip') ?? 'none', today(world.now()));
      const key = `recolo:day:${today(world.now())}:rings:${address}`;
      const rings = Number(await world.counter.run('INCR', key));
      await world.counter.run('EXPIRE', key, 3 * 24 * 60 * 60);
      if (rings > 5) return send({});
    }
    await raiseAlarm(world.counter, job, 'browser', world.version, world.now());
    return send({});
  });
}

/** GET /api/health: one word for the watcher outside. Never calls Sarvam. */
export async function pulse(world: World): Promise<Response> {
  const word = await health(world.counter, world.sarvam !== undefined);
  return new Response(word, {
    status: word === 'ok' ? 200 : 503,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
