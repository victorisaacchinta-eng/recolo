import { describe, expect, test } from 'vitest';
import { linesToLight } from '../src/shared/rule.js';
import { SCORES, TALKS, pieces } from './long.js';

describe('somebody tells the whole page in one go', () => {
  const told = TALKS.map((talk) => {
    const parts = pieces(talk);
    const lit = parts.flatMap((part) => {
      const scores = SCORES[part];
      if (!scores) throw new Error(`Nobody has judged this piece yet: ${part}`);
      // Not even with the most generous gate.
      return linesToLight({ gate: 1, ideas: Object.fromEntries(scores.map((one, i) => [i, one / 100])) });
    });
    return { ...talk, parts, lit: [...new Set(lit)].sort() };
  });

  test('a breath is enough to cut a long talk, and it is cut between two sentences', () => {
    for (const { sentences, parts } of told) {
      expect(parts.length).toBeGreaterThan(1);
      expect(parts.join(' ')).toBe(sentences.join(' '));
    }
  });

  test('a wrong sentence in the middle, or one that is not on the page, lights nothing', () => {
    expect(told.filter(({ lit, said }) => lit.some((line) => !said.includes(line)))).toEqual([]);
  });

  test('33 of the 34 lines around it light up', () => {
    expect(told.flatMap(({ said }) => said)).toHaveLength(34);
    expect(told.flatMap(({ lit }) => lit).length).toBeGreaterThanOrEqual(33);
  });
});
