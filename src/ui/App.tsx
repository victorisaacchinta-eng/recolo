import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type CSSProperties, type FormEvent, type RefObject } from 'react';
import type { Theatre } from '../theatre/theatre.js';
import { LANGS, PAGES, type Lang, type Page } from '../shared/pages.js';
import { TROUBLE, type Sentence } from '../shared/words.js';
import { Book, placeOf, type Place } from './Book.js';
import type { LineLight } from './darkness.js';
import { Ear, earOf, More } from './Ear.js';
import { canFilm, keepFilm, keepPicture } from './keep.js';
import { Lamp } from './Lamp.js';
import { Listen } from './Listen.js';
import { answersFor, sentencesFor } from './practice.js';
import { Sheet } from './Sheet.js';
import type { Sounds } from './sounds.js';
import { hasStage, Stage } from './Stage.js';
import { EAR, iTold, ownLeft, SAY, youLit } from './speech.js';
import type { Note, Telling, View } from './telling.js';
import { World } from './World.js';
import { Words } from './Words.js';

const NAMES: Record<Lang, string> = { te: 'తెలుగు', hi: 'हिन्दी', en: 'English' };

interface Side {
  telling: Telling;
  view: View;
  /** Says a sentence in the language of the buttons. */
  t(sentence: Sentence): string;
  /** The one thing to do next with the book. The big button and the lamp both do it. */
  next(): void;
}

function lightsOf({ phase, page, lit, question }: View): LineLight[] {
  return page.passages.map((_, line) => {
    if (lit.includes(line)) return 'lit';
    return phase === 'question' && question?.idea === line ? 'asked' : 'dark';
  });
}

/** At the end the lamp comes on. If lines got away it stays a little lower, so they are dimmer than the lit ones. */
function lampOf({ phase, page, lit }: View): number {
  if (phase === 'telling' || phase === 'question') return 0;
  return phase === 'end' && lit.length > 0 && lit.length < page.passages.length ? 0.64 : 1;
}

/** So long until the cover has fallen shut. Then the stage opens behind the page. */
const COVER_FALLS = 720;

/** A phone, or a narrow window. The same number stands in the styles. */
const NARROW = '(max-width: 60rem)';
const watchNarrow = (changed: () => void) => {
  const query = matchMedia(NARROW);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};
const useNarrow = () => useSyncExternalStore(watchNarrow, () => matchMedia(NARROW).matches);

/**
 * On a phone everything has to stand on one screen: the page, what the page
 * hears, and the buttons. The theatre gets what the others leave.
 */
function useOneScreen(table: RefObject<HTMLElement | null>, key: string): void {
  useLayoutEffect(() => {
    const all = table.current!;
    const measure = () => {
      const [stage, sheet, bar] = ['.stage', '.sheet', '.handy'].map((one) => all.querySelector<HTMLElement>(one));
      if (!stage?.offsetParent || !sheet || !bar) return;
      const above = stage.getBoundingClientRect().top - all.getBoundingClientRect().top;
      all.style.setProperty('--rest', `${Math.ceil(above + sheet.offsetHeight + bar.offsetHeight)}px`);
    };
    // What the bar still hides fades out above it, so everybody sees that the page goes on.
    const look = () => {
      const [sheet, bar] = ['.sheet', '.handy'].map((one) => all.querySelector(one)?.getBoundingClientRect());
      all.dataset.more = String(!!sheet && !!bar && sheet.bottom > bar.top + 6);
    };
    const both = () => {
      measure();
      look();
    };
    both();
    void document.fonts.ready.then(both);
    addEventListener('resize', both);
    addEventListener('scroll', look, { passive: true });
    return () => {
      removeEventListener('resize', both);
      removeEventListener('scroll', look);
    };
  }, [table, key]);
}

const gently = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

export function App({ telling, sounds }: { telling: Telling; sounds: Sounds }) {
  const view = useSyncExternalStore(telling.subscribe, telling.snapshot);
  const table = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const book = useRef<HTMLDivElement>(null);
  const closedAt = useRef<Place>(undefined);
  const was = useRef(view.phase);
  const [tops, setTops] = useState<number[]>([]);
  const { phase, page, ui } = view;
  const t = useCallback((sentence: Sentence) => sentence[ui], [ui]);
  const next = () => {
    if (phase !== 'cover') return void telling.closeBook();
    closedAt.current = placeOf(book.current!);
    telling.openBook();
  };
  const side: Side = { telling, view, t, next };
  const isTelling = phase === 'telling' || phase === 'question';

  // The paper theatre behind the page: ready, and then standing.
  const [ready, setReady] = useState(false);
  const [stands, setStands] = useState(false);
  const theatre = useRef<Theatre>(undefined);
  const wantsStage = ready && (isTelling || phase === 'end');
  useEffect(() => {
    if (!wantsStage) return setStands(false);
    const later = setTimeout(() => setStands(true), COVER_FALLS);
    return () => clearTimeout(later);
  }, [wantsStage]);

  useOneScreen(table, [phase, stands, ui, view.translated, page.id, earOf(view) === 'typing', view.mode, view.ownLeft === 0].join());

  useEffect(() => {
    document.documentElement.lang = ui;
  }, [ui]);
  useLayoutEffect(() => {
    const opened = was.current === 'cover' && phase === 'reading';
    was.current = phase;
    if (phase === 'question') return;
    // In the dark the words and buttons under the page look after themselves.
    // On a phone the new sentence stands above the page, and people are often further down.
    // In the dark a phone shows everything on one screen, so it begins at the top as well.
    if (phase !== 'telling' || matchMedia(NARROW).matches) scrollTo({ top: 0, behavior: gently() });
    // The pressed button is gone now. The heading takes over, so the keyboard and a screen reader go on from there.
    if ((phase !== 'reading' || opened) && phase !== 'cover' && document.activeElement === document.body) {
      document.querySelector<HTMLElement>('.margin h1')?.focus({ preventScroll: true });
    }
  }, [phase, page]);

  return (
    <main className="table" ref={table} data-phase={phase} data-hush={isTelling && view.busy} data-stage={stands}>
      <World told={view.lit.length / page.passages.length} />
      <header className="name">
        <span lang="en">Recolo</span>
        {view.mode === 'practice' && <span className="practice">{t(SAY.practice)}</span>}
        <Languages {...side} />
      </header>
      <Book phase={phase} press={phase === 'cover' ? next : undefined} name={t(SAY.closedBook)} book={book} closedAt={closedAt}>
        {hasStage(page) && phase !== 'cover' && phase !== 'photo' && (
          <Stage
            key={`stage-${page.id}`}
            page={page}
            lit={view.lit}
            open={stands}
            lamp={lampOf(view)}
            listening={view.hearing === 'on' || view.hearing === 'starting'}
            theatre={theatre}
            sounds={sounds}
            onReady={setReady}
          />
        )}
        {phase === 'photo' && view.photo ? (
          <Photo photo={view.photo} />
        ) : (
          <Sheet
            key={page.id}
            page={page}
            lamp={lampOf(view)}
            lights={lightsOf(view)}
            onLines={setTops}
            sheet={sheet}
            translated={view.translated && ui !== 'en' ? ui : undefined}
            sounds={sounds}
          />
        )}
      </Book>
      <Lamp over={book} shut={phase === 'cover'} press={phase === 'cover' || (phase === 'reading' && canClose(view)) ? next : undefined} />
      <section className="margin">
        {phase === 'cover' && <Start {...side} />}
        {phase === 'photo' && <Photographing {...side} />}
        {phase === 'reading' && <Reading {...side} />}
        {isTelling && <Remembering {...side} tops={tops} />}
        {phase === 'end' && <End {...side} theatre={stands ? theatre : undefined} sounds={sounds} />}
      </section>
      <Announcer view={view} />
    </main>
  );
}

/** For people who cannot see the light. */
function Announcer({ view }: { view: View }) {
  const line = view.lit.at(-1);
  const words = line === undefined ? '' : `${view.page.passages[line]!.text} ${view.lit.length} of ${view.page.passages.length}.`;
  return (
    <p className="only-heard" role="status" lang="en">
      {words}
    </p>
  );
}

function Hint({ view, t }: Side) {
  return view.hint ? (
    <p className="hint" role="alert">
      {t(view.hint)}
    </p>
  ) : null;
}

function Languages({ telling, view, t }: Side) {
  return (
    <fieldset className="languages">
      <legend className="only-heard">{t(SAY.language)}</legend>
      {LANGS.map((lang) => (
        <label key={lang}>
          <input type="radio" name="lang" value={lang} checked={view.lang === lang} onChange={() => telling.chooseLang(lang)} />
          <span lang={lang}>{NAMES[lang]}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Opens the camera on a phone and the files on a computer. Says how often that still works today. */
function PhotoButton({ telling, view, t, children, className }: Side & { children: string; className: string }) {
  const chosen = (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? [];
    event.target.value = '';
    if (file) void telling.usePhoto(file);
  };
  if (view.ownLeft === 0) return <p className="none-left">{t(SAY.noneLeft)}</p>;
  return (
    <label className={`photo-button ${className}`}>
      <input type="file" accept="image/*" onChange={chosen} />
      {children}
      {/* The room is kept while the server is being asked, so the button does not grow under a finger. */}
      {(view.ownLeft !== undefined || view.mode === 'asking') && <small>{view.ownLeft === undefined ? '\u00a0' : ownLeft(view.ui, view.ownLeft)}</small>}
    </label>
  );
}

/** The title in the language of the reader. A page that is only there in English says so with its English title. */
function Title({ page, ui, short }: { page: Page; ui: Lang; short?: boolean }) {
  const name = ui !== 'en' && page.translated?.[ui].title;
  if (name) return name;
  const english = <span lang="en">{page.title}</span>;
  if (ui === 'en' || !page.called) return english;
  return (
    <>
      {page.called[ui]}
      {!short && (
        <small>
          {SAY.englishPage[ui]} <span lang="en">{page.title}</span>
        </small>
      )}
    </>
  );
}

function OtherPages({ telling, view, t, except }: Side & { except?: Page | undefined }) {
  return (
    <div className="others">
      <p>{t(SAY.others)}</p>
      <ul>
        {PAGES.filter((page) => page !== except && (page !== view.page || view.phase === 'photo')).map((page) => (
          <li key={page.id}>
            <button type="button" className="quiet" style={{ '--poster': `url(/world/${page.id}.webp)` } as CSSProperties} onClick={() => telling.choosePage(page.id)}>
              <span className="label"><Title page={page} ui={view.ui} /></span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="quiet" style={{ '--poster': 'url(/old-page.webp)' } as CSSProperties} onClick={() => void telling.useOldPage()}>
            <span className="label">{t(SAY.oldPage)}</span>
          </button>
        </li>
      </ul>
    </div>
  );
}

/** Closing the book again helps against small troubles, but not when the lamp is out for today. */
const canClose = ({ closed }: View) => closed === undefined || ['again', 'slow', 'busy', 'broken'].includes(closed);

/** The closed book under the lamp. The first thing that anybody sees. */
function Start(side: Side) {
  const { view, t, next } = side;
  const others = useRef<HTMLDivElement>(null);
  return (
    <>
      <div className="above start">
        <h1 key={view.ui}>
          <Words after={420}>{t(SAY.todo)}</Words>
        </h1>
        <p>{t(SAY.promise)}</p>
      </div>
      <div className="handy">
        <button type="button" className="main" onClick={next}>
          {t(SAY.open)}
        </button>
        <PhotoButton {...side} className="second">
          {t(SAY.fromMyBook)}
        </PhotoButton>
        {/* On a phone the other pages lie below the screen, so the screen says that they are there. */}
        <button type="button" className="quiet further" onClick={() => others.current!.scrollIntoView({ behavior: gently(), block: 'center' })}>
          {t(SAY.others)}
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="m3 5.5 5 5 5-5" />
          </svg>
        </button>
      </div>
      <div className="further-pages" ref={others}>
        <OtherPages {...side} />
      </div>
      <p className="small">{t(view.mode === 'practice' ? SAY.practiceIs : SAY.yourVoice)}</p>
    </>
  );
}

function Reading(side: Side) {
  const { telling, view, t, next } = side;
  const { closed, page, ui } = view;
  const isEnglish = !(view.translated && ui !== 'en' && page.translated);
  const which = page.id === 'own' ? SAY.yourPage : page.id === 'old' ? SAY.oldPageIs : undefined;
  const spoken = `${page.id}-${isEnglish ? 'en' : ui}`;
  return (
    <>
      <div className="above intro">
        <h1 tabIndex={-1}>
          {which && `${t(which)} `}
          {t(isEnglish ? SAY.inEnglish : SAY.intro)}
        </h1>
        {PAGES.includes(page) && <Listen key={spoken} file={`/voice/page/${spoken}.mp3`} t={t} />}
      </div>
      <Hint {...side} />
      {closed && (
        <p className="hint" role="alert">
          {t(TROUBLE[closed === 'slow' || closed === 'busy' ? 'broken' : closed])}
        </p>
      )}
      {canClose(view) && (
        <div className="handy">
          <button type="button" className="main" onClick={next}>
            {t(SAY.close)}
          </button>
          <PhotoButton {...side} className="second">
            {t(SAY.fromMyBook)}
          </PhotoButton>
        </div>
      )}
      {ui !== 'en' && page.translated && (
        <button type="button" className="quiet read-here" onClick={() => telling.readTranslated(!view.translated)}>
          {t(view.translated ? SAY.readEnglish : SAY.readHere)}
        </button>
      )}
      <OtherPages {...side} />
      <p className="small">{t(view.mode === 'practice' ? SAY.practiceIs : SAY.yourVoice)}</p>
    </>
  );
}

/* A photo of a page */

function Photo({ photo }: { photo: NonNullable<View['photo']> }) {
  return (
    <div className="sheet photo" data-state={photo.state}>
      <img src={photo.url} alt="" />
      <div className="reading-light" aria-hidden="true" />
    </div>
  );
}

function Photographing(side: Side) {
  const { telling, view, t } = side;
  const { state, free } = view.photo!;
  const works = state === 'looking' || state === 'reading';
  // After the last photo of the day another one would only be refused. Then our pages are the way on.
  const isLast = view.ownLeft === 0;
  return (
    <>
      {works ? (
        <div className="above at-work" role="status">
          <h1>{t(state === 'looking' ? SAY.looking : SAY.readingIt)}</h1>
          <p>{t(view.hint ?? SAY.readingTakes)}</p>
        </div>
      ) : (
        <div className="above">
          <h1>{view.hint && t(view.hint)}</h1>
          {free && <p>{t(SAY.notCounted)}</p>}
        </div>
      )}
      {!works && (
        <div className="handy">
          {state === 'good' ? (
            <button type="button" className="main" onClick={() => void telling.useOldPage()}>
              {t(SAY.takeOld)}
            </button>
          ) : (
            <>
              {!isLast && (
                <PhotoButton {...side} className="main">
                  {t(SAY.anotherPhoto)}
                </PhotoButton>
              )}
              <button type="button" className={isLast ? 'main' : 'second'} onClick={() => telling.choosePage((PAGES.find((one) => one === view.page) ?? PAGES[0]!).id)}>
                {t(SAY.ourPage)}
              </button>
            </>
          )}
        </div>
      )}
      {(!works || view.hint) && <OtherPages {...side} />}
    </>
  );
}

/* In the dark */

const GAP = 14;

/** Every note stands beside the line it lit. If two want the same place, the later one moves down. */
function useNotePlaces(count: number, wanted: number[], start: number) {
  const list = useRef<HTMLOListElement>(null);
  const [places, setPlaces] = useState<{ tops: number[]; height: number }>({ tops: [], height: 0 });
  const key = wanted.join();
  useLayoutEffect(() => {
    const notes = [...(list.current?.children ?? [])] as HTMLElement[];
    const order = notes.map((_, i) => i).sort((a, b) => (wanted[a] ?? 0) - (wanted[b] ?? 0) || a - b);
    const tops: number[] = [];
    let free = 0;
    for (const i of order) {
      const top = Math.max(free, (wanted[i] ?? 0) - start);
      tops[i] = top;
      free = top + notes[i]!.offsetHeight + GAP;
    }
    setPlaces({ tops, height: Math.max(0, free - GAP) });
    // `key` stands for the numbers in `wanted`.
  }, [count, key, start]);
  return { list, ...places };
}

function bringIntoSight(words: HTMLElement | undefined, lines: Element[], isQuestion: boolean): void {
  const bar = document.querySelector<HTMLElement>('.now .handy');
  const covered = bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
  const bottom = innerHeight - covered;
  const boxes = lines.map((line) => line.getBoundingClientRect());
  const down = Math.max(0, words ? words.getBoundingClientRect().bottom + 12 - bottom : 0, ...boxes.map((box) => box.bottom + 40 - bottom));
  // The paper theatre never leaves the screen, except for a question on a very small phone. Without the question nobody can answer.
  const stage = isQuestion ? undefined : document.querySelector('.stage canvas')?.getBoundingClientRect();
  const top = Math.min(down, ...boxes.map((box) => box.top - 48), ...(stage?.height ? [stage.top] : []));
  if (Math.abs(top) > 2) scrollBy({ top, behavior: gently() });
}

function Remembering({ tops, ...side }: Side & { tops: number[] }) {
  const { telling, view, t } = side;
  const { question } = view;
  const [start, setStart] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // How far below the top edge of the page the notes begin.
    const update = () => setStart(area.current?.offsetTop ?? 0);
    update();
    const watcher = new ResizeObserver(update);
    if (head.current) watcher.observe(head.current);
    return () => watcher.disconnect();
  }, []);

  // On a phone the question and the last words stand in the bar at the bottom, where they are always in sight.
  const narrow = useNarrow();
  const notes: (Note & { asks?: boolean })[] = narrow
    ? []
    : question
      ? [...view.notes, { id: 0, text: question.text, line: question.idea, asks: true }]
      : [...view.notes];
  const places = useNotePlaces(notes.length, notes.map((note) => tops[note.line] ?? 0), start);
  const [typing, setTyping] = useState(false);
  const canSpeak = view.maySpeak;
  const practice = view.mode === 'practice';
  const showField = practice ? typing : typing || !canSpeak || view.hearing === 'off';
  const tail = useRef<HTMLSpanElement>(null);
  const seen = useRef(view.lit.length);
  useLayoutEffect(() => {
    // The lines that light up are always in sight, that moment is what everybody came for.
    // As far as there is room, the newest words under the page are too. A question comes before both.
    const fresh = question ? [] : view.lit.slice(seen.current);
    seen.current = view.lit.length;
    bringIntoSight(narrow ? undefined : tail.current!, fresh.map((line) => document.querySelector(`[data-line="${line}"]`)!), question !== undefined);
  }, [view.lit, view.notes.length, view.loose, view.hint, view.hearing, question, narrow]);

  const speak = () => {
    setTyping(false);
    void telling.speakInstead();
  };
  const other = () => {
    if (!practice && showField) return speak();
    if (!practice) telling.typeInstead();
    setTyping(!showField);
  };

  return (
    <>
      <div className="above" ref={head}>
        <h1 className="prompt" tabIndex={-1}>
          {t(SAY.tell)}
        </h1>
      </div>
      <div className="notes" ref={area}>
        <ol ref={places.list} style={{ minHeight: places.height }}>
          {notes.map((note, i) => (
            <li
              key={note.id}
              className={note.asks ? 'asks' : undefined}
              style={{ transform: `translateY(${places.tops[i] ?? 0}px)` }}
            >
              {note.asks ? (
                <p role="alert" lang={question!.lang}>
                  {note.text}
                </p>
              ) : (
                <Words>{note.text}</Words>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div className="now">
        <div className="handy">
          <Ear view={view} t={t} />
          <div className="below">
            {narrow && question && (
              <p className="asks" role="alert" lang={question.lang}>
                {question.text}
              </p>
            )}
            <More view={view} t={t} />
            <Said view={view} t={t} narrow={narrow} />
            <Hint {...side} />
          </div>
          {view.stuck && (
            <button type="button" className="main" onClick={() => telling.sendAgain()}>
              {t(SAY.sendAgain)}
            </button>
          )}
          {(view.missing || view.hearing === 'asleep') && (
            <button type="button" className="main" onClick={speak}>
              {t(view.missing ? EAR.again : EAR.goOnSpeaking)}
            </button>
          )}
          {practice && !typing && <Recorded {...side} />}
          <span ref={tail} className="tail" />
          {/* Nobody opens the keyboard over the reason why there is no microphone. */}
          {showField && <Field {...side} ready={typing} />}
          <div className="actions">
            <button type="button" className="second" onClick={() => void telling.done()}>
              {t(question ? SAY.forgot : SAY.done)}
            </button>
            {!question && (
              <button type="button" className="quiet" onClick={() => void telling.help()}>
                {t(SAY.helpMe)}
              </button>
            )}
            {(practice || (canSpeak && !view.missing && view.hearing !== 'asleep')) && (
              <button type="button" className={view.silent ? 'second' : 'quiet'} onClick={other}>
                {t(!showField ? SAY.type : practice ? SAY.pick : SAY.speak)}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** The last words, as they were understood, and whether they are on the page. So a mistake of the ear can be seen. */
function Said({ view, t, narrow }: Pick<Side, 'view' | 't'> & { narrow: boolean }) {
  const { loose, notes, hint, question } = view;
  // On a wide page the words that lit a line stand beside that line.
  const words = loose || (narrow && !question ? notes.at(-1)?.text : '');
  if (!words) return null;
  return (
    <div className="said" data-found={!loose}>
      <p>
        <span className="you">{t(EAR.youSaid)}</span> <span className="words">{words}</span>
      </p>
      {!loose && <p className="verdict">{t(EAR.found)}</p>}
      {loose && !hint && (
        <p className="verdict">
          {t(EAR.notFound)} {!question && t(EAR.stuck)}
        </p>
      )}
    </div>
  );
}

function Recorded({ telling, view }: Side) {
  const said = [...view.notes.map((note) => note.text), view.loose];
  const list = view.question
    ? answersFor(view.page, view.question.idea, view.question.lang).filter((one) => one !== view.loose)
    : sentencesFor(view.page, view.lang, telling.dark, said);
  if (list.length === 0) return null;
  return (
    <div className="recorded">
      <ul>
        {list.map((text) => (
          <li key={text}>
            <button type="button" className="quiet" disabled={view.busy} onClick={() => telling.say(text)}>
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Field({ telling, view, t, ready }: Side & { ready: boolean }) {
  const [text, setText] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    telling.say(text);
    setText('');
  };
  return (
    <form className="field" onSubmit={submit}>
      <label htmlFor="words">{t(view.question ? SAY.answerHere : SAY.typeHere)}</label>
      <div>
        <input
          id="words"
          value={text}
          maxLength={400}
          autoComplete="off"
          enterKeyHint="send"
          autoFocus={ready}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="second" disabled={!text.trim()}>
          {t(SAY.sayIt)}
        </button>
      </div>
    </form>
  );
}

/* The lamp is on again */

/** The scene as a picture, or as a film while it plays once more. Both are made on the device. */
function Keep({ view, t, theatre, sounds }: Side & { theatre: RefObject<Theatre | undefined>; sounds: Sounds }) {
  const [filming, setFilming] = useState(false);
  const { page, ui, lit } = view;
  const title = page.translated && ui !== 'en' ? page.translated[ui].title : page.title;
  const caption = { title, result: iTold(ui, lit.length, lit.length === page.passages.length), lang: ui, file: `recolo-${page.id}` };
  const film = () => {
    setFilming(true);
    void keepFilm(theatre.current!, caption, sounds.stream).catch(() => undefined).finally(() => setFilming(false));
  };
  return (
    <p className="keep" role={filming ? 'status' : undefined}>
      {filming ? (
        t(SAY.filming)
      ) : (
        <>
          <button type="button" className="quiet" onClick={() => void keepPicture(theatre.current!, caption)}>
            {t(SAY.savePicture)}
          </button>
          {canFilm() && (
            <button type="button" className="quiet" onClick={film}>
              {t(SAY.saveFilm)}
            </button>
          )}
        </>
      )}
    </p>
  );
}

function End({ theatre, sounds, ...side }: Side & { theatre: RefObject<Theatre | undefined> | undefined; sounds: Sounds }) {
  const { telling, view, t, next } = side;
  const all = view.page.passages.length;
  const lit = view.lit.length;
  const missing = all - lit;
  const nextPage = PAGES[(PAGES.indexOf(view.page) + 1) % PAGES.length]!;
  return (
    <>
      <div className="above" role="status">
        <h1 className="result" tabIndex={-1}>
          {lit === 0 ? t(SAY.onceMore) : missing === 0 ? t(SAY.whole) : youLit(view.ui, lit)}
        </h1>
        {lit > 0 && missing > 0 && <p className="prompt">{t(missing === 1 ? SAY.oneGotAway : SAY.someGotAway)}</p>}
      </div>
      <div className="handy">
        {missing === 0 ? (
          <button type="button" className="main" onClick={() => telling.choosePage(nextPage.id)}>
            {t(SAY.next)} <Title page={nextPage} ui={view.ui} short />
          </button>
        ) : (
          <button type="button" className="main" onClick={next}>
            {t(SAY.closeAgain)}
          </button>
        )}
        <PhotoButton {...side} className="second">
          {t(SAY.fromMyBook)}
        </PhotoButton>
      </div>
      {theatre && lit > 0 && <Keep {...side} theatre={theatre} sounds={sounds} />}
      <OtherPages {...side} except={missing === 0 ? nextPage : undefined} />
    </>
  );
}
