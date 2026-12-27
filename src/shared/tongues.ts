import { LANGS, type Lang } from './pages.js';

/**
 * The page speaks three languages, but it understands more: Prism holds what
 * was said against an English idea, whatever language it was said in. These
 * eight were tried with typed sentences of our own (tests/tongues.json). Nobody
 * who grew up with one of them has checked it yet, and the page says so.
 */
export const MORE = {
  ta: 'தமிழ்',
  kn: 'ಕನ್ನಡ',
  ml: 'മലയാളം',
  mr: 'मराठी',
  bn: 'বাংলা',
  gu: 'ગુજરાતી',
  pa: 'ਪੰਜਾਬੀ',
  od: 'ଓଡ଼ିଆ',
} as const;

export type MoreTongue = keyof typeof MORE;
/** A language in which somebody can tell a page back. */
export type Tongue = Lang | MoreTongue;

export const MORE_TONGUES = Object.keys(MORE) as readonly MoreTongue[];
export const TONGUES: readonly Tongue[] = [...LANGS, ...MORE_TONGUES];
export const isLang = (tongue: Tongue): tongue is Lang => (LANGS as readonly Tongue[]).includes(tongue);

const LETTERS: readonly [Tongue, RegExp][] = [
  ['te', /[\u0c00-\u0c7f]/],
  ['ta', /[\u0b80-\u0bff]/],
  ['kn', /[\u0c80-\u0cff]/],
  ['ml', /[\u0d00-\u0d7f]/],
  ['bn', /[\u0980-\u09ff]/],
  ['gu', /[\u0a80-\u0aff]/],
  ['pa', /[\u0a00-\u0a7f]/],
  ['od', /[\u0b00-\u0b7f]/],
  ['hi', /[\u0900-\u097f]/],
];
/** Hindi and Marathi share their letters. These small words, and ळ, are only at home in Marathi. */
const MARATHI = ['आहे', 'आणि', 'होतं', 'होते', 'नव्हती', 'त्याला', 'त्याने', 'तिला', 'तिने', 'मला', 'मग', 'गेला', 'गेली', 'आधी'];

/** Indian languages show in the letters. Latin letters could be English, or any of them typed on an English keyboard. */
export function tongueOf(text: string): Tongue | undefined {
  const found = LETTERS.find(([, letters]) => letters.test(text))?.[0];
  const isMarathi = found === 'hi' && (text.includes('ळ') || text.split(/[\s.,?!।]+/).some((word) => MARATHI.includes(word)));
  return isMarathi ? 'mr' : found;
}
