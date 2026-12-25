import { describe, expect, test } from 'vitest';
import { PAGES, pageById, questionFor } from '../src/shared/pages.js';
import { ANSWERS, PAIRS, SENTENCES } from '../src/shared/recorded.js';
import { darkestLine, isTooShort, linesToLight, verdictOnAnswer } from '../src/shared/rule.js';

const scores = (gate: number, list: number[]) => ({
  gate: gate / 100,
  ideas: Object.fromEntries(list.map((value, idea) => [idea, value / 100])),
});

describe('82 recorded sentences', () => {
  const told = SENTENCES.map((one) => ({ ...one, lit: linesToLight(scores(one.gate, one.scores)) }));

  test('no line lights that was not said', () => {
    const wrong = told.filter((one) => one.lit.some((line) => !one.lines.includes(line)));
    expect(wrong).toEqual([]);
  });

  test('at least 50 of the 53 lines that were said light up', () => {
    const said = told.reduce((sum, one) => sum + one.lines.length, 0);
    const lit = told.reduce((sum, one) => sum + one.lit.length, 0);
    expect(said).toBe(53);
    expect(lit).toBeGreaterThanOrEqual(50);
  });

  test('the list is complete and fits the pages', () => {
    expect(SENTENCES).toHaveLength(82);
    for (const one of SENTENCES) expect(one.scores).toHaveLength(pageById(one.page)!.passages.length);
  });
});

describe('sentences cut in two by a pause', () => {
  test('six of the seven light completely when joined, and no wrong pair does', () => {
    const joined = PAIRS.map((one) => ({ ...one, lit: linesToLight(scores(one.joined.gate, one.joined.scores), true) }));
    expect(joined.filter((one) => one.lit.some((line) => !one.lines.includes(line)))).toEqual([]);
    const cut = joined.filter((one) => one.lines.length > 0);
    expect(cut).toHaveLength(7);
    expect(cut.filter((one) => one.lines.every((line) => one.lit.includes(line)))).toHaveLength(6);
  });

  test('a question and a yes do not add up to a statement', () => {
    const pair = PAIRS.find((one) => one.second === 'అవును.' && one.first.endsWith('?'))!;
    expect(pair.joined.scores[4]).toBeGreaterThanOrEqual(90);
    expect(linesToLight(scores(pair.joined.gate, pair.joined.scores), true)).toEqual([]);
  });
});

describe('the last question', () => {
  test('no wrong answer passes', () => {
    for (const one of ANSWERS) {
      const verdict = verdictOnAnswer(one.score / 100);
      if (one.should === 'dark') expect(verdict, one.text).toBe('dark');
      if (one.should === 'right') expect(verdict, one.text).toBe('right');
      if (one.should === 'more') expect(verdict, one.text).toBe('more');
    }
  });

  test('it goes to the darkest line', () => {
    expect(darkestLine([1, 3, 5], { 1: 0.3, 3: 0.04, 5: 0.2 })).toBe(3);
    expect(darkestLine([2, 4], { 2: 0.5 })).toBe(4);
    expect(darkestLine([], {})).toBeUndefined();
  });

  test('it does not give another dark line away', () => {
    const crow = pageById('crow')!;
    expect(questionFor(crow, 3, [3])!.text.en).toContain('before the stones');
    expect(questionFor(crow, 3, [3, 4])!.text.en).not.toContain('stones');
  });

  test('every line has a question in every language', () => {
    for (const page of PAGES) {
      for (const passage of page.passages) {
        expect(passage.question.te).toMatch(/[\u0c00-\u0c7f]/);
        expect(passage.question.hi).toMatch(/[\u0900-\u097f]/);
        expect(passage.question.en).toMatch(/\?$/);
      }
    }
  });
});

test('without a finished statement nothing lights, whatever the numbers say', () => {
  expect(linesToLight({ gate: 0.09, ideas: { 0: 0.97 } })).toEqual([]);
  expect(linesToLight({ gate: 0.1, ideas: { 0: 0.97, 1: 0.89, 2: 0.9 } })).toEqual([0, 2]);
  expect(linesToLight({ gate: 0.49, ideas: { 0: 0.97 } }, true)).toEqual([]);
  expect(linesToLight({ gate: NaN, ideas: { 0: NaN } })).toEqual([]);
});

test('one word waits, two Telugu words are already a sentence', () => {
  expect(isTooShort('కాకి')).toBe(true);
  expect(isTooShort('  ')).toBe(true);
  expect(isTooShort('కాకి తాగేసింది.')).toBe(false);
});
