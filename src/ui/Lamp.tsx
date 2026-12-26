/* Stage Light Launch Page · INSTALANDING.AI (MIT) · https://instalanding.ai/prompt/stage-light-launch-page */
import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * The lamp over the book. Three beams, the shade and the switch come from the
 * page named above, the colours are ours. How bright it is stands in --lamp,
 * which the darkness on the page moves.
 *
 * Pressing it does what the main button does, so a screen reader and the
 * keyboard have the button and miss nothing.
 */
export function Lamp({ over, shut, press }: { over: RefObject<HTMLElement | null>; shut: boolean; press: (() => void) | undefined }) {
  const lamp = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const phone = matchMedia('(max-width: 60rem)');
    const hang = () => {
      const book = over.current!;
      const { style } = lamp.current!;
      if (shut) style.setProperty('--floor', `${book.offsetTop + book.offsetHeight}px`);
      if (shut || !phone.matches) {
        style.setProperty('--x', `${book.offsetLeft + book.offsetWidth / 2}px`);
        style.removeProperty('--room');
        return;
      }
      // Over an open page on a phone there is only room between the name and the languages.
      const left = document.querySelector('.name > :nth-last-child(2)')!.getBoundingClientRect().right;
      const right = document.querySelector('.languages')!.getBoundingClientRect().left;
      style.setProperty('--x', `${(left + right) / 2}px`);
      style.setProperty('--room', `${right - left - 8}px`);
    };
    hang();
    const ready = requestAnimationFrame(() => (lamp.current!.dataset.ready = 'true'));
    const watcher = new ResizeObserver(hang);
    watcher.observe(document.documentElement);
    watcher.observe(over.current!);
    watcher.observe(document.querySelector('.languages')!);
    return () => {
      cancelAnimationFrame(ready);
      watcher.disconnect();
    };
  }, [over, shut]);

  return (
    <div className="lamp" ref={lamp} aria-hidden="true">
      <div className="pool" />
      <div className="beams">
        <span><i /></span>
        <span><i /></span>
        <span><i /></span>
        <b className="dust" />
      </div>
      <svg className="shade" viewBox="0 0 200 136" data-press={press !== undefined} onClick={press}>
        <defs>
          <linearGradient id="brass" x1="0" x2="1" y1="0" y2="0.25">
            <stop offset="0" stopColor="#1a1007" />
            <stop offset="0.3" stopColor="#4a3014" />
            <stop offset="0.42" stopColor="#6d4a20" />
            <stop offset="0.6" stopColor="#2f1d0c" />
            <stop offset="1" stopColor="#140c05" />
          </linearGradient>
          <radialGradient id="inside" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#fff6df" />
            <stop offset="0.35" stopColor="#ffe0a6" />
            <stop offset="1" stopColor="#c8823a" />
          </radialGradient>
        </defs>
        <rect x="98.6" y="-900" width="2.8" height="922" fill="#120b05" />
        <path d="M88 36 L90 18 Q100 13 110 18 L112 36 Z" fill="url(#brass)" />
        <path d="M100 32 C70 32 47 50 35 88 Q32 99 14 110 Q12 113 16 115 Q100 131 184 115 Q188 113 186 110 Q168 99 165 88 C153 50 130 32 100 32 Z" fill="url(#brass)" />
        <ellipse cx="100" cy="113.5" rx="84" ry="8.6" fill="#0d0703" />
        <ellipse className="ember" cx="100" cy="115" rx="9" ry="4.6" />
        <g className="burning">
          <ellipse cx="100" cy="113.5" rx="83" ry="8" fill="url(#inside)" />
          <ellipse cx="100" cy="117" rx="17" ry="9" fill="#fffaf0" />
          <path d="M15 113 Q100 131 185 113" fill="none" stroke="#ffd79a" strokeWidth="1.6" />
        </g>
      </svg>
    </div>
  );
}
