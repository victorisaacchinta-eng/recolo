import type { Lang } from '../shared/pages.js';
import type { Sentence } from '../shared/words.js';
import type { NoEars } from './ears.js';
import type { PhotoProblem } from './look.js';

/** Everything the page says when all is well. It speaks the language that was chosen. */
export const SAY = {
  /** First what to do, then what happens. The other way round nobody new could tell what this is. */
  todo: {
    en: 'Read\u00a0a\u00a0page. Close\u00a0it. Say\u00a0what\u00a0you\u00a0remember.',
    te: 'పేజీ చదవండి. మూయండి. గుర్తున్నది చెప్పండి.',
    hi: 'पन्ना पढ़िए। बंद कीजिए। जो याद है, बोलिए।',
  },
  promise: {
    en: 'Every line you remember lights\u00a0up. Speak Telugu, Hindi or English.',
    te: 'గుర్తున్న ప్రతి వాక్యం వెలుగుతుంది. తెలుగులో మాట్లాడండి.',
    hi: 'जो\u00a0पंक्ति\u00a0याद\u00a0आए,\u00a0वह\u00a0रोशन\u00a0हो\u00a0जाएगी। हिन्दी\u00a0में\u00a0बोलिए।',
  },
  open: { en: 'Open the book', te: 'పుస్తకం తెరవండి', hi: 'किताब खोलिए' },
  closedBook: { en: 'The red book. Press it, and it opens.', te: 'ఎర్ర పుస్తకం. నొక్కితే తెరుచుకుంటుంది.', hi: 'लाल किताब। दबाइए, तो खुल जाएगी।' },
  intro: {
    en: 'Read this page. Then close the book and say what you remember.',
    te: 'ఈ పేజీ చదవండి. తర్వాత పుస్తకం మూసి, గుర్తున్నది చెప్పండి.',
    hi: 'यह पन्ना पढ़िए। फिर किताब बंद करके, जो याद है, बोलिए।',
  },
  /** Over every page that stands there in English. People expected the page itself in their language. */
  inEnglish: {
    en: 'Read it in English. Then close it and tell it in Telugu, Hindi or English.',
    te: 'ఇంగ్లీష్‌లో చదవండి. తర్వాత పుస్తకం మూసి, తెలుగులో చెప్పండి.',
    hi: 'अंग्रेज़ी में पढ़िए। फिर किताब बंद करके, हिन्दी में बताइए।',
  },
  yourPage: { en: 'This is your page.', te: 'ఇది మీ పేజీ.', hi: 'यह आपका पन्ना है।' },
  oldPageIs: { en: 'The same page in clean letters.', te: 'అదే పేజీ, స్పష్టమైన అక్షరాల్లో.', hi: 'वही पन्ना, साफ़ अक्षरों में।' },
  firstPart: {
    en: 'It was long, so I took the first part.',
    te: 'పేజీ పెద్దగా ఉంది, అందుకే మొదటి భాగం తీసుకున్నాను.',
    hi: 'पन्ना लंबा था, इसलिए पहला हिस्सा लिया है।',
  },
  close: { en: 'Close the book', te: 'పుస్తకం మూయండి', hi: 'किताब बंद कीजिए' },
  language: { en: 'Language', te: 'భాష', hi: 'भाषा' },
  readHere: { en: '', te: 'ఈ పేజీని తెలుగులో చదవండి', hi: 'यह पन्ना हिन्दी में पढ़िए' },
  readEnglish: { en: '', te: 'ఇంగ్లీష్‌లో చదవండి', hi: 'अंग्रेज़ी में पढ़िए' },
  listen: { en: 'Listen', te: 'వినండి', hi: 'सुनिए' },
  pause: { en: 'Pause', te: 'ఆపండి', hi: 'रोकिए' },
  fromMyBook: { en: 'Use my own book', te: 'నా పుస్తకం', hi: 'मेरी किताब' },
  oldPage: { en: 'No book here? Take this old page', te: 'పుస్తకం దగ్గర లేదా? ఈ పాత పేజీ తీసుకోండి', hi: 'किताब पास नहीं है? यह पुराना पन्ना लीजिए' },
  /** Behind a title of ours in the list, so that the English one beside it does not look forgotten. */
  englishPage: { en: 'English page:', te: 'ఇంగ్లీష్ పేజీ:', hi: 'अंग्रेज़ी पन्ना:' },
  others: { en: 'Or read another page', te: 'లేదా ఇంకో పేజీ చదవండి', hi: 'या कोई और पन्ना पढ़िए' },
  practice: { en: 'Practice', te: 'ప్రాక్టీస్', hi: 'अभ्यास' },
  practiceIs: {
    en: 'This is practice. It cannot hear or read photos yet and only knows sentences that were recorded before.',
    te: 'ఇది ప్రాక్టీస్ మాత్రమే. దీనికి ఇంకా వినపడదు, ఫోటోలు చదవలేదు. ముందే సిద్ధం చేసిన వాక్యాలే తెలుసు.',
    hi: 'यह केवल अभ्यास है। यह अभी सुन नहीं सकता, फ़ोटो नहीं पढ़ सकता और सिर्फ़ पहले से तैयार वाक्य जानता है।',
  },
  yourVoice: {
    en: 'Your voice and your photo go to Sarvam AI to be understood. Recolo saves no voice, no photo and no text. Sarvam may keep a photo for up to 45 days.',
    te: 'మీ గొంతు, మీ ఫోటో అర్థం చేసుకోవడానికి Sarvam AI కి వెళ్తాయి. Recolo గొంతును, ఫోటోను, మాటలను దాచుకోదు. Sarvam ఫోటోను 45 రోజుల వరకు ఉంచుకోవచ్చు.',
    hi: 'आपकी आवाज़ और फ़ोटो समझने के लिए Sarvam AI के पास जाती हैं। Recolo न आवाज़ रखता है, न फ़ोटो, न शब्द। Sarvam फ़ोटो 45 दिन तक रख सकता है।',
  },

  /** Nobody has to repeat the page. The meaning is enough. */
  tell: { en: 'Tell it in your own words.', te: 'మీ మాటల్లో చెప్పండి.', hi: 'अपने शब्दों में बताइए।' },
  start: {
    en: 'Start anywhere. One small thing is enough.',
    te: 'ఎక్కడి నుంచైనా మొదలుపెట్టండి. ఒక్క చిన్న విషయం చాలు.',
    hi: 'कहीं से भी शुरू कीजिए। एक छोटी सी बात भी काफ़ी है।',
  },
  notHere: {
    en: 'I hear you, but I do not find this on the page. Tell me something else you remember.',
    te: 'మీ మాట వినపడింది, కానీ అది ఈ పేజీలో కనిపించలేదు. గుర్తున్న ఇంకో విషయం చెప్పండి.',
    hi: 'आपकी बात सुनी, पर वह इस पन्ने पर नहीं मिली। जो और याद हो, वह बताइए।',
  },
  more: { en: 'Yes. Say a little more.', te: 'అవును. ఇంకొంచెం చెప్పండి.', hi: 'हाँ। थोड़ा और बताइए।' },
  andThen: {
    en: 'Good. And what about it? Say a little more.',
    te: 'బాగుంది. దాని గురించి ఇంకొంచెం చెప్పండి.',
    hi: 'अच्छा। उसके बारे में थोड़ा और बताइए।',
  },
  allRight: {
    en: 'That is all right. Go on with anything else you remember.',
    te: 'పర్వాలేదు. గుర్తున్న ఇంకేదైనా చెప్పండి.',
    hi: 'कोई बात नहीं। जो और याद हो, वह बताइए।',
  },
  catchingUp: { en: 'One moment, the light is on its way.', te: 'ఒక్క క్షణం, వెలుగు వస్తోంది.', hi: 'एक पल, रोशनी आ रही है।' },
  sendAgain: { en: 'Send again', te: 'మళ్ళీ పంపండి', hi: 'फिर भेजिए' },
  helpMe: { en: 'Ask me', te: 'నన్ను అడగండి', hi: 'मुझसे पूछिए' },
  done: { en: 'I am done', te: 'అయిపోయింది', hi: 'हो गया' },
  forgot: { en: 'I do not remember', te: 'గుర్తు లేదు', hi: 'याद नहीं' },
  type: { en: 'Type', te: 'టైప్', hi: 'लिखें' },
  speak: { en: 'Speak', te: 'మాట్లాడండి', hi: 'बोलें' },
  pick: { en: 'Pick', te: 'ఎంపిక', hi: 'चुनें' },
  typeHere: { en: 'Type what you remember', te: 'గుర్తున్నది టైప్ చేయండి', hi: 'जो याद है, लिखिए' },
  answerHere: { en: 'Your answer', te: 'మీ జవాబు', hi: 'आपका जवाब' },
  sayIt: { en: 'Say it', te: 'చెప్పండి', hi: 'बताइए' },
  unknown: {
    en: 'Practice does not know this sentence. It only knows the recorded ones.',
    te: 'ప్రాక్టీస్‌కి ఈ వాక్యం తెలియదు. ముందే సిద్ధం చేసిన వాక్యాలే తెలుసు.',
    hi: 'अभ्यास यह वाक्य नहीं जानता। वह सिर्फ़ पहले से तैयार वाक्य जानता है।',
  },

  whole: { en: 'You told back the whole page.', te: 'పేజీ మొత్తం చెప్పేశారు.', hi: 'आपने पूरा पन्ना सुना दिया।' },
  oneGotAway: {
    en: 'One got away. It is the dimmer one. Read it once more.',
    te: 'ఒకటి మిగిలిపోయింది. మసకగా ఉన్నది అదే. దాన్ని ఇంకోసారి చదవండి.',
    hi: 'एक छूट गई, वही जो धुंधली है। उसे एक बार और पढ़िए।',
  },
  someGotAway: {
    en: 'The dimmer ones got away. Read them once more.',
    te: 'మసకగా ఉన్నవి మిగిలిపోయాయి. వాటిని ఇంకోసారి చదవండి.',
    hi: 'जो धुंधली हैं, वे छूट गईं। उन्हें एक बार और पढ़िए।',
  },
  onceMore: { en: 'Shall we read it once more?', te: 'ఇంకోసారి చదువుదామా?', hi: 'एक बार और पढ़ें?' },
  closeAgain: { en: 'Close it again', te: 'మళ్ళీ మూయండి', hi: 'फिर बंद कीजिए' },
  savePicture: { en: 'Save the picture', te: 'చిత్రంగా సేవ్ చేయండి', hi: 'तस्वीर सहेजिए' },
  saveFilm: { en: 'Save it as a film', te: 'వీడియోగా సేవ్ చేయండి', hi: 'वीडियो सहेजिए' },
  filming: { en: 'Filming, one moment.', te: 'వీడియో తయారవుతోంది.', hi: 'वीडियो बन रहा है।' },
  next: { en: 'Next:', te: 'తర్వాత:', hi: 'आगे:' },

  looking: { en: 'Looking at your photo.', te: 'మీ ఫోటో చూస్తున్నాను.', hi: 'आपकी फ़ोटो देखी जा रही है।' },
  readingIt: { en: 'Reading your page.', te: 'మీ పేజీ చదువుతున్నాను.', hi: 'आपका पन्ना पढ़ा जा रहा है।' },
  readingTakes: { en: 'This takes 5 to 10 seconds.', te: '5 నుంచి 10 సెకన్లు పడుతుంది.', hi: 'इसमें 5 से 10 सेकंड लगते हैं।' },
  photoLate: {
    en: 'It did not work this time. The internet may be slow. Take the photo once more, or read one of our pages.',
    te: 'ఈసారి కుదరలేదు. ఇంటర్నెట్ నెమ్మదిగా ఉండవచ్చు. ఇంకోసారి ఫోటో తీయండి, లేదా మా పేజీ చదవండి.',
    hi: 'इस बार नहीं हो पाया। शायद इंटरनेट धीमा है। एक बार और फ़ोटो लीजिए, या हमारा पन्ना पढ़िए।',
  },
  notCounted: { en: 'This photo did not count.', te: 'ఈ ఫోటో లెక్కలోకి రాలేదు.', hi: 'यह फ़ोटो गिनी नहीं गई।' },
  noneLeft: { en: 'Your own book again tomorrow', te: 'మీ పుస్తకం రేపు మళ్ళీ చదవవచ్చు', hi: 'अपनी किताब कल फिर पढ़ सकते हैं' },
  ourPage: { en: 'Read our page', te: 'మా పేజీ చదవండి', hi: 'हमारा पन्ना पढ़िए' },
  readingLong: {
    en: 'This takes longer than usual. You can wait, or read one of our pages.',
    te: 'మామూలు కంటే ఎక్కువ సేపు పడుతోంది. ఆగవచ్చు, లేదా మా పేజీ చదవవచ్చు.',
    hi: 'इसमें ज़्यादा समय लग रहा है। आप रुक सकते हैं, या हमारा कोई पन्ना पढ़ सकते हैं।',
  },
  practiceRead: {
    en: 'Your photo is good, every line can be seen. Practice cannot read it yet, so take the old page here instead.',
    te: 'మీ ఫోటో బాగుంది, అన్ని వరుసలూ కనిపిస్తున్నాయి. ప్రాక్టీస్ దాన్ని ఇంకా చదవలేదు, అందుకే ఇక్కడి పాత పేజీ తీసుకోండి.',
    hi: 'आपकी फ़ोटो अच्छी है, हर पंक्ति दिखती है। अभ्यास इसे अभी पढ़ नहीं सकता, इसलिए यहाँ का पुराना पन्ना लीजिए।',
  },
  takeOld: { en: 'Take the old page', te: 'పాత పేజీ తీసుకోండి', hi: 'पुराना पन्ना लीजिए' },
  anotherPhoto: { en: 'Take another photo', te: 'ఇంకో ఫోటో', hi: 'दूसरी फ़ोटो लीजिए' },
} as const satisfies Record<string, Sentence>;

/** Is it listening? Said large, in the place that is always in sight. */
export const EAR = {
  starting: { en: 'Allow the microphone.', te: 'మైక్రోఫోన్‌కి అనుమతి ఇవ్వండి.', hi: 'माइक्रोफ़ोन की अनुमति दीजिए।' },
  pressAllow: { en: 'Your browser is asking now. Press “Allow”.', te: 'బ్రౌజర్ ఇప్పుడు అడుగుతోంది. “Allow” నొక్కండి.', hi: 'ब्राउज़र अभी पूछ रहा है। “Allow” दबाइए।' },
  ready: { en: 'Listening. Speak now.', te: 'వింటున్నాను. ఇప్పుడు చెప్పండి.', hi: 'माइक चालू है। अब बोलिए।' },
  goOn: { en: 'Listening. Go on.', te: 'వింటున్నాను. ఇంకా చెప్పండి.', hi: 'माइक चालू है। आगे बताइए।' },
  answer: { en: 'Listening. Your answer?', te: 'వింటున్నాను. మీ జవాబు?', hi: 'माइक चालू है। आपका जवाब?' },
  hearing: { en: 'I hear you.', te: 'మీ మాట వినపడుతోంది.', hi: 'आपकी आवाज़ आ रही है।' },
  heard: { en: 'I heard you. One moment.', te: 'విన్నాను. ఒక్క క్షణం.', hi: 'सुन लिया। एक पल।' },
  asking: { en: 'Listen to the question.', te: 'ప్రశ్న వినండి.', hi: 'सवाल सुनिए।' },
  nothing: { en: 'I hear nothing yet.', te: 'ఇంకా ఏమీ వినపడలేదు.', hi: 'अभी तक कुछ सुनाई नहीं दिया।' },
  louder: {
    en: 'Speak a little louder and closer. Or press “Type”.',
    te: 'కొంచెం గట్టిగా, దగ్గరగా మాట్లాడండి. లేదా “టైప్” నొక్కండి.',
    hi: 'थोड़ा ज़ोर से और पास से बोलिए। या “लिखें” दबाइए।',
  },
  asleep: { en: 'I stopped listening.', te: 'వినడం ఆపాను.', hi: 'सुनना रुक गया है।' },
  wake: { en: 'Press the button and go on.', te: 'బటన్ నొక్కి కొనసాగించండి.', hi: 'बटन दबाकर आगे बढ़िए।' },
  practice: { en: 'Practice. Tap a sentence.', te: 'ప్రాక్టీస్. ఒక వాక్యం నొక్కండి.', hi: 'अभ्यास। एक वाक्य दबाइए।' },
  practiceAnswer: { en: 'Practice. Tap an answer.', te: 'ప్రాక్టీస్. ఒక జవాబు నొక్కండి.', hi: 'अभ्यास। एक जवाब दबाइए।' },
  noMicrophone: { en: 'There is no microphone in practice.', te: 'ప్రాక్టీస్‌లో మైక్రోఫోన్ లేదు.', hi: 'अभ्यास में माइक्रोफ़ोन नहीं है।' },
  again: { en: 'Try the microphone again', te: 'మైక్రోఫోన్ మళ్ళీ ప్రయత్నించండి', hi: 'माइक्रोफ़ोन फिर आज़माइए' },
  goOnSpeaking: { en: 'Go on speaking', te: 'మళ్ళీ మాట్లాడండి', hi: 'आगे बोलिए' },
  youSaid: { en: 'You said:', te: 'మీరు అన్నది:', hi: 'आपने कहा:' },
  found: { en: 'Yes, that is on the page.', te: 'అవును, ఇది పేజీలో ఉంది.', hi: 'हाँ, यह पन्ने पर है।' },
  notFound: { en: 'I do not find that on this page.', te: 'ఇది ఈ పేజీలో కనిపించలేదు.', hi: 'यह इस पन्ने पर नहीं मिला।' },
  stuck: { en: 'Stuck? Press “Ask\u00a0me”.', te: 'గుర్తు రావడం లేదా? “నన్ను\u00a0అడగండి” నొక్కండి.', hi: 'याद नहीं आ रहा? “मुझसे\u00a0पूछिए” दबाइए।' },
} as const satisfies Record<string, Sentence>;

export const NO_EARS: Record<NoEars, Sentence> = {
  'not-allowed': { en: 'The microphone is blocked.', te: 'మైక్రోఫోన్‌కి అనుమతి లేదు.', hi: 'माइक्रोफ़ोन की अनुमति नहीं है।' },
  'in-use': { en: 'The microphone does not answer.', te: 'మైక్రోఫోన్ పనిచేయడం లేదు.', hi: 'माइक्रोफ़ोन काम नहीं कर रहा।' },
  'not-here': { en: 'I cannot hear you here.', te: 'ఇక్కడ మీ మాట వినపడదు.', hi: 'यहाँ आपकी आवाज़ नहीं सुनाई देती।' },
};

/** And what to do about it. Typing always works. */
export const WAY_OUT: Record<NoEars, Sentence> = {
  'not-allowed': {
    en: 'Tap the icon beside the address, allow the microphone, then try again. Or type below.',
    te: 'అడ్రస్ పక్కన ఉన్న గుర్తును నొక్కి మైక్రోఫోన్‌కి అనుమతి ఇచ్చి, మళ్ళీ ప్రయత్నించండి. లేదా కింద టైప్ చేయండి.',
    hi: 'पते के पास वाला निशान दबाकर माइक्रोफ़ोन की अनुमति दीजिए, फिर आज़माइए। या नीचे लिखिए।',
  },
  'in-use': {
    en: 'Another app or a call may be using it. Close that, then try again. Or type below.',
    te: 'ఇంకో యాప్ లేదా కాల్ దాన్ని వాడుతూ ఉండవచ్చు. అది ఆపి, మళ్ళీ ప్రయత్నించండి. లేదా కింద టైప్ చేయండి.',
    hi: 'शायद कोई और ऐप या कॉल इसे इस्तेमाल कर रहा है। उसे बंद करके फिर आज़माइए। या नीचे लिखिए।',
  },
  'not-here': {
    en: 'Open this page in Chrome or Safari. Or type below.',
    te: 'ఈ పేజీని Chrome లేదా Safari లో తెరవండి. లేదా కింద టైప్ చేయండి.',
    hi: 'यह पन्ना Chrome या Safari में खोलिए। या नीचे लिखिए।',
  },
};

export const BAD_PHOTO: Record<PhotoProblem | 'not-a-picture', Sentence> = {
  dark: {
    en: 'It is too dark to read. Take the book closer to a lamp or a window and try once more.',
    te: 'చదవడానికి చీకటిగా ఉంది. పుస్తకాన్ని దీపం దగ్గరకో కిటికీ దగ్గరకో తీసుకెళ్ళి ఇంకోసారి తీయండి.',
    hi: 'पढ़ने के लिए बहुत अँधेरा है। किताब को लैंप या खिड़की के पास ले जाकर एक बार और खींचिए।',
  },
  blurred: {
    en: 'The letters are blurred. Hold the phone still above the page for a moment, then take it.',
    te: 'అక్షరాలు మసకగా ఉన్నాయి. ఫోన్‌ను పేజీ పైన ఒక్క క్షణం కదలకుండా పట్టుకుని తీయండి.',
    hi: 'अक्षर धुंधले हैं। फ़ोन को पन्ने के ऊपर एक पल स्थिर रखिए, फिर खींचिए।',
  },
  far: {
    en: 'The letters are very small. Come closer, until one page fills the picture.',
    te: 'అక్షరాలు చాలా చిన్నగా ఉన్నాయి. ఒక పేజీ ఫోటో నిండా వచ్చేలా దగ్గరకు రండి.',
    hi: 'अक्षर बहुत छोटे हैं। इतना पास आइए कि एक पन्ना पूरी फ़ोटो में आ जाए।',
  },
  'no-lines': {
    en: 'I do not see lines of text here. Lay the book flat and take one page from above.',
    te: 'ఇక్కడ అక్షరాల వరుసలు కనిపించడం లేదు. పుస్తకాన్ని సమంగా పెట్టి ఒక పేజీని పై నుంచి తీయండి.',
    hi: 'यहाँ लिखी हुई पंक्तियाँ नहीं दिख रहीं। किताब को सीधा रखकर ऊपर से एक पन्ना खींचिए।',
  },
  'not-a-picture': {
    en: 'I cannot open this file. Take a photo with your phone, or choose a JPEG or PNG.',
    te: 'ఈ ఫైల్ తెరవలేకపోతున్నాను. ఫోన్‌తో ఫోటో తీయండి, లేదా JPEG, PNG ఎంచుకోండి.',
    hi: 'यह फ़ाइल नहीं खुल रही। फ़ोन से फ़ोटो लीजिए, या JPEG या PNG चुनिए।',
  },
};

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** What was reached, never what is missing to a full mark. It is a lamp, not an exam. */
export function youLit(lang: Lang, lines: number): string {
  if (lang === 'te') return lines === 1 ? 'మీరు ఒక వాక్యం వెలిగించారు.' : `మీరు ${lines} వాక్యాలు వెలిగించారు.`;
  if (lang === 'hi') return lines === 1 ? 'आपने एक पंक्ति रोशन की।' : `आपने ${lines} पंक्तियाँ रोशन कीं।`;
  return `You lit ${NUMBERS[lines] ?? lines} ${lines === 1 ? 'line' : 'lines'}.`;
}

/** Said at the button, before somebody takes a photo. */
export function ownLeft(lang: Lang, pages: number): string {
  if (lang === 'te') return pages === 1 ? 'ఇంకా 1 పేజీ' : `ఇంకా ${pages} పేజీలు`;
  if (lang === 'hi') return pages === 1 ? 'आज 1 पन्ना और' : `आज ${pages} पन्ने और`;
  return `${pages} ${pages === 1 ? 'page' : 'pages'} left today`;
}

/** The same, as somebody says it about themselves on a picture they keep. */
export function iTold(lang: Lang, lines: number, whole: boolean): string {
  if (lang === 'te') return whole ? 'పేజీ మొత్తం గుర్తుంచుకుని చెప్పాను.' : lines === 1 ? 'గుర్తుంచుకుని ఒక వాక్యం చెప్పాను.' : `గుర్తుంచుకుని ${lines} వాక్యాలు చెప్పాను.`;
  if (lang === 'hi') return whole ? 'मैंने पूरा पन्ना याद से सुनाया।' : lines === 1 ? 'मैंने एक पंक्ति याद से सुनाई।' : `मैंने ${lines} पंक्तियाँ याद से सुनाईं।`;
  return whole ? 'I told back the whole page from memory.' : `I told back ${NUMBERS[lines] ?? lines} ${lines === 1 ? 'line' : 'lines'} from memory.`;
}
