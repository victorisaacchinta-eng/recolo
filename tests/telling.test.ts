import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AskRequest, PageReply, TellReply, TellRequest } from '../src/shared/api.js';
import type { Trouble } from '../src/shared/words.js';
import { RATE } from '../src/shared/wav.js';
import type { EarEvents, NoEars } from '../src/ui/ears.js';
import type { PhotoLook } from '../src/ui/photo.js';
import { Refused } from '../src/ui/server.js';
import { BAD_PHOTO, SAY } from '../src/ui/speech.js';
import { PAGES } from '../src/shared/pages.js';
import { TROUBLE } from '../src/shared/words.js';
import { Telling } from '../src/ui/telling.js';

const nothing: TellReply = { text: '', lit: [], best: {}, wait: false, unknown: false };
const sound = (seconds: number) => new Float32Array(RATE * seconds);

let asked: { request: TellRequest; seconds: number | undefined }[];
let answers: (Partial<TellReply> | Trouble)[];
let ear: EarEvents;
let missing: NoEars | undefined;
let open: boolean;
let speaking: boolean;
let played: (string | Blob)[];
let spoken: object[];
let put: AskRequest[];
let translated: string | undefined;
let pages: PageReply[];
/** So long the browser needs before it makes a change. */
let slow = 0;
/** So many seconds until a spoken question has come. */
let voiceNeeds = 0;
let look: PhotoLook;
let start: { maySpeak: boolean; voices: string; refuse?: Trouble };
let telling: Telling;

beforeEach(async () => {
  vi.useFakeTimers();
  [asked, answers, played, pages, spoken, put] = [[], [], [], [], [], []];
  translated = 'காகம் எதைப் பார்த்தது?';
  look = { file: new Blob(['small']), url: 'blob:small' };
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:first' });
  missing = undefined;
  open = speaking = false;
  start = { maySpeak: true, voices: '' };
  telling = new Telling(
    {
      server: {
        state: async () => ({ mode: 'live', maySpeak: true, voices: '' }),
        open: async () => {
          if (start.refuse) throw new Refused(start.refuse);
          return { mode: 'live', ticket: 'ticket', maySpeak: start.maySpeak, voices: start.voices };
        },
        tell: async (request, piece) => {
          asked.push({ request, seconds: piece && piece.length / RATE });
          await new Promise((done) => setTimeout(done, 500));
          const answer = answers.shift() ?? {};
          if (typeof answer === 'string') throw new Refused(answer);
          return { ...nothing, text: request.text ?? 'heard words', ...answer };
        },
        read: async () => ({ job: 'job' }),
        page: async () => pages.shift() ?? {},
        say: async (question) => {
          spoken.push(question);
          await new Promise((done) => setTimeout(done, voiceNeeds * 1_000));
          return new Blob(['voice']);
        },
        ask: async (question) => {
          put.push(question);
          await new Promise((done) => setTimeout(done, 1_000));
          if (translated === undefined) throw new Refused('slow');
          return { text: translated, asked: 'sealed' };
        },
        crash: () => undefined,
      },
      ears: (events) => {
        ear = events;
        return {
          open: async () => {
            open = missing === undefined;
            return missing;
          },
          get isSpeaking() {
            return speaking;
          },
          pause: () => void (open = false),
          resume: () => void (open = true),
          flush: () => undefined,
          close: () => void (open = false),
        };
      },
      play: async (url) => {
        played.push(url);
        expect(open).toBe(false);
        await new Promise((done) => setTimeout(done, 2_000));
      },
      loudness: () => undefined,
      photo: async () => look,
      oldPhoto: async () => new Blob(['old']),
      blend: (change) => (slow ? void setTimeout(change, slow) : change()),
      thud: () => undefined,
    },
    'te',
  );
  await telling.start();
});
afterEach(() => {
  slow = voiceNeeds = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1_000);

/** Somebody says something. The answer of the server is given beforehand. */
async function speak(answer: Partial<TellReply> | Trouble = {}, seconds = 2) {
  answers.push(answer);
  ear.onStart?.();
  ear.onPiece(sound(seconds));
  await wait(0.6);
}

test('five seconds of silence bring the question for the darkest line, then the lamp', async () => {
  start.voices = 'a';
  await telling.closeBook();
  await speak({ lit: [0, 1], best: { 2: 0.5, 3: 0.2, 4: 0.4, 5: 0.4, 6: 0.4 } });
  await speak({ lit: [2, 4, 5, 6] });
  expect(telling.view.phase).toBe('telling');
  await wait(5.3);
  expect(telling.view).toMatchObject({ phase: 'question', question: { idea: 3, shy: false } });
  expect(played).toEqual(['/voice/a/crow-4-te.mp3']);
  await wait(2.1);
  expect(open).toBe(true);
  await speak({ verdict: 'more' });
  expect(telling.view.hint).toBe(SAY.more);
  await speak({ verdict: 'right', lit: [3] });
  expect(asked.at(-1)!.request).toMatchObject({ answering: { idea: 3, shy: false }, before: 'heard words', dark: [3] });
  expect(telling.view).toMatchObject({ phase: 'end', hearing: 'off' });
  expect(telling.view.lit).toHaveLength(7);
  expect(open).toBe(false);
});

test('"say a little more" comes only once', async () => {
  await telling.closeBook();
  await speak({ lit: [0] });
  await wait(5.3);
  await speak({ verdict: 'more' });
  await speak({ verdict: 'more' });
  expect(telling.view).toMatchObject({ phase: 'end', lit: [0] });
});

test('nobody answers: the lamp comes on by itself', async () => {
  await telling.closeBook();
  await speak({ lit: [0] });
  await wait(5.3);
  expect(telling.view.phase).toBe('question');
  await wait(12.5);
  expect(telling.view.phase).toBe('end');
});

test('nothing said, "I am done": no question', async () => {
  await telling.closeBook();
  await wait(6.5);
  expect(telling.view.hint).toBe(SAY.start);
  await telling.done();
  expect(telling.view).toMatchObject({ phase: 'end', lit: [] });
  expect(asked).toEqual([]);
});

test('a silent room for a minute: the microphone goes off', async () => {
  await telling.closeBook();
  await wait(62);
  expect(telling.view.hearing).toBe('asleep');
  expect(open).toBe(false);
  await telling.speakInstead();
  expect(telling.view.hearing).toBe('on');
});

test('slow internet: pieces go out one by one, in order, with the words before them', async () => {
  await telling.closeBook();
  answers = [{ text: 'one' }, { text: 'two' }, { text: 'three' }];
  for (const seconds of [1, 2, 3]) ear.onPiece(sound(seconds));
  await wait(0.1);
  expect(asked.map((one) => one.seconds)).toEqual([1]);
  await wait(2);
  expect(asked.map((one) => one.seconds)).toEqual([1, 2, 3]);
  expect(asked.map((one) => one.request.before)).toEqual(['', 'one', 'two']);
});

test('too many pieces are joined, none is lost', async () => {
  await telling.closeBook();
  for (const seconds of [1, 1, 1, 2, 3, 4]) ear.onPiece(sound(seconds));
  await wait(5);
  expect(asked.map((one) => one.seconds)).toEqual([1, 1, 10]);
});

test('no answer: the words are safe and go out again', async () => {
  await telling.closeBook();
  await speak('slow', 4);
  expect(telling.view).toMatchObject({ stuck: true, hint: TROUBLE.slow });
  await wait(20);
  expect(asked).toHaveLength(1);
  answers.push({ lit: [1] });
  telling.sendAgain();
  await wait(0.6);
  expect(asked.map((one) => one.seconds)).toEqual([4, 4]);
  expect(telling.view).toMatchObject({ stuck: false, lit: [1] });
});

test('one word waits for the next piece', async () => {
  await telling.closeBook();
  await speak({ text: 'కాకి', wait: true });
  await speak({ text: 'తాగేసింది', lit: [6] });
  expect(asked[1]!.request.before).toBe('కాకి');
  expect(telling.view.notes.map((note) => note.text)).toEqual(['కాకి తాగేసింది']);
});

test('three times nothing: the page says that it hears you', async () => {
  await telling.closeBook();
  await speak({ text: 'కాకి ఆకులు వేసింది.' });
  expect(telling.view).toMatchObject({ loose: 'కాకి ఆకులు వేసింది.', hint: undefined });
  // There are no words to show, so it has to be said at once.
  await speak('unheard');
  expect(telling.view).toMatchObject({ loose: '', hint: TROUBLE.unheard });
  await speak();
  expect(telling.view.hint).toBe(SAY.notHere);
  await speak({ lit: [0] });
  expect(telling.view.hint).toBeUndefined();
});

test('the voice is used up: typing goes on', async () => {
  await telling.closeBook();
  await speak({ lit: [0] });
  await speak('voice-rests');
  expect(telling.view).toMatchObject({ phase: 'telling', maySpeak: false, hearing: 'off', lit: [0] });
  answers.push({ lit: [6] });
  telling.say('కాకి తాగేసింది.');
  await wait(0.6);
  expect(telling.view.lit).toEqual([0, 6]);
});

test('everything is used up: the lamp comes on and says so', async () => {
  await telling.closeBook();
  await speak('lamp-out');
  expect(telling.view).toMatchObject({ phase: 'reading', closed: 'lamp-out', hearing: 'off' });
  start.refuse = 'your-limit';
  await telling.closeBook();
  expect(telling.view).toMatchObject({ phase: 'reading', closed: 'your-limit' });
  expect(open).toBe(false);
});

test('ninety seconds of speaking are enough for one page', async () => {
  await telling.closeBook();
  await speak({ lit: [0] }, 12);
  for (let i = 0; i < 7; i++) await speak({}, 12);
  await wait(1);
  expect(telling.view.phase).toBe('question');
});

test('the phone is locked: the microphone goes off at once', async () => {
  await telling.closeBook();
  telling.fallAsleep();
  expect(open).toBe(false);
  expect(telling.view.hearing).toBe('asleep');
});

test('no microphone: the page says what to do', async () => {
  missing = 'not-here';
  await telling.closeBook();
  expect(telling.view).toMatchObject({ hearing: 'off', missing: 'not-here' });
  // Whoever types from now on is not told again.
  telling.typeInstead();
  expect(telling.view.missing).toBeUndefined();
});

test('the microphone is on and nothing comes: it is said, and the first word takes it back', async () => {
  await telling.closeBook();
  await wait(5);
  expect(telling.view.silent).toBe(false);
  await wait(5);
  expect(telling.view).toMatchObject({ hearing: 'on', silent: true });
  await speak({ lit: [0] });
  expect(telling.view.silent).toBe(false);
  await wait(4);
  expect(telling.view.silent).toBe(false);
});

test('somebody calls and the phone takes the microphone: the page says that it stopped', async () => {
  await telling.closeBook();
  ear.onLost?.();
  expect(telling.view.hearing).toBe('asleep');
  await telling.speakInstead();
  expect(telling.view.hearing).toBe('on');
});

test('while the question is read aloud nobody is told to speak', async () => {
  start.voices = 'a';
  await telling.closeBook();
  await speak({ lit: [0, 1, 2, 3, 4, 5] });
  const asked = telling.done();
  await wait(0.5);
  expect(telling.view).toMatchObject({ phase: 'question', asks: true });
  await wait(2);
  await asked;
  expect(telling.view.asks).toBe(false);
});

test('an answer that comes too late changes nothing on the next page', async () => {
  await telling.closeBook();
  answers.push({ lit: [0] });
  ear.onPiece(sound(1));
  await wait(0.1);
  await telling.closeBook();
  await wait(1);
  expect(telling.view.lit).toEqual([]);
});

test('somebody shy says nothing: the page asks one small thing, and goes on after it', async () => {
  await telling.closeBook();
  await wait(13.5);
  expect(telling.view).toMatchObject({ phase: 'question', question: { idea: 0, last: false } });
  await speak({ verdict: 'right', lit: [0] });
  expect(telling.view).toMatchObject({ phase: 'telling', lit: [0], hearing: 'on' });
  await wait(5.3);
  expect(telling.view).toMatchObject({ phase: 'question', question: { last: true } });
});

test('a wrong answer to the small question is all right, and it is not asked twice', async () => {
  await telling.closeBook();
  await wait(13.5);
  await speak({ verdict: 'dark' });
  expect(telling.view).toMatchObject({ phase: 'telling', hint: SAY.allRight, lit: [] });
  await wait(20);
  expect(telling.view.phase).toBe('telling');
});

test('"ask me something" asks for what came next', async () => {
  await telling.closeBook();
  await speak({ lit: [2] });
  await telling.help();
  expect(telling.view.question).toMatchObject({ idea: 3, last: false });
  await speak({ verdict: 'right', lit: [3] });
  await telling.help();
  expect(telling.view.question).toMatchObject({ idea: 4 });
});

test('nobody chose a language: it is heard, and the question comes in it', async () => {
  telling = new Telling((telling as unknown as { tools: ConstructorParameters<typeof Telling>[0] }).tools, undefined);
  await telling.start();
  await telling.closeBook();
  await speak({ lit: [0], heard: 'hi' });
  await speak({ lit: [1] });
  // One wrong guess must not make Recolo deaf for the rest of the page.
  expect(asked.map((one) => one.request.lang)).toEqual(['any', 'any']);
  expect(telling.view).toMatchObject({ lang: undefined, ui: 'en' });
  await wait(5.3);
  expect(telling.view.question!.text).toMatch(/[\u0900-\u097f]/);
});

test('who chooses a language is heard in it', async () => {
  telling.chooseLang('hi');
  await telling.closeBook();
  await speak({ lit: [0] });
  expect(asked[0]!.request.lang).toBe('hi');
});

test('a photo becomes a page, and the page can be told back', async () => {
  const own = { ...PAGES[0]!, id: 'own', title: 'My page' };
  pages = [{}, {}, { page: own, own: 'sealed' }];
  const done = telling.usePhoto(new Blob(['photo']));
  await wait(0.5);
  expect(telling.view).toMatchObject({ phase: 'photo', photo: { url: 'blob:small', state: 'reading' } });
  await wait(5);
  await done;
  expect(telling.view).toMatchObject({ phase: 'reading', page: { title: 'My page' }, photo: undefined });
  await telling.closeBook();
  await speak({ lit: [0] });
  expect(asked[0]!.request.own).toBe('sealed');
  await wait(5.3);
  expect(played[0]).toBeInstanceOf(Blob);
});

test('the voice of a question needs a moment: nobody is told to speak before it was heard, and nobody waits for ever', async () => {
  const ask = async (seconds: number) => {
    voiceNeeds = seconds;
    pages = [{ page: { ...PAGES[0]!, id: 'own' }, own: 'sealed' }];
    const done = telling.usePhoto(new Blob(['photo']));
    await wait(3);
    await done;
    await telling.closeBook();
    await speak({ lit: [0] });
    void telling.done();
    await wait(0.5);
    expect(telling.view).toMatchObject({ phase: 'question', asks: true });
    expect(open).toBe(false);
  };
  await ask(1.5);
  await wait(3.2);
  expect(telling.view).toMatchObject({ phase: 'question', asks: false });
  expect([open, played.length]).toEqual([true, 1]);
  await ask(30);
  await wait(3.8);
  expect(telling.view).toMatchObject({ phase: 'question', asks: false });
  expect([open, played.length]).toEqual([true, 1]);
});

test('a bad photo is not sent, and the page says what helps', async () => {
  look = { problem: 'dark' };
  void telling.usePhoto(new Blob(['photo']));
  await wait(1);
  expect(telling.view).toMatchObject({ phase: 'photo', photo: { state: 'refused' }, hint: BAD_PHOTO.dark });
  telling.choosePage('storm');
  expect(telling.view).toMatchObject({ phase: 'reading', page: { id: 'storm' }, photo: undefined, hint: undefined });
});

test('reading takes too long: first a word, then a way out', async () => {
  const done = telling.usePhoto(new Blob(['photo']));
  await wait(22);
  expect(telling.view).toMatchObject({ photo: { state: 'reading' }, hint: SAY.readingLong });
  await wait(75);
  await done;
  expect(telling.view).toMatchObject({ photo: { state: 'refused' }, hint: TROUBLE['no-page'] });
});

test('the old page is always there, also when Sarvam could not read it this time', async () => {
  const done = telling.useOldPage();
  await wait(97);
  await done;
  expect(telling.view).toMatchObject({ phase: 'reading', page: { id: 'old' }, photo: undefined, hint: undefined });
});

test('on a slow phone the answer to a photo is not covered by the picture before it', async () => {
  slow = 3_000;
  look = { problem: 'dark' };
  void telling.usePhoto(new Blob(['photo']));
  await wait(5);
  expect(telling.view).toMatchObject({ phase: 'photo', photo: { state: 'refused' }, hint: BAD_PHOTO.dark });
});

test('on a slow phone the book can be closed before the next page has appeared', async () => {
  slow = 3_000;
  telling.choosePage('storm');
  void telling.closeBook();
  await wait(5);
  expect(telling.view).toMatchObject({ phase: 'telling', page: { id: 'storm' } });
});

test('somebody takes one of our pages while the photo is still being read', async () => {
  const done = telling.usePhoto(new Blob(['photo']));
  await wait(3);
  telling.choosePage('alice');
  pages = [{ page: { ...PAGES[0]!, id: 'own' }, own: 'sealed' }];
  await wait(3);
  await done;
  expect(telling.view).toMatchObject({ phase: 'reading', page: { id: 'alice' } });
});

test('the second time only the lines that got away are dark', async () => {
  await telling.closeBook();
  await speak({ lit: [0, 1, 2, 4, 5] });
  await telling.done();
  await telling.done();
  expect(telling.view.phase).toBe('end');
  await telling.closeBook();
  expect(telling.view).toMatchObject({ phase: 'telling', lit: [0, 1, 2, 4, 5] });
  expect(telling.view.notes).toHaveLength(1);
  await wait(6);
  expect(telling.view.phase).toBe('telling');
  await speak({ lit: [3, 6] });
  expect(asked.at(-1)!.request.dark).toEqual([3, 6]);
  expect(telling.view.phase).toBe('end');
  // The whole page is told. The next time it starts from the beginning.
  await telling.closeBook();
  expect(telling.view.lit).toEqual([]);
});

test('one word is enough to begin with', async () => {
  await telling.closeBook();
  await speak({ text: 'కాకి', wait: true });
  expect(telling.view).toMatchObject({ loose: 'కాకి', hint: SAY.andThen });
});

test('somebody closes the book before the server has said that it can hear', async () => {
  telling = new Telling((telling as unknown as { tools: ConstructorParameters<typeof Telling>[0] }).tools, undefined);
  expect(telling.view.mode).toBe('asking');
  await telling.closeBook();
  expect(telling.view).toMatchObject({ mode: 'live', hearing: 'on' });
});

test('an answer that lights another line is no wrong answer', async () => {
  await telling.closeBook();
  await telling.help();
  await speak({ verdict: 'dark', lit: [4] });
  expect(telling.view).toMatchObject({ phase: 'telling', lit: [4], hint: undefined, question: undefined });
});

/* A language that the page does not speak */

test('somebody tells it in Tamil and gets the question in Tamil, spoken too', async () => {
  await telling.closeBook();
  await wait(0.1);
  telling.chooseTongue('ta');
  expect(telling.view).toMatchObject({ lang: undefined, tongue: 'ta', ui: 'en' });
  await speak({ lit: [0], heard: 'ta' });
  expect(asked[0]!.request.lang).toBe('ta');
  await wait(5.3);
  // While Sarvam translates, nobody sees a half finished question.
  expect(telling.view.question).toBeUndefined();
  await wait(1.2);
  expect(telling.view.question).toMatchObject({ text: 'காகம் எதைப் பார்த்தது?', lang: 'ta', last: true });
  expect(put).toHaveLength(1);
  expect(put[0]).toMatchObject({ ticket: 'ticket', lang: 'ta', shy: false });
  expect(spoken).toEqual([{ ticket: 'ticket', asked: 'sealed' }]);
  expect(played).toHaveLength(1);
});

test('nobody chose a language: what Saaras heard decides', async () => {
  await telling.closeBook();
  await wait(0.1);
  await speak({ lit: [0], heard: 'kn' });
  await wait(6.5);
  expect(put[0]!.lang).toBe('kn');
});

test('without the translation the question comes in the language of the buttons', async () => {
  translated = undefined;
  await telling.closeBook();
  await wait(0.1);
  telling.chooseTongue('od');
  await speak({ lit: [0], heard: 'od' });
  await wait(6.5);
  expect(telling.view.question).toMatchObject({ lang: 'en', text: expect.stringMatching(/^[A-Z].*\?$/) });
  expect(played).toHaveLength(0);
});

test('somebody tells the very line that is just being asked about', async () => {
  await telling.closeBook();
  await wait(0.1);
  telling.chooseTongue('ta');
  void telling.help();
  await wait(0.2);
  await speak({ lit: [0], heard: 'ta' }, 1);
  await wait(1);
  expect(telling.view.lit).toEqual([0]);
  expect(telling.view.question?.idea).not.toBe(0);
});
