import { describe, expect, it } from 'vitest';
import { PAGES } from '../src/shared/pages.js';
import { wordsOf } from '../src/theatre/theatre.js';

const from = (texts: string[], keyterms: string[] = []) => wordsOf({ keyterms, passages: texts.map((text) => ({ text })) });

describe('the words that are cut out of paper', () => {
  it('takes one or two words of every line, as they stand there', () => {
    for (const page of PAGES) {
      const words = wordsOf(page);
      expect(words).toHaveLength(page.passages.length);
      words.forEach((some, i) => {
        expect(some.length).toBeGreaterThan(0);
        expect(some.length).toBeLessThanOrEqual(2);
        for (const word of some) expect(page.passages[i]!.text).toContain(word);
      });
    }
  });

  it('takes names first and never the small words', () => {
    expect(from(['And then the old man from Nagole came home.'], ['Nagole'])[0]).toContain('Nagole');
    expect(from(['It was the best of all that they had.'])[0]).toEqual(['best']);
  });

  it('takes the words that the line is about', () => {
    const passages = [{ text: 'Alice was beginning to get very tired of sitting by her sister on the bank,', idea: 'Alice was tired of doing nothing' }];
    expect(wordsOf({ keyterms: [], passages })[0]).toEqual(['Alice', 'tired']);
  });

  it('does not say the same word twice', () => {
    const words = from(['The river was wide.', 'The river was deep.', 'The river was cold.']).flat();
    expect(new Set(words).size).toBe(words.length);
  });

  it('works for Telugu and Hindi, and for a line of nothing but small words', () => {
    expect(from(['పిల్లలు ఆమె చుట్టూ చేరి కథలు వినేవారు.'])[0]!.length).toBeGreaterThan(0);
    expect(from(['बूढ़ी दादी हर शाम बैठती थी।'])[0]!.join(' ')).not.toMatch(/।/);
    expect(from(['It is what it is.', '...'])).toHaveLength(2);
  });
});
