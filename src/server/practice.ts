import type { Page } from '../shared/pages.js';
import { ANSWERS, PAIRS, SENTENCES } from '../shared/recorded.js';
import { tidy, type Verdict } from '../shared/rule.js';
import { judgeAnswer, judgeTelling, type Judged } from './judge.js';
import type { Sarvam } from './sarvam.js';

/**
 * Practice mode plays back numbers that Prism really gave on 24 December.
 * The way through our own code is the same as with a key. Only the call is not
 * made. A sentence that was never recorded gets no number, and the page says so.
 */
export class NotRecorded extends Error {}

export function recorded(page: Page): Pick<Sarvam, 'judge'> {
  const known = new Map<string, { gate: number; scores: number[] }>();
  const id = page.recordedAs ?? page.id;
  for (const one of SENTENCES) if (one.page === id) known.set(tidy(one.text), one);
  for (const one of PAIRS) {
    if (one.page !== id) continue;
    known.set(tidy(one.second), one.alone);
    known.set(tidy(`${one.first} ${one.second}`), one.joined);
  }
  return {
    async judge(state, questions) {
      const found = known.get(state);
      if (!found) throw new NotRecorded();
      return Object.fromEntries(
        Object.keys(questions).map((name) => [
          name,
          (name === 'gate' ? found.gate : (found.scores[Number(name.slice('idea_'.length))] ?? 0)) / 100,
        ]),
      );
    },
  };
}

export async function practiceTelling(
  page: Page,
  said: string,
  before: string,
  dark: readonly number[],
  short: boolean,
): Promise<Judged | undefined> {
  const prism = recorded(page);
  try {
    return await judgeTelling(prism, page, said, before, dark, short);
  } catch (error) {
    if (!(error instanceof NotRecorded)) throw error;
  }
  try {
    // The sentence itself is known, only the pair with the one before is not.
    return short ? undefined : await judgeTelling(prism, page, said, '', dark, false);
  } catch (error) {
    if (error instanceof NotRecorded) return undefined;
    throw error;
  }
}

/**
 * Recorded answers exist for one question. For the others a recorded sentence
 * counts that was judged against the same line.
 */
export async function practiceAnswer(page: Page, idea: number, answer: string): Promise<Verdict | undefined> {
  const id = page.recordedAs ?? page.id;
  const found = ANSWERS.find((one) => one.page === id && one.idea === idea && tidy(one.text) === answer);
  if (found) return judgeAnswer({ judge: async () => ({ answer: found.score / 100 }) }, '', '', answer);
  const told = await practiceTelling(page, answer, '', [idea], false);
  return told && (told.lit.includes(idea) ? 'right' : 'dark');
}
