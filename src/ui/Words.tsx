/* Speech Console Dashboard · INSTALANDING.AI (MIT) · https://instalanding.ai/prompt/speech-console-dashboard */
import { Fragment } from 'react';

const STEP = 60;
/** However much somebody said: the words are lit before the light reaches the page. */
const ALL_WITHIN = 460;

/**
 * One word lights after the other, in the order in which they were said.
 * There the head of a player runs over the words. Here they were just spoken,
 * so the light runs once and stays.
 */
export function Words({ children, after = 0 }: { children: string; after?: number }) {
  const words = children.split(' ');
  const step = Math.min(STEP, ALL_WITHIN / words.length);
  return words.map((word, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="word" style={{ animationDelay: `${Math.round(after + i * step)}ms` }}>
        {word}
      </span>
    </Fragment>
  ));
}
