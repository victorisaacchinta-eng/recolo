/**
 * Looks at a photo before it is sent, so a bad one costs nobody time or money.
 * Everything here works on plain grey numbers and knows nothing about browsers.
 */
export interface Grey {
  width: number;
  height: number;
  /** 0 is black, 255 is white. */
  values: Uint8ClampedArray | Uint8Array;
}

export type PhotoProblem = 'dark' | 'blurred' | 'far' | 'no-lines';

export interface Look {
  problem?: PhotoProblem;
  /** The phone was held sideways: a quarter turn first. */
  sideways?: boolean;
  /** How far the lines of text lean, in degrees. The page is turned back by this much. */
  lean: number;
}

const DARK_PAPER = 70;
const LEAST_CONTRAST = 28;
const LEAST_SHARPNESS = 0.34;
const LEAST_ROW = 14;
const LEAST_ORDER = 2.4;
const MOST_LEAN = 25;

export function lookAt(photo: Grey): Look {
  const paper = share(photo.values, 0.9);
  if (paper < DARK_PAPER) return { problem: 'dark', lean: 0 };

  const ink = inkOf(photo);
  const upright = leanOf(ink, photo.width, photo.height);
  const turned = leanOf(turn(ink, photo.width, photo.height), photo.height, photo.width);
  const sideways = turned.order > upright.order * 1.3;
  const { lean, order, rows } = sideways ? turned : upright;
  if (order < LEAST_ORDER) return { problem: 'no-lines', lean: 0 };
  const { contrast, sharpness } = edgesOf(photo, ink);
  if (sharpness < LEAST_SHARPNESS || contrast < LEAST_CONTRAST) {
    return { problem: paper < DARK_PAPER * 1.4 ? 'dark' : 'blurred', lean: 0 };
  }
  if (rows > 0 && rows < LEAST_ROW) return { problem: 'far', lean: 0 };
  return sideways ? { lean, sideways } : { lean };
}

/** A quarter turn to the left. */
function turn(ink: Uint8Array, width: number, height: number): Uint8Array {
  const turned = new Uint8Array(ink.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) turned[(width - 1 - x) * height + y] = ink[y * width + x]!;
  }
  return turned;
}

/** The value below which this share of all points lies. */
function share(values: ArrayLike<number>, part: number): number {
  const counts = new Uint32Array(256);
  for (let i = 0; i < values.length; i++) counts[values[i]!]!++;
  let left = values.length * part;
  for (let value = 0; value < 256; value++) {
    left -= counts[value]!;
    if (left <= 0) return value;
  }
  return 255;
}

/** Points that are clearly darker than their surroundings. Shadows on the page do not count. */
export function inkOf({ width, height, values }: Grey): Uint8Array {
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += values[y * width + x]!;
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1]! + row;
    }
  }
  const reach = Math.max(6, Math.round(Math.min(width, height) / 40));
  const ink = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const [top, bottom] = [Math.max(0, y - reach), Math.min(height, y + reach + 1)];
    for (let x = 0; x < width; x++) {
      const [left, right] = [Math.max(0, x - reach), Math.min(width, x + reach + 1)];
      const sum = sums[bottom * (width + 1) + right]! - sums[top * (width + 1) + right]! - sums[bottom * (width + 1) + left]! + sums[top * (width + 1) + left]!;
      const around = sum / ((bottom - top) * (right - left));
      if (values[y * width + x]! < around * 0.8 - 4) ink[y * width + x] = 1;
    }
  }
  return ink;
}

/**
 * Lines of text make dark and light rows. At the right angle the change from
 * row to row is strongest.
 */
export function leanOf(ink: Uint8Array, width: number, height: number): { lean: number; order: number; rows: number } {
  const points: [number, number][] = [];
  const step = Math.max(1, Math.floor(ink.length / 1_500_000));
  for (let i = 0; i < ink.length; i += step) {
    if (ink[i]) points.push([(i % width) - width / 2, Math.floor(i / width) - height / 2]);
  }
  if (points.length < 200) return { lean: 0, order: 0, rows: 0 };
  const thin = Math.max(1, Math.floor(points.length / 40_000));
  const some = points.filter((_, i) => i % thin === 0);
  const size = Math.ceil(Math.hypot(width, height)) + 2;

  const profileAt = (degrees: number) => {
    const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
    const profile = new Float32Array(size);
    for (const [x, y] of some) profile[Math.round(y * cos - x * sin + size / 2)]!++;
    return profile;
  };
  const strengthAt = (degrees: number) => {
    const profile = profileAt(degrees);
    let sum = 0;
    for (let i = 2; i < size; i++) sum += (profile[i]! - profile[i - 2]!) ** 2;
    return sum;
  };

  const strengths: number[] = [];
  let best = 0;
  let most = 0;
  for (let degrees = -MOST_LEAN; degrees <= MOST_LEAN; degrees += 1) {
    const strength = strengthAt(degrees);
    strengths.push(strength);
    if (strength > most) [most, best] = [strength, degrees];
  }
  for (const fine of [0.5, 0.25]) {
    for (const degrees of [best - fine, best + fine]) {
      const strength = strengthAt(degrees);
      if (strength > most) [most, best] = [strength, degrees];
    }
  }
  const usual = strengths.sort((a, b) => a - b)[strengths.length >> 1]!;
  return { lean: best, order: usual > 0 ? most / usual : 0, rows: rowHeight(profileAt(best)) };
}

/** How far the lines are apart, in points. Found where the profile looks most like itself. */
function rowHeight(profile: Float32Array): number {
  const mean = profile.reduce((sum, one) => sum + one, 0) / profile.length;
  const like = (shift: number) => {
    let sum = 0;
    for (let i = shift; i < profile.length; i++) sum += (profile[i]! - mean) * (profile[i - shift]! - mean);
    return sum;
  };
  const whole = like(0);
  let before = like(3);
  let falling = true;
  for (let shift = 4; shift < Math.min(200, profile.length / 3); shift++) {
    const now = like(shift);
    if (falling && now > before) falling = false;
    if (!falling && now < before && before > whole * 0.12) return shift - 1;
    if (!falling && now < before) falling = true;
    before = now;
  }
  return 0;
}

/** How dark the letters are against the paper, and how quickly the one becomes the other. */
export function edgesOf({ width, height, values }: Grey, ink: Uint8Array): { contrast: number; sharpness: number } {
  const drops: number[] = [];
  const steps: number[] = [];
  for (let y = 2; y < height - 2; y += 2) {
    for (let x = 4; x < width - 5; x++) {
      const at = y * width + x;
      // The left edge of a letter: paper here, ink on the next point.
      if (ink[at] || !ink[at + 1]) continue;
      const light = Math.max(values[at - 3]!, values[at - 2]!, values[at - 1]!, values[at]!);
      const dark = Math.min(values[at + 1]!, values[at + 2]!, values[at + 3]!, values[at + 4]!);
      const drop = light - dark;
      if (drop < 12) continue;
      drops.push(drop);
      steps.push(Math.max(values[at - 1]! - values[at]!, values[at]! - values[at + 1]!, values[at + 1]! - values[at + 2]!) / drop);
    }
  }
  if (drops.length < 100) return { contrast: 0, sharpness: 0 };
  const middle = (list: number[], part = 0.5) => list.sort((a, b) => a - b)[Math.floor(list.length * part)]!;
  return { contrast: middle(drops), sharpness: middle(steps, 0.75) };
}
