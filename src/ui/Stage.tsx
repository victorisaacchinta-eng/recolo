import { useEffect, useRef, type RefObject } from 'react';
import type { Page } from '../shared/pages.js';
import type { Theatre } from '../theatre/theatre.js';
import type { Sounds } from './sounds.js';

/** Pages that have a paper theatre. Every other page works as before, with light alone. */
const PLAYS = new Set(['crow', 'storm', 'alice']);
const playOf = (page: Page) => page.recordedAs ?? page.id;
export const hasStage = (page: Page) => page.id === 'own' || PLAYS.has(playOf(page));

/** The theatre comes only when the book is open, so the first page stays as light as it was. */
const load = () => import('../theatre/theatre.js');

interface Props {
  page: Page;
  lit: readonly number[];
  /** It stands up behind the page. */
  open: boolean;
  /** 0 is out, 1 is full light. */
  lamp: number;
  /** The microphone is on, so the stage is quiet. */
  listening: boolean;
  theatre: RefObject<Theatre | undefined>;
  sounds: Sounds;
  onReady(ready: boolean): void;
}

/**
 * The upper half of the book. In the dark it stands up behind the page, and
 * every remembered line raises its piece of paper. If the phone cannot do
 * that, nothing is missing: the lines light up all the same.
 */
export function Stage({ page, lit, open, lamp, listening, theatre, sounds, onReady }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hears = useRef(listening);
  hears.current = listening;

  useEffect(() => {
    let gone = false;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    load()
      .then(({ Theatre, wordsOf }) =>
        page.id === 'own' ? Theatre.spell(canvas.current!, wordsOf(page), calm) : Theatre.open(canvas.current!, playOf(page), calm, page.passages.length),
      )
      .then((built) => {
        if (gone) return built.close();
        // The device took its graphics back. The page goes on without them.
        built.canvas.addEventListener('webglcontextlost', () => onReady(false));
        built.onSound = (name) => sounds.scene(name, hears.current);
        theatre.current = built;
        onReady(true);
      })
      // No 3D on this device, or the pictures did not arrive.
      .catch(() => !gone && onReady(false));
    return () => {
      gone = true;
      theatre.current?.close();
      theatre.current = undefined;
      onReady(false);
    };
  }, [page, onReady, sounds, theatre]);

  // It opens with everything lying flat, whatever happened the time before.
  useEffect(() => {
    if (!open || !theatre.current) return;
    const box = canvas.current!.parentElement!;
    const fit = () => {
      const wide = box.clientWidth;
      const book = box.closest('.volume')!.clientWidth;
      if (wide && book) theatre.current?.resize(wide, box.clientHeight, wide / book);
    };
    theatre.current.reset();
    fit();
    theatre.current.unfold();
    const watcher = new ResizeObserver(fit);
    watcher.observe(box);
    const look = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') theatre.current?.leanTo((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    };
    addEventListener('pointermove', look, { passive: true });
    return () => {
      watcher.disconnect();
      removeEventListener('pointermove', look);
    };
  }, [open, theatre]);

  useEffect(() => {
    if (open) theatre.current?.setLines(page.passages.map((_, line) => lit.includes(line)));
  }, [open, lit, page, theatre]);

  // The lamp is on again: everything that was remembered plays once more, from the beginning.
  const isOn = lamp > 0;
  useEffect(() => {
    if (!open) return;
    theatre.current?.setLamp(lamp);
    if (isOn) theatre.current?.encore();
    // The show belongs to the moment when the lamp comes on, not to how bright it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isOn, theatre]);

  return (
    <div className="stage" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}
