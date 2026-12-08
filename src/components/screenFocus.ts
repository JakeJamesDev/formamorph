import { inShieldedLayer } from '@/components/ui/shielded-layer';
import { OPEN_SCREEN, focusFirst, mainMenu, openDialogs, tryFocus } from '@/components/ui/dialog-focus';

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
