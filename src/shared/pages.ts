/**
 * The sample pages. One passage holds one idea and lights as a whole.
 *
 * Rules for writing an idea: one short fact, plain words, both wordings if
 * there are two ways to say it, and no two ideas where one follows from the
 * other. People say "it was thirsty" and seldom name the crow, and in Telugu
 * and Hindi nobody is named at all. So an idea also counts for somebody who is
 * not named, but never for somebody else. `answer` keeps the plain wording. Changing an idea changes what Sarvam Prism answers, so the test list
 * has to run for real again after every change here.
 */

export type Lang = 'te' | 'hi' | 'en';
export const LANGS: readonly Lang[] = ['te', 'hi', 'en'];

export interface Passage {
  text: string;
  idea: string;
  /** What the page asks when this is the darkest line at the end. */
  question: Record<Lang, string>;
  /** What a right answer says, if the idea holds more than the question asks for. */
  answer?: string;
  /** Used instead while another line is still dark, so the question gives nothing away. */
  shyQuestion?: { whileDark: number; question: Record<Lang, string> };
}

export interface Page {
  id: string;
  title: string;
  credit: string;
  passages: Passage[];
  /** Names and rare words that speech to text should expect. */
  keyterms: string[];
  /** The same page for people who read Telugu or Hindi. The ideas stay the same, so the judging does too. */
  translated?: Record<'te' | 'hi', { title: string; credit: string; texts: string[] }>;
  /** A page that is only there in English. This is what it is called in our lists, so that everybody knows what waits there. */
  called?: Record<'te' | 'hi', string>;
  /** Practice mode plays the numbers that were recorded for this other page. */
  recordedAs?: string;
}

export const PAGES: readonly Page[] = [
  {
    id: 'crow',
    title: 'The Crow and the Pitcher',
    credit: 'An old fable of Aesop, told in our own words',
    keyterms: ['crow', 'pitcher', 'pebble', 'stones', 'water', 'thirsty', 'కాకి', 'కుండ', 'రాళ్లు', 'దాహం', 'कौवा', 'घड़ा', 'कंकड़'],
    translated: {
      te: {
        title: 'కాకి, కుండ',
        credit: 'ఈసప్ పాత కథ, మా మాటల్లో',
        texts: [
          'ఆ రోజు ఎండ బాగా ఉంది. ఉదయం నుంచి నీళ్లు దొరకక ఒక కాకి దాహంతో ఉంది.',
          'చివరికి ఒక ఖాళీ ఇంటి పక్కన దానికి ఎత్తైన కుండ కనిపించింది.',
          'కుండ అడుగున కొంచెం నీళ్లు ఉన్నాయి, కానీ కాకికి అవి అందలేదు.',
          'కాకి తన బలమంతా పెట్టి కుండను తోసింది, కానీ కుండ చాలా బరువుగా ఉంది, పడలేదు.',
          'అప్పుడు కాకి ఒక గులకరాయి తీసుకుని కుండలో వేసింది, తర్వాత ఇంకొకటి, ఇంకొకటి.',
          'మెల్లగా నీళ్లు పైకి వచ్చాయి.',
          'నీళ్లు అంచు దాకా రాగానే కాకి తాగి ఎగిరిపోయింది.',
        ],
      },
      hi: {
        title: 'कौवा और घड़ा',
        credit: 'ईसप की पुरानी कहानी, हमारे शब्दों में',
        texts: [
          'उस दिन बहुत गर्मी थी। एक प्यासे कौवे को सुबह से पानी नहीं मिला था।',
          'आखिर उसे एक खाली घर के पास एक ऊँचा घड़ा दिखा।',
          'घड़े की तली में थोड़ा पानी था, पर कौवा उस तक पहुँच नहीं पाया।',
          'उसने पूरा ज़ोर लगाकर घड़े को धकेला, पर घड़ा इतना भारी था कि गिरा नहीं।',
          'फिर कौवे ने एक कंकड़ उठाकर घड़े में डाला, फिर दूसरा, और फिर एक और।',
          'धीरे-धीरे पानी ऊपर आया।',
          'जब पानी ऊपर तक पहुँचा, तो कौवे ने पिया और उड़ गया।',
        ],
      },
    },
    passages: [
      {
        text: 'It was a hot day, and a thirsty crow had found no water since morning.',
        idea: 'the crow or an unnamed "he" or "it" was thirsty',
        question: {
          te: 'కథ మొదట్లో కాకికి వచ్చిన సమస్య ఏమిటి?',
          hi: 'शुरू में कौवे को क्या परेशानी थी?',
          en: 'What was the crow’s problem at the start?',
        },
        answer: 'the crow was thirsty',
      },
      {
        text: 'At last it saw a tall pitcher beside an empty house.',
        idea: 'the crow or an unnamed "he" or "it" saw or found a pitcher or a pot',
        question: {
          te: 'ఖాళీ ఇంటి పక్కన కాకికి ఏం కనిపించింది?',
          hi: 'खाली घर के पास कौवे को क्या दिखा?',
          en: 'What did the crow see beside the empty house?',
        },
        answer: 'the crow saw a pitcher or a pot',
      },
      {
        text: 'There was a little water at the bottom, but the crow could not reach it.',
        idea: 'the water was too low, or the crow or an unnamed "it" could not reach the water',
        question: {
          te: 'కాకి వెంటనే నీళ్లు ఎందుకు తాగలేకపోయింది?',
          hi: 'कौवा तुरंत पानी क्यों नहीं पी सका?',
          en: 'Why could the crow not drink straight away?',
        },
        answer: 'the water was too low, or the crow could not reach it',
      },
      {
        text: 'It pushed the pitcher with all its strength, but the pitcher was too heavy to tip over.',
        idea: 'the crow or an unnamed "he" or "it" tried to push or tip the pot over',
        question: {
          te: 'రాళ్లు వేయడానికి ముందు, కాకి ఏం చేయడానికి ప్రయత్నించింది?',
          hi: 'कंकड़ डालने से पहले कौवे ने क्या करने की कोशिश की?',
          en: 'What did the crow try first, before the stones?',
        },
        answer: 'the crow tried to push or tip the pot over',
        shyQuestion: {
          whileDark: 4,
          question: {
            te: 'కాకి మొదట ఏం ప్రయత్నించింది?',
            hi: 'कौवे ने सबसे पहले क्या कोशिश की?',
            en: 'What did the crow try first?',
          },
        },
      },
      {
        text: 'Then the crow picked up a pebble and dropped it in, and then another, and another.',
        idea: 'the crow or an unnamed "he" or "it" dropped stones or pebbles into it',
        question: {
          te: 'కాకి కుండలో ఏం వేసింది?',
          hi: 'कौवे ने घड़े में क्या डाला?',
          en: 'What did the crow drop into the pitcher?',
        },
        answer: 'the crow dropped stones or pebbles into it',
      },
      {
        text: 'Slowly the water came up.',
        idea: 'the water came up, or that its level got higher',
        question: {
          te: 'అప్పుడు నీళ్లకు ఏమైంది?',
          hi: 'फिर पानी का क्या हुआ?',
          en: 'What happened to the water then?',
        },
      },
      {
        text: 'When it reached the top, the crow drank and flew away.',
        idea: 'the crow or an unnamed "he" or "it" drank, or drank water',
        question: {
          te: 'చివరికి కాకి ఏం చేయగలిగింది?',
          hi: 'आखिर में कौवा क्या कर पाया?',
          en: 'What could the crow do at last?',
        },
        answer: 'the crow drank',
      },
    ],
  },
  {
    id: 'storm',
    title: 'How far away is the storm?',
    credit: 'Our own words',
    keyterms: ['lightning', 'thunder', 'spark', 'sound', 'light', 'seconds', 'kilometre', 'మెరుపు', 'ఉరుము', 'శబ్దం', 'गरज', 'चमक', 'तूफान'],
    translated: {
      te: {
        title: 'తుఫాను ఎంత దూరంలో ఉంది?',
        credit: 'మా మాటల్లో',
        texts: [
          'మెరుపు అంటే ఆకాశంలో దూకే ఒక పెద్ద నిప్పురవ్వ.',
          'అది గాలిని ఎంత వేగంగా వేడి చేస్తుందంటే, గాలి ఒక్కసారిగా పగులుతుంది. ఆ చప్పుడునే మనం ఉరుము అంటాం.',
          'ముందు మెరుపు కనిపిస్తుంది, ఎందుకంటే వెలుగు శబ్దం కంటే చాలా వేగంగా వస్తుంది.',
          'శబ్దం ఒక కిలోమీటరు రావడానికి సుమారు మూడు సెకన్లు పడుతుంది.',
          'కాబట్టి మెరుపుకూ ఉరుముకూ మధ్య సెకన్లు లెక్కపెట్టండి, తుఫాను ఎంత దూరంలో ఉందో తెలుస్తుంది.',
        ],
      },
      hi: {
        title: 'तूफ़ान कितनी दूर है?',
        credit: 'हमारे शब्दों में',
        texts: [
          'बिजली आसमान में दौड़ती एक बहुत बड़ी चिंगारी है।',
          'वह हवा को इतनी तेज़ी से गरम करती है कि हवा फट पड़ती है, और वही धमाका गरज कहलाता है।',
          'चमक पहले दिखती है, क्योंकि रोशनी आवाज़ से बहुत तेज़ चलती है।',
          'आवाज़ को एक किलोमीटर चलने में क़रीब तीन सेकंड लगते हैं।',
          'इसलिए चमक और गरज के बीच के सेकंड गिनिए, पता चल जाएगा कि तूफ़ान कितनी दूर है।',
        ],
      },
    },
    passages: [
      {
        text: 'Lightning is a giant spark that jumps through the sky.',
        idea: 'lightning is a big spark',
        question: {
          te: 'మెరుపు అంటే ఏమిటి?',
          hi: 'आसमानी बिजली क्या होती है?',
          en: 'What is lightning?',
        },
      },
      {
        text: 'It heats the air so fast that the air bursts outward, and that burst is the sound we call thunder.',
        idea: 'the air heats up fast and bursts, and that is the thunder',
        question: {
          te: 'ఉరుము శబ్దం ఎలా వస్తుంది?',
          hi: 'गरज की आवाज़ कैसे बनती है?',
          en: 'How is the sound of thunder made?',
        },
      },
      {
        text: 'We see the flash first, because light is much faster than sound.',
        idea: 'light is faster than sound',
        question: {
          te: 'ఉరుము వినిపించే ముందే మెరుపు ఎందుకు కనిపిస్తుంది?',
          hi: 'गरज सुनाई देने से पहले चमक क्यों दिखती है?',
          en: 'Why do we see the flash before we hear the thunder?',
        },
      },
      {
        text: 'Sound needs about three seconds to travel one kilometre.',
        idea: 'sound takes about three seconds for one kilometre',
        question: {
          te: 'ఒక కిలోమీటరు వెళ్ళడానికి శబ్దానికి ఎంత సమయం పడుతుంది?',
          hi: 'आवाज़ को एक किलोमीटर जाने में कितना समय लगता है?',
          en: 'How long does sound need for one kilometre?',
        },
      },
      {
        text: 'So count the seconds between the flash and the thunder, and you know how far away the storm is.',
        idea: 'counting the seconds after the flash tells how far away the storm is',
        question: {
          te: 'తుఫాను ఎంత దూరంలో ఉందో ఎలా తెలుసుకోవచ్చు?',
          hi: 'तूफान कितनी दूर है, यह कैसे पता करें?',
          en: 'How can you find out how far away the storm is?',
        },
      },
    ],
  },
  {
    id: 'alice',
    title: 'Down the Rabbit-Hole',
    credit: 'Lewis Carroll, Alice’s Adventures in Wonderland, 1865',
    called: { te: 'కుందేలు బొరియలోకి', hi: 'खरगोश के बिल में' },
    keyterms: ['Alice', 'sister', 'book', 'pictures', 'daisy', 'daisies', 'White Rabbit', 'ఆలిస్', 'కుందేలు', 'అక్క', 'ऐलिस', 'खरगोश'],
    passages: [
      {
        text: 'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do:',
        idea: 'Alice or an unnamed "she", but not her sister, was bored or tired of having nothing to do',
        question: {
          te: 'చేయడానికి ఏమీ లేక ఆలిస్‌కి ఎలా అనిపించింది?',
          hi: 'करने को कुछ नहीं था, तो ऐलिस को कैसा लगा?',
          en: 'How did Alice feel with nothing to do?',
        },
        answer: 'Alice was tired or bored',
      },
      {
        text: 'once or twice she had peeped into the book her sister was reading,',
        idea: 'her sister was reading',
        question: {
          te: 'ఆ సమయంలో ఆలిస్ వాళ్ళ అక్క ఏం చేస్తోంది?',
          hi: 'उसकी बहन क्या कर रही थी?',
          en: 'What was her sister doing?',
        },
        answer: 'her sister was reading a book',
      },
      {
        text: 'but it had no pictures or conversations in it, “and what is the use of a book,” thought Alice “without pictures or conversations?”',
        idea: 'the book had no pictures',
        question: {
          te: 'ఆ పుస్తకంలో ఆలిస్‌కి ఏం నచ్చలేదు?',
          hi: 'उस किताब में ऐलिस को क्या पसंद नहीं आया?',
          en: 'What did Alice not like about the book?',
        },
      },
      {
        text: 'So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid),',
        idea: 'Alice or an unnamed "she", but not her sister, felt or got sleepy',
        question: {
          te: 'ఎండ వల్ల ఆలిస్‌కి ఏమైంది?',
          hi: 'गर्मी से ऐलिस को क्या होने लगा?',
          en: 'What did the hot day do to Alice?',
        },
        answer: 'Alice felt sleepy',
      },
      {
        text: 'whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies,',
        idea: 'Alice or an unnamed "she" thought about flowers or daisies, or about making a chain of them',
        question: {
          te: 'ఆలిస్ ఏం తయారు చేద్దామని అనుకుంది?',
          hi: 'ऐलिस क्या बनाने की सोच रही थी?',
          en: 'What did Alice think of making?',
        },
        answer: 'Alice thought about flowers or a daisy chain',
      },
      {
        text: 'when suddenly a White Rabbit with pink eyes ran close by her.',
        idea: 'a rabbit ran or hurried past',
        question: {
          te: 'ఉన్నట్టుండి ఆలిస్ పక్క నుంచి ఎవరు పరిగెత్తారు?',
          hi: 'अचानक उसके पास से कौन भागा?',
          en: 'Who ran past her suddenly?',
        },
        answer: 'it was a rabbit',
      },
    ],
  },
];

const ALICE = PAGES.find((page) => page.id === 'alice')!;

/** What stands on the photo of the old page that lies ready, for practice mode. It ends where that page ends. */
export const OLD_PAGE: Page = {
  id: 'old',
  recordedAs: 'alice',
  title: 'Down the Rabbit-Hole',
  credit: 'Alice’s Adventures in Wonderland, Chicago 1900, typed by us',
  keyterms: ALICE.keyterms,
  passages: ALICE.passages.slice(0, 4).map((passage, line) => ({
    ...passage,
    text: [
      'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do;',
      'once or twice she had peeped into the book her sister was reading,',
      'but it had no pictures or conversations in it, “and what is the use of a book,” thought Alice, “without pictures or conversations?”',
      'So she was considering, in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the',
    ][line]!,
  })),
};

/** One of our pages as it is read aloud, the title first. Not every page is there in every language. */
export function aloud(page: Page, lang: Lang): string | undefined {
  const { title, texts } = lang === 'en' ? { title: page.title, texts: page.passages.map((one) => one.text) } : (page.translated?.[lang] ?? {});
  return title && texts && [/[.?!]$/.test(title) ? title : `${title}.`, ...texts].join(' ');
}

export function pageById(id: unknown): Page | undefined {
  return id === OLD_PAGE.id ? OLD_PAGE : PAGES.find((page) => page.id === id);
}

/** The question for a dark line. Picks the shy one while it would give another line away. */
export function questionFor(page: Page, idea: number, dark: readonly number[]) {
  const passage = page.passages[idea];
  if (!passage) return undefined;
  const shy = passage.shyQuestion;
  return shy && dark.includes(shy.whileDark)
    ? { text: shy.question, shy: true }
    : { text: passage.question, shy: false };
}
