import { expect, test } from 'vitest';
import { PAGES } from '../src/shared/pages.js';
import { lettersFor } from '../src/ui/Asleep.js';

/** A page on a phone: rows of 24 pixels, some lines take two rows. */
const page = (lines: number) => {
  let y = 10;
  return Array.from({ length: lines }, (_, line) =>
    Array.from({ length: 1 + (line % 2) }, () => ({ x: 22, y: (y += 24) - 24, width: 344, height: 24 })),
  );
};

test('the sleeping letters stay on the page, belong to a line, and never lie on each other', () => {
  for (const { passages } of PAGES) {
    const letters = lettersFor(page(passages.length));
    expect(letters.length).toBeLessThanOrEqual(21);
    expect(new Set(letters.map((one) => one.line)).size).toBe(passages.length);
    const spots = letters.map(({ style }) => [parseFloat(style.left!), parseFloat(style.top!)] as const);
    for (const [i, [x, y]] of spots.entries()) {
      expect(x).toBeGreaterThan(22);
      expect(x).toBeLessThan(366);
      for (const [a, b] of spots.slice(i + 1)) expect(Math.hypot(x - a, y - b)).toBeGreaterThan(20);
    }
  }
});

test('a page without lines has no letters', () => expect(lettersFor([[], []])).toEqual([]));
