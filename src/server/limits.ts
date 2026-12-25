import type { Counter } from './counter.js';
import type { Settings } from './settings.js';

/** Every kind of guest has an own purse, so nobody can spend the credits of the judges. */
export type Purse = 'us' | 'judges' | 'visitors';
export const PURSES: readonly Purse[] = ['us', 'judges', 'visitors'];

/** Money is counted in millionths of a credit, because Redis adds whole numbers. */
export const MILLION = 1_000_000;
export const COST = {
  /** Saaras: 0.49 for a minute. */
  second: 8_200,
  /** Prism: about 0.002 for one sentence. Counted double to stay on the safe side. */
  judge: 4_000,
  /** Bulbul: 2 for a thousand letters. */
  letter: 2_000,
  /** Document AI 0.50 for a page, Sarvam 105B about 0.03 for the lines and questions. */
  photo: 560_000,
} as const;

/** Speaking stops at nine tenths of a purse. The last tenth is for people who type. */
const FOR_TYPING = 0.1;

const DAY_KEPT = 3 * 24 * 60 * 60;
const PAGE_KEPT = 2 * 60 * 60;

interface Limit {
  key: string;
  /** Has to fit under the limit, or nothing is counted at all. */
  need: number;
  add: number;
  limit: number;
  keepSeconds: number;
}

/**
 * Looks at every limit first and counts only if all of them have room.
 * It runs inside the counter as one step, so two people pressing at the same
 * moment cannot both take the last place.
 */
const CHECK_THEN_ADD = `
for i = 1, #KEYS do
  local used = tonumber(redis.call('GET', KEYS[i]) or '0')
  if used + tonumber(ARGV[i * 4 - 3]) > tonumber(ARGV[i * 4 - 1]) then return i end
end
for i = 1, #KEYS do
  local add, keep = tonumber(ARGV[i * 4 - 2]), tonumber(ARGV[i * 4])
  if add > 0 then
    redis.call('INCRBY', KEYS[i], add)
    if keep > 0 then redis.call('EXPIRE', KEYS[i], keep) end
  end
end
return 0`;

/** Returns the first limit without room, or undefined after everything was counted. */
async function take(counter: Counter, limits: Limit[]): Promise<number | undefined> {
  const answer = await counter.run(
    'EVAL',
    CHECK_THEN_ADD,
    limits.length,
    ...limits.map((one) => one.key),
    ...limits.flatMap((one) => [one.need, one.add, Math.round(one.limit), one.keepSeconds]),
  );
  const first = Number(answer);
  return first === 0 ? undefined : first - 1;
}

/** The day in India, because that is where the credits and most guests are. */
export function today(now: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

function purseLimits(settings: Settings, purse: Purse, day: string, need: number, add: number, share = 1): Limit[] {
  const money = (credits: number) => credits * MILLION * share;
  return [
    { key: `recolo:day:${day}:total`, need, add, limit: money(settings.dayTotal), keepSeconds: DAY_KEPT },
    { key: `recolo:day:${day}:${purse}`, need, add, limit: money(settings[`${purse}Day`]), keepSeconds: DAY_KEPT },
    { key: `recolo:all:${purse}`, need, add, limit: money(settings[`${purse}All`]), keepSeconds: 0 },
  ];
}

export interface Guest {
  id: string;
  purse: Purse;
  /** Scrambled internet address, different every day. */
  address: string;
}

export type Refusal = 'your-limit' | 'photo-limit' | 'address-limit' | 'page-limit' | 'voice-rests' | 'lamp-out';

/** Counts one page for this person. Refuses early when the purse could not carry a whole page. */
export async function openPage(counter: Counter, settings: Settings, guest: Guest, now: number): Promise<Refusal | undefined> {
  const day = today(now);
  const pageNeeds = 20 * COST.judge;
  const blocked = await take(counter, [
    { key: `recolo:day:${day}:guest:${guest.id}`, need: 1, add: 1, limit: settings[`${guest.purse}Pages`], keepSeconds: DAY_KEPT },
    {
      key: `recolo:day:${day}:address:${guest.address}`,
      need: 1,
      add: 1,
      limit: guest.purse === 'us' ? settings.usPages : settings.addressPages,
      keepSeconds: DAY_KEPT,
    },
    ...purseLimits(settings, guest.purse, day, pageNeeds, 0),
  ]);
  if (blocked === undefined) return undefined;
  return blocked === 0 ? 'your-limit' : blocked === 1 ? 'address-limit' : 'lamp-out';
}

/** Counts a photo of an own page, with everything that is needed to read it. */
export async function payForPhoto(counter: Counter, settings: Settings, guest: Guest, now: number): Promise<Refusal | undefined> {
  const day = today(now);
  const blocked = await take(counter, [
    { key: `recolo:day:${day}:photos:${guest.id}`, need: 1, add: 1, limit: settings[`${guest.purse}Photos`], keepSeconds: DAY_KEPT },
    { key: `recolo:day:${day}:photos:${guest.address}`, need: 1, add: 1, limit: guest.purse === 'us' ? settings.usPhotos : settings.addressPhotos, keepSeconds: DAY_KEPT },
    ...purseLimits(settings, guest.purse, day, COST.photo, COST.photo, 1 - FOR_TYPING),
  ]);
  if (blocked === undefined) return undefined;
  return blocked === 0 ? 'photo-limit' : blocked === 1 ? 'address-limit' : 'lamp-out';
}

/** What one call to Sarvam uses: seconds of speech, letters to be read aloud, or neither for typed words. */
export interface Use {
  seconds?: number;
  letters?: number;
}

/** Counts a call before it is made. */
export async function pay(
  counter: Counter,
  settings: Settings,
  { purse, id }: { purse: Purse; id: string },
  { seconds = 0, letters = 0 }: Use,
  now: number,
): Promise<Refusal | undefined> {
  const cost = letters > 0 ? letters * COST.letter : Math.ceil(seconds * COST.second) + COST.judge;
  const aloud = seconds > 0 || letters > 0;
  const blocked = await take(counter, [
    { key: `recolo:page:${id}:sentences`, need: 1, add: 1, limit: settings.pageSentences, keepSeconds: PAGE_KEPT },
    { key: `recolo:page:${id}:seconds`, need: Math.ceil(seconds), add: Math.ceil(seconds), limit: settings.pageSeconds, keepSeconds: PAGE_KEPT },
    ...purseLimits(settings, purse, today(now), cost, cost, aloud ? 1 - FOR_TYPING : 1),
  ]);
  if (blocked === undefined) return undefined;
  if (blocked <= 1) return 'page-limit';
  return aloud ? 'voice-rests' : 'lamp-out';
}

/** Is there still room for speech today? Asked when a page opens, so nobody starts to talk in vain. */
export async function voiceHasRoom(counter: Counter, settings: Settings, purse: Purse, now: number): Promise<boolean> {
  const need = 20 * COST.second;
  return (await take(counter, purseLimits(settings, purse, today(now), need, 0, 1 - FOR_TYPING))) === undefined;
}
