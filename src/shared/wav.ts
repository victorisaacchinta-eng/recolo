/** One kind of sound only: 16 kHz, one channel, 16 bit. The page makes it, the server checks it. */
export const RATE = 16_000;
const HEADER = 44;

export function toWav(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEADER + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const word = (at: number, text: string) => [...text].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  word(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    const level = Math.max(-1, Math.min(1, sample));
    view.setInt16(HEADER + i * 2, level * 32_767, true);
  });
  return bytes;
}

/** Seconds of sound, or undefined when these bytes are anything else than our own kind of file. */
export function secondsOfWav(bytes: Uint8Array): number | undefined {
  if (bytes.length < HEADER + 2) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = (at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));
  const right =
    word(0, 4) === 'RIFF' &&
    word(8, 8) === 'WAVEfmt ' &&
    view.getUint32(16, true) === 16 &&
    view.getUint16(20, true) === 1 &&
    view.getUint16(22, true) === 1 &&
    view.getUint32(24, true) === RATE &&
    view.getUint16(34, true) === 16 &&
    word(36, 4) === 'data' &&
    view.getUint32(40, true) === bytes.length - HEADER;
  return right ? (bytes.length - HEADER) / 2 / RATE : undefined;
}
