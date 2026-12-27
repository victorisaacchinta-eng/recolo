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

/** What Sarvam 105B gives back: where every line ends, what it says, and how to ask for it. */
export interface Outline {
  isProse: boolean;
  lines: { last: number; idea: string; te: string; hi: string; en: string }[];
  names: string[];
}

/**
 * For a question that is none. The model sometimes writes the answer itself,
 * mostly in Telugu and Hindi. The line in question glows while this is asked.
 */
const WHAT_WAS_HERE: Record<Lang, string> = {
  te: 'ఇక్కడ ఏం రాసి ఉందో గుర్తుందా?',
  hi: 'यहाँ क्या लिखा था, याद है?',
  en: 'Do you remember what stood here?',
};

/** Two lines are little, but better than no page for somebody who took a photo of a short one. */
const leastLines = (pieces: number) => (pieces <= 6 ? 2 : 3);
const MOST_LINES = 8;

/**
 * The words of the page always come from the photo, never from the model. The
 * model only says after which piece a line ends. Everything it says is checked
 * here, and if something is missing there is no page.
 */
export function pageFrom(title: string, snippets: readonly string[], outline: Outline): Page | undefined {
  if (!outline.isProse) return undefined;
  const passages: Passage[] = [];
  let from = 0;
  for (const line of outline.lines.slice(0, MOST_LINES)) {
    const last = Math.min(line.last, snippets.length);
    const idea = plain(line.idea).replace(/[.?!]+$/, '');
    const question = { te: plain(line.te), hi: plain(line.hi), en: plain(line.en) } satisfies Record<Lang, string>;
    if (!Number.isInteger(last) || last <= from) continue;
    if (wordsIn(idea) < 2 || idea.length > 160) return undefined;
    if (Object.values(question).some((one) => one.length < 4 || one.length > 200)) return undefined;
    for (const lang of ['te', 'hi', 'en'] as const) if (!question[lang].endsWith('?')) question[lang] = WHAT_WAS_HERE[lang];
    passages.push({ text: snippets.slice(from, last).join(' '), idea, question });
    from = last;
  }
  const end = passages.at(-1);
  if (!end || passages.length < leastLines(snippets.length)) return undefined;
  // Nothing of the page may get lost at the end.
  if (from < snippets.length) end.text = [end.text, ...snippets.slice(from)].join(' ');
  return {
    id: 'own',
    title: title || 'Your page',
    credit: 'From your book',
    passages,
    keyterms: outline.names.map(plain).filter((name) => name && name.length <= 40).slice(0, 30),
  };
}
