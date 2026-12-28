import { useEffect, useRef } from 'react';
import type { Sentence } from '../shared/words.js';
import { level } from './level.js';
import { EAR, NO_EARS, SAY, WAY_OUT } from './speech.js';
import type { View } from './telling.js';

export type EarState = 'practice' | 'starting' | 'ready' | 'hearing' | 'heard' | 'asking' | 'nothing' | 'asleep' | 'blocked' | 'typing';

/** What the page is doing with the microphone at this moment. Always exactly one of these. */
export function earOf({ mode, hearing, speaking, busy, asks, silent, missing }: View): EarState {
  if (mode === 'practice') return 'practice';
  if (missing) return 'blocked';
  if (hearing === 'starting' || hearing === 'asleep') return hearing;
  if (hearing === 'off') return 'typing';
  if (asks) return 'asking';
  if (speaking) return 'hearing';
  if (busy) return 'heard';
  return silent ? 'nothing' : 'ready';
}

function wordsOf(state: EarState, view: View): { title: Sentence; more?: Sentence | undefined } | undefined {
  const { question, missing, notes, loose } = view;
  switch (state) {
    case 'typing':
      return undefined;
    case 'practice':
      return { title: question ? EAR.practiceAnswer : EAR.practice, more: EAR.noMicrophone };
    case 'blocked':
      return { title: NO_EARS[missing!], more: WAY_OUT[missing!] };
    case 'ready':
      if (question) return { title: EAR.answer };
      return notes.length > 0 || loose ? { title: EAR.goOn } : { title: EAR.ready, more: SAY.tell };
    case 'starting':
      return { title: EAR.starting, more: EAR.pressAllow };
    case 'nothing':
      return { title: EAR.nothing, more: EAR.louder };
    case 'asleep':
      return { title: EAR.asleep, more: EAR.wake };
    default:
      return { title: EAR[state] };
  }
}

/** Without the microphone nobody gets on, so these are said aloud too. The others would talk into the microphone. */
const SAID_ALOUD: readonly EarState[] = ['practice', 'starting', 'nothing', 'asleep', 'blocked'];
const IS_ON: readonly EarState[] = ['ready', 'hearing', 'heard', 'asking', 'nothing'];

/** What to do now, in smaller letters under it. */
export function More({ view, t }: { view: View; t(sentence: Sentence): string }) {
  const more = wordsOf(earOf(view), view)?.more;
  return more ? <p className="more" data-again={more === SAY.tell}>{t(more)}</p> : null;
}

/** Is it listening? One place, always in sight, and nobody has to guess. */
export function Ear({ view, t }: { view: View; t(sentence: Sentence): string }) {
  const state = earOf(view);
  const words = wordsOf(state, view);
  if (!words) return null;
  return (
    <div className="ear" data-state={state}>
      <span className="mic" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
          {!IS_ON.includes(state) && <path className="struck" d="M4.5 4.5l15 15" />}
        </svg>
      </span>
      <div role={SAID_ALOUD.includes(state) ? 'status' : undefined}>
        <p className="state">{t(words.title)}</p>
        {IS_ON.includes(state) && <Level />}
      </div>
    </div>
  );
}

const STROKES = 30;
/** A new stroke every 80 ms: two steps of 40 ms from the microphone. */
const STEPS = 4;

/** Pencil strokes, one after the other, as high as the voice is loud. */
function Level() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const paper = canvas.current!;
    const pen = paper.getContext('2d')!;
    const { color, outlineColor } = getComputedStyle(paper);
    const strokes = new Array<number>(STROKES).fill(0);
    let step = 0;
    let loudest = 0;
    const draw = () => {
      const { width, height } = paper;
      const apart = width / STROKES;
      pen.clearRect(0, 0, width, height);
      strokes.forEach((loud, i) => {
        const high = Math.max(height * 0.1, height * loud);
        pen.fillStyle = loud > 0.12 ? color : outlineColor;
        pen.fillRect(Math.round(i * apart), Math.round((height - high) / 2), Math.round(apart * 0.45), Math.round(high));
      });
    };
    const fit = () => {
      const sharp = Math.min(2, devicePixelRatio);
      paper.width = Math.round(paper.clientWidth * sharp);
      paper.height = Math.round(paper.clientHeight * sharp);
      draw();
    };
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(paper);
    const stop = level.show((loud) => {
      loudest = Math.max(loudest, loud);
      if (++step < STEPS) return;
      strokes.shift();
      strokes.push(loudest);
      step = loudest = 0;
      draw();
    });
    return () => {
      watcher.disconnect();
      stop();
    };
  }, []);
  return <canvas ref={canvas} className="level" aria-hidden="true" />;
}
