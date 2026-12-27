import { describe, expect, test } from 'vitest';
import { OLD_PAGE, PAGES } from '../src/shared/pages.js';
import { ANSWERS, SENTENCES } from '../src/shared/recorded.js';
import { FEWEST_WORDS, MOST_WORDS, pageFrom, plain, proseOf, snippetsOf } from '../src/shared/text.js';
import { TROUBLE, type Sentence } from '../src/shared/words.js';
import { answersFor, sentencesFor } from '../src/ui/practice.js';
import { BAD_PHOTO, EAR, NO_EARS, SAY, WAY_OUT, youLit } from '../src/ui/speech.js';

test('every sentence exists in all three languages and in its own letters', () => {
  const all: Sentence[] = [TROUBLE, SAY, EAR, NO_EARS, WAY_OUT, BAD_PHOTO].flatMap((one) => Object.values(one));
  expect(all.length).toBeGreaterThan(50);
  for (const { en, te, hi } of all) {
    expect(te).toMatch(/[\u0c00-\u0c7f]/);
    expect(te).not.toMatch(/[\u0900-\u0963\u0966-\u097f]/);
    expect(hi).toMatch(/[\u0900-\u097f]/);
    expect(hi).not.toMatch(/[\u0c00-\u0c7f]/);
    expect(en).toMatch(/^[\x20-\x7e’“”]*$/);
  }
  for (const lang of ['te', 'hi', 'en'] as const) expect(youLit(lang, 4)).toMatch(/4|four/);
});

test('a translated page has the same lines', () => {
  for (const { translated, passages } of PAGES) {
    for (const one of Object.values(translated ?? {})) expect(one.texts).toHaveLength(passages.length);
  }
});

describe('practice mode', () => {
  test.each([...PAGES, OLD_PAGE].map((page) => [page.id, page] as const))('%s can be told back completely, in every language', (_id, page) => {
    for (const lang of ['te', 'hi', 'en', undefined] as const) {
      const lines = page.passages.map((_, line) => line);
      expect(sentencesFor(page, lang, lines, []).length).toBeGreaterThanOrEqual(3);
      // For every line there is a question with a right answer.
      for (const line of lines) expect(answersFor(page, line, lang).length, `${page.id} ${line}`).toBeGreaterThanOrEqual(2);
    }
  });

  test('it only offers what was really recorded', () => {
    const known = new Set([...SENTENCES, ...ANSWERS].map((one) => one.text));
    for (const page of PAGES) for (const text of sentencesFor(page, 'te', [0, 1, 2], [])) expect(known).toContain(text);
  });
});

describe('from a photo to the lines of a page', () => {
  test('words cut by the end of a line are whole again, but a real hyphen stays', () => {
    expect(plain('very tired of sit-\nting by her sister')).toBe('very tired of sitting by her sister');
    expect(plain('# The **Rabbit-Hole** <b>x</b>')).toBe('The Rabbit-Hole x');
    expect(plain('a waist-coat-pocket')).toBe('a waist-coat-pocket');
  });

  test('page numbers, headers and descriptions of pictures do not count', () => {
    const { title, text } = proseOf([
      { tag: 'page-number', order: 9, text: '11' },
      { tag: 'image', order: 1, text: 'A rabbit in a waistcoat' },
      { tag: 'chapter-title', order: 2, text: 'Down the Rabbit-Hole.' },
      { tag: 'paragraph', order: 4, text: 'Second.' },
      { tag: 'paragraph', order: 3, text: 'First.' },
    ]);
    expect({ title, text }).toEqual({ title: 'Down the Rabbit-Hole.', text: 'First. Second.' });
  });

  const words = OLD_PAGE.passages.map((one) => one.text).join(' ');

  test('long sentences are cut where one breathes, and no word gets lost', () => {
    const { snippets, shortened } = snippetsOf(words);
    expect(snippets.join(' ')).toBe(words);
    expect(snippets.length).toBeGreaterThanOrEqual(5);
    expect(shortened).toBe(false);
  });

  test('abbreviations, quotes and missing full stops do no harm', () => {
    for (const text of ['Mr. Toad sat down. “Poop-poop!” he said… and then', 'no full stop at all', 'One. Two! Three?']) {
      expect(snippetsOf(text).snippets.join(' ')).toBe(text);
    }
  });

  test('a page that is too long is cut at the end of a piece', () => {
    const { snippets, shortened } = snippetsOf(Array.from({ length: 60 }, () => words).join(' '));
    expect(shortened).toBe(true);
    const count = snippets.join(' ').split(' ').length;
    expect(count).toBeLessThanOrEqual(MOST_WORDS);
    expect(count).toBeGreaterThan(FEWEST_WORDS);
  });

  const line = (last: number, idea = 'the cat sat down') => ({ last, idea, te: 'ఏమైంది?', hi: 'क्या हुआ?', en: 'What happened?' });
  const pieces = ['a a a', 'b b b', 'c c c', 'd d d', 'e e e'];

  test('the model decides where a line ends, never what stands in it', () => {
    const page = pageFrom('', pieces, { isProse: true, names: [], lines: [line(1), line(1), line(3), line(4)] })!;
    // A line that ends twice is left out, and what the model forgot at the end stays on the page.
    expect(page.passages.map((one) => one.text)).toEqual(['a a a', 'b b b c c c', 'd d d e e e']);
    expect(page.title).toBe('Your page');
  });

  test('a statement is never asked as a question, because it would say the answer', () => {
    const wrong = { ...line(2), te: 'తెర వెనుక చిన్న తలుపు ఉంది.', hi: 'पर्दे के पीछे एक छोटा दरवाज़ा था।' };
    const page = pageFrom('', pieces, { isProse: true, names: [], lines: [line(1), wrong, line(5)] })!;
    expect(page.passages[1]!.question).toEqual({ te: 'ఇక్కడ ఏం రాసి ఉందో గుర్తుందా?', hi: 'यहाँ क्या लिखा था, याद है?', en: 'What happened?' });
    expect(page.passages[0]!.question.te).toBe('ఏమైంది?');
  });

  test('a short page may have only two lines, a long one not', () => {
    const two = (last: number) => ({ isProse: true, names: [], lines: [line(2), line(last)] });
    expect(pageFrom('', pieces, two(5))!.passages).toHaveLength(2);
    expect(pageFrom('', [...pieces, 'f f f', 'g g g'], two(7))).toBeUndefined();
  });

  test('useless answers give no page', () => {
    const base = { isProse: true, names: [] };
    expect(pageFrom('', pieces, { ...base, isProse: false, lines: [line(1), line(3), line(5)] })).toBeUndefined();
    expect(pageFrom('', pieces, { ...base, lines: [line(5)] })).toBeUndefined();
    expect(pageFrom('', pieces, { ...base, lines: [line(1), line(2), line(5, 'x')] })).toBeUndefined();
    expect(pageFrom('', pieces, { ...base, lines: [line(1), line(2), { ...line(5), te: '' }] })).toBeUndefined();
    expect(pageFrom('', pieces, { ...base, lines: [line(1.5), line(NaN), line(-3)] })).toBeUndefined();
  });
});
