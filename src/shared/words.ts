import type { Lang } from './pages.js';

/**
 * Every sentence the page can say when something does not work, in one place
 * and in three languages.
 *
 * The server never sends a sentence, only one of these code words. So no text
 * from a provider, no error code and no stack can reach a visitor.
 */

/** The film goes on YouTube, never into this repository. Empty means: do not mention it. */
export const FILM = '';

export type Sentence = Record<Lang, string>;

export const TROUBLE = {
  /** The page was open too long, or the server started anew. */
  again: {
    en: 'This page was open for a long time. Close the book again and go on.',
    te: 'ఈ పేజీ చాలాసేపటి నుంచి తెరిచి ఉంది. పుస్తకం మళ్ళీ మూసి కొనసాగించండి.',
    hi: 'यह पन्ना बहुत देर से खुला था। किताब फिर से बंद करके आगे बढ़िए।',
  },
  busy: {
    en: 'Many people are reading right now. Your words are safe. Press to send them again.',
    te: 'ఇప్పుడు చాలామంది చదువుతున్నారు. మీ మాటలు భద్రంగా ఉన్నాయి. మళ్ళీ పంపడానికి నొక్కండి.',
    hi: 'इस समय बहुत लोग पढ़ रहे हैं। आपकी बात सुरक्षित है। फिर भेजने के लिए दबाइए।',
  },
  slow: {
    en: 'The internet is slow just now. Your words are safe. Press to send them again.',
    te: 'ఇంటర్నెట్ నెమ్మదిగా ఉంది. మీ మాటలు భద్రంగా ఉన్నాయి. మళ్ళీ పంపడానికి నొక్కండి.',
    hi: 'इंटरनेट अभी धीमा है। आपकी बात सुरक्षित है। फिर भेजने के लिए दबाइए।',
  },
  unheard: {
    en: 'I could not make out the words. Come a little closer, or type instead.',
    te: 'మాటలు సరిగ్గా వినపడలేదు. కొంచెం దగ్గరగా మాట్లాడండి, లేదా టైప్ చేయండి.',
    hi: 'शब्द साफ़ नहीं सुनाई दिए। थोड़ा पास आकर बोलिए, या लिखकर बताइए।',
  },
  'no-page': {
    en: 'I need a printed page of an English book, with at least 40 words. Posters, handwriting and code do not work.',
    te: 'ఇంగ్లీష్ పుస్తకంలో అచ్చయిన పేజీ కావాలి, కనీసం 40 పదాలతో. పోస్టర్, చేతిరాత, కోడ్ పనిచేయవు.',
    hi: 'अंग्रेज़ी किताब का छपा हुआ पन्ना चाहिए, कम से कम 40 शब्दों का। पोस्टर, हाथ की लिखावट और कोड नहीं चलते।',
  },
  'photo-limit': {
    en: 'No more photos today. Tomorrow you can take new ones. Our own pages are open now.',
    te: 'ఈ రోజుకి ఫోటోలు అయిపోయాయి. రేపు మళ్ళీ తీయవచ్చు. మా పేజీలు ఇప్పుడే చదవవచ్చు.',
    hi: 'आज की फ़ोटो पूरी हो गईं। कल फिर ले सकते हैं। हमारे पन्ने अभी पढ़ सकते हैं।',
  },
  'your-limit': {
    en: 'You told back many pages today. Everyone should get a turn, so this is enough for one person and one day. Come back tomorrow.',
    te: 'ఈ రోజు చాలా పేజీలు చెప్పారు. అందరికీ అవకాశం రావాలి కాబట్టి ఒక్కరికి ఒక రోజుకు ఇంతే. రేపు మళ్ళీ రండి.',
    hi: 'आज आपने कई पन्ने सुना दिए। सबकी बारी आए, इसलिए एक व्यक्ति के लिए एक दिन में इतना ही। कल फिर आइए।',
  },
  'address-limit': {
    en: 'Many pages were told back from your network today. Everyone should get a turn. Come back tomorrow.',
    te: 'మీ నెట్‌వర్క్ నుంచి ఈ రోజు చాలా పేజీలు చెప్పారు. అందరికీ అవకాశం రావాలి. రేపు మళ్ళీ రండి.',
    hi: 'आपके नेटवर्क से आज बहुत पन्ने सुनाए गए। सबकी बारी आनी चाहिए। कल फिर आइए।',
  },
  'page-limit': {
    en: 'That was a lot for one page. Press “I am done”.',
    te: 'ఒక పేజీకి ఇది చాలు. “అయిపోయింది” నొక్కండి.',
    hi: 'एक पन्ने के लिए इतना बहुत है। “हो गया” दबाइए।',
  },
  'voice-rests': {
    en: 'My ears rest for today. Type what you remember instead, in any language.',
    te: 'ఈ రోజుకి నా చెవులకు విశ్రాంతి. గుర్తున్నది టైప్ చేయండి, ఏ భాషలోనైనా.',
    hi: 'आज के लिए मेरे कान आराम कर रहे हैं। जो याद है, लिखकर बताइए, किसी भी भाषा में।',
  },
  'lamp-out': {
    en: 'The lamp is out for today. We are students with a small budget, and today’s part is used up. Come back tomorrow morning.',
    te: 'ఈ రోజుకి దీపం ఆరిపోయింది. మేము విద్యార్థులం, మా డబ్బు కొంచెమే, ఈ రోజు భాగం అయిపోయింది. రేపు ఉదయం మళ్ళీ రండి.',
    hi: 'आज के लिए दीया बुझ गया है। हम विद्यार्थी हैं, हमारे पास थोड़े ही पैसे हैं, और आज का हिस्सा पूरा हो गया। कल सुबह फिर आइए।',
  },
  refused: {
    en: 'That did not work. Load the page again, please.',
    te: 'అది పని చేయలేదు. పేజీని మళ్ళీ తెరవండి.',
    hi: 'यह नहीं हो पाया। कृपया पन्ना फिर से खोलिए।',
  },
  broken: {
    en: 'Something broke on our side, not on yours. Please try once more.',
    te: 'మా వైపు ఏదో పాడైంది, మీ తప్పు కాదు. ఇంకోసారి ప్రయత్నించండి.',
    hi: 'गड़बड़ हमारी तरफ़ है, आपकी नहीं। एक बार फिर कोशिश कीजिए।',
  },
} as const satisfies Record<string, Sentence>;

export type Trouble = keyof typeof TROUBLE;

export function troubleOf(value: unknown): Trouble {
  return typeof value === 'string' && Object.hasOwn(TROUBLE, value) ? (value as Trouble) : 'broken';
}
