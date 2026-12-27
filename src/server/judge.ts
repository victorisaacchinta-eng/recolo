import type { Page } from '../shared/pages.js';
import { linesToLight, tidy, verdictOnAnswer, wordings, type Scores, type Verdict } from '../shared/rule.js';
import type { Sarvam } from './sarvam.js';

export interface Judged {
  lit: number[];
  best: Record<number, number>;
}

/** One call to Prism with the gate and all dark lines together. */
async function score(prism: Pick<Sarvam, 'judge'>, page: Page, said: string, dark: readonly number[]): Promise<Scores> {
  const questions: Record<string, string> = { gate: wordings.gate };
  for (const idea of dark) {
    const { idea: fact, text } = page.passages[idea]!;
    questions[`idea_${idea}`] = page.id === 'own' ? wordings.line(text) : wordings.idea(fact);
  }
  const numbers = await prism.judge(said, questions);
  return {
    gate: numbers.gate ?? 0,
    ideas: Object.fromEntries(dark.map((idea) => [idea, numbers[`idea_${idea}`] ?? 0])),
  };
}

/**
 * First the sentence alone. If it lights nothing, once more together with what
 * was said just before, because a pause can cut a sentence in two.
 */
export async function judgeTelling(
  prism: Pick<Sarvam, 'judge'>,
  page: Page,
  said: string,
  before: string,
  dark: readonly number[],
  short: boolean,
): Promise<Judged> {
  const best: Record<number, number> = {};
  const remember = (scores: Scores) => {
    for (const [idea, value] of Object.entries(scores.ideas)) best[Number(idea)] = Math.max(best[Number(idea)] ?? 0, value);
  };

  if (!short) {
    const alone = await score(prism, page, said, dark);
    remember(alone);
    const lit = linesToLight(alone);
    if (lit.length > 0 || !before) return { lit, best };
  }
  const joined = await score(prism, page, tidy(`${before} ${said}`), dark);
  remember(joined);
  return { lit: linesToLight(joined, true), best };
}

/**
 * People answer with two words, so an answer is judged together with its
 * question. The question is always the English one, whatever language was
 * spoken: "కుండని తోసింది" got 19 of 100 beside the Telugu question and 80
 * beside the English one, and 95 when the idea was only what was asked.
 */
export async function judgeAnswer(
  prism: Pick<Sarvam, 'judge'>,
  idea: string,
  question: string,
  answer: string,
): Promise<Verdict> {
  const numbers = await prism.judge(`Question: ${question}\nAnswer: ${answer}`, { answer: wordings.answer(idea) });
  return verdictOnAnswer(numbers.answer ?? 0);
}
