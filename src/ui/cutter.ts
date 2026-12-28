import { RATE } from '../shared/wav.js';

/**
 * Cuts speech where the speaker breathes, because short pieces are heard
 * better. It compares the loudness of the last 0.1 s with the noise of the
 * room and with the voice itself. Deep sounds do not count: a ceiling fan or
 * a road is loud far below a voice, and it never stops swelling.
 */
const FRAME = RATE / 50;
/** Loudness is taken over five of them, so one crackle changes nothing. */
const SMOOTH = 5;
const frames = (seconds: number) => Math.round(seconds * 50);

/**
 * How long somebody has to be quiet until a piece ends. Who speaks fluently
 * stops for a third of a second between two sentences, and a piece that grows
 * to twelve seconds is cut in the middle of a word. So the longer it gets, the
 * shorter a breath is enough.
 */
const pauseFor = (length: number) => (length < frames(5) ? frames(0.7) : length < frames(8) ? frames(0.34) : frames(0.22));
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
const ROOM_ABOVE_QUIETEST = 1.2;
const QUIETEST_ROOM = 0.0015;
const LOUDEST_ROOM = 0.02;
const START_ABOVE = 2.6;
const STAY_ABOVE = 1.9;
/** Below this part of the voice it is a pause, whatever the room does. */
const PART_OF_VOICE = 0.15;

export interface CutterEvents {
  onStart?(): void;
  onPiece(samples: Float32Array): void;
  /** 0 to 1, for the pencil strokes. Also before a word is found, so everybody sees that the microphone works. */
  onLoudness?(value: number): void;
}

export class Cutter {
  private rest = new Float32Array(0);
  private kept: Float32Array[] = [];
  private recent: number[] = [];
  private past: number[] = [];
  private energies: number[] = [];
  private voice = 0;
  private readonly deep = highPass(200);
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
    this.voice = 0;
  }

  private frame(samples: Float32Array): void {
    let sum = 0;
    for (const sample of samples) sum += this.deep(sample) ** 2;
    this.energies = [...this.energies.slice(1 - SMOOTH), sum / samples.length];
    const level = Math.sqrt(this.energies.reduce((total, one) => total + one, 0) / this.energies.length);
    this.past = [...this.past.slice(1 - ROOM_MEMORY), level];
    const room = this.roomLevel();

    this.kept.push(samples);
    if (this.speaking) this.voice = Math.max(this.voice * 0.995, level);
    const loud = this.speaking ? level > Math.max(room * STAY_ABOVE, this.voice * PART_OF_VOICE) : level > room * START_ABOVE;
    // The ear feels loudness in steps, not in a straight line. A soft voice has to be seen too.
    this.events.onLoudness?.(Math.min(1, Math.max(0, Math.sqrt(level / 0.12) * 1.1 - 0.1)));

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
    if (this.quiet >= pauseFor(this.kept.length)) this.finish(this.kept.length - this.quiet + AFTER);
    else if (this.kept.length >= LONGEST) this.finish(this.quietestNearTheEnd(), true);
  }

  private roomLevel(): number {
    const { past } = this;
    if (past.length < ROOM_KNOWN) return Infinity;
    return Math.min(LOUDEST_ROOM, Math.max(QUIETEST_ROOM, Math.min(...past) * ROOM_ABOVE_QUIETEST));
  }

  /** Nobody pauses for twelve seconds? Then cut at the quietest moment of the last two. */
  private quietestNearTheEnd(): number {
    const from = this.levels.length - frames(2);
    let best = from;
    for (let i = from; i < this.levels.length; i++) if (this.levels[i]! < this.levels[best]!) best = i;
    return best + 1;
  }

  private finish(end: number, goesOn = false): void {
    const piece = this.kept.slice(0, end);
    const left = this.kept.slice(end);
    const enough = this.voiced >= SHORTEST_VOICE;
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

/** Takes away what lies below a pitch. Second order, Butterworth. */
function highPass(pitch: number): (sample: number) => number {
  const w = (2 * Math.PI * pitch) / RATE;
  const alpha = Math.sin(w) / Math.SQRT2;
  const [b, a1, a2] = [(1 + Math.cos(w)) / 2 / (1 + alpha), (-2 * Math.cos(w)) / (1 + alpha), (1 - alpha) / (1 + alpha)];
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = b * (x - 2 * x1 + x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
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
