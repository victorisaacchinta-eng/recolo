import type { Trouble } from '../shared/words.js';

/** What went wrong, as one of our own code words. Never carries a text from outside. */
export class Problem extends Error {
  constructor(
    readonly trouble: Trouble,
    /** Set when Victor has to know about it. */
    readonly alarm?: AlarmWord,
  ) {
    super(trouble);
  }
}

export const ALARM_WORDS = ['crash', 'browser', 'key', 'credits', 'counter', 'sarvam'] as const;
export type AlarmWord = (typeof ALARM_WORDS)[number];

/** The four jobs of our server. */
export const JOBS = ['read', 'hear', 'judge', 'ask'] as const;
export type Job = (typeof JOBS)[number];
