// An image's size and the box its drawn pixels fill. No DOM, so the image worker runs it.

import type { ImageSize } from './layeredImages';

/** A box as fractions of the image: left, top, width, height. */
export interface DrawnBox { x: number; y: number; w: number; h: number }

export interface ImageFacts {
  size: ImageSize;
  /** Null when every pixel is transparent, or the pixels can't be read. */
  box: DrawnBox | null;
}

/** The grid the alpha scan samples. Fine enough to find a part, cheap enough to run per Variant. */
const SCAN = 96;
/** Alpha above this counts as drawn, so soft shadows don't spread the box. */
const DRAWN_ALPHA = 24;

/** The box of the drawn pixels in RGBA `data` of `width` × `height`. */
export function drawnBox(data: Uint8ClampedArray, width: number, height: number): DrawnBox | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= DRAWN_ALPHA) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0 / width, y: y0 / height, w: (x1 - x0 + 1) / width, h: (y1 - y0 + 1) / height };
}

/** `url`'s facts. Throws when it can't be fetched or decoded. */
export async function readImageFacts(url: string): Promise<ImageFacts | null> {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  try {
    const size = { width: bitmap.width, height: bitmap.height };
    if (!size.width || !size.height) return null;
    const canvas = new OffscreenCanvas(SCAN, SCAN);
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (!g) return { size, box: null };
    g.drawImage(bitmap, 0, 0, SCAN, SCAN);
    return { size, box: drawnBox(g.getImageData(0, 0, SCAN, SCAN).data, SCAN, SCAN) };
  } finally {
    bitmap.close();
  }
}
