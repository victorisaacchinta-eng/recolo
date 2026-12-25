import { lookAt, type Grey, type PhotoProblem } from './look.js';

export interface GoodPhoto {
  /** Smaller, straight, and without the place where it was taken. */
  file: Blob;
  url: string;
}
export type PhotoLook = GoodPhoto | { problem: PhotoProblem | 'not-a-picture' };

const LOOK_SIZE = 1_400;
const SEND_SIZE = 2_000;

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.imageSmoothingQuality = 'high';
  return [canvas, pen];
}

function greyOf(picture: ImageBitmap): Grey {
  const scale = Math.min(1, LOOK_SIZE / Math.max(picture.width, picture.height));
  const [canvas, pen] = canvasOf(picture.width * scale, picture.height * scale);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const { data, width, height } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const values = new Uint8ClampedArray(width * height);
  for (let i = 0; i < values.length; i++) values[i] = data[i * 4]! * 0.3 + data[i * 4 + 1]! * 0.59 + data[i * 4 + 2]! * 0.11;
  return { width, height, values };
}

/** Looks whether the photo can be read, turns it straight and makes it smaller. Nothing is sent here. */
export async function preparePhoto(source: Blob): Promise<PhotoLook> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(source, { imageOrientation: 'from-image' });
  } catch {
    return { problem: 'not-a-picture' };
  }
  const { problem, lean, sideways } = lookAt(greyOf(picture));
  if (problem) {
    picture.close();
    return { problem };
  }

  const scale = Math.min(1, SEND_SIZE / Math.max(picture.width, picture.height));
  const [width, height] = [picture.width * scale, picture.height * scale];
  const [canvas, pen] = canvasOf(sideways ? height : width, sideways ? width : height);
  pen.fillStyle = '#392b1e';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.translate(canvas.width / 2, canvas.height / 2);
  if (Math.abs(lean) >= 1) pen.rotate((-lean * Math.PI) / 180);
  if (sideways) pen.rotate(-Math.PI / 2);
  pen.drawImage(picture, -width / 2, -height / 2, width, height);
  picture.close();
  const file = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.86));
  return file ? { file, url: URL.createObjectURL(file) } : { problem: 'not-a-picture' };
}
