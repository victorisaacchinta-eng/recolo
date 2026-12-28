import { useEffect, useRef, useState } from 'react';
import type { Sentence } from '../shared/words.js';
import { SAY } from './speech.js';

/**
 * Reads one of our pages aloud, for people who would rather listen. The sound
 * was made once and lies ready, so it costs nothing and works without the
 * server. It ends when the book is closed: from then on only you are speaking.
 */
export function Listen({ file, t }: { file: string; t: (sentence: Sentence) => string }) {
  const voice = useRef<HTMLAudioElement>(undefined);
  const [plays, setPlays] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => () => voice.current?.pause(), []);

  const press = () => {
    if (!voice.current) {
      const one = (voice.current = new Audio(file));
      one.onplay = () => setPlays(true);
      one.onpause = () => setPlays(false);
      one.onerror = () => setBroken(true);
    }
    if (plays) voice.current.pause();
    else void voice.current.play().catch(() => undefined);
  };

  // The page can still be read.
  if (broken) return null;
  return (
    <button type="button" className="quiet listen" onClick={press}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={plays ? 'M4 3h3v10H4zM9.5 3h3v10h-3z' : 'M4 2.6 13 8l-9 5.4z'} />
      </svg>
      {t(plays ? SAY.pause : SAY.listen)}
    </button>
  );
}
