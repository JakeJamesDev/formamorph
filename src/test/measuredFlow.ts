import { vi } from 'vitest';
import { CANVAS_NODE_HEIGHT, CANVAS_NODE_WIDTH } from '@/lib/locationCanvas';

const VIEW = { width: 400, height: 200 };

class MeasuringObserver {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const entry = { target, contentRect: { ...VIEW, x: 0, y: 0, top: 0, left: 0, right: VIEW.width, bottom: VIEW.height } };
    queueMicrotask(() => this.callback([entry as ResizeObserverEntry], this as never));
  }
  unobserve() {}
  disconnect() {}
}

/** Gives jsdom the sizes React Flow measures, so a map draws its boxes. Undo with `vi.restoreAllMocks` and `vi.unstubAllGlobals`. */
export function stubMeasuredFlow(): void {
  vi.stubGlobal('ResizeObserver', MeasuringObserver);
  vi.stubGlobal('DOMMatrixReadOnly', class {
    m22 = 1;
    constructor(public transform?: string) {}
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(VIEW.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW.height);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('react-flow__node') ? parseFloat(this.style.width) || CANVAS_NODE_WIDTH : VIEW.width;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('react-flow__node') ? parseFloat(this.style.height) || CANVAS_NODE_HEIGHT : VIEW.height;
  });
}
