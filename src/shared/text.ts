import type { Lang, Page, Passage } from './pages.js';

/** Turns what was read from a photo into pieces that can become the lines of a page. */

export interface Block {
  text: string;
  tag: string;
  order: number;
}

const PROSE = /paragraph|quote|text|list|sidebar/i;
const TITLE = /headline|title/i;
const FURNITURE = /header|footer|footnote|page.?number|folio|caption|image|photo|chart|diagram|table|advert|formula/i;

export const MOST_WORDS = 250;
export const FEWEST_WORDS = 40;

/** Telugu and Hindi show in the letters. Latin letters could be English or Telugu typed on an English keyboard. */
export function langOf(text: string): 'te' | 'hi' | undefined {
  return /[\u0c00-\u0c7f]/.test(text) ? 'te' : /[\u0900-\u097f]/.test(text) ? 'hi' : undefined;
}

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Only the running text of the page, without page numbers, pictures and headlines above it. */
export function proseOf(blocks: readonly Block[]): { title: string; text: string } {
  const sorted = [...blocks].sort((a, b) => a.order - b.order);
  const title = sorted.find((one) => TITLE.test(one.tag))?.text ?? '';
  const text = sorted
    .filter((one) => PROSE.test(one.tag) && !FURNITURE.test(one.tag) && !TITLE.test(one.tag))
    .map((one) => plain(one.text))
    .filter((one) => /\p{L}/u.test(one))
    .join(' ');
  return { title: plain(title).slice(0, 80), text };
}

/** No marks of a formatted text, and words that a line end had cut in two are whole again. */
export function plain(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/(\p{Ll})[-\u00ad\u2010]\s*\n\s*(\p{Ll})/gu, '$1$2')
    .replace(/[*_#`|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cuts at the end of sentences, and long sentences also where one would breathe. */
export function snippetsOf(text: string): { snippets: string[]; shortened: boolean } {
  const sentences = text.match(/[^.!?]+(?:[.!?]+["'”’)\]]*|$)(?=\s|$)|.+$/gu) ?? [];
  const snippets: string[] = [];
  let count = 0;
  for (const sentence of sentences.map((one) => one.trim()).filter(Boolean)) {
    const parts = wordsIn(sentence) > 18 ? breathe(sentence) : [sentence];
    for (const part of parts) {
      if (count + wordsIn(part) > MOST_WORDS) return { snippets, shortened: true };
      snippets.push(part);
      count += wordsIn(part);
    }
  }
  return { snippets, shortened: false };
}

function breathe(sentence: string): string[] {
  const parts: string[] = [];
  let rest = '';
  for (const piece of sentence.split(/(?<=[,;:])\s+/)) {
    rest = rest ? `${rest} ${piece}` : piece;
    if (wordsIn(rest) >= 7) {
      parts.push(rest);
      rest = '';
    }
  }
  if (rest) {
    if (wordsIn(rest) < 5 && parts.length > 0) parts[parts.length - 1] += ` ${rest}`;
    else parts.push(rest);
  }
  return parts;
}

const MOST_LINES = 8;
/** A line with fewer words than this seldom says anything that one could retell. */
const SHORT_LINE = 7;

/** Neighbouring pieces become the lines of the page: at most eight, no very short ones, and whole sentences if possible. */
export function linesOf(snippets: readonly string[]): string[] {
  const lines = [...snippets];
  for (;;) {
    const counts = lines.map(wordsIn);
    const short = lines.length > 4 ? counts.findIndex((count) => count < SHORT_LINE && count === Math.min(...counts)) : -1;
    if (lines.length <= MOST_LINES && short < 0) return lines;
    // Every pair of neighbours, or only the two that a very short line is in.
    const costs = lines.slice(1).map((_, i) =>
      short >= 0 && i !== short && i + 1 !== short ? Infinity : counts[i]! + counts[i + 1]! + (/[.!?]["'”’)\]]*$/.test(lines[i]!) ? 8 : 0),
    );
    const at = costs.indexOf(Math.min(...costs));
    lines.splice(at, 2, `${lines[at]} ${lines[at + 1]}`);
  }
}

/** Only English books for now. A model says so too, but not every time. */
export function isLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  return letters.filter((one) => /\p{Script=Latin}/u.test(one)).length > letters.length * 0.8;
}

const SMALL = new Set(
  'a an the of to in on at by for from with without into up down out over and or but so if as than that this these those then when where who what how is are was were be been am has have had do does did will would can could not no all i you he she it we they me him her us them my your his its our their there'.split(' '),
);

/**
 * In every English sentence there are small words, also where it is full of
 * names. On a poster and in code there are hardly any. The model lets posters
 * through, so this looks first.
 */
export function runsOn(text: string): boolean {
  const words = text.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  return words.filter((one) => SMALL.has(one)).length > words.length * 0.15;
}

/** What Sarvam 105B gives back for every line: what it says, and how to ask for it. Undefined if it forgot one. */
export interface Outline {
  isProse: boolean;
  lines: ({ idea: string; te: string; hi: string; en: string } | undefined)[];
  names: string[];
}

/**
 * For a question that is none, that is missing or in the wrong language. The
 * model sometimes writes the answer itself. The line in question glows while
 * this is asked.
 */
const WHAT_WAS_HERE: Record<Lang, string> = {
  te: 'ఇక్కడ ఏం రాసి ఉందో గుర్తుందా?',
  hi: 'यहाँ क्या लिखा था, याद है?',
  en: 'Do you remember what stood here?',
};
const LETTERS: Record<Lang, RegExp> = { te: /[\u0c00-\u0c7f]/, hi: /[\u0900-\u097f]/, en: /[a-z]/i };

/** Two lines are little, but better than no page for somebody who took a photo of a short one. */
const FEWEST_LINES = 2;

/**
 * The words and the lines of the page always come from the photo, never from
 * the model. The model only says how to ask for a line, and everything it says
 * is checked here. Without the model there is still a page.
 */
export function pageFrom(title: string, lines: readonly string[], outline: Outline | undefined): Page | undefined {
  if (outline?.isProse === false || lines.length < FEWEST_LINES) return undefined;
  const passages = lines.map((text, line): Passage => {
    const said = outline?.lines[line];
    const idea = plain(said?.idea ?? '').replace(/[.?!]+$/, '');
    const ask = (lang: Lang) => {
      const question = plain(said?.[lang] ?? '');
      return question.length >= 4 && question.length <= 200 && question.endsWith('?') && LETTERS[lang].test(question) ? question : WHAT_WAS_HERE[lang];
    };
    return { text, idea: wordsIn(idea) >= 2 && idea.length <= 160 ? idea : text, question: { te: ask('te'), hi: ask('hi'), en: ask('en') } };
  });
  return {
    id: 'own',
    title: title || 'Your page',
    credit: 'From your book',
    passages,
    keyterms: (outline?.names ?? []).map(plain).filter((name) => name && name.length <= 40).slice(0, 30),
  };
}
