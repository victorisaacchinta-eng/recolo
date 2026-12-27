import type { AskReply, Mode, OpenReply, PageReply, TellReply } from '../shared/api.js';
import { OLD_PAGE, PAGES, questionFor, type Lang, type Page } from '../shared/pages.js';
import { darkestLine, tidy } from '../shared/rule.js';
import { isLang, type MoreTongue, type Tongue } from '../shared/tongues.js';
import { RATE } from '../shared/wav.js';
import { TROUBLE, type Sentence, type Trouble } from '../shared/words.js';
import { join } from './cutter.js';
import type { EarEvents, NoEars } from './ears.js';
import type { PhotoLook } from './photo.js';
import { answersFor } from './practice.js';
import { Refused, type Server } from './server.js';
import { BAD_PHOTO, SAY } from './speech.js';

/** cover: the closed book under the lamp, before anything else. Once open, it only comes back with a new visit. */
export type Phase = 'cover' | 'photo' | 'reading' | 'telling' | 'question' | 'end';

export interface Note {
  id: number;
  text: string;
  /** The first line these words lit. The note stands beside it. */
  line: number;
}

export interface Question {
  idea: number;
  shy: boolean;
  text: string;
  lang: Tongue;
  /** The one question at the end. The others only help somebody who is stuck. */
  last: boolean;
}

export interface View {
  phase: Phase;
  page: Page;
  /** The language of the phone, or the chosen one. Undefined: everything is offered in all three. */
  lang: Lang | undefined;
  /** A language that somebody chose to speak, but that the page itself does not. */
  tongue: MoreTongue | undefined;
  /** The language of the buttons. Only changes when somebody chooses. */
  ui: Lang;
  /** Our own pages can also be read in Telugu and Hindi. */
  translated: boolean;
  mode: Mode | 'asking';
  maySpeak: boolean;
  photo: { url: string; state: 'looking' | 'reading' | 'refused' | 'good' } | undefined;
  /** Lines in the order in which they lit up. */
  lit: readonly number[];
  notes: readonly Note[];
  /** The last words that lit nothing. They are shown, so a mistake of the ear can be seen. */
  loose: string;
  hearing: 'off' | 'starting' | 'on' | 'asleep';
  speaking: boolean;
  busy: boolean;
  hint: Sentence | undefined;
  /** Why there is no microphone, although somebody wanted to speak. */
  missing: NoEars | undefined;
  /** The microphone is on, but not one word has come. */
  silent: boolean;
  /** The question is being read aloud, so the microphone waits. */
  asks: boolean;
  /** Words are waiting because the internet was too slow. */
  stuck: boolean;
  /** No more pages for now. */
  closed: Trouble | undefined;
  question: Question | undefined;
}

export interface EarsLike {
  open(): Promise<NoEars | undefined>;
  readonly isSpeaking: boolean;
  pause(): void;
  resume(): void;
  flush(): void;
  close(): void;
}

export interface Tools {
  server: Server;
  ears(events: EarEvents): EarsLike;
  /** Plays a question. Ends when the voice is silent again, also if there is no sound. */
  play(voice: string | Blob): Promise<void>;
  loudness(value: number): void;
  photo(source: Blob): Promise<PhotoLook>;
  /** The photo of an old page that lies ready for people without a book. */
  oldPhoto(): Promise<Blob>;
  /** One picture turns into the next. */
  blend(change: () => void): void;
  /** The cover falls on the pages. */
  thud(): void;
}

type Piece = { text: string; sound?: undefined } | { sound: Float32Array; text?: undefined };

const SECOND = 1_000;
const START_HINT = 6 * SECOND;
/** Nobody should talk to a page that does not hear them. */
const SILENT_AFTER = 9 * SECOND;
const HELP_AFTER = 13 * SECOND;
const QUESTION_AFTER = 5 * SECOND;
/** A voice that takes longer comes too late. The question is written on the page anyway. */
const VOICE_WITHIN = 4_000;
const ANSWER_WITHIN = 12 * SECOND;
const SLEEP_AFTER = 60 * SECOND;
const SLOW_AFTER = 3 * SECOND;
const SPEECH_SECONDS = 90;
const MOST_WAITING = 3;
const LONGEST_PIECE = 12 * RATE;
const ASK_AGAIN_AFTER = 1.5 * SECOND;
const READING_IS_LONG = 20 * SECOND;
const READING_GIVES_UP = 90 * SECOND;
const PRACTICE_READS = 2.6 * SECOND;

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const nothingSaid = {
  lit: [],
  notes: [],
  loose: '',
  hint: undefined,
  stuck: false,
  closed: undefined,
  question: undefined,
} as const satisfies Partial<View>;

/**
 * One person telling one page back. Knows nothing about how it looks.
 * The page in the browser shows `view` and calls the methods.
 */
export class Telling {
  view: View;
  private readonly listeners = new Set<() => void>();
  private ears: EarsLike | undefined;
  private ticket = '';
  /** An own page with the seal of our server. */
  private own: string | undefined;
  private voices = '';
  /** Only somebody who chose a language is heard in it. For everybody else Saaras finds out, again for every sentence. */
  private chosen: Tongue | undefined;
  /** What was spoken last. The next question comes in it. */
  private heard: Tongue | undefined;
  /** A question is on its way into another language. */
  private asking = false;
  private before = '';
  private waits = false;
  private best: Record<number, number> = {};
  private queue: Piece[] = [];
  private sending = false;
  private round = 0;
  /** A change of the picture that the browser has not made yet. */
  private turnNow: (() => void) | undefined;
  private quietSince = 0;
  private openSince = 0;
  private saidSomething = false;
  private helped = false;
  /** Has a line lit up since the book was closed? */
  private newlyLit = false;
  private misses = 0;
  private spokenSeconds = 0;
  private askedForMore = false;
  private noteId = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly tools: Tools,
    lang: Lang | undefined,
  ) {
    this.view = {
      phase: 'cover',
      page: PAGES[0]!,
      lang,
      tongue: undefined,
      ui: lang ?? 'en',
      translated: lang !== undefined && lang !== 'en',
      mode: 'asking',
      maySpeak: false,
      photo: undefined,
      hearing: 'off',
      speaking: false,
      busy: false,
      missing: undefined,
      silent: false,
      asks: false,
      ...nothingSaid,
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  snapshot = (): View => this.view;

  private show(change: Partial<View>): void {
    this.turnNow?.();
    this.view = { ...this.view, ...change };
    for (const listener of this.listeners) listener();
  }

  /**
   * One picture turns into the next. The browser first takes a picture of the
   * old one, which takes long on a slow phone. Whatever comes in the meantime
   * waits its turn, or the old change would land on top of it.
   */
  private blend(change: () => void): void {
    this.turnNow?.();
    const turn = () => {
      if (this.turnNow !== turn) return;
      this.turnNow = undefined;
      change();
    };
    this.turnNow = turn;
    this.tools.blend(turn);
  }

  get dark(): number[] {
    return this.view.page.passages.map((_, line) => line).filter((line) => !this.view.lit.includes(line));
  }

  async start(): Promise<void> {
    try {
      const { mode, maySpeak, voices } = await this.tools.server.state();
      this.voices = voices;
      this.show({ mode, maySpeak, closed: mode === 'out' ? 'lamp-out' : undefined });
    } catch {
      // The page can be read without us. Closing the book asks again.
    }
  }

  private get isTelling(): boolean {
    return this.view.phase === 'telling' || this.view.phase === 'question';
  }

  openBook(): void {
    if (this.view.phase === 'cover') this.show({ phase: 'reading' });
  }

  choosePage(id: string): void {
    const page = PAGES.find((one) => one.id === id);
    if (!page || this.isTelling) return;
    this.stop();
    this.own = undefined;
    this.blend(() => this.show({ page, phase: 'reading', photo: undefined, ...nothingSaid }));
  }

  /** Whoever chooses a language can read it. So our pages turn too, but never in the middle of telling. */
  chooseLang(lang: Lang): void {
    this.chosen = lang;
    this.show({ lang, tongue: undefined, ui: lang });
    if (!this.isTelling) this.blend(() => this.show({ translated: lang !== 'en' }));
  }

  /** Somebody will speak a language that the page does not. Then the page itself is in English. */
  chooseTongue(tongue: MoreTongue): void {
    this.chosen = tongue;
    this.show({ lang: undefined, tongue, ui: 'en' });
    if (!this.isTelling && this.view.translated) this.blend(() => this.show({ translated: false }));
  }

  readTranslated(translated: boolean): void {
    this.blend(() => this.show({ translated }));
  }

  /* A page from somebody's own book */

  async useOldPage(): Promise<void> {
    let photo: Blob;
    try {
      photo = await this.tools.oldPhoto();
    } catch {
      this.show({ closed: 'broken' });
      return;
    }
    await this.usePhoto(photo, true);
  }

  async usePhoto(source: Blob, isOldPage = false): Promise<void> {
    if (this.isTelling) return;
    this.stop();
    const { round } = this;
    const still = () => round === this.round;
    const url = URL.createObjectURL(source);
    this.blend(() => this.show({ phase: 'photo', photo: { url, state: 'looking' }, ...nothingSaid }));
    // The photo has to be on the table before the phone starts to calculate.
    await pause(350);
    const look = await this.tools.photo(source);
    if (!still()) return;
    if ('problem' in look) {
      this.show({ photo: { url, state: 'refused' }, hint: BAD_PHOTO[look.problem] });
      return;
    }
    this.show({ photo: { url: look.url, state: 'reading' } });

    if (this.view.mode === 'practice') {
      await pause(PRACTICE_READS);
      if (!still()) return;
      if (isOldPage) this.layDown(OLD_PAGE, undefined, false);
      else this.show({ photo: { url: look.url, state: 'good' }, hint: SAY.practiceRead });
      return;
    }

    const long = setTimeout(() => still() && this.show({ hint: SAY.readingLong }), READING_IS_LONG);
    try {
      const { page, own, shortened } = await this.readPhoto(look.file, still);
      if (still()) this.layDown(page!, own, shortened === true);
    } catch (error) {
      if (!still()) return;
      const trouble = error instanceof Refused ? error.trouble : 'broken';
      // We know what stands on the old page. Nobody who has no book at hand is sent away because it was not read well.
      if (isOldPage && ['no-page', 'slow', 'busy', 'broken', 'unheard'].includes(trouble)) return this.layDown(OLD_PAGE, undefined, false);
      this.show({ photo: { url: look.url, state: 'refused' }, hint: TROUBLE[trouble] });
    } finally {
      clearTimeout(long);
    }
  }

  private async readPhoto(file: Blob, still: () => boolean): Promise<PageReply> {
    const { job } = await this.tools.server.read(file);
    for (const began = Date.now(); still() && Date.now() - began < READING_GIVES_UP; ) {
      await pause(ASK_AGAIN_AFTER);
      const reply = await this.tools.server.page(job);
      if (reply.page) return reply;
    }
    throw new Refused('no-page');
  }

  /** The photo becomes a page in clean type. */
  private layDown(page: Page, own: string | undefined, shortened: boolean): void {
    this.own = own;
    this.blend(() =>
      this.show({ page, phase: 'reading', photo: undefined, ...nothingSaid, hint: shortened ? SAY.firstPart : undefined }),
    );
  }

  /* The book is closed */

  /** The lamp goes out, and from now on only remembering helps. */
  async closeBook(): Promise<void> {
    this.turnNow?.();
    // The second time only the lines that got away are dark. What was told stays lit.
    const { phase, lit, notes } = this.view;
    const kept = phase === 'end' && this.dark.length > 0 ? { lit, notes } : {};
    this.stop();
    const { round } = this;
    this.before = '';
    this.waits = false;
    this.best = {};
    this.saidSomething = false;
    this.helped = false;
    this.newlyLit = false;
    this.misses = 0;
    this.spokenSeconds = 0;
    this.askedForMore = false;
    this.heard = undefined;
    this.ticket = '';
    this.tools.thud();
    this.show({ phase: 'telling', ...nothingSaid, ...kept });

    // Both at once. The microphone has to be asked for right after the click.
    const listening = this.view.maySpeak ? this.listen() : undefined;
    let reply: OpenReply;
    try {
      reply = await this.tools.server.open(this.view.page.id, this.own);
    } catch (error) {
      if (round !== this.round) return;
      this.stop();
      this.show({ phase: 'reading', closed: error instanceof Refused ? error.trouble : 'broken' });
      return;
    }
    if (round !== this.round) return;
    this.ticket = reply.ticket;
    this.voices = reply.voices;
    const rests = reply.mode === 'live' && !reply.maySpeak;
    if (rests) this.deafen();
    this.show({ mode: reply.mode, maySpeak: reply.maySpeak, ...(rests ? { hint: TROUBLE['voice-rests'] } : {}) });
    // On a slow line somebody can be quicker than our first answer. Then the microphone comes now.
    await (listening ?? (reply.maySpeak ? this.listen() : undefined));
    this.pump();
  }

  private async listen(): Promise<void> {
    const { round } = this;
    this.show({ hearing: 'starting', hint: undefined, missing: undefined });
    const ears = this.tools.ears({
      onStart: () => {
        this.saidSomething = true;
        this.show({ speaking: true, silent: false, hint: undefined });
      },
      onPiece: (sound) => {
        this.quietSince = Date.now();
        this.show({ speaking: false });
        this.spokenSeconds += sound.length / RATE;
        this.enqueue({ sound });
        if (this.spokenSeconds >= SPEECH_SECONDS && this.view.phase === 'telling') void this.done();
      },
      onLoudness: this.tools.loudness,
      onLost: () => this.fallAsleep(),
    });
    this.ears = ears;
    let missing: NoEars | undefined;
    try {
      missing = await ears.open();
    } catch {
      missing = 'not-here';
    }
    if (round !== this.round || this.ears !== ears) return ears.close();
    if (missing) {
      this.ears = undefined;
      this.show({ hearing: 'off', missing });
      return;
    }
    this.quietSince = this.openSince = Date.now();
    this.show({ hearing: 'on' });
    this.timer ??= setInterval(() => this.tick(), 250);
  }

  private deafen(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.ears?.close();
    this.ears = undefined;
    this.show({ hearing: 'off', speaking: false, silent: false, asks: false });
  }

  private stop(): void {
    this.round += 1;
    this.queue = [];
    this.sending = false;
    this.deafen();
    this.show({ busy: false, stuck: false, missing: undefined });
  }

  typeInstead(): void {
    this.deafen();
    this.show({ hint: undefined, missing: undefined });
  }

  speakInstead(): Promise<void> {
    this.deafen();
    return this.listen();
  }

  /** The phone was locked or another page came to the front. */
  fallAsleep(): void {
    if (this.view.hearing !== 'on' && this.view.hearing !== 'starting') return;
    this.deafen();
    this.show({ hearing: 'asleep' });
  }

  private tick(): void {
    if (this.view.hearing !== 'on' || this.ears?.isSpeaking || this.sending || this.queue.length > 0) return;
    const quiet = Date.now() - this.quietSince;
    if (!this.saidSomething && !this.view.silent && Date.now() - this.openSince > SILENT_AFTER) this.show({ silent: true, hint: undefined });
    if (this.view.phase === 'question') {
      if (quiet > ANSWER_WITHIN) this.leaveQuestion();
    } else if (this.view.phase === 'telling') {
      if (this.newlyLit && quiet > QUESTION_AFTER) void this.ask(true);
      else if (Date.now() - this.openSince > SLEEP_AFTER && quiet > SLEEP_AFTER / 2) this.fallAsleep();
      // Somebody who is shy or stuck gets one small question to begin with. Only once.
      else if (!this.newlyLit && !this.helped && quiet > HELP_AFTER) void this.help();
      else if (!this.saidSomething && quiet > START_HINT && !this.view.hint && !this.view.silent) this.show({ hint: SAY.start });
    }
  }

  say(text: string): void {
    const words = tidy(text);
    if (words) this.enqueue({ text: words });
  }

  private enqueue(piece: Piece): void {
    if (!this.isTelling) return;
    const last = this.queue.at(-1);
    if (piece.sound && last?.sound && this.queue.length >= MOST_WAITING && last.sound.length + piece.sound.length <= LONGEST_PIECE) {
      this.queue[this.queue.length - 1] = { sound: join([last.sound, piece.sound]) };
    } else {
      this.queue.push(piece);
    }
    this.pump();
  }

  /** Words that got stuck are sent once more. */
  sendAgain(): void {
    this.show({ stuck: false, hint: undefined });
    this.pump();
  }

  /** One piece after the other, in the order in which they were said. */
  private pump(): void {
    const piece = this.queue[0];
    if (!piece || this.sending || !this.ticket || this.view.stuck) {
      if (!piece) this.show({ busy: false });
      return;
    }
    void this.sendPiece(piece);
  }

  private async sendPiece(piece: Piece): Promise<void> {
    const { round } = this;
    this.sending = true;
    this.show({ busy: true });
    const late = setTimeout(() => round === this.round && this.show({ hint: SAY.catchingUp }), SLOW_AFTER);
    const { question } = this.view;
    try {
      const reply = await this.tools.server.tell(
        {
          ticket: this.ticket,
          ...(this.own ? { own: this.own } : {}),
          ...(piece.text === undefined ? {} : { text: piece.text }),
          before: this.before.slice(-800),
          lang: this.chosen ?? 'any',
          dark: this.dark,
          ...(question ? { answering: { idea: question.idea, shy: question.shy } } : {}),
        },
        piece.sound,
      );
      if (round !== this.round) return;
      this.queue.shift();
      this.sending = false;
      this.quietSince = Date.now();
      if (this.view.hint === SAY.catchingUp) this.show({ hint: undefined });
      this.heard = reply.heard ?? this.heard;
      if (question) this.takeAnswer(reply);
      else this.takeTelling(reply);
    } catch (error) {
      if (round !== this.round) return;
      this.sending = false;
      this.quietSince = Date.now();
      this.takeTrouble(error instanceof Refused ? error.trouble : 'broken');
    } finally {
      clearTimeout(late);
    }
    if (round === this.round) this.pump();
  }

  private takeTrouble(trouble: Trouble): void {
    switch (trouble) {
      case 'slow':
      case 'busy':
        this.show({ stuck: true, hint: TROUBLE[trouble], busy: false });
        return;
      case 'unheard':
        this.queue.shift();
        this.missed('', TROUBLE.unheard);
        return;
      case 'voice-rests':
        this.queue = this.queue.filter((one) => one.text !== undefined);
        this.deafen();
        this.show({ maySpeak: false, hint: TROUBLE[trouble] });
        return;
      case 'page-limit':
        this.queue = [];
        void this.done();
        return;
      case 'lamp-out':
      case 'again':
        this.stop();
        this.show({ phase: 'reading', ...nothingSaid, closed: trouble });
        return;
      default:
        this.queue.shift();
        this.show({ hint: TROUBLE[trouble] });
    }
  }

  private remember(best: Record<number, number>): void {
    for (const [line, value] of Object.entries(best)) {
      this.best[Number(line)] = Math.max(this.best[Number(line)] ?? 0, value);
    }
  }

  private light(lines: readonly number[], text: string): void {
    const fresh = lines.filter((line) => !this.view.lit.includes(line));
    if (fresh.length === 0) return;
    this.misses = 0;
    this.newlyLit = true;
    this.show({
      lit: [...this.view.lit, ...fresh],
      notes: [...this.view.notes, { id: ++this.noteId, text, line: fresh[0]! }],
      loose: '',
      hint: undefined,
    });
  }

  private missed(text: string, hint: Sentence): void {
    this.misses += 1;
    // Words that were not found are shown with a note. If there are no words to show, it has to be said at once.
    this.show({ loose: text, ...(this.misses >= 3 || !text ? { hint } : {}) });
  }

  private takeTelling(reply: TellReply): void {
    this.saidSomething = true;
    this.remember(reply.best);
    if (reply.lit.length > 0) {
      this.light(reply.lit, this.waitingWords(reply.text));
      this.before = reply.text;
      if (this.dark.length === 0) this.finish();
      return;
    }
    if (reply.unknown) {
      this.show({ loose: reply.text, hint: SAY.unknown });
      return;
    }
    const words = this.waitingWords(reply.text);
    this.before = reply.wait ? words : reply.text;
    this.waits = reply.wait;
    if (reply.wait) this.show({ loose: words, hint: SAY.andThen });
    else this.missed(words, words ? SAY.notHere : TROUBLE.unheard);
  }

  /** One word alone is kept until the rest of the sentence comes. */
  private waitingWords(text: string): string {
    const words = this.waits ? tidy(`${this.before} ${text}`) : text;
    this.waits = false;
    return words;
  }

  /** "I am done". */
  async done(): Promise<void> {
    if (this.view.phase === 'question') return this.leaveQuestion();
    if (this.view.phase !== 'telling') return;
    this.ears?.flush();
    const { round } = this;
    while (round === this.round && (this.sending || (this.queue.length > 0 && !this.view.stuck))) await pause(50);
    if (round === this.round && this.view.phase === 'telling') await this.ask(true);
  }

  /* Questions */

  /** For somebody who is stuck: what came after the last line that is lit? */
  help(): Promise<void> {
    this.helped = true;
    return this.ask(false);
  }

  private async ask(last: boolean): Promise<void> {
    if (this.view.phase !== 'telling' || this.asking) return;
    const { page, lit, mode, ui } = this.view;
    const tongue = this.chosen ?? this.heard ?? ui;
    const lang = isLang(tongue) ? tongue : ui;
    // Practice can only ask what it has recorded answers for.
    const dark = this.dark.filter((line) => mode !== 'practice' || answersFor(page, line, lang).length > 0);
    if ((last && !this.newlyLit) || dark.length === 0) return last ? this.finish() : undefined;
    const latest = lit.at(-1) ?? -1;
    const idea = last ? darkestLine(dark, this.best)! : (dark.find((line) => line > latest) ?? dark[0]!);
    const { text, shy } = questionFor(page, idea, this.dark)!;
    const { round } = this;
    const other = isLang(tongue) || mode === 'practice' ? undefined : await this.askIn(tongue, idea, shy);
    if (round !== this.round || this.view.phase !== 'telling') return;
    // Somebody went on and told this very line while the question was on its way.
    if (this.view.lit.includes(idea)) return last ? this.ask(true) : undefined;
    this.before = '';
    this.waits = false;
    this.askedForMore = false;
    this.show({ phase: 'question', question: { idea, shy, text: other?.text ?? text[lang], lang: other ? tongue : lang, last }, hint: undefined, loose: '' });
    if (this.view.hearing === 'on' && (this.own || other || this.voices)) {
      // The voice takes a second to come. "Listening" would be a lie until then, and while the page asks, it must not hear itself.
      this.ears?.pause();
      this.show({ asks: true });
      const voice = await Promise.race([this.voiceOf(page, idea, lang, shy, other?.asked), pause(VOICE_WITHIN).then(() => undefined)]);
      if (round !== this.round) return;
      const still = this.view.question?.idea === idea;
      if (voice && still) await this.tools.play(voice);
      if (round !== this.round || (!still && this.view.question)) return;
      this.show({ asks: false });
      this.ears?.resume();
    }
    this.quietSince = Date.now();
  }

  /** Our question in a language that the page does not speak. If that does not work, the question comes in the language of the buttons. */
  private async askIn(lang: MoreTongue, idea: number, shy: boolean): Promise<AskReply | undefined> {
    this.asking = true;
    this.show({ busy: true });
    try {
      return await this.tools.server.ask({ ticket: this.ticket, ...(this.own ? { own: this.own } : {}), idea, shy, lang });
    } catch {
      return undefined;
    } finally {
      this.asking = false;
      this.show({ busy: this.sending });
    }
  }

  /** Our own pages have their questions ready. A question about somebody's own page is spoken now. */
  private async voiceOf(page: Page, idea: number, lang: Lang, shy: boolean, asked: string | undefined): Promise<string | Blob | undefined> {
    if (!this.own && !asked) return `/voice/${this.voices}/${page.id}-${idea + 1}-${lang}${shy ? '-shy' : ''}.mp3`;
    try {
      return await this.tools.server.say(asked ? { ticket: this.ticket, asked } : { ticket: this.ticket, own: this.own!, idea, lang, shy });
    } catch {
      // The question is written on the page anyway.
      return undefined;
    }
  }

  private takeAnswer(reply: TellReply): void {
    const { question } = this.view;
    if (!question) return;
    if (reply.unknown) {
      this.show({ loose: reply.text, hint: SAY.unknown });
      return;
    }
    const words = tidy(`${this.before} ${reply.text}`);
    this.remember(reply.best);
    // Whatever was said lights up, also if it was not the answer.
    this.light(reply.lit, words);
    if (reply.verdict === 'right' || this.dark.length === 0) {
      if (question.last || this.dark.length === 0) this.finish();
      else this.goOn(undefined);
    } else if (reply.verdict === 'more' && !this.askedForMore) {
      this.askedForMore = true;
      this.before = words;
      this.show({ loose: words, hint: SAY.more });
    } else if (reply.lit.length > 0 && !question.last) {
      this.goOn(undefined);
    } else {
      this.show({ loose: words });
      this.leaveQuestion();
    }
  }

  private leaveQuestion(): void {
    if (this.view.question?.last) this.finish();
    else this.goOn(SAY.allRight);
  }

  private goOn(hint: Sentence | undefined): void {
    this.before = '';
    this.quietSince = Date.now();
    this.show({ phase: 'telling', question: undefined, hint });
  }

  /** The lamp comes on again. */
  private finish(): void {
    this.stop();
    this.show({ phase: 'end', question: undefined, hint: undefined });
  }

  /** Which of our four jobs was going on, for the alarm. */
  get job(): 'read' | 'hear' | 'judge' | 'ask' {
    const { phase, hearing } = this.view;
    if (phase === 'question') return 'ask';
    if (phase === 'telling') return hearing === 'on' ? 'hear' : 'judge';
    return 'read';
  }
}
