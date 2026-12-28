/* Foldwise AI Product Designer Page · INSTALANDING.AI (MIT) · https://instalanding.ai/prompt/foldwise-ai-product-designer-page */
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Phase } from './telling.js';

/** There a panel folds by 80 degrees. The cover of a book goes all the way round. */
const FOLD = Math.PI;
const STEPS = 24;
const OPENS = 1_150;
const SHUTS = 680;
/** The cover has fallen. A moment later it is as dark as everything else, and only what is remembered shines. */
const FADES = 420;
const TURN = 'cubic-bezier(0.77, 0, 0.175, 1)';
/** Slowly over the top, then it falls. */
const fall = (t: number) => t ** 2.1;

interface Turned {
  transform: string;
  shade: number;
  /** Which side can be seen. Said here, because not every browser finds out by itself. */
  outside: boolean;
}

/** The angle and the shade that comes with it, as in the page named above. */
function fold(share: number): Turned {
  const angle = -(1 - share) * FOLD;
  return {
    transform: `translateZ(1px) rotateY(${angle.toFixed(4)}rad)`,
    shade: Math.abs(Math.sin(angle)) * 0.5,
    outside: share > 0.5,
  };
}

const turns = (from: number, to: number, pace = (t: number) => t) =>
  Array.from({ length: STEPS + 1 }, (_, i) => fold(from + (to - from) * pace(i / STEPS)));

const isDark = (phase: Phase) => phase === 'telling' || phase === 'question';

export interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
  /** So many degrees around its spine. */
  turned: number;
}

export function placeOf(book: HTMLElement): Place {
  const { left, top, width, height } = book.getBoundingClientRect();
  const { m11, m13 } = new DOMMatrix(getComputedStyle(book.firstElementChild!).transform);
  return { left: left + scrollX, top: top + scrollY, width, height, turned: (Math.atan2(-m13, m11) * 180) / Math.PI };
}

/**
 * The cover, the pages and the edge of the pages. The cover is from a copy of
 * The Fables of Aesop, New York 1869.
 */
export function Book({ phase, press, name, book, closedAt, children }: {
  phase: Phase;
  /** People press the closed book itself before they see a button. It opens, too. */
  press: (() => void) | undefined;
  name: string;
  book: RefObject<HTMLDivElement | null>;
  /** Where the closed book stood just before it was opened. */
  closedAt: RefObject<Place | undefined>;
  children: ReactNode;
}) {
  const volume = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLDivElement>(null);
  const before = useRef(phase);

  useLayoutEffect(() => {
    const was = before.current;
    before.current = phase;
    if (was === phase) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const [cloth, verso] = cover.current!.children as unknown as [HTMLElement, HTMLElement];
    const turn = (frames: Turned[], timing: KeyframeAnimationOptions) => {
      const seen = (yes: boolean) => ({ visibility: yes ? 'visible' : 'hidden' });
      cloth.animate(frames.map((one) => seen(one.outside)), timing);
      verso.animate(frames.map((one) => seen(!one.outside)), timing);
      for (const shade of cover.current!.querySelectorAll('.fold-shade')) shade.animate(frames.map((one) => ({ opacity: one.shade })), timing);
    };

    if (was === 'cover' && phase === 'reading' && closedAt.current) {
      const from = closedAt.current;
      const to = placeOf(book.current!);
      if (calm) {
        volume.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
        return;
      }
      // It begins exactly where the closed book stood, as large and as turned as it was.
      const at = (x: number, y: number, wide: number, high: number, turned: number) =>
        `translate(${x}px, ${y}px) scale3d(${wide}, ${high}, ${wide}) translate(50%) rotateY(${turned}deg) translate(-50%)`;
      volume.current!.animate(
        [
          { transform: at(from.left - to.left, from.top - to.top, from.width / to.width, from.height / to.height, from.turned), transformOrigin: '0 0' },
          { transform: at(0, 0, 1, 1, 0), transformOrigin: '0 0' },
        ],
        { duration: OPENS, easing: TURN },
      );
      edge.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OPENS / 2 });
      const frames = turns(1, 0);
      cover.current!.animate(frames.map(({ transform }) => ({ transform })), { duration: OPENS, easing: TURN });
      turn(frames, { duration: OPENS, easing: TURN });
    }

    if (!isDark(was) && isDark(phase) && !calm) {
      const frames = turns(0, 1, fall);
      const fallen = SHUTS / (SHUTS + FADES);
      cover.current!.animate(
        [
          ...frames.map(({ transform }, i) => ({ transform, opacity: 1, visibility: 'visible', offset: (i / STEPS) * fallen })),
          { transform: fold(1).transform, opacity: 0, visibility: 'visible', offset: 1 },
        ],
        { duration: SHUTS + FADES },
      );
      turn(frames, { duration: SHUTS });
    }
  }, [phase, book, closedAt]);

  return (
    <div className="book" ref={book}>
      <div className="volume" ref={volume}>
        {children}
        <div className="page-edge" ref={edge} aria-hidden="true" />
        <div className="cover" ref={cover} aria-hidden="true">
          <div className="cloth">
            <div className="gilt" />
            <div className="fold-shade" />
            <div className="night" />
          </div>
          <div className="verso">
            <div className="fold-shade" />
            <div className="night" />
          </div>
        </div>
      </div>
      {press && <button type="button" className="touch" aria-label={name} onClick={press} />}
    </div>
  );
}
