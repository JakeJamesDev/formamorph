/**
 * The World Editor's field identity: a stable name on each field's frame, so a history Step can record the
 * field in use and a reveal can find it again after the text changed. The frame is the element the Landing
 * Pulse rings. Names follow the record's data path: `name`, or `descriptors/<row id>/text` for a row field.
 */

/** The attribute a field's frame carries. Its value is the field identity. */
export const HISTORY_FIELD_ATTRIBUTE = 'data-history-field';

/** The attribute a field's frame spreads. */
export type HistoryFieldAttribute = Readonly<Record<typeof HISTORY_FIELD_ATTRIBUTE, string>>;

/** A field identity, joined from its data path parts. */
export function fieldPath(...parts: string[]): string {
  return parts.join('/');
}

/** The attribute for a field's frame. */
export function fieldFrame(...parts: string[]): HistoryFieldAttribute {
  return { [HISTORY_FIELD_ATTRIBUTE]: fieldPath(...parts) };
}

/** On a frame that stands in for fields not on screen, such as a closed popover's: the path they sit under. */
const HISTORY_HOLDS_ATTRIBUTE = 'data-history-holds';

/** The attribute for a frame that stands in for every field under a path. */
export function fieldHolds(...parts: string[]): Readonly<Record<typeof HISTORY_HOLDS_ATTRIBUTE, string>> {
  return { [HISTORY_HOLDS_ATTRIBUTE]: fieldPath(...parts) };
}

/** The identity of the field that holds a node, if any. */
export function fieldOf(node: EventTarget | null): string | undefined {
  if (!(node instanceof Element)) return undefined;
  return node.closest(`[${HISTORY_FIELD_ATTRIBUTE}]`)?.getAttribute(HISTORY_FIELD_ATTRIBUTE) ?? undefined;
}

/** The attribute of a dialog whose controls edit the field that opened it, such as Chip Options. */
export const HISTORY_OVERLAY_ATTRIBUTE = 'data-history-overlay';

// A popover or option list renders in a portal, outside the frame of the field that opened it.
// eslint-disable-next-line no-restricted-syntax -- CSS selector
const OVERLAY = `[data-radix-popper-content-wrapper], [role="listbox"], [role="menu"], [${HISTORY_OVERLAY_ATTRIBUTE}]`;

/** Whether a node is in a popup that a field opens. */
export function inFieldOverlay(node: Element | null): boolean {
  return !!node?.closest(OVERLAY);
}

// A popover stays mounted while it animates out.
// eslint-disable-next-line no-restricted-syntax -- CSS selector
const CLOSING = '[data-radix-popper-content-wrapper] > [data-state="closed"]';

const framesWith = (root: ParentNode, attribute: string, fits: (value: string) => boolean): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(`[${attribute}]`))
    .filter((frame) => fits(frame.getAttribute(attribute) ?? '') && !frame.closest(CLOSING));

const onScreen = (frame: HTMLElement) => frame.getClientRects().length > 0;

/** Of the frames that hold a field's path, those with the longest path. */
function nearestHolders(root: ParentNode, field: string): HTMLElement[] {
  const holders = framesWith(root, HISTORY_HOLDS_ATTRIBUTE, (path) => field === path || field.startsWith(`${path}/`));
  const depth = (frame: HTMLElement) => frame.getAttribute(HISTORY_HOLDS_ATTRIBUTE)?.length ?? 0;
  const deepest = Math.max(0, ...holders.map(depth));
  return holders.filter((frame) => depth(frame) === deepest);
}

/** The frame of a field, or else one that holds its path. A frame in an open popover wins, then one on screen. */
export function findHistoryField(root: ParentNode, field: string): HTMLElement | null {
  const own = framesWith(root, HISTORY_FIELD_ATTRIBUTE, (value) => value === field);
  const frames = own.length ? own : nearestHolders(root, field);
  return frames.find((frame) => onScreen(frame) && inFieldOverlay(frame)) ?? frames.find(onScreen) ?? frames[0] ?? null;
}

/**
 * Reports the field in use each time it changes: the field focus moves into or a press ends on, or none. A
 * write the old field commits on blur is queued in the same events, so a host that keeps the field as React
 * state commits both in one render. Focus or a press inside a popover with no field of its own keeps the field
 * that opened it, so Chip Options or a select's options edit the host field. Returns a stop.
 */
export function watchFieldInUse(doc: Document, onChange: (field: string | undefined) => void): () => void {
  let field: string | undefined;
  const report = (next: string | undefined) => {
    if (next === field) return;
    field = next;
    onChange(next);
  };
  const fieldOrOpener = (target: EventTarget | null) => {
    const found = fieldOf(target);
    return found === undefined && target instanceof Element && target.closest(OVERLAY) ? field : found;
  };
  const onFocusIn = (event: FocusEvent) => report(fieldOrOpener(event.target));
  // Focus moving to another element reports through that element's focusin.
  const onFocusOut = (event: FocusEvent) => { if (!event.relatedTarget) report(undefined); };
  // Some browsers don't focus a button or checkbox on click, and a drag on the canvas has no field to name.
  // On release, not press: the press blurs the old field, which commits its write first.
  const onPointerUp = (event: PointerEvent) => report(fieldOrOpener(event.target));
  doc.addEventListener('focusin', onFocusIn);
  doc.addEventListener('focusout', onFocusOut);
  doc.addEventListener('pointerup', onPointerUp, true);
  return () => {
    doc.removeEventListener('focusin', onFocusIn);
    doc.removeEventListener('focusout', onFocusOut);
    doc.removeEventListener('pointerup', onPointerUp, true);
  };
}
