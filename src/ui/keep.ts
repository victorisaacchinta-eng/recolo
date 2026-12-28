import type { Theatre } from '../theatre/theatre.js';

/** What stands under the scene on a picture or a film that somebody keeps. */
export interface Caption {
  title: string;
  /** How much was remembered. Never more than it was. */
  result: string;
  lang: string;
  /** Without an ending. */
  file: string;
}

const WIDE = 1080;
const HIGH = 1350;
const STAGE = 850;
const OVERHANG = 1.1;

/** Paints one picture: the scene as it stands now, and the page below it. */
function paint(card: CanvasRenderingContext2D, scene: HTMLCanvasElement, { title, result, lang }: Caption): void {
  const css = getComputedStyle(document.documentElement);
  const [paper, ink] = ['--paper', '--ink'].map((name) => css.getPropertyValue(name).trim());
  const wide = WIDE / OVERHANG;
  const left = (WIDE - wide) / 2;
  const top = 60 + STAGE;
  card.fillStyle = '#1b1209';
  card.fillRect(0, 0, WIDE, HIGH);
  card.fillStyle = paper!;
  card.fillRect(left, top, wide, 330);
  const shade = card.createLinearGradient(0, top, 0, top + 330);
  shade.addColorStop(0, 'rgb(94 52 16 / 0.3)');
  shade.addColorStop(0.22, 'rgb(94 52 16 / 0.02)');
  shade.addColorStop(1, 'rgb(94 52 16 / 0.22)');
  card.fillStyle = shade;
  card.fillRect(left, top, wide, 330);
  card.drawImage(scene, 0, 60, WIDE, STAGE);

  const write = (text: string, y: number, size: number, font: string, color: string, most = wide - 110) => {
    card.font = `${font.includes('Literata') ? 600 : 400} ${size}px ${font}`;
    const share = Math.min(1, most / card.measureText(text).width);
    card.font = card.font.replace(`${size}px`, `${Math.floor(size * share)}px`);
    card.fillStyle = color;
    card.textAlign = 'center';
    card.fillText(text, WIDE / 2, y);
  };
  const voice = getComputedStyle(document.body).fontFamily;
  card.canvas.lang = lang;
  write(title, top + 140, 62, 'Literata, serif', ink!);
  write(result, top + 226, 40, voice, ink!);
  write('Recolo · recolo-read.vercel.app', HIGH - 42, 30, voice, '#cbb48d');
}

function newCard(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = HIGH;
  return canvas.getContext('2d')!;
}

/** On a phone the sheet to share it opens, everywhere else it is saved. */
async function hand(blob: Blob, name: string, share: boolean): Promise<void> {
  const file = new File([blob], name, { type: blob.type });
  if (share && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      // Closed without sharing. Everything else: save it.
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
}

export async function keepPicture(theatre: Theatre, caption: Caption): Promise<void> {
  const card = newCard();
  // The whole scene, not a moment in between.
  theatre.finish();
  theatre.enlarge(WIDE, STAGE, OVERHANG);
  paint(card, theatre.canvas, caption);
  theatre.enlarge();
  const blob = await new Promise<Blob | null>((done) => card.canvas.toBlob(done, 'image/jpeg', 0.93));
  if (blob) await hand(blob, `${caption.file}.jpg`, true);
}

const KINDS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export const canFilm = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

/** The scenes play once more, and this time they are filmed. Nothing leaves the phone. */
export function keepFilm(theatre: Theatre, caption: Caption, sound: MediaStream | undefined): Promise<void> {
  const card = newCard();
  theatre.enlarge(WIDE, STAGE, OVERHANG);
  paint(card, theatre.canvas, caption);
  const stream = card.canvas.captureStream(30);
  for (const track of sound?.getAudioTracks() ?? []) stream.addTrack(track);
  const kind = KINDS.find((one) => MediaRecorder.isTypeSupported(one));
  const recorder = new MediaRecorder(stream, { ...(kind && { mimeType: kind }), videoBitsPerSecond: 6_000_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
  return new Promise((done, failed) => {
    const over = () => {
      theatre.onFrame = undefined;
      theatre.enlarge();
    };
    recorder.onerror = () => {
      over();
      failed(new Error('film'));
    };
    recorder.onstop = () => {
      over();
      const type = recorder.mimeType.split(';')[0]!;
      hand(new Blob(parts, { type }), `${caption.file}.${type.endsWith('mp4') ? 'mp4' : 'webm'}`, false).then(done, failed);
    };
    theatre.onFrame = () => paint(card, theatre.canvas, caption);
    recorder.start();
    theatre.encore(() => recorder.stop(), true);
  });
}
