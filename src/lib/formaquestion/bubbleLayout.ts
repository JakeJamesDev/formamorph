/** The Bubble chrome's layout: the Mascot, the answer bubble that speaks for her, and the column under it, in CSS pixels. */
import type { MascotMask } from './mascot';
import type { MascotSize } from './mascotMask';
import { DEFAULT_MASCOT_PLACEMENT, type MascotPlacement } from './windowBox';
import {
  CORNER_CLEARANCE, DEFAULT_HEIGHT_SHARE, HEAD_HEIGHT, MASCOT_SCALE_MAX, MASCOT_SCALE_MIN, NARROW_WIDTH, READER_GAP, READER_WIDTH, SCREEN_MARGIN, TAB_CLEARANCE,
  type BubblePoint, type MascotScale, type MascotSide, type Viewport, type WindowBox, type WindowSize,
} from './windowBox';

/** The default rig's base size. It lays her out until her own base loads, so the window works without it. */
export const FALLBACK_BASE: MascotSize = { width: 888, height: 1184 };

/** Her height under Auto, as a share of the screen height (Q17). A tuning value. */
export const BUBBLE_AUTO_SHARE = 0.6;
/** The chat width until the bubble grip sets one, and the narrowest the grip goes. Apart from her size (Q19). */
const BUBBLE_DEFAULT_WIDTH = NARROW_WIDTH;
const BUBBLE_MIN_WIDTH = 320;
/** The shortest bubble. A tuning value. */
export const BUBBLE_MIN_HEIGHT = 48;
/** The space between the stacked pieces. */
export const BUBBLE_GAP = 8;
/** The space the tail crosses between the bubble and her. */
export const TAIL_LENGTH = 14;
/** The tail's distance from a bubble corner, so it leaves a straight edge. */
const TAIL_INSET = 20;
/** Where the tail points on her head in full view, as a share of the Mask's height from its top: her mouth, on the lower half. A tuning value. */
export const TAIL_MOUTH_SHARE = 0.7;
/** The strip's height: one row of small buttons. */
export const STRIP_HEIGHT = 32;
/** The head view's largest head, as a share of the screen height. */
const HEAD_CAP_SHARE = 0.3;
/** The head view's widest head, as a share of the column, so the strip and the question keep room beside it. The smallest Scale is a floor under it. */
const HEAD_COLUMN_SHARE = 0.5;
/** The narrowest room beside the head: the strip's two chevrons and one toggle. */
const BESIDE_MIN_WIDTH = 180;

/** The measured heights the layout stacks: the answer's content with padding, the question pill, and the ask input. */
export interface BubbleHeights {
  readonly content: number;
  readonly question: number;
  readonly input: number;
}

export interface BubbleInput {
  /** Her stored place, or null for the default at the bottom right. */
  readonly at: BubblePoint | null;
  /** The base's natural size and the Mask cut to it. */
  readonly base: MascotSize;
  readonly mask: MascotMask;
  readonly scale: MascotScale;
  readonly viewport: Viewport;
  readonly headView: boolean;
  /** Inside stands the column on her side toward the screen's edge; outside (and the vertical placements) on her side toward the middle. */
  readonly placement?: MascotPlacement;
  readonly heights: BubbleHeights;
  /** The chat width the bubble grip set, or null for the default. */
  readonly width: number | null;
  /** The chat room's height the grip set, or null to fit the answer. A set room holds for any answer, as the Minimal box does. */
  readonly height: number | null;
  /** No exchange yet: no bubble, strip or question draws, and the chat room shows its set height or the default share (Q13, Q33). */
  readonly empty: boolean;
  readonly showReader: boolean;
}

/** The corner a resize grip sits on. */
export type GripCorner = 'nw' | 'ne' | 'sw' | 'se';

export interface BubbleTail {
  /** Where the tail leaves the bubble's edge. */
  readonly x: number;
  readonly y: number;
  readonly points: 'left' | 'right' | 'down';
}

export interface BubbleLayout {
  /** Her place on the screen: what a move stores. */
  readonly at: BubblePoint;
  /** The side of the screen she stands on. The column stands on the other side of her. */
  readonly side: MascotSide;
  /** Her whole body, or her head in head view. The pill stands over its top. */
  readonly her: WindowBox;
  /** The chat's room: the bubble grip's box, which the Backdrop fills. The bubble sits at its bottom. */
  readonly chat: WindowBox;
  readonly bubble: WindowBox;
  readonly tail: BubbleTail;
  readonly strip: WindowBox;
  readonly question: WindowBox;
  readonly input: WindowBox;
  /** The chat room's corner of the chat grip, which faces the most open space (Q7). */
  readonly grip: GripCorner;
  /** The corner of her top on the bubble's side, where her own grip sits. */
  readonly mascotGrip: GripCorner;
  /** The answer is taller than the bubble, so the bubble scrolls. */
  readonly scrolls: boolean;
  readonly reader: WindowBox | null;
  /** The box every piece fits in. */
  readonly group: WindowBox;
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);
const bottomOf = (box: WindowBox): number => box.y + box.h;

/** Her whole height at a scale: Auto is a share of the screen; a percent is of the base's pixel height. */
const bodyHeightAt = (scale: MascotScale, base: MascotSize, viewport: Viewport): number =>
  (scale === 'auto' ? viewport.height * BUBBLE_AUTO_SHARE : (base.height * scale) / 100);

/** The head view's head height: the fixed height under Auto, else the Mask's pixel height at the percent. */
const headHeightAt = (scale: MascotScale, mask: MascotMask, viewport: Viewport): number =>
  (scale === 'auto' ? HEAD_HEIGHT : Math.min((mask.height * scale) / 100, viewport.height * HEAD_CAP_SHARE));

/** The chat width the player set, else the default, inside the room. */
const bubbleWidthFor = (width: number | null, room: number): number => Math.min(Math.max(width ?? BUBBLE_DEFAULT_WIDTH, BUBBLE_MIN_WIDTH), room);

/** The half of the screen she counts in: the one her place keeps, else the one her center is in. */
const halfOf = (at: BubblePoint | null, x: number, viewport: Viewport): MascotSide => at?.half ?? (x > viewport.width / 2 ? 'right' : 'left');

/** The side of the column she stands on: her half of the screen, or the other one under Inside (Q34). */
const sideOf = (half: MascotSide, placement: MascotPlacement = DEFAULT_MASCOT_PLACEMENT): MascotSide => {
  if (placement !== 'inside') return half;
  return half === 'right' ? 'left' : 'right';
};

/**
 * The pieces for her place. In full view the bubble's bottom sits at her head's bottom and grows up to the
 * screen margin; its tail leaves the edge nearest her at her mouth. The strip hangs under the bubble, and
 * the question and the input stand level with her feet (Q3). In head view the bubble spans the column and
 * its tail points down at her head, which stands in the column's outer corner above the input; the strip
 * and the question stand beside the head (Q4, Q31). The column stands on the side of her away from the
 * nearer screen edge (Q6), and the grip takes the bubble corner with the most open space beyond the group
 * (Q7). All stay whole on the screen.
 */
export function bubbleLayout(input: BubbleInput): BubbleLayout {
  return input.headView ? headLayout(input) : fullLayout(input);
}

function fullLayout({ at, base, mask, scale, viewport, placement, heights, width, height, empty, showReader }: BubbleInput): BubbleLayout {
  const { width: vw, height: vh } = viewport;
  const aspect = base.width / base.height;
  const mouthShare = (mask.y + mask.height * TAIL_MOUTH_SHARE) / base.height;
  const bottomShare = (mask.y + mask.height) / base.height;
  const below = stackBelow(heights, empty);
  // Her height fits the margins with the smallest bubble above her: it reaches past her mouth, and it is never under the minimum (Q17).
  // Her feet may stand flush with the screen bottom; the margin holds at the top.
  const roomH = vh - SCREEN_MARGIN;
  let bodyH = Math.min(
    bodyHeightAt(scale, base, viewport),
    roomH,
    (roomH - TAIL_INSET) / Math.max(1e-6, 1 - mouthShare),
    (roomH - BUBBLE_MIN_HEIGHT) / Math.max(1e-6, 1 - bottomShare),
  );
  const roomW = vw - SCREEN_MARGIN * 2;
  let herW = bodyH * aspect;
  const w = bubbleWidthFor(width, Math.max(BUBBLE_MIN_WIDTH, roomW - herW - TAIL_LENGTH));
  if (herW + TAIL_LENGTH + w > roomW) {
    herW = Math.max(0, roomW - TAIL_LENGTH - w);
    bodyH = herW / aspect;
  }
  const mouth = bodyH * mouthShare;
  // The bubble rises off her head's bottom only when the strip would meet the question.
  const bubbleBottomOff = Math.min(bodyH * bottomShare, bodyH - below);
  const minH = Math.max(BUBBLE_MIN_HEIGHT, bubbleBottomOff - mouth + TAIL_INSET);

  const wanted = at ?? { x: vw - TAB_CLEARANCE - herW / 2, y: vh - CORNER_CLEARANCE };
  const half = halfOf(at, wanted.x, viewport);
  const side = sideOf(half, placement);
  const herX = side === 'right'
    ? clamp(wanted.x - herW / 2, SCREEN_MARGIN + w + TAIL_LENGTH, vw - SCREEN_MARGIN - herW)
    : clamp(wanted.x - herW / 2, SCREEN_MARGIN, vw - SCREEN_MARGIN - herW - TAIL_LENGTH - w);
  const bottom = clamp(wanted.y, Math.max(bodyH + SCREEN_MARGIN, SCREEN_MARGIN + minH + bodyH - bubbleBottomOff), vh);
  const her = { x: herX, y: bottom - bodyH, w: herW, h: bodyH };
  const columnX = side === 'right' ? herX - TAIL_LENGTH - w : herX + herW + TAIL_LENGTH;

  const bubbleBottom = her.y + bubbleBottomOff;
  const { chat, bubble } = chatAndBubble(columnX, bubbleBottom, w, minH, roomHeight(height, empty, viewport), heights.content);
  const strip = { x: columnX, y: bubbleBottom + BUBBLE_GAP, w, h: empty ? 0 : STRIP_HEIGHT };
  const inputBox = { x: columnX, y: bottom - heights.input, w, h: heights.input };
  const question = { x: columnX, y: inputBox.y - BUBBLE_GAP - heights.question, w, h: empty ? 0 : heights.question };
  const tail: BubbleTail = {
    x: side === 'right' ? columnX + w : columnX,
    y: clamp(her.y + mouth, bubble.y + TAIL_INSET, bubbleBottom - TAIL_INSET),
    points: side,
  };
  const scrolls = heights.content > bubble.h;
  return finish({ side, her, chat, bubble, tail, strip, question, input: inputBox, scrolls, at: { x: herX + herW / 2, y: bottom, half } }, viewport, showReader);
}

function headLayout({ at, mask, scale, viewport, placement, heights, width, height, empty, showReader }: BubbleInput): BubbleLayout {
  const { width: vw, height: vh } = viewport;
  const aspect = mask.width / mask.height;
  const room = vw - SCREEN_MARGIN * 2;
  const asked = bubbleWidthFor(width, room);
  // The column caps the head at half its width, but never under the smallest Scale; the chat widens to keep room beside that.
  const floorW = headHeightAt(MASCOT_SCALE_MIN, mask, viewport) * aspect;
  const headW = Math.max(Math.min(headHeightAt(scale, mask, viewport) * aspect, asked * HEAD_COLUMN_SHARE), floorW);
  const headH = headW / aspect;
  const w = Math.min(Math.max(asked, headW + BUBBLE_GAP + BESIDE_MIN_WIDTH), room);
  // The zone between the bubble and the input: her head on the outer side, the strip and the question beside it.
  const besideH = empty ? 0 : STRIP_HEIGHT + BUBBLE_GAP + heights.question;
  const zoneH = Math.max(headH, besideH);
  const under = zoneH + BUBBLE_GAP + heights.input;

  const wanted = at ?? { x: vw - TAB_CLEARANCE - headW / 2, y: vh - CORNER_CLEARANCE };
  const half = halfOf(at, wanted.x, viewport);
  const side = sideOf(half, placement);
  // The head stands at the column's end nearest the screen edge, so the column's outer edge is the head's.
  const columnX = clamp(side === 'right' ? wanted.x + headW / 2 - w : wanted.x - headW / 2, SCREEN_MARGIN, vw - SCREEN_MARGIN - w);
  const bottom = clamp(wanted.y, SCREEN_MARGIN + BUBBLE_MIN_HEIGHT + TAIL_LENGTH + under, vh);

  const inputBox = { x: columnX, y: bottom - heights.input, w, h: heights.input };
  const zoneBottom = inputBox.y - BUBBLE_GAP;
  const zoneTop = zoneBottom - zoneH;
  const her = { x: side === 'right' ? columnX + w - headW : columnX, y: zoneBottom - headH, w: headW, h: headH };
  const besideX = side === 'right' ? columnX : columnX + headW + BUBBLE_GAP;
  const besideW = w - headW - BUBBLE_GAP;
  const strip = { x: besideX, y: zoneTop, w: besideW, h: empty ? 0 : STRIP_HEIGHT };
  const question = { x: besideX, y: zoneBottom - (empty ? 0 : heights.question), w: besideW, h: empty ? 0 : heights.question };
  const bubbleBottom = zoneTop - TAIL_LENGTH;
  const { chat, bubble } = chatAndBubble(columnX, bubbleBottom, w, BUBBLE_MIN_HEIGHT, roomHeight(height, empty, viewport), heights.content);
  const tail: BubbleTail = { x: clamp(her.x + headW / 2, columnX + TAIL_INSET, columnX + w - TAIL_INSET), y: bubbleBottom, points: 'down' };
  const scrolls = heights.content > bubble.h;
  return finish({ side, her, chat, bubble, tail, strip, question, input: inputBox, scrolls, at: { x: her.x + headW / 2, y: bottom, half } }, viewport, showReader);
}

/** The room's set height; with none set and no exchange, the default share of the screen, so the room and its grip show before the first answer (Q33). */
const roomHeight = (height: number | null, empty: boolean, viewport: Viewport): number | null =>
  (height ?? (empty ? viewport.height * DEFAULT_HEIGHT_SHARE : null));

/**
 * The chat's room over `bottom`, which the Backdrop fills, and the bubble inside it. The room is the set height,
 * or the answer's when none is set; the bubble fits its answer within the room and shares its bottom, as Minimal's bubbles do.
 */
function chatAndBubble(x: number, bottom: number, w: number, minH: number, height: number | null, content: number) {
  const roomH = clamp(height ?? content, minH, Math.max(minH, bottom - SCREEN_MARGIN));
  const bubbleH = clamp(content, minH, roomH);
  return { chat: { x, y: bottom - roomH, w, h: roomH }, bubble: { x, y: bottom - bubbleH, w, h: bubbleH } };
}

/** The height under the bubble's bottom that the strip, the question and the input take, with their gaps. */
const stackBelow = (heights: BubbleHeights, empty: boolean): number =>
  (empty ? 0 : BUBBLE_GAP + STRIP_HEIGHT + BUBBLE_GAP + heights.question) + BUBBLE_GAP + heights.input;

type Placed = Omit<BubbleLayout, 'grip' | 'mascotGrip' | 'reader' | 'group'>;

/** The grip corners (Q32), the reader on the wider free side at the bubble's height (Q11), and the box around them all. */
function finish(placed: Placed, viewport: Viewport, showReader: boolean): BubbleLayout {
  const { side, her, chat, input } = placed;
  const left = Math.min(her.x, chat.x);
  const right = Math.max(her.x + her.w, chat.x + chat.w);
  const top = Math.min(her.y, chat.y);
  const bottom = Math.max(bottomOf(her), bottomOf(input));
  // The chat grip takes the chat corner that faces the most free screen on each axis, beyond the whole group.
  // eslint-disable-next-line i18next/no-literal-string -- grip corner ids
  const open = viewport.height - bottom > top ? 's' : 'n';
  // eslint-disable-next-line i18next/no-literal-string -- grip corner ids
  const across = viewport.width - right > left ? 'e' : 'w';
  // eslint-disable-next-line i18next/no-literal-string -- grip corner ids
  const inner = side === 'right' ? 'w' : 'e';
  const grip: GripCorner = `${open}${across}`;
  // eslint-disable-next-line i18next/no-literal-string -- grip corner ids
  const mascotGrip: GripCorner = `n${inner}`;
  const freeLeft = left - SCREEN_MARGIN;
  const freeRight = viewport.width - SCREEN_MARGIN - right;
  const readerW = showReader ? Math.min(READER_WIDTH, Math.max(freeLeft, freeRight) - READER_GAP) : 0;
  const readerX = freeLeft > freeRight ? left - READER_GAP - readerW : right + READER_GAP;
  const reader = readerW > 0 ? { x: readerX, y: chat.y, w: readerW, h: bottomOf(input) - chat.y } : null;
  const groupLeft = reader ? Math.min(left, reader.x) : left;
  const groupRight = reader ? Math.max(right, reader.x + reader.w) : right;
  return { ...placed, grip, mascotGrip, reader, group: { x: groupLeft, y: top, w: groupRight - groupLeft, h: bottom - top } };
}

/** How far a drag of (dx, dy) moves a grip away from its box, across and down. */
const outwardOf = (grip: GripCorner, dx: number, dy: number) => ({
  across: grip.endsWith('w') ? -dx : dx,
  down: grip.startsWith('n') ? -dy : dy,
});

/**
 * Her scale and place after a drag of her grip by (dx, dy) from `start`. Her feet and her outer side stay put
 * (Q18), and her grip corner follows the pointer. The scale is a whole percent, which the device's Scale store keeps.
 */
export function resizeMascot(input: BubbleInput, start: BubbleLayout, dx: number, dy: number): { scale: number; at: BubblePoint } {
  const { across, down } = outwardOf(start.mascotGrip, dx, dy);
  // Her corner moves her width across and her height down, so each axis asks for a height; she takes their mean.
  // She grows from the size drawn now, her head in head view, so the first drag from Auto does not jump.
  const wanted = start.her.h + (across * (start.her.h / Math.max(1, start.her.w)) + down) / 2;
  const natural = input.headView ? input.mask.height : input.base.height;
  const scale = Math.round(clamp((wanted / natural) * 100, MASCOT_SCALE_MIN, MASCOT_SCALE_MAX));
  const grown = bubbleLayout({ ...input, scale, at: start.at });
  const outer = start.side === 'right' ? start.her.x + start.her.w : start.her.x;
  const x = start.side === 'right' ? outer - grown.her.w / 2 : outer + grown.her.w / 2;
  return { scale, at: bubbleLayout({ ...input, scale, at: { x, y: start.at.y, half: start.at.half } }).at };
}

/** The chat's room after a drag of the bubble grip by (dx, dy) from `start`. The room grows toward the grip's corner; she stays put. */
export interface ChatResize {
  readonly chat: WindowSize;
  /** Her place after the drag: she follows the chat's edge toward her when the grip holds that edge, so the far edge stays put. */
  readonly at: BubblePoint;
}

/**
 * The chat's room and her place after a drag of the chat grip by (dx, dy) from `start`. Only the grip's two
 * edges move. The layout pins the chat's edge toward her and its bottom to her, so when the grip holds one of
 * those, her stored place moves with it and the far edge keeps its place (Q35).
 */
export function resizeChat(input: BubbleInput, start: BubbleLayout, dx: number, dy: number): ChatResize {
  const { across, down } = outwardOf(start.grip, dx, dy);
  const grown = bubbleLayout({ ...input, width: start.chat.w + across, height: start.chat.h + down, at: start.at });
  const holdsInner = start.grip.endsWith(start.side === 'right' ? 'e' : 'w');
  const holdsBottom = start.grip.startsWith('s');
  // The chat's far edge is the one the grip does not hold: it stays where it started, and she shifts by what the layout moved it.
  const shiftX = holdsInner ? (start.side === 'right' ? start.chat.x - grown.chat.x : (start.chat.x + start.chat.w) - (grown.chat.x + grown.chat.w)) : 0;
  const shiftY = holdsBottom ? start.chat.y - grown.chat.y : 0;
  const moved = shiftX === 0 && shiftY === 0 ? grown : bubbleLayout({ ...input, width: grown.chat.w, height: grown.chat.h, at: { x: grown.at.x + shiftX, y: grown.at.y + shiftY, half: grown.at.half } });
  return { chat: { w: moved.chat.w, h: moved.chat.h }, at: moved.at };
}
