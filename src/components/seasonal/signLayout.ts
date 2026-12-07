import { MOBILE_BREAKPOINT } from '@/lib/useIsMobile';
import { sceneScale } from './sceneScale';
import type { View } from './snowDepth';

/** The ten numerals as 5×7 dot grids, top row first; `1` is a bulb. */
export const NUMERALS: Readonly<Record<string, readonly string[]>> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

const COLUMNS = 5;
const ROWS = 7;
/** Empty grid columns between two numerals. */
const GAP = 2;
/** Full-size pixels between neighboring grid points. */
const PITCH = 13;
const BULB_RADIUS = 3.5;
/** The board fits four numerals, in grid steps. */
const BOARD = { width: 28.5, height: 9 };
/** The board's bottom edge, in full-size pixels above the window's bottom edge. */
const LIFT = 130;
/** On mobile, the board's center in CSS pixels above the bottom edge: the middle of the footer above its copyright line. */
const MOBILE_CENTER = 49.5;
/** Each post's center, as a share of the board's width from its left edge. */
const POST_AT = [0.12, 0.88];
const POST_WIDTH = 4;
const CORNER = 6;

export interface SignBulb {
  /** Fixed per numeral cell and grid point, so a numeral that stays keeps its bulbs. */
  key: string;
  /** The bulb's place in the twinkle cycle, from the same cell and grid point. */
  index: number;
  x: number;
  y: number;
}

export interface Rect { x: number; y: number; width: number; height: number }

export interface SignLayout {
  board: Rect & { corner: number };
  posts: Rect[];
  bulbs: SignBulb[];
  bulbRadius: number;
}

/** The year sign at the bottom center of `view`, with one bulb per lit grid point of `text`. */
export function signLayout(text: string, view: View): SignLayout {
  const scale = sceneScale(view);
  const pitch = PITCH * scale;
  const width = BOARD.width * pitch;
  const height = BOARD.height * pitch;
  const x = view.width / 2 - width / 2;
  const y = view.width < MOBILE_BREAKPOINT ? view.height - MOBILE_CENTER - height / 2 : view.height - LIFT * scale - height;
  const textWidth = (text.length * COLUMNS + (text.length - 1) * GAP - 1) * pitch;
  const textLeft = view.width / 2 - textWidth / 2;
  const textTop = y + (height - (ROWS - 1) * pitch) / 2;
  const bulbs: SignBulb[] = [];
  [...text].forEach((char, cell) => NUMERALS[char]?.forEach((line, row) => [...line].forEach((dot, column) => {
    if (dot !== '1') return;
    bulbs.push({
      key: `${cell}-${row}-${column}`,
      index: cell * COLUMNS * ROWS + row * COLUMNS + column,
      x: textLeft + (cell * (COLUMNS + GAP) + column) * pitch,
      y: textTop + row * pitch,
    });
  })));
  const post = POST_WIDTH * scale;
  const postTop = y + height;
  return {
    board: { x, y, width, height, corner: CORNER * scale },
    posts: POST_AT.map((at) => ({ x: x + width * at - post / 2, y: postTop, width: post, height: view.height - postTop })),
    bulbs,
    bulbRadius: BULB_RADIUS * scale,
  };
}
