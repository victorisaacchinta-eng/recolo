import { useEffect, useRef } from 'react';
import type { Page } from '../shared/pages.js';
import type { Theatre } from '../theatre/theatre.js';

/** Pages that have a paper theatre. Every other page works as before, with light alone. */
const PLAYS = new Set(['crow']);
export const hasStage = (page: Page) => PLAYS.has(page.id);

/** The theatre comes only when the book is open, so the first page stays as light as it was. */
const load = () => import('../theatre/theatre.js');

/**
 * The upper half of the book. In the dark it stands up behind the page, and
 * every remembered line raises its piece of paper. If the phone cannot do
 * that, nothing is missing: the lines light up all the same.
 */
export function Stage({ page, lit, open, onReady }: { page: Page; lit: readonly number[]; open: boolean; onReady(ready: boolean): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theatre = useRef<Theatre>(undefined);
  const now = useRef({ lit, open });
  now.current = { lit, open };
  const lights = () => page.passages.map((_, line) => now.current.lit.includes(line));

  useEffect(() => {
    let gone = false;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    load()
      .then(({ Theatre }) => Theatre.open(canvas.current!, page.id, calm))
      .then((built) => {
        if (gone) return built.close();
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
  }, [page, onReady]);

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
    theatre.current.unfold(() => theatre.current?.setLines(lights()));
    const watcher = new ResizeObserver(fit);
    watcher.observe(box);
    const look = (event: PointerEvent) => event.pointerType === 'mouse' && theatre.current?.leanTo((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    addEventListener('pointermove', look, { passive: true });
    return () => {
      watcher.disconnect();
      removeEventListener('pointermove', look);
    };
    // Only the opening counts here. The lines come below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) theatre.current?.setLines(lights());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lit, open]);

  return (
    <div className="stage" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}
