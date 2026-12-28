import { describe, expect, test } from 'vitest';
import { Cutter, downsample } from '../src/ui/cutter.js';
import { RATE, secondsOfWav, toWav } from '../src/shared/wav.js';

/** A fixed row of numbers that behaves like noise, so every run is the same. */
function noise(seed = 1) {
  let state = seed;
  return () => ((state = (state * 48_271) % 2_147_483_647) / 2_147_483_647) * 2 - 1;
}

/** Hiss is the easy room. A fan rumbles and hums deep down and swells all the time. */
function fan() {
  const next = noise(7);
  let deep = 0;
  let i = 0;
  return () => {
    const t = i++ / RATE;
    deep += (next() - deep) * 0.035;
    return (deep * 5 + 0.5 * Math.sin(2 * Math.PI * 50 * t)) * (1 + 0.35 * Math.sin(2 * Math.PI * 0.4 * t));
  };
}

/** Builds sound from [seconds, loudness]. Loud parts swell like syllables. */
function sound(parts: [number, number][], room: number, around = noise(3)): Float32Array {
  const next = noise();
  const all: number[] = [];
  for (const [seconds, loud] of parts) {
    for (let i = 0; i < seconds * RATE; i++) {
      const syllable = 0.55 + 0.45 * Math.sin((i / RATE) * 2 * Math.PI * 4);
      all.push(around() * room + (loud ? next() * loud * syllable : 0));
    }
  }
  return new Float32Array(all);
}

function cut(samples: Float32Array, chunk = 640) {
  const pieces: number[] = [];
  let starts = 0;
  const cutter = new Cutter({ onPiece: (piece) => pieces.push(piece.length / RATE), onStart: () => starts++ });
  for (let at = 0; at < samples.length; at += chunk) cutter.feed(samples.subarray(at, at + chunk));
  return { pieces, starts, cutter };
}

describe.each([
  ['a quiet room', 0.002, noise],
  ['a hissing room', 0.02, noise],
  ['a room with a fan', 0.02, fan],
  ['a room with a loud fan', 0.05, fan],
])('in %s', (_name, room, around) => {
  test('two sentences with a pause become two pieces with a little air around them', () => {
    const { pieces } = cut(sound([[1, 0], [2, 0.3], [1, 0], [1.5, 0.3], [1, 0]], room, around()));
    expect(pieces).toHaveLength(2);
    expect(pieces[0]).toBeGreaterThan(2.2);
    expect(pieces[0]).toBeLessThan(2.8);
    expect(pieces[1]).toBeGreaterThan(1.7);
    expect(pieces[1]).toBeLessThan(2.3);
  });

  test('a short breath does not cut', () => {
    expect(cut(sound([[1, 0], [1, 0.3], [0.4, 0], [1, 0.3], [1, 0]], room, around())).pieces).toHaveLength(1);
  });

  test('but it ends a piece that is already long, so nobody is cut off in the middle of a word', () => {
    const { pieces } = cut(sound([[1, 0], [6, 0.3], [0.45, 0], [6, 0.3], [1, 0]], room, around()));
    expect(pieces).toHaveLength(2);
    for (const one of pieces) {
      expect(one).toBeGreaterThan(6);
      expect(one).toBeLessThan(7);
    }
  });

  test('the longer the piece, the shorter the breath', () => {
    expect(cut(sound([[1, 0], [6, 0.3], [0.3, 0], [2, 0.3], [1, 0]], room, around())).pieces).toHaveLength(1);
    expect(cut(sound([[1, 0], [9, 0.3], [0.35, 0], [2, 0.3], [1, 0]], room, around())).pieces).toHaveLength(2);
  });

  test('silence is never sent', () => {
    expect(cut(sound([[20, 0]], room, around()))).toMatchObject({ pieces: [], starts: 0 });
  });

  test('a click is not a word', () => {
    expect(cut(sound([[1, 0], [0.08, 0.5], [2, 0]], room, around())).pieces).toEqual([]);
  });

  test('nobody breathes for thirty seconds: no piece is longer than twelve and nothing is lost', () => {
    const { pieces } = cut(sound([[1, 0], [30, 0.3], [1, 0]], room, around()));
    expect(Math.max(...pieces)).toBeLessThanOrEqual(12);
    const sum = pieces.reduce((total, one) => total + one, 0);
    expect(sum).toBeGreaterThan(30);
    expect(sum).toBeLessThan(31);
  });
});

test('"I am done" hands over the last words without waiting for the pause', () => {
  const { pieces, cutter } = cut(sound([[1, 0], [1, 0.3]], 0.002));
  expect(pieces).toEqual([]);
  cutter.flush();
  expect(pieces).toHaveLength(1);
});

test('the sound of a microphone becomes 16 kHz', () => {
  for (const from of [48_000, 44_100, 16_000]) {
    const tone = Float32Array.from({ length: from }, (_, i) => Math.sin((i / from) * 2 * Math.PI * 440));
    const small = downsample(tone, from);
    expect(small.length).toBe(RATE);
    expect(Math.max(...small)).toBeGreaterThan(0.95);
  }
});

test('a file knows its own length, and a changed one is refused', () => {
  const wav = toWav(new Float32Array(RATE * 1.5));
  expect(secondsOfWav(wav)).toBe(1.5);
  expect(secondsOfWav(wav.subarray(0, 1_000))).toBeUndefined();
  wav.set([2, 0], 22);
  expect(secondsOfWav(wav)).toBeUndefined();
});
