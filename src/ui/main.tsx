import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { LANGS, type Lang } from '../shared/pages.js';
import { Ears } from './ears.js';
import { preparePhoto } from './photo.js';
import { server } from './server.js';
import { Sounds } from './sounds.js';
import './styles.css';
import { Telling } from './telling.js';

// A phone in Telugu or Hindi gets everything in its own language. Everybody else can choose.
const lang = LANGS.find((one): one is Exclude<Lang, 'en'> => one !== 'en' && one === navigator.language.slice(0, 2));
const sounds = new Sounds();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** The cover needs this long to fall shut. The recording itself begins a little earlier than the blow. */
const LANDS_AFTER = 600;

const telling = new Telling(
  {
    server,
    ears: (events) => new Ears(events),
    play: (voice) =>
      new Promise((done) => {
        const url = typeof voice === 'string' ? voice : URL.createObjectURL(voice);
        const audio = new Audio(url);
        audio.onended = () => done();
        audio.onerror = () => done();
        audio.play().catch(() => done());
      }),
    // Straight to the pencil line, so the page is not drawn anew fifty times a second.
    loudness: (value) => document.documentElement.style.setProperty('--loud', value.toFixed(2)),
    photo: preparePhoto,
    oldPhoto: async () => {
      const reply = await fetch('/old-page.webp');
      if (!reply.ok) throw new Error();
      return reply.blob();
    },
    blend(change) {
      if (calm.matches || !document.startViewTransition) return change();
      document.startViewTransition(() => flushSync(change));
    },
    thud() {
      sounds.wake();
      sounds.close(calm.matches ? 0 : LANDS_AFTER);
    },
  },
  lang,
);

/** Only which job was going on leaves the browser. Never what was said, and never the text of the error. */
let rung = false;
const ring = () => {
  if (rung) return;
  rung = true;
  server.crash(telling.job);
};
addEventListener('error', (event) => event.error && ring());
addEventListener('unhandledrejection', ring);
document.addEventListener('visibilitychange', () => document.hidden && telling.fallAsleep());

createRoot(document.getElementById('app')!).render(<App telling={telling} sounds={sounds} />);
void telling.start();
