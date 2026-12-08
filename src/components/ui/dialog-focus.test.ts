// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { returnToOpener } from './dialog-focus';

// Where a closing dialog that a screen covered sends focus, in states the App settles before a test can read them.

afterEach(() => { document.body.replaceChildren(); });

function page(html: string) {
  document.body.innerHTML = html;
  return (id: string) => document.getElementById(id)!;
}

const MENU = '<div data-main-menu><button id="first">First</button><button id="opener">Opener</button></div>';
const DIALOG = '<div role="dialog" data-state="open"><button id="dialogFirst">A</button></div>';
const CLOSED = '<div id="closed" role="dialog"><button id="inClosed">Close</button></div>';

/** Radix's unmount focus event, on a content that is still in the document or already removed. */
function closeEvent(content: Element) {
  const event = new CustomEvent('focusScope.autoFocusOnUnmount', { cancelable: true });
  Object.defineProperty(event, 'target', { value: content });
  return event;
}

/** Closes the dialog content: it leaves the document, then the handler runs. */
function close($: (id: string) => HTMLElement, element: Element | null, handler?: (event: Event) => void, covered = true) {
  const content = $('closed');
  content.remove();
  const event = closeEvent(content);
  returnToOpener({ current: { element, covered } }, handler)(event);
  return event;
}

describe('a closing dialog that a screen covered', () => {
  it('returns focus to its opener', () => {
    const $ = page(MENU + CLOSED);
    $('inClosed').focus();
    const event = close($, $('opener'));
    expect(document.activeElement).toBe($('opener'));
    expect(event.defaultPrevented).toBe(true);
  });

  it('with its opener gone, moves focus to the first control of the dialog still open', () => {
    const $ = page(MENU + DIALOG + CLOSED);
    const opener = $('opener');
    opener.remove();
    expect(close($, opener).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe($('dialogFirst'));
  });

  it('with its opener gone and no dialog open, moves focus to the first control of the menu', () => {
    const $ = page(MENU + CLOSED);
    const opener = $('opener');
    opener.remove();
    close($, opener);
    expect(document.activeElement).toBe($('first'));
  });

  it('with its opener gone and no menu, leaves the step to Radix', () => {
    const $ = page('<button id="opener">Opener</button>' + CLOSED);
    const opener = $('opener');
    opener.remove();
    expect(close($, opener).defaultPrevented).toBe(false);
  });

  it('leaves focus to a caller that takes it', () => {
    const $ = page(MENU + CLOSED);
    const event = close($, $('opener'), (e) => { e.preventDefault(); $('first').focus(); });
    expect(document.activeElement).toBe($('first'));
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves Radix its step when a hidden Activity unmounts the content', () => {
    const $ = page(MENU + CLOSED);
    $('inClosed').focus();
    const event = closeEvent($('closed'));
    returnToOpener({ current: { element: $('opener'), covered: true } })(event);
    expect(document.activeElement).toBe($('inClosed'));
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves focus alone behind an open screen', () => {
    const $ = page(MENU + '<section data-screen-box data-state="open"><button id="inScreen">Back</button></section>' + CLOSED);
    $('inScreen').focus();
    const opener = $('opener');
    opener.remove();
    expect(close($, opener).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe($('inScreen'));
  });
});

describe('a closing dialog that no screen covered', () => {
  it('leaves the step to Radix, whose target is the same opener', () => {
    const $ = page(MENU + CLOSED);
    $('inClosed').focus();
    const opener = $('opener');
    opener.remove();
    expect(close($, opener, undefined, false).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });
});
