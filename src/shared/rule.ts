/**
 * How a line lights up.
 *
 * Sarvam Prism gives a probability. This file decides. Nothing else does.
 * The numbers were set on 24 December with 82 typed sentences and must not be
 * lowered to make a line light more often: a missed line is asked about at the
 * end, a wrongly lit line breaks the promise of the page.
 */

/** An idea counts as said from here. */
export const LIGHT = 0.9;
/** The speaker has to have finished at least one statement. */
export const GATE = 0.1;
/** Two joined pieces need more, or a question plus "yes" would count as said. */
export const GATE_JOINED = 0.5;
/** An answer from here up to LIGHT is on the right track: "Say a little more." */
export const MORE = 0.45;

export interface Scores {
  gate: number;
  /** One number for each idea that was asked about. */
  ideas: Record<number, number>;
}

export function linesToLight(scores: Scores, joined = false): number[] {
  if (!(scores.gate >= (joined ? GATE_JOINED : GATE))) return [];
  return Object.entries(scores.ideas)
    .filter(([, score]) => score >= LIGHT)
    .map(([idea]) => Number(idea))
    .sort((a, b) => a - b);
}

export type Verdict = 'right' | 'more' | 'dark';

export function verdictOnAnswer(score: number): Verdict {
  if (score >= LIGHT) return 'right';
  if (score >= MORE) return 'more';
  return 'dark';
}

/** The dark line that came closest to nothing is the one that was forgotten. */
export function darkestLine(dark: readonly number[], best: Readonly<Record<number, number>>): number | undefined {
  return [...dark].sort((a, b) => (best[a] ?? 0) - (best[b] ?? 0) || a - b)[0];
}

/** One word alone is not a sentence yet. In Telugu two words can be one. */
export function isTooShort(text: string): boolean {
  return text.trim().split(/\s+/).filter(Boolean).length < 2;
}

export function tidy(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export const wordings = {
  idea: (idea: string) =>
    `Judge only the words the speaker said, in any language. Ignore what you know about this story. Did the speaker say, as a fact, that ${idea}? Answer no if it is only implied, asked, guessed or left unfinished.`,
  /**
   * For a page of somebody's own book, where nobody could try out the ideas. It
   * is judged beside the line itself. Ideas written by a model lit 46 of 128
   * true sentences, this one 52 of 64, and none of the wrong ones.
   */
  line: (line: string) =>
    `Is something that the speaker said, as a fact, supported by this line: "${line.replace(/["“”]/g, "'")}"? A small part is enough. The speaker may use any language and other words and leave out names. Answer no if the line does not say it or says it about somebody else, or if it is only asked, guessed or left unfinished.`,
  gate:
    'Did the speaker finish at least one full statement of fact about the page? Answer no for hesitation, a question, a list of words, a title, or saying they do not remember.',
  answer: (idea: string) =>
    `Read the question and the answer together. Judge only the answer, in any language. Is the answer right, which means it says that ${idea}? Answer no if the speaker hesitates, asks back, guesses, does not know or says something else.`,
} as const;
