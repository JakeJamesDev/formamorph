import type { PickCandidate } from './catalogIndex';

/** A text the person right-clicked or held, with the catalog strings it fits. */
export interface TextPick {
  element: Element;
  candidates: PickCandidate[];
  /** Where the menu opens, in viewport pixels. */
  x: number;
  y: number;
}

/** Marks the elements a pick never reads: text fields, and the pick's own menu and dialog. */
// eslint-disable-next-line no-restricted-syntax -- CSS selectors
const PICK_SKIP_SELECTOR = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [data-correction-skip]';
/** How many elements a pick reads, from the one under the pointer up. */
const PICK_ANCESTOR_LIMIT = 6;
/** The hidden trigger of the pick's own menu. */
export const ANCHOR_ATTRIBUTE = 'data-correction-anchor';
const ANCHOR_SELECTOR = `[${ANCHOR_ATTRIBUTE}]`;
/** A surface's own menu that a hold opens, so the pick leaves the opening to it. */
// eslint-disable-next-line no-restricted-syntax -- a CSS selector
const SURFACE_MENU_SELECTOR = '[data-context-menu-trigger]:not([data-disabled])';
const PICKED_ATTRIBUTE = 'data-correction-picked';
// Longer text is a container, never one sentence.
const MAX_TEXT_LENGTH = 600;
/** How long a touch must stay down to pick. The surface menus open later, at Radix's 700 ms. */
export const HOLD_MS = 500;
// The browser's own long-press menu follows a hold within this time.
const NATIVE_MENU_GRACE_MS = 1000;
/** How far a held finger may drift before the hold reads as a scroll. */
export const HOLD_DRIFT_PX = 10;

let current: TextPick | null = null;

/** The newest pick, or null when the newest right-click fit no key. A surface menu's row reads it. */
export const currentPick = (): TextPick | null => current;

const requests = new Set<(candidates: PickCandidate[]) => void>();

/** Asks the app's host to open the correction dialog for these strings. */
export function requestCorrection(candidates: PickCandidate[]): void {
  for (const listener of requests) listener(candidates);
}

/** The host's side of `requestCorrection`. */
export function onCorrectionRequest(listener: (candidates: PickCandidate[]) => void): () => void {
  requests.add(listener);
  return () => { requests.delete(listener); };
}

/** Outlines the picked text while a menu for it is open; null clears every outline. */
export function outlinePick(element: Element | null): void {
  for (const held of document.querySelectorAll(`[${PICKED_ATTRIBUTE}]`)) held.removeAttribute(PICKED_ATTRIBUTE);
  element?.setAttribute(PICKED_ATTRIBUTE, '');
}

// `innerText` leaves out hidden text; jsdom has none, so tests read `textContent`.
const shownText = (element: Element): string => (element as HTMLElement).innerText ?? element.textContent ?? '';

/**
 * True when the element's text reads as one text: it holds text of its own, or one child holds all of it.
 * A row of a name and a date line is two texts, and a value in a key must never span both.
 */
function oneText(element: Element): boolean {
  let texts = 0;
  for (const child of element.childNodes) {
    if (!child.textContent?.trim()) continue;
    if (child.nodeType === Node.TEXT_NODE) return true;
    texts += 1;
  }
  return texts <= 1;
}

/** The innermost element from `target` up whose whole text fits a key, with those keys. */
export function findPick(target: EventTarget | null, lookup: (text: string) => PickCandidate[]): Omit<TextPick, 'x' | 'y'> | null {
  let element: Element | null = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  if (!element || element.closest(PICK_SKIP_SELECTOR)) return null;
  let previous = '';
  for (let depth = 0; element && depth < PICK_ANCESTOR_LIMIT && element !== element.ownerDocument.body; depth += 1) {
    const text = shownText(element).trim();
    // A container of two texts is no sentence, and neither is anything around it.
    if (text.length > MAX_TEXT_LENGTH || !oneText(element)) break;
    if (text && text !== previous) {
      const candidates = lookup(text);
      if (candidates.length > 0) return { element, candidates };
      previous = text;
    }
    element = element.parentElement;
  }
  return null;
}

/** A menu opened from the keyboard has no pointer, so it opens under the text instead. */
function menuPoint(element: Element, x: number, y: number): { x: number; y: number } {
  if (x !== 0 || y !== 0) return { x, y };
  const bounds = element.getBoundingClientRect();
  return { x: bounds.left, y: bounds.bottom };
}

interface PickListenerOptions {
  lookup: (text: string) => PickCandidate[];
  /** Opens the pick's own menu; called only where no surface menu took the event. */
  openMenu: (pick: TextPick) => void;
  doc?: Document;
}

/**
 * Listens for a right-click and a touch hold on the whole document. A render never reaches these: the work
 * is one `pointerType` check per pointer press and nothing more until a right-click or a hold.
 */
export function installPickListeners({ lookup, openMenu, doc = document }: PickListenerOptions): () => void {
  const view = doc.defaultView ?? window;
  let hold: { timer: number; x: number; y: number; target: EventTarget | null; pointerId: number } | null = null;
  // Set once a hold opened the menu, so the browser's own long-press menu that follows stays shut.
  let heldOpenUntil = 0;

  const isAnchor = (target: EventTarget | null) => target instanceof Element && target.closest(ANCHOR_SELECTOR) !== null;

  const pickFrom = (target: EventTarget | null, x: number, y: number): TextPick | null => {
    // Selected text keeps the browser's own menu, so Copy stays where the person expects it.
    const selection = doc.getSelection();
    if (selection && !selection.isCollapsed && target instanceof Node
      && Array.from({ length: selection.rangeCount }, (_, at) => selection.getRangeAt(at)).some((range) => range.intersectsNode(target))) return null;
    const found = findPick(target, lookup);
    return found && { ...found, ...menuPoint(found.element, x, y) };
  };

  const onContextCapture = (event: MouseEvent) => {
    if (isAnchor(event.target)) return;
    endHold();
    if (performance.now() < heldOpenUntil) {
      event.preventDefault();
      return;
    }
    current = pickFrom(event.target, event.clientX, event.clientY);
  };

  // Runs after every surface handler, so a surface that took the event keeps its own menu.
  const onContextBubble = (event: MouseEvent) => {
    if (isAnchor(event.target) || event.defaultPrevented || !current) return;
    event.preventDefault();
    openMenu(current);
  };

  const endHold = () => {
    if (!hold) return;
    view.clearTimeout(hold.timer);
    hold = null;
    view.removeEventListener('pointermove', onHoldMove, true);
    view.removeEventListener('scroll', endHold, true);
  };

  const onHoldMove = (event: PointerEvent) => {
    if (hold && event.pointerId === hold.pointerId && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) >= HOLD_DRIFT_PX) endHold();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') return;
    endHold();
    heldOpenUntil = 0;
    // A surface menu opened by this press reads the hold's pick, never an older one.
    current = null;
    const { clientX: x, clientY: y, target, pointerId } = event;
    const timer = view.setTimeout(() => {
      endHold();
      current = pickFrom(target, x, y);
      const surfaceMenu = target instanceof Element && target.closest(SURFACE_MENU_SELECTOR) !== null;
      if (!current || surfaceMenu) return;
      heldOpenUntil = performance.now() + NATIVE_MENU_GRACE_MS;
      openMenu(current);
    }, HOLD_MS);
    hold = { timer, x, y, target, pointerId };
    view.addEventListener('pointermove', onHoldMove, true);
    view.addEventListener('scroll', endHold, true);
  };

  const onPointerEnd = (event: PointerEvent) => {
    if (hold && event.pointerId === hold.pointerId) endHold();
  };

  doc.addEventListener('contextmenu', onContextCapture, true);
  view.addEventListener('contextmenu', onContextBubble);
  doc.addEventListener('pointerdown', onPointerDown, true);
  doc.addEventListener('pointerup', onPointerEnd, true);
  doc.addEventListener('pointercancel', onPointerEnd, true);
  return () => {
    endHold();
    current = null;
    doc.removeEventListener('contextmenu', onContextCapture, true);
    view.removeEventListener('contextmenu', onContextBubble);
    doc.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('pointerup', onPointerEnd, true);
    doc.removeEventListener('pointercancel', onPointerEnd, true);
  };
}
