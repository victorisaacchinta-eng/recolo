import { useEffect, useRef } from 'react';
import type { Box, LineLight } from './darkness.js';
import { level } from './level.js';

/**
 * In the dark the words are asleep. A few single letters of the three languages
 * drift over the place of every line that was not told yet, and glow a little
 * more while somebody speaks. When a line lights, its letters go home.
 *
 * They are never letters of a word on the page, so they give nothing away. The
 * Telugu and Hindi ones stand on the language switch already, so no font has to
 * be loaded for them.
 */
const LETTERS = ['తె', 'a', 'न', 'e', 'లు', 'g', 'हि', 'త', 'R', 'గు', 'ह', 'w', 'ల', 's', 'द', 'k'] as const;
const MOST = 21;

/** Always the same letters at the same places, and still nobody sees an order in it. */
const chance = (seed: number) => {
  const wild = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return wild - Math.floor(wild);
};

interface Letter {
  line: number;
  letter: string;
  style: Record<string, string>;
  depth: number;
}

/** The golden cut: however many letters there are, no two of them come close to each other. */
const CUT = 0.618034;

export function lettersFor(lines: readonly (readonly Box[])[]): Letter[] {
  const each = Math.min(3, Math.floor(MOST / Math.max(1, lines.length)));
  const rows = lines.flat();
  const left = Math.min(...rows.map((row) => row.x));
  const wide = Math.max(...rows.map((row) => row.x + row.width)) - left;
  return lines.flatMap((own, line) =>
    own.length === 0
      ? []
      : Array.from({ length: each }, (_, k) => {
          const n = line * each + k;
          const row = own[Math.floor(((k + 0.5) / each) * own.length)]!;
          const far = (6 + 12 * chance(n + 2)) * (chance(n + 3) < 0.5 ? -1 : 1);
          return {
            line,
            depth: Math.floor(chance(n + 5) * 3),
            letter: LETTERS[n % LETTERS.length]!,
            style: {
              left: `${(left + wide * (0.03 + 0.94 * ((0.21 + n * CUT) % 1))).toFixed(1)}px`,
              top: `${(row.y + row.height / 2).toFixed(1)}px`,
              '--far': `${far.toFixed(1)}px`,
              '--takes': `${(7 + 6 * chance(n + 4)).toFixed(1)}s`,
              '--waits': `${(-9 * chance(n + 6)).toFixed(2)}s`,
            },
          };
        }),
  );
}

export function Asleep({ dark, lines, lights }: { dark: boolean; lines: readonly (readonly Box[])[]; lights: readonly LineLight[] }) {
  const all = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!dark) return;
    let glow = 0;
    const stop = level.show((loud) => {
      glow = Math.max(loud, glow * 0.94);
      if (all.current) all.current.style.opacity = (0.75 + 0.25 * glow).toFixed(2);
    });
    const { style } = all.current!;
    return () => {
      stop();
      style.opacity = '';
    };
  }, [dark]);
  return (
    <div className="asleep" ref={all} data-dark={dark} aria-hidden="true">
      {lettersFor(lines).map(({ line, letter, style, depth }, i) => (
        <b key={i} style={style} data-depth={depth} data-home={lights[line] === 'lit'}>
          <i>{letter}</i>
        </b>
      ))}
    </div>
  );
}
