/* The theatre around the book: velvet, gold trimming, boards and one lamp. Remixed, with our own colours and pictures, from
   Stage Light Launch Page · INSTALANDING.AI (MIT) · https://instalanding.ai/prompt/stage-light-launch-page */
import type { CSSProperties } from 'react';

const PARTS = ['wall', 'glow', 'floor', 'curtain left', 'curtain right', 'valance', 'side', 'gloom'];

/** The more was remembered, the more of them rise at the end. Always the same ones, so nothing jumps. */
const SPARKS = Array.from({ length: 26 }, (_, i) => ({
  '--at': `${(i * 37 + 9) % 97}%`,
  '--big': `${0.35 + ((i * 5) % 7) * 0.09}rem`,
  '--far': `${((i * 53) % 90) - 45}px`,
  '--takes': `${4 + ((i * 7) % 5) * 0.7}s`,
  '--waits': `${((i * 11) % 26) * 0.12}s`,
}));

/** `told` is the part of the page that was remembered, from 0 to 1. The room gets lighter with it. */
export function World({ told }: { told: number }) {
  return (
    <>
      <div className="world" aria-hidden="true" style={{ '--told': told } as CSSProperties}>
        {PARTS.map((part) => (
          <i key={part} className={part} />
        ))}
        <i className="sparks">
          {SPARKS.slice(0, Math.round(told * SPARKS.length)).map((style, i) => (
            <b key={i} style={style as CSSProperties} />
          ))}
        </i>
      </div>
      {/* Once, when the page arrives, the curtain opens in front of everything. */}
      <div className="opening" aria-hidden="true">
        <i className="left" />
        <i className="right" />
        <i className="valance" />
      </div>
    </>
  );
}
