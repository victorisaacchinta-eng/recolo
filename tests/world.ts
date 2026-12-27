import { pageById } from '../src/shared/pages.js';
import { ANSWERS } from '../src/shared/recorded.js';
import { NotRecorded, recorded } from '../src/server/practice.js';
import type { World } from '../src/server/recolo.js';
import { HEARD } from './heard.js';
import { redis } from './redis.js';

const counter = redis();
await counter.run('FLUSHDB');
await counter.run('HSET', 'recolo:settings', 'live', 'on');
const scores = recorded(pageById('crow')!);
let place = 0;

export const world: World = {
  counter,
  version: 'test',
  now: Date.now,
  sarvam: {
    say: async () => new Uint8Array(),
    translate: async (_text, language) => (language === 'ta-IN' ? 'காகம் எதைப் பார்த்தது?' : 'What?'),
    hear: async () => ({ words: HEARD[place++ % HEARD.length]!, language: 'te-IN' }),
    startReading: async () => 'job-1',
    reading: async () => undefined,
    outline: async () => ({ isProse: false, lines: [], names: [] }),
    async judge(state, questions) {
      if (questions.answer) {
        const answer = state.split('\nAnswer: ')[1];
        return { answer: (ANSWERS.find((one) => one.text === answer)?.score ?? 3) / 100 };
      }
      try {
        return await scores.judge(state, questions);
      } catch (error) {
        if (error instanceof NotRecorded) return {};
        throw error;
      }
    },
  },
};
