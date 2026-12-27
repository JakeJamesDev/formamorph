// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openStage } from './flatStage';

const refuse = () => { throw new Error('cannot draw'); };
let layer: HTMLElement;
beforeEach(() => { layer = document.createElement('div'); });

describe('which stage a scene opens', () => {
  it('uses the graphics card when it can', () => {
    const { canvas, stage } = openStage<string>(layer, false, () => 'card', () => 'flat');
    expect(stage).toBe('card');
    expect([...layer.children]).toEqual([canvas]);
  });

  it('draws flat on a canvas of its own when the card refuses', () => {
    const tried: HTMLCanvasElement[] = [];
    const { canvas, stage } = openStage<string>(layer, false, (on) => { tried.push(on); return refuse(); }, () => 'flat');
    expect(stage).toBe('flat');
    // A canvas that opened WebGL can never draw in 2D.
    expect(tried[0]).not.toBe(canvas);
    expect([...layer.children]).toEqual([canvas]);
  });

  it('never opens the card when asked for flat', () => {
    const onCard = vi.fn(() => 'card');
    expect(openStage<string>(layer, true, onCard, () => 'flat').stage).toBe('flat');
    expect(onCard).not.toHaveBeenCalled();
  });

  it('leaves no canvas behind when neither can draw', () => {
    expect(() => openStage(layer, false, refuse, refuse)).toThrow('cannot draw');
    expect(layer.children).toHaveLength(0);
  });
});
