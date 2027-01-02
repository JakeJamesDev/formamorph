import { INTRO_FONT_FAMILY } from '@/lib/introFont';
import { distanceField } from '../distanceField';
import { FORMS, type FormName } from './forms';

const WORD = 'Formamorph';
/** The logo splits after "Forma": plain letters, then "morph" in the gradient. */
const FORMA_LENGTH = 5;
const FONT_SIZE = 200, TRACKING = 10;
/** One shape's square in the sheet, in page units. */
export const CELL = 400;
export const COLUMNS = 5;
/** Sheet pixels per page unit. */
const DETAIL = 1.5;
const GLYPHS = [...new Set(WORD)];
const FORM_NAMES = Object.keys(FORMS) as FormName[];
export const ROWS = Math.ceil((GLYPHS.length + FORM_NAMES.length) / COLUMNS);
/** The cells from here on are forms, not letters. */
export const FIRST_FORM = GLYPHS.length;

export const formCell = (name: FormName) => FIRST_FORM + FORM_NAMES.indexOf(name);

/** A round drop, about its shape's middle. */
export interface Bead { x: number; y: number; r: number }
/** A letter of the finished word. `x` is its middle. */
export interface Letter { cell: number; x: number; colored: boolean }

/** The letters and the forms as one sheet of distances to their outlines, below 0 inside. */
export interface Shapes {
  sheet: { distances: Float32Array; width: number; height: number };
  letters: Letter[];
  wordWidth: number;
  /** Where `x` falls in the logo gradient. */
  shade(x: number): number;
  /** The gradient's change per page unit. */
  shadeStep: number;
  /** The fewest round drops that fill a cell's shape, up to `most`, biggest first. */
  beads(cell: number, most: number): Bead[];
}

/** Draws the shapes and measures them. The intro's font must be loaded. */
export function measureShapes(): Shapes {
  const side = CELL * DETAIL, width = side * COLUMNS, height = side * ROWS;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('No 2D canvas');
  const drawIn = (cell: number, draw: () => void) => {
    g.save();
    g.scale(DETAIL, DETAIL);
    g.translate((cell % COLUMNS + 0.5) * CELL, (Math.floor(cell / COLUMNS) + 0.5) * CELL);
    draw();
    g.restore();
  };
  g.font = `700 ${FONT_SIZE}px '${INTRO_FONT_FAMILY}'`;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  GLYPHS.forEach((glyph, cell) => drawIn(cell, () => g.fillText(glyph, 0, 0)));
  for (const name of FORM_NAMES) drawIn(formCell(name), () => FORMS[name](g));

  // Cell by cell, which stays inside the processor's cache and is far faster than the whole sheet at once.
  const distances = new Float32Array(width * height);
  for (let cell = 0; cell < FIRST_FORM + FORM_NAMES.length; cell++) {
    const x0 = (cell % COLUMNS) * side, y0 = Math.floor(cell / COLUMNS) * side, pixels = g.getImageData(x0, y0, side, side).data;
    const outside = distanceField((i) => pixels[i * 4 + 3] > 127, side, side), inside = distanceField((i) => pixels[i * 4 + 3] <= 127, side, side);
    for (let y = 0, i = 0; y < side; y++) for (let x = 0; x < side; x++, i++) distances[(y0 + y) * width + x0 + x] = (outside[i] - inside[i]) / DETAIL;
  }

  const widths = [...WORD].map((letter) => g.measureText(letter).width);
  const wordWidth = widths.reduce((sum, w) => sum + w, 0) + TRACKING * (WORD.length - 1);
  let left = -wordWidth / 2, morphFrom = 0;
  const letters = [...WORD].map((letter, i): Letter => {
    const x = left + widths[i] / 2;
    if (i === FORMA_LENGTH) morphFrom = left;
    left += widths[i] + TRACKING;
    return { cell: GLYPHS.indexOf(letter), x, colored: i >= FORMA_LENGTH };
  });
  const shadeStep = 1 / (wordWidth / 2 - morphFrom);

  return {
    sheet: { distances, width, height },
    letters,
    wordWidth,
    shade: (x) => (x - morphFrom) * shadeStep,
    shadeStep,
    beads(cell, most) {
      const x0 = (cell % COLUMNS) * side, y0 = Math.floor(cell / COLUMNS) * side, spots: Bead[] = [];
      for (let y = 0; y < side; y += 4) for (let x = 0; x < side; x += 4) {
        const r = -distances[(y0 + y) * width + x0 + x];
        if (r > 4) spots.push({ x: x / DETAIL - CELL / 2, y: y / DETAIL - CELL / 2, r });
      }
      spots.sort((a, b) => b.r - a.r);
      const picked: Bead[] = [];
      for (const spot of spots) {
        if (picked.length >= most) break;
        if (picked.every((other) => Math.hypot(other.x - spot.x, other.y - spot.y) > (other.r + spot.r) * 0.52)) picked.push(spot);
      }
      return picked;
    },
  };
}
