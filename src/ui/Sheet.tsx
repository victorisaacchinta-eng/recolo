import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Page } from '../shared/pages.js';
import { Asleep } from './Asleep.js';
import { Darkness, type Box, type LineLight } from './darkness.js';

interface Props {
  page: Page;
  /** 0 is dark, 1 is full light. */
  lamp: number;
  lights: LineLight[];
  /** Told where every line begins, so the notes can stand beside them. */
  onLines(tops: number[]): void;
  sheet: RefObject<HTMLElement | null>;
  /** The page in Telugu or Hindi, for our own pages. */
  translated: 'te' | 'hi' | undefined;
  sounds: { line(line: number): void; whole(lines: number): void };
}

/** The boxes of one passage, one for every row, as high as the rows are apart. */
function boxesOf(passage: HTMLElement, sheet: DOMRect, rowHeight: number): Box[] {
  const rows: Box[] = [];
  for (const rect of passage.getClientRects()) {
    if (rect.width < 1) continue;
    const middle = rect.top - sheet.top + rect.height / 2;
    rows.push({ x: rect.left - sheet.left, y: middle - rowHeight / 2, width: rect.width, height: rowHeight });
  }
  return rows;
}

export function Sheet({ page, lamp, lights, onLines, sheet, translated, sounds }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const darkness = useRef<Darkness>(null);
  const dark = lamp === 0;
  const [rows, setRows] = useState<Box[][]>([]);

  useLayoutEffect(() => {
    const painter = new Darkness(canvas.current!, {
      lamp: (value) => document.documentElement.style.setProperty('--lamp', value.toFixed(3)),
      line: (line) => sounds.line(line),
      whole: () => sounds.whole(page.passages.length),
    });
    darkness.current = painter;
    return () => painter.stop();
  }, [page, sounds]);

  useLayoutEffect(() => {
    const measure = () => {
      const paper = sheet.current;
      if (!paper || !text.current) return;
      // Somebody can be quicker than the cover. The lines are measured where they will lie.
      if (dark) for (const opening of paper.closest('.volume')!.getAnimations()) opening.finish();
      const around = paper.getBoundingClientRect();
      const rowHeight = parseFloat(getComputedStyle(text.current).lineHeight);
      const boxes = [...text.current.children].map((one) => boxesOf(one as HTMLElement, around, rowHeight));
      darkness.current!.measure(around.width, around.height, boxes);
      onLines(boxes.map((rows) => rows[0]?.y ?? 0));
      if (dark) setRows(boxes);
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(sheet.current!);
    void document.fonts.ready.then(measure);
    return () => watcher.disconnect();
  }, [page, translated, onLines, sheet, dark]);

  useLayoutEffect(() => {
    darkness.current!.setLines(lights);
    darkness.current!.setLamp(lamp);
  });

  const other = translated && page.translated?.[translated];
  return (
    <article className="sheet" data-dark={dark} ref={sheet} lang={other ? translated : 'en'}>
      <h2 className="title">{other ? other.title : page.title}</h2>
      <p className="text" ref={text}>
        {page.passages.map((passage, line) => {
          const seen = lamp > 0 || lights[line] === 'lit';
          return (
            <span key={line} data-line={line} data-light={lights[line]} className={seen ? 'seen' : 'unseen'} aria-hidden={!seen}>
              {other ? other.texts[line] : passage.text}{' '}
            </span>
          );
        })}
      </p>
      <p className="credit">{other ? other.credit : page.credit}</p>
      <canvas ref={canvas} className="darkness" aria-hidden="true" />
      {rows.length > 0 && <Asleep dark={dark} lines={rows} lights={lights} />}
    </article>
  );
}
