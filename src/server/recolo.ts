import type { AskReply, Mode, OpenReply, PageReply, ReadReply, StateReply, TellReply } from '../shared/api.js';
import { pageById, type Page } from '../shared/pages.js';
import { isTooShort } from '../shared/rule.js';
import { FEWEST_WORDS, isLatin, linesOf, pageFrom, proseOf, snippetsOf, type Outline } from '../shared/text.js';
import { TONGUES, tongueOf, type MoreTongue, type Tongue } from '../shared/tongues.js';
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
import { openPage, pay, payForPhoto, PURSES, today, voiceHasRoom, type Guest, type Purse } from './limits.js';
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

/** Three voices for each language of the page, one of them is chosen by ear. One for each of the others. */
export const VOICES: Record<Tongue, readonly string[]> = {
  te: ['sravani_te_companion', 'kavitha_te_conversation', 'charan_te_companion'],
  hi: ['roopa_hi_companion', 'suman_hi_companion', 'shalini_hi_companion'],
  en: ['sanchita_en_companion', 'aparna_en_companion', 'shubh_en_narration_gentle'],
  ta: ['meenakshi_ta_narration'],
  kn: ['chaitra_kn_conversation'],
  ml: ['nimisha_ml_companion'],
  mr: ['ishita_mr_conversational'],
  bn: ['roopa_bn_conversational'],
  gu: ['pooja_gu_conversational'],
  pa: ['anand_pa_conversation'],
  od: ['rashmita_or_companion'],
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

/** A question in another language, as we put it. It travels with the seal on it, so nobody can have other words read aloud. */
interface Asked {
  text: string;
  lang: MoreTongue;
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

/** GET /api/state: may we start, and with what? */
export function state(world: World): Promise<Response> {
  return guarded(world, () => 'judge', async () => {
    const { mode, settings } = await modeOf(world);
    return send({ mode, maySpeak: mode === 'live', voices: settings?.voices ?? '' } satisfies StateReply);
  });
}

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
    const link = field.link(new URL(request.url).searchParams.get('for') ?? '');
    const { guest, cookie } = await guestOf(world, world.counter!, request, link);
    const refusal = await payForPhoto(world.counter!, settings!, guest, world.now());
    if (refusal) throw new Problem(refusal);
    const job = await world.sarvam!.startReading(photo, type);
    const until = world.now() + PAGE_HOURS * HOUR;
    return send({ job: seal(await secretOf(world.counter!), 'job', { job, until }) } satisfies ReadReply, 200, { 'set-cookie': cookie });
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
    const { mode } = await modeOf(world);
    if (mode !== 'live') throw new Problem('lamp-out');
    const counter = world.counter!;
    const secret = await secretOf(counter);
    const known = open<{ job: string; until: number }>(secret, 'job', field.sealed(fields.job));
    if (!known || known.until < world.now()) throw new Problem('again');

    // One photo was paid for one page. Asking again and again does not make new ones.
    const atMost = async (what: string, most: number) => {
      const key = `recolo:job:${known.job}:${what}`;
      const times = Number(await counter.run('INCR', key));
      await counter.run('EXPIRE', key, PAGE_HOURS * 3600);
      if (times > most) throw new Problem('no-page');
    };
    await atMost('asked', 120);
    const blocks = await world.sarvam!.reading(known.job);
    if (!blocks) return send({} satisfies PageReply);
    await atMost('made', 3);

    const { title, text } = proseOf(blocks);
    if (text.split(' ').length < FEWEST_WORDS || !isLatin(text)) throw new Problem('no-page');
    const { snippets, shortened } = snippetsOf(text);
    const page = await outlined(world.sarvam!, title, linesOf(snippets));
    const own = seal(secret, 'own', { page, until: world.now() + GUEST_HOURS * HOUR } satisfies OwnPage);
    return send({ page, own, shortened } satisfies PageReply);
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
    let lang = field.tongueOrAny(told.fields.lang);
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
      if (lang === 'any') lang = TONGUES.find((one) => heard.language === `${one}-IN`) ?? 'any';
      if (!text) throw new Problem('unheard');
      job = 'judge';
    } else if (ticket) {
      const refusal = await pay(world.counter!, settings!, ticket, {}, world.now());
      if (refusal) throw new Problem(refusal);
      if (lang === 'any') lang = tongueOf(text) ?? 'any';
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

const QUESTION_KEPT = 30 * 24 * 60 * 60;

/**
 * POST /api/ask: one of the questions in a language that the page does not
 * speak. Questions of our own pages are kept, they are ours. A question about
 * somebody's own book is not kept.
 */
export function ask(world: World, request: Request): Promise<Response> {
  return guarded(world, () => 'ask', async () => {
    mustBeOurPage(request);
    const fields = await readJson(request, ['ticket', 'own', 'idea', 'lang', 'shy']);
    const lang = field.moreTongue(fields.lang);
    const { mode, settings } = await modeOf(world);
    if (mode !== 'live') throw new Problem('lamp-out');
    const counter = world.counter!;
    const secret = await secretOf(counter);
    const ticket = open<PageTicket>(secret, 'page', field.ticket(fields.ticket));
    const page = ticket && ticket.until > world.now() ? await pageOf(world, ticket.page, fields.own) : undefined;
    if (!ticket || !page) throw new Problem('again');

    const { idea, shy } = field.answering({ idea: fields.idea, shy: fields.shy }, page.passages.length)!;
    const passage = page.passages[idea]!;
    const question = (shy ? passage.shyQuestion?.question : passage.question)?.en;
    if (!question) throw new Problem('refused');
    const key = page.id === 'own' ? undefined : `recolo:asked:${lang}:${question}`;
    let text = key ? String((await counter.run('GET', key)) ?? '') : '';
    if (!text) {
      const refusal = await pay(counter, settings!, ticket, { letters: question.length }, world.now());
      if (refusal) throw new Problem(refusal);
      text = field.question(await world.sarvam!.translate(question, `${lang}-IN`), lang);
      if (key) await counter.run('SET', key, text, 'EX', QUESTION_KEPT);
    }
    const asked = seal(secret, 'asked', { text, lang, until: world.now() + PAGE_HOURS * HOUR } satisfies Asked);
    return send({ text, asked } satisfies AskReply);
  });
}

/**
 * POST /api/say: reads one of the questions aloud. For a page from somebody's
 * own book everybody may ask. The questions of our own pages were spoken
 * before, so there it is only for us, or for a question that we just put into
 * another language. It never reads a text that somebody sends.
 */
export function say(world: World, request: Request): Promise<Response> {
  return guarded(world, () => 'ask', async () => {
    mustBeOurPage(request);
    const fields = await readJson(request, ['ticket', 'own', 'idea', 'lang', 'shy', 'speaker', 'asked']);
    const { mode, settings } = await modeOf(world);
    if (mode !== 'live') throw new Problem('lamp-out');
    const secret = await secretOf(world.counter!);
    const ticket = open<PageTicket>(secret, 'page', field.ticket(fields.ticket));
    if (!ticket || ticket.until < world.now()) throw new Problem('again');
    const aloud = async (text: string, lang: Tongue, speaker = VOICES[lang][0]!) => {
      const refusal = await pay(world.counter!, settings!, ticket, { letters: text.length }, world.now());
      if (refusal) throw new Problem(refusal);
      const sound = await world.sarvam!.say(text, `${lang}-IN`, speaker);
      return new Response(sound, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
    };
    if (fields.asked !== undefined) {
      const asked = open<Asked>(secret, 'asked', field.sealed(fields.asked));
      if (!asked || asked.until < world.now()) throw new Problem('refused');
      return aloud(asked.text, asked.lang);
    }

    const lang = field.lang(fields.lang);
    const page = await pageOf(world, ticket.page, fields.own);
    if (!page) throw new Problem('again');
    if (ticket.purse !== 'us' && page.id !== 'own') throw new Problem('refused');

    const { idea, shy } = field.answering({ idea: fields.idea, shy: fields.shy }, page.passages.length)!;
    const passage = page.passages[idea]!;
    const text = (shy ? passage.shyQuestion?.question : passage.question)?.[lang];
    const speaker = fields.speaker === undefined ? VOICES[lang][0] : VOICES[lang].find((one) => one === fields.speaker);
    if (!text || !speaker) throw new Problem('refused');
    return aloud(text, lang, speaker);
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
