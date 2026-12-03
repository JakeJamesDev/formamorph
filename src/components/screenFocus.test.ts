// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { recoverScreenFocus, returnScreenFocus } from './screenFocus';

/** The focus rules in states the App's own dialogs settle before a test can read them. */

afterEach(() => { document.body.replaceChildren(); });

function page(html: string) {
  document.body.innerHTML = html;
  return (id: string) => document.getElementById(id)!;
}

const MENU = '<div data-main-menu><button id="first">First</button><button id="opener">Opener</button></div>';
const CLOSING = '<section data-screen-box data-state="closed"><button id="inScreen">Back</button></section>';
const DIALOG = '<div role="dialog" data-state="open"><button id="dialogFirst">A</button><button id="inDialog">B</button></div>';

describe('as the close zoom starts', () => {
  it('moves focus to the menu when the opener cannot take it', () => {
    const $ = page(MENU + CLOSING);
    $('inScreen').focus();
    ($('opener') as HTMLButtonElement).disabled = true;
    returnScreenFocus($('opener'));
    expect(document.activeElement).toBe($('first'));
  });

  it('leaves the menu alone while a dialog is open over it', () => {
    const $ = page(MENU + CLOSING + DIALOG);
    $('inScreen').focus();
    returnScreenFocus(null);
    expect(document.activeElement).toBe($('inScreen'));
  });

  it('leaves focus in an open dialog that does not hold the opener', () => {
    const $ = page(MENU + CLOSING + DIALOG);
    $('inDialog').focus();
    returnScreenFocus($('opener'));
    expect(document.activeElement).toBe($('inDialog'));
  });

  it('leaves focus to a screen that opens', () => {
    const $ = page(`${MENU + CLOSING}<section data-screen-box data-state="open"><button id="next">Next</button></section>`);
    $('next').focus();
    returnScreenFocus($('opener'));
    expect(document.activeElement).toBe($('next'));
  });

  it('counts a popover as no dialog', () => {
    const $ = page(`${MENU + CLOSING}<div data-radix-popper-content-wrapper>${DIALOG}</div>`);
    returnScreenFocus(null);
    expect(document.activeElement).toBe($('first'));
  });
});

describe('as the screen unmounts', () => {
  it('moves lost focus to the open dialog before the menu', () => {
    const $ = page(MENU + DIALOG);
    recoverScreenFocus(null);
    expect(document.activeElement).toBe($('dialogFirst'));
  });

  it('skips a control of the dialog that refuses focus', () => {
    const $ = page(`${MENU}<div role="dialog" data-state="open"><input id="hidden" type="hidden"><button id="shown">A</button></div>`);
    recoverScreenFocus(null);
    expect(document.activeElement).toBe($('shown'));
  });

  it('leaves focus that another control holds', () => {
    const $ = page(MENU);
    $('first').focus();
    recoverScreenFocus($('opener'));
    expect(document.activeElement).toBe($('first'));
  });

  it('does nothing without the menu, as when a game shows', () => {
    const $ = page(`<button id="game">Game</button>${DIALOG}`);
    recoverScreenFocus($('game'));
    expect(document.activeElement).toBe(document.body);
  });
});
