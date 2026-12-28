import type { Counter } from './counter.js';

/**
 * Everything here can be changed in the counter at any moment, without
 * publishing: HSET recolo:settings live on
 * The numbers below only count while the counter says nothing else.
 */
export const SETTINGS_KEY = 'recolo:settings';

const START = {
  /** Credits for one day, everything together. More than the three purses of a day, so nobody can use up the judges' part. */
  dayTotal: 200,
  usAll: 100,
  usDay: 32,
  judgesAll: 500,
  judgesDay: 100,
  visitorsAll: 200,
  visitorsDay: 60,
  /** Pages for one person and day. */
  usPages: 200,
  judgesPages: 60,
  visitorsPages: 20,
  /** Photos of own pages for one person and day. */
  usPhotos: 60,
  judgesPhotos: 40,
  visitorsPhotos: 10,
  /** Photos that were no page of a book and are given back to one person, a day. The credits for them are gone. */
  freeMisses: 5,
  /** Visitors behind one internet address, a day. A whole college can share one. */
  addressPhotos: 40,
  addressPages: 100,
  /** Seconds of speech for one page. The page itself stops at 90. */
  pageSeconds: 110,
  /** Sentences for one page. */
  pageSentences: 60,
};

export type Numbers = typeof START;

export interface Settings extends Numbers {
  /** "on": real calls. "out": the emergency switch. Anything else: practice. */
  live: string;
  visitorsMaySpeak: boolean;
  voices: string;
}

let kept: { settings: Settings; until: number; from: Counter } | undefined;
const KEEP_MS = 5_000;

export async function readSettings(counter: Counter, now: number): Promise<Settings> {
  if (kept && kept.from === counter && now < kept.until) return kept.settings;
  const found = await counter.run('HGETALL', SETTINGS_KEY);
  const settings = parseSettings(found);
  kept = { settings, until: now + KEEP_MS, from: counter };
  return settings;
}

export function parseSettings(found: unknown): Settings {
  const map = new Map<string, string>();
  if (Array.isArray(found)) {
    for (let i = 0; i + 1 < found.length; i += 2) map.set(String(found[i]), String(found[i + 1]));
  }
  const numbers = { ...START };
  for (const name of Object.keys(START) as (keyof Numbers)[]) {
    const value = Number(map.get(name) ?? NaN);
    if (Number.isFinite(value) && value >= 0) numbers[name] = value;
  }
  const voices = map.get('voices') ?? '';
  return {
    ...numbers,
    live: map.get('live') ?? '',
    visitorsMaySpeak: map.get('visitorsMaySpeak') !== 'no',
    voices: /^[a-z]$/.test(voices) ? voices : '',
  };
}
