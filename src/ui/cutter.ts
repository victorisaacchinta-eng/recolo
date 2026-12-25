import { RATE } from '../shared/wav.js';

/**
 * Cuts speech where the speaker breathes, because short pieces are heard
 * better. It compares the loudness of every 20 ms with the noise of the room.
 */
const FRAME = RATE / 50;
const frames = (seconds: number) => Math.round(seconds * 50);

const PAUSE = frames(0.7);
const BEFORE = frames(0.3);
const AFTER = frames(0.25);
const LONGEST = frames(12);
/** Shorter than this is a click or a cough, not a word. */
const SHORTEST_VOICE = frames(0.2);
/** Three loud frames out of five start a piece. */
const START_FRAMES = 5;
const START_LOUD = 3;

/** The room is as loud as the quietest moment of the last two seconds. Known after 0.4 s. */
const ROOM_MEMORY = frames(2);
const ROOM_KNOWN = frames(0.4);
const QUIETEST_ROOM = 0.0015;
const LOUDEST_ROOM = 0.02;
const START_ABOVE = 2.6;
const STAY_ABOVE = 1.7;

export interface CutterEvents {
  onStart?(): void;
  onPiece(samples: Float32Array): void;
  /** 0 to 1, for the pencil line. */
  onLoudness?(value: number): void;
}

export class Cutter {
  private rest = new Float32Array(0);
  private kept: Float32Array[] = [];
  private recent: number[] = [];
  private past: number[] = [];
  private speaking = false;
  private quiet = 0;
  private voiced = 0;
  private levels: number[] = [];

  constructor(private readonly events: CutterEvents) {}

  get isSpeaking(): boolean {
    return this.speaking;
  }

  feed(samples: Float32Array): void {
    const all = new Float32Array(this.rest.length + samples.length);
    all.set(this.rest);
    all.set(samples, this.rest.length);
    let at = 0;
    for (; at + FRAME <= all.length; at += FRAME) this.frame(all.slice(at, at + FRAME));
    this.rest = all.slice(at);
  }

  /** Hands over what is there, for example when somebody presses "I am done". */
  flush(): void {
    if (this.speaking) this.finish(this.kept.length);
  }

  reset(): void {
    this.rest = new Float32Array(0);
    this.start();
  }

  private start(): void {
    this.kept = this.kept.slice(-BEFORE);
    this.levels = [];
    this.recent = [];
    this.speaking = false;
    this.quiet = 0;
    this.voiced = 0;
  }

  private frame(samples: Float32Array): void {
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    const level = Math.sqrt(sum / samples.length);
    this.past = [...this.past.slice(1 - ROOM_MEMORY), level];
    const room = this.roomLevel();

    this.kept.push(samples);
    const loud = level > room * (this.speaking ? STAY_ABOVE : START_ABOVE);
    this.events.onLoudness?.(this.speaking ? Math.min(1, level / 0.12) : 0);

    if (!this.speaking) {
      this.recent = [...this.recent, loud ? 1 : 0].slice(-START_FRAMES);
      if (this.kept.length > BEFORE + START_FRAMES) this.kept.shift();
      const count = this.recent.reduce((total, one) => total + one, 0);
      if (count < START_LOUD) return;
      this.speaking = true;
      this.quiet = 0;
      this.voiced = count;
      this.levels = this.kept.map(() => level);
      this.events.onStart?.();
      return;
    }

    this.levels.push(level);
    if (loud) {
      this.voiced += 1;
      this.quiet = 0;
    } else {
      this.quiet += 1;
    }
    if (this.quiet >= PAUSE) this.finish(this.kept.length - this.quiet + AFTER);
    else if (this.kept.length >= LONGEST) this.finish(this.quietestNearTheEnd());
  }

  private roomLevel(): number {
    const { past } = this;
    if (past.length < ROOM_KNOWN) return Infinity;
    let least = Infinity;
    for (let i = 2; i < past.length; i++) least = Math.min(least, (past[i]! + past[i - 1]! + past[i - 2]!) / 3);
    return Math.min(LOUDEST_ROOM, Math.max(QUIETEST_ROOM, least * 1.1));
  }

  /** Nobody pauses for twelve seconds? Then cut at the quietest moment of the last two. */
  private quietestNearTheEnd(): number {
    const from = this.levels.length - frames(2);
    let best = from;
    for (let i = from; i < this.levels.length; i++) if (this.levels[i]! < this.levels[best]!) best = i;
    return best + 1;
  }

  private finish(end: number): void {
    const piece = this.kept.slice(0, end);
    const left = this.kept.slice(end);
    const enough = this.voiced >= SHORTEST_VOICE;
    const goesOn = this.quiet < PAUSE && left.length > 0;
    this.kept = left;
    this.start();
    if (goesOn) {
      this.speaking = true;
      this.kept = left;
      this.levels = left.map(() => 1);
      this.voiced = left.length;
    }
    if (enough) this.events.onPiece(join(piece));
  }
}

export function join(parts: readonly Float32Array[]): Float32Array {
  const whole = new Float32Array(parts.reduce((size, one) => size + one.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

/** From the rate of the microphone down to 16 kHz, taking the average of what falls into one step. */
export function downsample(samples: Float32Array, from: number): Float32Array {
  if (from === RATE) return samples;
  const step = from / RATE;
  const result = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < result.length; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let k = start; k < end; k++) sum += samples[k] ?? 0;
    result[i] = sum / (end - start);
  }
  return result;
}
