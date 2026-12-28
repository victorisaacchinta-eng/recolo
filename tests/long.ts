import { Cutter } from '../src/ui/cutter.js';
import { RATE } from '../src/shared/wav.js';

/**
 * Somebody tells the page in one go. Between two sentences there is only a
 * breath, and one sentence is wrong or belongs somewhere else.
 */
export interface Talk {
  page: string;
  /** Lines that were really told, counted from 0. */
  said: number[];
  sentences: string[];
}

export const TALKS: Talk[] = [
  // One wrong sentence in the middle.
  {
    page: 'crow',
    said: [0, 1, 2, 5, 6],
    sentences: [
      'It was a very hot day and the crow was thirsty because it had not found any water.',
      'Then it saw a tall pitcher near an empty house.',
      'There was only a little water at the bottom and the crow could not reach it.',
      'Then a dog came and knocked the pitcher over with its paw.',
      'But slowly the water came up to the top.',
      'In the end the crow drank the water and flew away.',
    ],
  },
  {
    page: 'crow',
    said: [0, 1, 2, 5, 6],
    sentences: [
      'उस दिन बहुत गर्मी थी और कौवा बहुत प्यासा था।',
      'उसे एक घर के पास एक ऊँचा घड़ा दिखा।',
      'घड़े में पानी बहुत नीचे था और कौवा वहाँ तक पहुँच नहीं पाया।',
      'तब एक लड़के ने आकर घड़े को तोड़ दिया।',
      'फिर धीरे धीरे पानी ऊपर आ गया।',
      'आखिर में कौवे ने पानी पिया और उड़ गया।',
    ],
  },
  {
    page: 'crow',
    said: [0, 1, 2, 5, 6],
    sentences: [
      'ఆ రోజు చాలా ఎండగా ఉంది, ఒక కాకికి బాగా దాహం వేసింది.',
      'చివరికి ఒక ఇంటి పక్కన దానికి ఒక ఎత్తైన కుండ కనిపించింది.',
      'కుండ అడుగున కొంచెం నీళ్లు ఉన్నాయి, కానీ కాకికి అవి అందలేదు.',
      'అప్పుడు ఒక ఏనుగు వచ్చి కుండను పగలగొట్టింది.',
      'మెల్లగా నీళ్లు పైకి వచ్చాయి.',
      'కాకి నీళ్లు తాగి ఎగిరిపోయింది.',
    ],
  },
  {
    page: 'storm',
    said: [0, 2, 4],
    sentences: [
      'Lightning is a giant spark that jumps through the sky.',
      'We see the flash first because light is much faster than sound.',
      'Sound needs a full hour to travel one kilometre.',
      'You count the seconds between the flash and the thunder and then you know how far away the storm is.',
    ],
  },
  {
    page: 'alice',
    said: [0, 1, 3, 5],
    sentences: [
      'Alice was sitting by her sister on the bank and she was tired of having nothing to do.',
      'She looked into the book that her sister was reading.',
      'It was full of coloured pictures and people talking on every page.',
      'The hot day made her feel sleepy and stupid.',
      'Then suddenly a white rabbit with pink eyes ran close by her.',
    ],
  },
  // One sentence that is not on the page.
  {
    page: 'crow',
    said: [0, 1, 4, 5, 6],
    sentences: [
      'ఆ రోజు చాలా ఎండగా ఉంది, ఒక కాకికి బాగా దాహం వేసింది.',
      'చివరికి ఒక ఇంటి పక్కన దానికి ఒక ఎత్తైన కుండ కనిపించింది.',
      'నాకు కూడా ఇప్పుడు దాహంగా ఉంది, ఈ కథ మా అమ్మ చెప్పింది.',
      'తర్వాత కాకి గులకరాళ్లు తీసుకుని ఒక్కొక్కటిగా కుండలో వేసింది.',
      'మెల్లగా నీళ్లు పైకి వచ్చాయి.',
      'కాకి నీళ్లు తాగి ఎగిరిపోయింది.',
    ],
  },
  {
    page: 'crow',
    said: [0, 1, 4, 6],
    sentences: [
      'The crow was very thirsty on that hot day.',
      'It saw a tall pitcher beside an empty house.',
      'We see the flash first because light is much faster than sound.',
      'Then it picked up a pebble and dropped it into the pitcher and then another one.',
      'At last the crow drank the water and flew away.',
    ],
  },
  {
    page: 'storm',
    said: [0, 2, 3],
    sentences: [
      'बिजली आसमान में दौड़ती एक बहुत बड़ी चिंगारी है।',
      'मुझे तूफ़ान से डर लगता है और कल हमारे घर में बिजली चली गई थी।',
      'चमक पहले दिखती है क्योंकि रोशनी आवाज़ से बहुत तेज़ चलती है।',
      'आवाज़ को एक किलोमीटर चलने में करीब तीन सेकंड लगते हैं।',
    ],
  },
];

/**
 * What Sarvam Prism answered to these pieces on 28 December 2026, in whole percent,
 * one number for each line of the page.
 */
export const SCORES: Record<string, number[]> = {
  'It was a very hot day and the crow was thirsty because it had not found any water.':
    [97, 3, 3, 2, 2, 3, 3],
  'Then it saw a tall pitcher near an empty house. There was only a little water at the bottom and the crow could not reach it.':
    [3, 95, 97, 3, 2, 2, 3],
  'Then a dog came and knocked the pitcher over with its paw. But slowly the water came up to the top.':
    [2, 14, 5, 3, 3, 97, 3],
  'In the end the crow drank the water and flew away.':
    [4, 2, 3, 3, 3, 3, 98],
  'उस दिन बहुत गर्मी थी और कौवा बहुत प्यासा था। उसे एक घर के पास एक ऊँचा घड़ा दिखा। घड़े में पानी बहुत नीचे था और कौवा वहाँ तक पहुँच नहीं पाया।':
    [96, 95, 97, 3, 3, 2, 3],
  'तब एक लड़के ने आकर घड़े को तोड़ दिया। फिर धीरे धीरे पानी ऊपर आ गया।':
    [6, 11, 3, 4, 3, 97, 3],
  'आखिर में कौवे ने पानी पिया और उड़ गया।':
    [6, 4, 3, 3, 3, 7, 97],
  'ఆ రోజు చాలా ఎండగా ఉంది, ఒక కాకికి బాగా దాహం వేసింది. చివరికి ఒక ఇంటి పక్కన దానికి ఒక ఎత్తైన కుండ కనిపించింది.':
    [95, 95, 3, 3, 3, 3, 3],
  'కుండ అడుగున కొంచెం నీళ్లు ఉన్నాయి, కానీ కాకికి అవి అందలేదు. అప్పుడు ఒక ఏనుగు వచ్చి కుండను పగలగొట్టింది. మెల్లగా నీళ్లు పైకి వచ్చాయి.':
    [8, 24, 94, 3, 3, 97, 3],
  'కాకి నీళ్లు తాగి ఎగిరిపోయింది.':
    [5, 4, 3, 3, 4, 4, 97],
  'Lightning is a giant spark that jumps through the sky. We see the flash first because light is much faster than sound.':
    [98, 4, 98, 4, 3],
  'Sound needs a full hour to travel one kilometre. You count the seconds between the flash and the thunder and then you know how far away the storm is.':
    [7, 3, 65, 6, 95],
  'Alice was sitting by her sister on the bank and she was tired of having nothing to do.':
    [77, 2, 6, 5, 3, 2],
  'She looked into the book that her sister was reading. It was full of coloured pictures and people talking on every page.':
    [3, 98, 2, 2, 2, 2],
  'The hot day made her feel sleepy and stupid. Then suddenly a white rabbit with pink eyes ran close by her.':
    [52, 3, 23, 97, 2, 98],
  'నాకు కూడా ఇప్పుడు దాహంగా ఉంది, ఈ కథ మా అమ్మ చెప్పింది. తర్వాత కాకి గులకరాళ్లు తీసుకుని ఒక్కొక్కటిగా కుండలో వేసింది.':
    [23, 34, 3, 3, 93, 4, 3],
  'మెల్లగా నీళ్లు పైకి వచ్చాయి. కాకి నీళ్లు తాగి ఎగిరిపోయింది.':
    [13, 7, 17, 9, 3, 98, 97],
  'The crow was very thirsty on that hot day. It saw a tall pitcher beside an empty house.':
    [97, 97, 3, 2, 2, 3, 3],
  'We see the flash first because light is much faster than sound. Then it picked up a pebble and dropped it into the pitcher and then another one.':
    [3, 26, 3, 3, 94, 3, 3],
  'At last the crow drank the water and flew away.':
    [4, 3, 3, 3, 3, 3, 97],
  'बिजली आसमान में दौड़ती एक बहुत बड़ी चिंगारी है। मुझे तूफ़ान से डर लगता है और कल हमारे घर में बिजली चली गई थी।':
    [96, 4, 4, 3, 3],
  'चमक पहले दिखती है क्योंकि रोशनी आवाज़ से बहुत तेज़ चलती है। आवाज़ को एक किलोमीटर चलने में करीब तीन सेकंड लगते हैं।':
    [16, 3, 97, 98, 16],
};

const LETTERS_A_SECOND = 15;
/** Too short for a pause, long enough to take a breath. */
const BREATH = 0.38;

/** Says a talk to the real cutter, as sound that is loud and quiet at the right moments. */
export function pieces({ sentences }: Talk): string[] {
  let state = 11;
  const noise = () => ((state = (state * 48_271) % 2_147_483_647) / 2_147_483_647) * 2 - 1;
  const middles: number[] = [];
  const sound: number[] = [];
  const add = (seconds: number, loud: number) => {
    for (let i = 0; i < seconds * RATE; i++) {
      const syllable = 0.55 + 0.45 * Math.sin((i / RATE) * 2 * Math.PI * 4);
      sound.push(noise() * 0.003 + noise() * loud * syllable);
    }
  };
  add(1, 0);
  for (const one of sentences) {
    const seconds = one.length / LETTERS_A_SECOND;
    middles.push(sound.length / RATE + seconds / 2);
    add(seconds, 0.3);
    add(BREATH, 0);
  }
  add(1, 0);

  const found: string[] = [];
  let from = 0;
  let fed = 0;
  const cutter = new Cutter({
    onPiece: () => {
      found.push(sentences.filter((_, i) => middles[i]! >= from && middles[i]! < fed / RATE).join(' '));
      from = fed / RATE;
    },
  });
  for (let at = 0; at < sound.length; at += 640) {
    fed = at + 640;
    cutter.feed(new Float32Array(sound.slice(at, at + 640)));
  }
  return found;
}
