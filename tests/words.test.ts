import { describe, expect, test } from 'vitest';
import { OLD_PAGE, PAGES } from '../src/shared/pages.js';
import { ANSWERS, SENTENCES } from '../src/shared/recorded.js';
import { parseOutline } from '../src/server/sarvam.js';
import { FEWEST_WORDS, linesOf, MOST_WORDS, pageFrom, plain, proseOf, snippetsOf, type Outline } from '../src/shared/text.js';
import { TROUBLE, type Sentence } from '../src/shared/words.js';
import { LIGHT, wordings } from '../src/shared/rule.js';
import { MORE_TONGUES, tongueOf } from '../src/shared/tongues.js';
import { answersFor, sentencesFor } from '../src/ui/practice.js';
import { BAD_PHOTO, EAR, NO_EARS, SAY, WAY_OUT, youLit } from '../src/ui/speech.js';
import typed from './tongues.json' with { type: 'json' };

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

describe('the eight other languages', () => {
  test('are known by their letters, Marathi also by its small words', () => {
    for (const { lang, text } of typed.told) expect(tongueOf(text) === lang || (lang === 'mr' && tongueOf(text) === 'hi'), text).toBe(true);
    expect(tongueOf('एका कावळ्याला खूप तहान लागली होती.')).toBe('mr');
    expect(tongueOf('पण त्याने खडे टाकले.')).toBe('mr');
    expect(tongueOf('एक कौवे को बहुत प्यास लगी थी।')).toBe('hi');
    expect(tongueOf('కాకి తాగేసింది.')).toBe('te');
    expect(tongueOf('kaagam thanni kudichathu')).toBeUndefined();
  });

  test.each(MORE_TONGUES.map((lang) => [lang]))('%s: every line that was told got enough, and answers were judged right', (lang) => {
    const told = typed.told.filter((one) => one.lang === lang);
    expect([...new Set(told.flatMap((one) => one.says))].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const { text, says, scores } of told) for (const line of says) expect(scores[line - 1]! / 100, text).toBeGreaterThanOrEqual(LIGHT);
    for (const one of typed.answered.filter((one) => one.lang === lang)) expect(one.lit, one.answer).toBe(one.right);
  });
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

  test('short pieces go together, and there are never more than eight lines', () => {
    const { snippets } = snippetsOf(words);
    const lines = linesOf(snippets);
    expect(lines.join(' ')).toBe(words);
    expect(linesOf(['One two three.', 'Four five.', 'Six.'])).toHaveLength(3);
    const many = linesOf(Array.from({ length: 30 }, (_, i) => `This is sentence number ${i} of the page.`));
    expect(many).toHaveLength(8);
    expect(Math.max(...many.map((one) => one.length))).toBeLessThan(3 * Math.min(...many.map((one) => one.length)));
  });

  const said = (more: Partial<NonNullable<Outline['lines'][number]>> = {}) => ({ idea: 'the cat sat down', te: 'ఏమైంది?', hi: 'क्या हुआ?', en: 'What happened?', ...more });
  const lines = ['a a a', 'b b b', 'c c c'];
  const outline = (all: Outline['lines'], more: Partial<Outline> = {}): Outline => ({ isProse: true, names: [], lines: all, ...more });

  test('the words of the page never come from the model, and none gets lost', () => {
    const page = pageFrom('', lines, outline([said(), undefined, said({ idea: 'x' }), said()]))!;
    expect(page.passages.map((one) => one.text)).toEqual(lines);
    // Without a useful idea the line speaks for itself.
    expect(page.passages.map((one) => one.idea)).toEqual(['the cat sat down', 'b b b', 'c c c']);
    expect(page.title).toBe('Your page');
    expect(pageFrom('', lines, undefined)!.passages).toHaveLength(3);
  });

  test('a statement is never asked as a question, and never one in the wrong language', () => {
    const page = pageFrom('', lines, outline([said(), said({ te: 'తెర వెనుక చిన్న తలుపు ఉంది.', hi: 'పుస్తకంలో ఏముంది?' }), said({ en: '' })]))!;
    expect(page.passages[1]!.question).toEqual({ te: 'ఇక్కడ ఏం రాసి ఉందో గుర్తుందా?', hi: 'यहाँ क्या लिखा था, याद है?', en: 'What happened?' });
    expect(page.passages[0]!.question.te).toBe('ఏమైంది?');
    expect(page.passages[2]!.question.en).toBe('Do you remember what stood here?');
  });

  test('a bill is no page, and one line is none either', () => {
    expect(pageFrom('', lines, outline([said(), said(), said()], { isProse: false }))).toBeUndefined();
    expect(pageFrom('', ['a a a'], outline([said()]))).toBeUndefined();
  });

  test('whatever the model writes, only the right shape gets through', () => {
    const whole = JSON.stringify({ isProse: true, line_1: said(), line_2: { ...said(), en: 7 }, line_3: said(), names: ['Meena', 3] });
    expect(parseOutline(whole, 3)).toEqual({ isProse: true, names: ['Meena'], lines: [said(), undefined, said()] });
    // It stopped in the middle of the third line: the first two are good.
    const stopped = JSON.stringify({ isProse: true, line_1: said(), line_2: said(), line_3: said() }).slice(0, -30);
    expect(parseOutline(stopped, 3)).toEqual({ isProse: true, names: [], lines: [said(), said(), undefined] });
    for (const useless of ['no', '{"isProse":"yes"}', '[]', '', null]) expect(parseOutline(useless, 3)).toBeUndefined();
  });

  test('a quotation mark in the book cannot end the line that is judged', () => {
    expect(wordings.line('“Off!” she said. "Now?"')).toContain(`by this line: "'Off!' she said. 'Now?'"?`);
  });
});
