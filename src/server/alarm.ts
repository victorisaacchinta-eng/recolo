import type { Counter } from './counter.js';
import { today } from './limits.js';
import type { AlarmWord, Job } from './problem.js';

/**
 * A crash leaves exactly five things behind: when, which job, one code word,
 * which version, how often. The list is closed on purpose. There is no place
 * where a voice, a photo, a text, a key or an address could slip in.
 */
const LINES_KEY = 'recolo:crashes';
const LOOK_KEY = 'recolo:look';
const WEEK = 7 * 24 * 60 * 60;
const LOOK_SECONDS = 30 * 60;

export interface CrashLine {
  time: string;
  job: Job;
  word: AlarmWord;
  version: string;
  count: number;
}

export async function raiseAlarm(
  counter: Counter | undefined,
  job: Job,
  word: AlarmWord,
  version: string,
  now: number,
): Promise<void> {
  const line: CrashLine = { time: `${new Date(now).toISOString().slice(0, 16)}Z`, job, word, version, count: 1 };
  try {
    if (!counter) throw new Error();
    const countKey = `recolo:crash:${today(now)}:${job}:${word}`;
    line.count = Number(await counter.run('INCR', countKey));
    await counter.run('EXPIRE', countKey, WEEK);
    await counter.run('LPUSH', LINES_KEY, JSON.stringify(line));
    await counter.run('LTRIM', LINES_KEY, 0, 19);
    await counter.run('EXPIRE', LINES_KEY, WEEK);
    await counter.run('SET', LOOK_KEY, '1', 'EX', LOOK_SECONDS);
  } catch {
    // Without the counter the line only goes into the log of the server.
  }
  console.error(JSON.stringify(line));
}

/** What the watcher outside asks every five minutes. */
export async function health(counter: Counter | undefined, needsCounter: boolean): Promise<'ok' | 'look'> {
  if (!counter) return needsCounter ? 'look' : 'ok';
  try {
    return (await counter.run('GET', LOOK_KEY)) ? 'look' : 'ok';
  } catch {
    return 'look';
  }
}
