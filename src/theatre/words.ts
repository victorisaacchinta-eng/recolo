import { CanvasTexture } from 'three';
import type { Page } from '../shared/pages.js';
import type { Cut, CutSheet } from './paper.js';
import { leaves, type Play, smooth } from './theatre.js';

/** A page out of somebody's own book. There is no engraving for it, so its own words are cut out of paper. */

/** With more lines than this the stage would be a crowd. */
export const MOST_LINES = 12;

const SMALL = new Set(
  'am an as at be by do he if in is it me my no of on or so to up us we all and any are but can did for get got had has her him his how its let may not now off old one our out own put see she the too two use was way who why yes yet you about above after again against along among because been before being below beside between beyond both came come could does down during each even every from have having here himself herself into itself just like made make many more most much must only other over said same shall should some such suddenly than that their them then there these they this those through under until upon very were what when where which while will with within without would your yours'.split(' '),
);

const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');

/** The words that carry a line: those that also stand in its idea, names, then the long ones, in the order in which they stand. */
export function wordsOf({ passages, keyterms }: Pick<Page, 'keyterms'> & { passages: readonly { text: string; idea?: string }[] }): string[][] {
  const many = passages.length <= 8 ? 2 : 1;
  const names = keyterms.flatMap((term) => term.toLowerCase().split(/\s+/));
  const used = new Set<string>();
  return passages.map(({ text, idea = '' }) => {
    const meant = idea.toLowerCase().split(/\s+/).map(bare);
    const all = [...new Set(text.split(/[\s—–/]+/).map(bare))].filter((word) => word.length > 1);
    const weigh = (word: string): number => {
      const small = word.toLowerCase();
      if (used.has(small) || SMALL.has(small)) return 0;
      return Math.min(word.length, 11) + (names.includes(small) ? 8 : 0) + (meant.includes(small) ? 9 : 0) - (word.length > 14 ? 6 : 0);
    };
    const good = all.filter((word) => weigh(word) > 0).sort((a, b) => weigh(b) - weigh(a));
    // Two short words, or a long one. Otherwise nobody can read them on a phone.
    const [first = all[0] ?? '…', ...others] = good;
    const second = many > 1 ? others.find((word) => [...word].length + [...first].length <= 15) : undefined;
    const best = second ? [first, second] : [first];
    for (const word of best) used.add(word.toLowerCase());
    return all.length ? all.filter((word) => best.includes(word)) : best;
  });
}

/** For every script the page has a letter for. Everything else comes from the device. */
export const fontOf = (size: number) => `600 ${size}px Literata, ${getComputedStyle(document.body).fontFamily}`;

const WIDE = 2048;
const SIZE = 116;
const MARGIN = 15;
const INKS = ['#2a1b10', '#7d2c1c', '#2a1b10', '#6b4a12'];

/** Follows the edge of what is not empty, once around each part. Holes are not cut. */
function outlines(alpha: (x: number, y: number) => boolean, left: number, top: number, wide: number, high: number): number[][] {
  const step = 3;
  const columns = Math.ceil(wide / step) + 2;
  const rows = Math.ceil(high / step) + 2;
  const full = (c: number, r: number) => c > 0 && r > 0 && c < columns && r < rows && alpha(left + (c - 1) * step, top + (r - 1) * step);
  const seen = new Set<number>();
  const found: number[][] = [];
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < columns; c++) {
      if (!full(c, r) || full(c, r - 1) || seen.has(r * columns + c)) continue;
      // Along the corners between full and empty, the full side always on the right hand.
      const loop: [number, number][] = [];
      let [x, y, dx, dy] = [c, r, 1, 0];
      let steps = 0;
      do {
        loop.push([x, y]);
        if (dx === 1) seen.add(y * columns + x);
        x += dx;
        y += dy;
        const at = (sx: number, sy: number) => full(x + (sx > 0 ? 0 : -1), y + (sy > 0 ? 0 : -1));
        // The two fields in front of us, on the left and on the right.
        const ahead = { left: at(dx + dy, dy - dx), right: at(dx - dy, dy + dx) };
        if (ahead.left) [dx, dy] = [dy, -dx];
        else if (!ahead.right) [dx, dy] = [-dy, dx];
      } while ((x !== c || y !== r || dx !== 1) && ++steps < 20_000);
      found.push(round(loop).flatMap(([px, py]) => [(px - 1) * step, (py - 1) * step]));
    }
  }
  // A part inside another part is a hole that was walked around from within.
  return found.filter((loop) => area(loop) > 60);
}

const area = (loop: number[]) => {
  let sum = 0;
  for (let i = 0; i < loop.length; i += 2) {
    const j = (i + 2) % loop.length;
    sum += loop[i]! * loop[j + 1]! - loop[j]! * loop[i + 1]!;
  }
  return sum / 2;
};

/** Scissors do not cut stairs. */
function round(loop: [number, number][]): [number, number][] {
  const many = loop.length;
  const reach = Math.min(3, Math.floor(many / 8));
  const calm = loop.map((_, i) => {
    let x = 0;
    let y = 0;
    for (let k = -reach; k <= reach; k++) {
      const [px, py] = loop[(i + k + many) % many]!;
      x += px;
      y += py;
    }
    return [x / (2 * reach + 1), y / (2 * reach + 1)] as [number, number];
  });
  return calm.filter((_, i) => i % 3 === 0);
}

/** Prints the words on one large sheet of paper and finds their outlines. */
export function printWords(words: string[][]): { sheet: CutSheet; picture: CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = WIDE;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  const font = fontOf(SIZE);
  pen.font = font;
  pen.lineJoin = 'round';
  pen.textBaseline = 'alphabetic';
  const line = SIZE * 1.75;
  const places: { name: string; word: string; x: number; y: number; wide: number; ink: string }[] = [];
  let x = MARGIN * 2;
  let y = 0;
  words.forEach((some, i) =>
    some.forEach((word, k) => {
      const wide = Math.min(WIDE - MARGIN * 4, pen.measureText(word).width);
      if (x + wide + MARGIN * 2 > WIDE) {
        x = MARGIN * 2;
        y += line;
      }
      places.push({ name: `${i}-${k}`, word, x, y, wide, ink: INKS[(i + k) % INKS.length]! });
      x += wide + MARGIN * 4;
    }),
  );
  const base = SIZE * 1.18;
  const write = (color: string, stroke: number) => {
    for (const one of places) {
      pen.fillStyle = pen.strokeStyle = color === 'ink' ? one.ink : color;
      pen.lineWidth = stroke;
      if (stroke) pen.strokeText(one.word, one.x, one.y + base, one.wide);
      pen.fillText(one.word, one.x, one.y + base, one.wide);
    }
  };
  write('#000', MARGIN * 2);
  const { data } = pen.getImageData(0, 0, WIDE, WIDE);
  const alpha = (px: number, py: number) => px >= 0 && py >= 0 && px < WIDE && py < WIDE && data[(py * WIDE + px) * 4 + 3]! > 127;
  const pieces: Record<string, Cut> = {};
  for (const one of places) {
    const [left, wide] = [Math.floor(one.x - MARGIN * 1.6), Math.ceil(one.wide + MARGIN * 3.2)];
    const shapes = outlines(alpha, left, Math.floor(one.y), wide, Math.floor(line));
    // Counted from below, like the cut-outs that come from the engravings.
    pieces[one.name] = {
      at: [left, one.y, wide, line],
      from: [left, one.y + line],
      shapes: shapes.map((loop) => [loop.map((value, i) => (i % 2 ? line - value : value))]),
    };
  }
  // A leg of plain paper for the words that stand high.
  const free = WIDE - 420;
  pieces.leg = { at: [20, free, 40, 400], from: [20, WIDE - 20], shapes: [[[0, 0, 40, 0, 40, 400, 0, 400]]] };

  pen.fillStyle = '#f3e4c6';
  pen.fillRect(0, 0, WIDE, WIDE);
  for (let i = 0; i < 900; i++) {
    const [cx, cy, r] = [Math.random() * WIDE, Math.random() * WIDE, 20 + Math.random() * 60];
    const blot = pen.createRadialGradient(cx, cy, 0, cx, cy, r);
    const tone = Math.random() > 0.5 ? '255 250 232' : '196 164 112';
    blot.addColorStop(0, `rgb(${tone} / 0.16)`);
    blot.addColorStop(1, `rgb(${tone} / 0)`);
    pen.fillStyle = blot;
    pen.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  pen.font = font;
  write('ink', 0);
  return { sheet: { size: [WIDE, WIDE], pieces }, picture: new CanvasTexture(canvas) };
}

/** Line after line from the top of the stage to its front, the way a page is read. */
export const spelled =
  (words: string[][]): Play =>
  ({ paper, move, follow, after, sound, sheet }) => {
    const count = words.length;
    const columns = count <= 4 ? 1 : count <= 8 ? 2 : 3;
    const rows = Math.ceil(count / columns);
    const room = 6.1 / columns;
    return {
      lines: words.map((some, i) => {
        const row = Math.floor(i / columns);
        const inRow = Math.min(columns, count - row * columns);
        const depth = rows === 1 ? 0.6 : row / (rows - 1);
        const middle = ((i % columns) - (inRow - 1) / 2) * room + (row % 2 ? 0.16 : -0.16);
        const floor = Math.max(0, 2.75 * (1 - depth) ** 1.15);
        const z = -1.6 + 2.5 * depth;
        // All words of a line together fit into their place.
        const wide = some.reduce((sum, _, k) => sum + sheet.pieces[`${i}-${k}`]!.at[2], 0);
        const high = Math.min(columns === 1 ? 1.3 : columns === 2 ? 1.15 : 0.85, ((room - 0.1) / Math.max(1, wide)) * SIZE * 1.75);
        const grain = high / (SIZE * 1.75);
        let x = middle - (wide * grain) / 2;
        const pieces = some.map((_, k) => {
          const mine = sheet.pieces[`${i}-${k}`]!.at[2] * grain;
          const word = paper({ name: `${i}-${k}`, high, x: x + mine / 2, z: z + k * 0.12, turn: (((i * 7 + k * 5) % 5) - 2) * 0.035, soft: 0.7 });
          x += mine;
          // Nobody reads a word before it was told.
          word.visible = false;
          const leg = floor > 0.25 ? paper({ name: 'leg', high: floor + high * 0.3, x: word.position.x, z: z + k * 0.12 - 0.05 }) : undefined;
          leg?.scale.setX(0.95 / (floor + high * 0.3));
          return { word, leg };
        });
        return () => {
          pieces.forEach(({ word, leg }, k) =>
            after(k * 0.28, () => {
              sound('paper');
              word.visible = true;
              word.stands = word.lit = 1;
              if (leg) leg.stands = leg.lit = 1;
              follow(word.position.x, floor + 0.4, z);
              move(0.75, (t) => {
                word.position.y = 0.02 + floor * t;
                word.rotation.z = (1 - t) * (k % 2 ? 0.3 : -0.3) + (((i + k) % 3) - 1) * 0.02;
              }, floor ? leaves : smooth);
            }));
          return 0.7 + pieces.length * 0.3;
        };
      }),
    };
  };
