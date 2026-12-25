import { counterFrom } from './counter.js';
import type { World } from './recolo.js';
import { sarvam } from './sarvam.js';

/** The real world. The key is read here and nowhere else. On Vercel it is called recolo_sarvam. */
const key = process.env.SARVAM_API_KEY || process.env.recolo_sarvam;

export const world: World = {
  sarvam: key ? sarvam(key) : undefined,
  counter: counterFrom(process.env),
  version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local',
  now: Date.now,
};
