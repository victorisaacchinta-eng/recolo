import type { Page } from './pages.js';
import type { Verdict } from './rule.js';
import type { MoreTongue, Tongue } from './tongues.js';
import type { Trouble } from './words.js';

/** practice: recorded answers, no key needed. live: real calls. out: switched off or used up. */
export type Mode = 'practice' | 'live' | 'out';

export interface StateReply {
  mode: Mode;
  /** False while visitors can only type. */
  maySpeak: boolean;
  /** Which set of recorded question voices plays. Empty: questions are only written. */
  voices: string;
}

export interface OpenReply extends StateReply {
  ticket: string;
}

/** The photo has arrived and is being read. */
export interface ReadReply {
  job: string;
}

/** Without a page: still reading, ask again. */
export interface PageReply {
  page?: Page;
  /** The same page with our seal on it. It comes back with every sentence. */
  own?: string;
  shortened?: boolean;
}

export interface TellRequest {
  ticket: string;
  /** Only for a page from somebody's own book. */
  own?: string;
  /** Left out when sound is sent. */
  text?: string;
  /** What was said just before, for sentences that a pause cut in two. */
  before: string;
  /** "any" as long as nobody has chosen: Saaras then finds out what is spoken. */
  lang: Tongue | 'any';
  /** Lines that are still dark. */
  dark: number[];
  /** Set while the one question is open. */
  answering?: { idea: number; shy: boolean };
}

export interface TellReply {
  /** What was heard, or the typed words again. Shown as plain text only. */
  text: string;
  /** What was spoken, if it is one of our languages. */
  heard?: Tongue;
  lit: number[];
  /** Highest number for every dark line, to find the forgotten one. */
  best: Record<number, number>;
  /** Too short to judge: join it with the next piece. */
  wait: boolean;
  /** Practice mode does not know this sentence. */
  unknown: boolean;
  /** Only while a question is open. */
  verdict?: Verdict;
}

/** Our pages only have their questions in three languages. For the others Sarvam Translate puts them into it. */
export interface AskRequest {
  ticket: string;
  own?: string;
  idea: number;
  shy: boolean;
  lang: MoreTongue;
}

export interface AskReply {
  text: string;
  /** The same question with our seal on it, to have it read aloud. */
  asked: string;
}

export interface TroubleReply {
  error: Trouble;
}
