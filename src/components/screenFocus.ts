import { inShieldedLayer } from '@/components/ui/shielded-layer';
import { openModals } from '@/lib/openModals';

/* eslint-disable no-restricted-syntax -- CSS selectors, not text */
const MAIN_MENU = '[data-main-menu]';
/** A screen that is not closing. */
const OPEN_SCREEN = '[data-screen-box][data-state="open"]';

const FIRST_CONTROL = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/* eslint-enable no-restricted-syntax */

/** A box's first control, or the box itself. */
export function firstControl(box: HTMLElement): HTMLElement {
  return box.querySelector<HTMLElement>(FIRST_CONTROL) ?? box;
}

/** Focuses the element. False when it refuses, as a hidden, disabled or removed one does. */
function tryFocus(element: HTMLElement): boolean {
  element.focus({ preventScroll: true });
  return document.activeElement === element;
}

/** The dialogs open over the menu, topmost first. The help window is not one. */
export function openDialogs(): Element[] {
  return openModals().filter((dialog) => !inShieldedLayer(dialog)).reverse();
}

const mainMenu = () => document.querySelector<HTMLElement>(MAIN_MENU);

/** The focused element, with the page body read as none. */
export function focusedElement(): HTMLElement | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/** True when `target` is in the menu or in one of the dialogs over it. */
export function belongsToMenu(target: Element, dialogsOverMenu: readonly Element[]): boolean {
  return !!mainMenu()?.contains(target) || dialogsOverMenu.some((dialog) => dialog.contains(target));
}

/** True when a closing screen leaves focus alone: a game or another screen shows, or Help holds focus. */
function focusIsTaken(): boolean {
  return !mainMenu()
    || document.querySelector(OPEN_SCREEN) !== null
    || inShieldedLayer(document.activeElement);
}

/** As the close zoom starts: focus goes to the opener. An open dialog that does not hold it keeps focus. */
export function returnScreenFocus(opener: HTMLElement | null): void {
  if (focusIsTaken()) return;
  const holder = openDialogs().find((dialog) => dialog.contains(document.activeElement));
  if (holder && !holder.contains(opener)) return;
  if (opener && tryFocus(opener)) return;
  // An open dialog takes focus by itself.
  if (openDialogs().length === 0) focusMenu();
}

/** As the screen unmounts: focus that its removal dropped goes to the opener, the open dialog or the menu. */
export function recoverScreenFocus(opener: HTMLElement | null): void {
  if (focusIsTaken() || focusedElement()) return;
  if (opener && tryFocus(opener)) return;
  if (openDialogs().some(focusFirst)) return;
  focusMenu();
}

function focusMenu(): void {
  const menu = mainMenu();
  if (menu) focusFirst(menu);
}

/** Focuses the first control that takes it. */
function focusFirst(box: Element): boolean {
  return [...box.querySelectorAll<HTMLElement>(FIRST_CONTROL)].some(tryFocus);
}
