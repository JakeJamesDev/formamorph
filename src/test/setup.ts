import net from 'node:net';
import { afterEach } from 'vitest';

// Node-environment suites never render, so they skip loading these two.
const testingLibrary = typeof window === 'undefined' ? undefined : await import('@testing-library/react');
if (testingLibrary) await import('@testing-library/jest-dom/vitest'); // augments Vitest's expect with DOM matchers

// Tests never leave this machine: `.env` names the live server, so an unstubbed call would reach it.
// Sockets are the one door for fetch, http and jsdom's XHR. A refused call looks like being offline.
const connect = net.Socket.prototype.connect as (...args: unknown[]) => net.Socket;
net.Socket.prototype.connect = function guardedConnect(this: net.Socket, ...args: unknown[]) {
  const first = Array.isArray(args[0]) ? (args[0] as unknown[])[0] : args[0];
  const named = typeof first === 'object' && first !== null ? (first as { host?: string }).host : args[1];
  const host = typeof named === 'string' ? named : 'localhost';
  if (host === 'localhost' || host === '::1' || /^127\.\d+\.\d+\.\d+$/.test(host)) {
    return connect.apply(this, args);
  }
  const refusal = Object.assign(new Error(`A test tried to reach ${host}`), { code: 'ETESTNETWORK' });
  process.nextTick(() => this.destroy(refusal));
  return this;
} as typeof net.Socket.prototype.connect;

// The real English catalog; a variable path keeps test selection from tying every test to it.
const i18nSetup = '@/test/i18nSetup';
await import(/* @vite-ignore */ i18nSetup);

// The element stack recording is off; `FORMAMORPH_ELEMENT_STACKS=1` turns it back on.
(await import('./elementStacks')).applyElementStackSwitch();

// `findBy*` and `waitFor` give up after this; a starved run must not read as a miss.
testingLibrary?.configure({ asyncUtilTimeout: 10_000 });

// A hovered tip opens at once; `tooltip.test.tsx` keeps the real delay.
if (testingLibrary) (await import('@/components/ui/tooltipTiming')).setTooltipOpenDelayForTests(0);

// jsdom doesn't implement ResizeObserver; provide a no-op so components that observe element size
// (e.g. MarkdownField's edit/preview height sharing) can render under test.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Nor IntersectionObserver, which Motion's in-view hook (the status glyphs) calls on mount. It never reports.
if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = class {
    readonly root = null;
    readonly rootMargin = '0px';
    readonly scrollMargin = '0px';
    readonly thresholds = [0];
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  };
}

// jsdom doesn't implement matchMedia either; anything reading a media query (useIsMobile, the theme's
// contrast check) needs it just to render. Reports "no match", i.e. the desktop/light branch — a test that
// cares about the other branch stubs its own, which still overrides this.
if (typeof window !== 'undefined' && typeof window.matchMedia === 'undefined') {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

// jsdom's Blob predates `arrayBuffer()` and doesn't implement it; every browser we target (and Electron's
// Chromium) has had it since 2019. FileReader is jsdom's supported path to the same bytes.
if (typeof Blob !== 'undefined' && typeof Blob.prototype.arrayBuffer === 'undefined') {
  Blob.prototype.arrayBuffer = function arrayBuffer(this: Blob): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(this);
    });
  };
}

// Same gap for `text()`: the worker reads an imported file with it.
if (typeof Blob !== 'undefined' && typeof Blob.prototype.text === 'undefined') {
  Blob.prototype.text = function text(this: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(this);
    });
  };
}

// Same gap for `stream()`: a restore decompresses a picked backup with it.
if (typeof Blob !== 'undefined' && typeof Blob.prototype.stream === 'undefined') {
  Blob.prototype.stream = function stream(this: Blob): ReadableStream<Uint8Array<ArrayBuffer>> {
    return new ReadableStream({
      start: async (controller) => {
        controller.enqueue(new Uint8Array(await this.arrayBuffer()));
        controller.close();
      },
    });
  };
}

// jsdom implements no layout, so Range has no `getBoundingClientRect` (browsers do). Lexical measures the
// selection range to scroll it into view after restoring a history entry, and the miss surfaces as an
// unhandled error *after* the test that caused it — a real failure elsewhere would be lost in that noise.
if (typeof Range !== 'undefined' && typeof Range.prototype.getBoundingClientRect === 'undefined') {
  const emptyRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}),
  }) as DOMRect;
  Range.prototype.getBoundingClientRect = emptyRect;
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
}

// Same layout gap: jsdom has nothing to scroll, so Element.scrollIntoView is missing entirely. Anything
// that reveals a row after selecting it (the editor's find bar, the Test Bench's highlights) calls it as a
// side effect of rendering, and the miss throws out of an effect rather than failing anything meaningful.
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView === 'undefined') {
  Element.prototype.scrollIntoView = () => {};
}

// jsdom has no PointerEvent constructor, so a dispatched pointer event falls back to a bare Event and
// drops the coordinates with it — a drag then reads `clientX: undefined` and computes NaN. A mouse event
// carries exactly the fields a pointer one needs on top of it.
if (typeof window !== 'undefined' && typeof window.PointerEvent === 'undefined') {
  class PointerEventStub extends MouseEvent {
    pointerId: number;
    pointerType: string;
    isPrimary: boolean;

    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? '';
      this.isPrimary = init.isPrimary ?? false;
    }
  }

  window.PointerEvent = PointerEventStub as unknown as typeof window.PointerEvent;
}

// jsdom implements no Pointer Capture either, and Radix's Select asks the pointer target whether it holds
// capture before it will open — without these a click on any Select throws instead of opening its list.
if (typeof Element !== 'undefined' && typeof Element.prototype.hasPointerCapture === 'undefined') {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}

// A browser's computed style is live; jsdom's is a snapshot. Radix Presence holds one from mount and reads the
// exit animation from it on close, so a snapshot shows no exit and every sheet would skip its closing state.
if (typeof window !== 'undefined') {
  const snapshot = window.getComputedStyle.bind(window);
  window.getComputedStyle = (element, pseudo) => {
    // Reads in the same task share the first snapshot: a full recompute per property dominates render-heavy tests.
    const first = snapshot(element, pseudo);
    let sameTask = true;
    queueMicrotask(() => { sameTask = false; });
    return new Proxy(first, {
      get: (_stale, key) => {
        const fresh = sameTask ? first : snapshot(element, pseudo);
        const value: unknown = Reflect.get(fresh, key);
        return typeof value === 'function' ? value.bind(fresh) : value;
      },
    });
  };
}

// Node's object-URL store rejects anything but its own Blob, and these tests hand it other values.
// The upload path makes one to show the file being converted without handing an <img> the multi-megabyte
// data URL, so without these the whole flow throws.
if (typeof window !== 'undefined') {
  let n = 0;
  URL.createObjectURL = () => `blob:formamorph/${++n}`;
  URL.revokeObjectURL = () => {};
}

// Unmount anything React Testing Library rendered between tests, and forget the module-level session
// state that would otherwise carry one test's server answers into the next — the shared events list and
// the prose read back behind it both live for the session by design.
afterEach(async () => {
  testingLibrary?.cleanup();
  // Imported here rather than at the top of this file, for two reasons. A static import would pull the
  // real `EventService` into every suite's module graph before its own `vi.mock` calls are registered,
  // and the cache would then read the live community server instead of the test's stub; and it reaches
  // `AuthService`, which needs `localStorage` — absent in the suites that run outside jsdom.
  if (typeof window === 'undefined') return;
  // Paths are variables so test selection's walk of setup files does not make every test depend on these.
  const eventsCache = '@/lib/eventsCache';
  ((await import(/* @vite-ignore */ eventsCache)) as typeof import('@/lib/eventsCache')).resetEventsCache();
  // Listing details persist on disk, so one test's opened listing would show in the next one's window.
  if (typeof indexedDB !== 'undefined') {
    const listingDetails = '@/lib/listingDetailsCache';
    await ((await import(/* @vite-ignore */ listingDetails)) as typeof import('@/lib/listingDetailsCache')).clearListingDetails();
  }
});
