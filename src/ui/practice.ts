import type { Lang, Page } from '../shared/pages.js';
import { ANSWERS, SENTENCES } from '../shared/recorded.js';
import { linesToLight, verdictOnAnswer } from '../shared/rule.js';
import { tongueOf, type Tongue } from '../shared/tongues.js';

const speaks = (lang: Tongue | undefined, text: string) => lang === undefined || lang === (tongueOf(text) ?? 'en');

/** What was recorded for this page, and which of its lines every sentence lights. */
function recordedFor(page: Page) {
  const id = page.recordedAs ?? page.id;
  return SENTENCES.filter((one) => one.page === id).map((one) => ({
    text: one.text,
    lit: linesToLight({
      gate: one.gate / 100,
      ideas: Object.fromEntries(page.passages.map((_, line) => [line, (one.scores[line] ?? 0) / 100])),
    }),
  }));
}

/** Sentences that practice mode knows: up to three that light a dark line, and one that lights nothing. */
export function sentencesFor(page: Page, lang: Lang | undefined, dark: readonly number[], said: readonly string[]): string[] {
  // In the order of the page, the way somebody would tell it.
  const open = recordedFor(page)
    .filter((one) => !said.includes(one.text))
    .sort((a, b) => (a.lit[0] ?? 99) - (b.lit[0] ?? 99));
  const chosen: string[] = [];
  const left = new Set(dark);
  const take = (fits: (text: string) => boolean, most: number) => {
    for (const one of open) {
      if (chosen.length === most) return;
      if (!fits(one.text) || one.lit.length === 0 || !one.lit.every((line) => left.has(line))) continue;
      one.lit.forEach((line) => left.delete(line));
      chosen.push(one.text);
    }
  };
  if (lang) take((text) => speaks(lang, text), 3);
  // Nobody has chosen a language, so there is one sentence in each.
  else for (const [i, one] of (['en', 'te', 'hi'] as const).entries()) take((text) => speaks(one, text), i + 1);
  take(() => true, 3);
  const nothing = open.find((one) => one.lit.length === 0 && speaks(lang ?? 'en', one.text)) ?? open.find((one) => one.lit.length === 0);
  // A small phone shows the first two. Without a chosen language these are one in English and one in Telugu.
  if (nothing) chosen.splice(lang ? 1 : 2, 0, nothing.text);
  return chosen;
}

/** Answers that practice mode knows. Empty if none of them is right, then it does not ask. */
export function answersFor(page: Page, idea: number, lang: Tongue | undefined): string[] {
  const id = page.recordedAs ?? page.id;
  const answers = ANSWERS.filter((one) => one.page === id && one.idea === idea);
  if (answers.length > 0) {
    return (['dark', 'more', 'right'] as const).flatMap((verdict) => {
      const all = answers.filter((one) => verdictOnAnswer(one.score / 100) === verdict);
      const found = all.find((one) => speaks(lang, one.text)) ?? all[0];
      return found ? [found.text] : [];
    });
  }
  const told = recordedFor(page);
  const own = told.filter((one) => speaks(lang, one.text));
  const onlyThis = ({ lit }: { lit: number[] }) => lit.length === 1 && lit[0] === idea;
  const alsoThis = ({ lit }: { lit: number[] }) => lit.includes(idea);
  const nothing = ({ lit }: { lit: number[] }) => lit.length === 0;
  const right = own.find(onlyThis) ?? own.find(alsoThis) ?? told.find(onlyThis) ?? told.find(alsoThis);
  const wrong = own.find(nothing) ?? told.find(nothing);
  return right ? [...(wrong ? [wrong.text] : []), right.text] : [];
}
