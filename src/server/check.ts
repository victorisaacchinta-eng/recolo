import { LANGS, pageById, type Lang } from '../shared/pages.js';
import { tidy } from '../shared/rule.js';
import { MORE_TONGUES, TONGUES, tongueOf, type MoreTongue, type Tongue } from '../shared/tongues.js';
import { JOBS, Problem, type Job } from './problem.js';

/** The server takes only the fields it knows. Everything else is refused. */

export const MAX_JSON = 32 * 1024;
/** The page makes photos smaller before it sends them. Vercel takes no more than 4.5 MB. */
export const MAX_PHOTO = 4 * 1024 * 1024;
/** 12 seconds of sound are 384 KB. A little room for the form around it. */
export const MAX_SOUND = 460 * 1024;
export const MAX_SOUND_SECONDS = 12.6;
const MAX_WORDS = 400;
const MAX_BEFORE = 800;

const refuse = (): never => {
  throw new Problem('refused');
};

/** No other website can use our server from a browser. */
export function mustBeOurPage(request: Request): void {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') refuse();
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host;
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) refuse();
}

/** Stops reading as soon as it is too much, whatever the sender claims about the size. */
export async function readUpTo(request: Request, most: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get('content-length') ?? 0) > most) refuse();
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) {
      await reader.cancel();
      refuse();
    }
    parts.push(value);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

type Fields = Record<string, unknown>;

export function parseFields(text: string, allowed: readonly string[]): Fields {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    refuse();
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) refuse();
  for (const name of Object.keys(value as object)) if (!allowed.includes(name)) refuse();
  return value as Fields;
}

export async function readJson(request: Request, allowed: readonly string[]): Promise<Fields> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) refuse();
  return parseFields(new TextDecoder().decode(await readUpTo(request, MAX_JSON)), allowed);
}

export const field = {
  page(value: unknown) {
    return pageById(value) ?? refuse();
  },
  lang(value: unknown): Lang {
    return LANGS.includes(value as Lang) ? (value as Lang) : refuse();
  },
  ticket(value: unknown): string {
    return typeof value === 'string' && value.length > 0 && value.length <= 400 ? value : refuse();
  },
  /** A page or a job with our seal on it. */
  sealed(value: unknown): string {
    return typeof value === 'string' && value.length > 0 && value.length <= 24 * 1024 ? value : refuse();
  },
  tongueOrAny(value: unknown): Tongue | 'any' {
    return value === 'any' || TONGUES.includes(value as Tongue) ? (value as Tongue | 'any') : refuse();
  },
  moreTongue(value: unknown): MoreTongue {
    return MORE_TONGUES.includes(value as MoreTongue) ? (value as MoreTongue) : refuse();
  },
  /** Looks at the first bytes, not at the name of the file. */
  photo(bytes: Uint8Array): 'image/jpeg' | 'image/png' {
    const starts = (...marks: number[]) => marks.every((mark, i) => bytes[i] === mark);
    if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
    if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
    return refuse();
  },
  /** A name that stands behind ?for= in a link. */
  link(value: unknown): string {
    if (value === undefined || value === '') return '';
    return typeof value === 'string' && /^[\w-]{16,64}$/.test(value) ? value : refuse();
  },
  words(value: unknown): string {
    if (typeof value !== 'string' || value.length > MAX_WORDS) return refuse();
    return tidy(value.replace(/\p{Cc}/gu, ' ')) || refuse();
  },
  /** What a translation has to look like: short, a question, and in the letters of its language. */
  question(value: string, lang: MoreTongue): string {
    const text = tidy(value.replace(/\p{Cc}/gu, ' '));
    const letters = tongueOf(text);
    const right = letters === lang || (lang === 'mr' && letters === 'hi');
    if (!right || text.length > 240 || !text.endsWith('?')) throw new Problem('broken', 'sarvam');
    return text;
  },
  before(value: unknown): string {
    if (typeof value !== 'string' || value.length > MAX_BEFORE) return refuse();
    return tidy(value.replace(/\p{Cc}/gu, ' '));
  },
  dark(value: unknown, lines: number): number[] {
    if (!Array.isArray(value) || value.length === 0 || value.length > lines) return refuse();
    const right = value.every((one) => Number.isInteger(one) && one >= 0 && one < lines);
    return right && new Set(value).size === value.length ? (value as number[]) : refuse();
  },
  answering(value: unknown, lines: number): { idea: number; shy: boolean } | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== 'object' || value === null) return refuse();
    const { idea, shy, ...more } = value as Fields;
    if (Object.keys(more).length > 0 || typeof shy !== 'boolean') return refuse();
    return { idea: field.dark([idea], lines)[0]!, shy };
  },
  job(value: unknown): Job {
    return JOBS.includes(value as Job) ? (value as Job) : refuse();
  },
};
