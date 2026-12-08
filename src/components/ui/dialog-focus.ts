import { useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { inShieldedLayer } from '@/components/ui/shielded-layer';

/* eslint-disable no-restricted-syntax -- CSS selectors, not text */
const MAIN_MENU = '[data-main-menu]';
const SCREEN = '[data-screen-box]';
/** A screen that is not closing. */
export const OPEN_SCREEN = '[data-screen-box][data-state="open"]';
const OPEN_DIALOGS = '[role="dialog"]:not([aria-modal="false"]):not([data-state="closed"]), [role="alertdialog"]:not([data-state="closed"])';
const FIRST_CONTROL = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/* eslint-enable no-restricted-syntax */

/** The modal dialogs open anywhere in the document. Radix gives a popover the dialog role, and it is not one. */
export const openModals = (): Element[] =>
  [...document.querySelectorAll(OPEN_DIALOGS)].filter((dialog) => !dialog.closest('[data-radix-popper-content-wrapper]'));

/** A box's first control, or the box itself. */
export function firstControl(box: HTMLElement): HTMLElement {
  return box.querySelector<HTMLElement>(FIRST_CONTROL) ?? box;
}

/** Focuses the element. False when it refuses, as a hidden, disabled or removed one does. */
export function tryFocus(element: HTMLElement): boolean {
  element.focus({ preventScroll: true });
  return document.activeElement === element;
}

/** Focuses the first control that takes it. */
export function focusFirst(box: Element): boolean {
  return [...box.querySelectorAll<HTMLElement>(FIRST_CONTROL)].some(tryFocus);
}

/** The dialogs open over the menu, topmost first. The help window is not one. */
export function openDialogs(): Element[] {
  return openModals().filter((dialog) => !inShieldedLayer(dialog)).reverse();
}

/** The main menu, which a screen hides. */
export const mainMenu = () => document.querySelector<HTMLElement>(MAIN_MENU);

/** The element focused as a dialog opened, and whether a hidden `Activity` has covered the dialog since. */
export interface DialogOpener {
  element: Element | null;
  covered: boolean;
}

/**
 * Records the element focused as the dialog content first renders, before Radix moves focus in. Radix reads
 * its own return target again when a hidden `Activity` shows the dialog, so it reads whatever had focus then.
 */
export function DialogOpenerMark({ opener }: { opener: MutableRefObject<DialogOpener> }) {
  const [focused] = useState(() => document.activeElement);
  const shown = useRef(false);
  useLayoutEffect(() => {
    // A rerun with a screen present is the menu showing again; StrictMode's rerun at mount has none.
    const covered = shown.current && (opener.current.covered || document.querySelector(SCREEN) !== null);
    opener.current = { element: focused, covered };
    shown.current = true;
  }, [opener, focused]);
  return null;
}

/**
 * A close-focus handler for a dialog that a screen covered: focus returns to its opener, or with the opener
 * gone to the first control of the dialog still open, else of the menu. The caller's handler runs first.
 */
export function returnToOpener(opener: { readonly current: DialogOpener }, handler?: (event: Event) => void): (event: Event) => void {
  return (event) => {
    handler?.(event);
    // An uncovered dialog's opener is Radix's own target; content a hidden Activity unmounted is still in the document.
    if (event.defaultPrevented || !opener.current.covered || (event.target instanceof Element && event.target.isConnected)) return;
    // Behind a screen, nothing takes focus.
    if (document.querySelector(OPEN_SCREEN)) return;
    const { element } = opener.current;
    const menu = mainMenu();
    if ((element instanceof HTMLElement && element !== document.body && tryFocus(element))
      || openDialogs().some(focusFirst)
      || (menu && focusFirst(menu))) event.preventDefault();
  };
}
