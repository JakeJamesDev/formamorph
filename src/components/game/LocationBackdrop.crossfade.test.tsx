// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { LocationBackdrop } from './LocationBackdrop';
import { useBackdropSwap } from './useBackdropSwap';
import { cssValue } from '@/test/cssValue';
import { DEFAULT_LAYER_TRANSITION, type LayeredPicture } from '@/lib/layeredImages';

const game = vi.hoisted(() => ({ saveLoads: 0 }));
vi.mock('@/contexts/useGameViewSlice', () => ({ useGameView: () => game.saveLoads }));

/** One pending decode per image, so a test decides when each picture "arrives". */
const decodes = new Map<string, () => void>();
class FakeImage {
  src = '';
  decode() { return new Promise<void>((resolve) => { decodes.set(this.src, resolve); }); }
}
const arrive = async (src: string) => { await act(async () => { decodes.get(src)?.(); }); };
const settleAsync = () => act(async () => {});

const layers = () => screen.queryAllByTestId('location-backdrop-image');
const urls = () => layers().map((l) => l.style.backgroundImage);
const fading = () => layers().filter((l) => l.style.animation.includes('backdrop-fade-in'));
const endFade = (layer: HTMLElement) => fireEvent.animationEnd(layer);

const stackOf = (entryId: string, data: string): LayeredPicture => ({
  kind: 'layered', entryId, canvas: `${entryId}.png`,
  layers: [{ id: 'room', opacity: 1, blend: 'normal', transition: DEFAULT_LAYER_TRANSITION, data }],
});

beforeEach(() => { decodes.clear(); game.saveLoads = 0; vi.stubGlobal('Image', FakeImage); });
afterEach(() => { vi.unstubAllGlobals(); });

const view = (image: string | LayeredPicture | null, extra: Partial<React.ComponentProps<typeof LocationBackdrop>> = {}) => (
  <LocationBackdrop image={image} overlay={0} overlayHidden={false} {...extra} />
);

describe('LocationBackdrop crossfade', () => {
  it('fades a changed image in over the old one, which stays below until the fade ends', async () => {
    const { rerender } = render(view('a.png'));
    rerender(view('b.png'));
    await arrive('b.png');
    expect(urls()).toEqual(['url("a.png")', 'url("b.png")']);
    expect(fading()).toHaveLength(1);
    expect(fading()[0].style.backgroundImage).toBe('url("b.png")');
    // The old image is never faded itself, or the theme color would show through the middle.
    expect(layers()[0].style.animation).toBe('');
    endFade(fading()[0]);
    expect(urls()).toEqual(['url("b.png")']);
    expect(fading()).toHaveLength(0);
  });

  it('keeps the old image until the new one has decoded', async () => {
    const { rerender } = render(view('a.png'));
    rerender(view('b.png'));
    await settleAsync();
    expect(urls()).toEqual(['url("a.png")']);
    await arrive('b.png');
    expect(urls()).toEqual(['url("a.png")', 'url("b.png")']);
  });

  it('ends on the newest image when pictures change faster than they decode', async () => {
    const { rerender } = render(view('a.png'));
    rerender(view('b.png'));
    rerender(view('c.png'));
    await arrive('b.png');
    await arrive('c.png');
    expect(urls()).toEqual(['url("a.png")', 'url("c.png")']);
  });

  it('drops a picture still decoding when the view returns to the one on screen', async () => {
    const { rerender } = render(view('a.png'));
    rerender(view('b.png'));
    rerender(view('a.png'));
    await arrive('b.png');
    expect(urls()).toEqual(['url("a.png")']);
  });

  it('fades a change during a fade in over what is on screen', async () => {
    const { rerender } = render(view('a.png'));
    rerender(view('b.png'));
    await arrive('b.png');
    rerender(view('c.png'));
    await arrive('c.png');
    expect(urls()).toEqual(['url("a.png")', 'url("b.png")', 'url("c.png")']);
    // The first fade ending must not restart the newer one.
    endFade(layers()[1]);
    expect(urls()).toEqual(['url("b.png")', 'url("c.png")']);
    expect(fading().map((l) => l.style.backgroundImage)).toEqual(['url("c.png")']);
    endFade(layers()[1]);
    expect(urls()).toEqual(['url("c.png")']);
  });

  it('changes at once when told to', async () => {
    const { rerender } = render(view('a.png'));
    rerender(view('b.png', { instant: true }));
    await settleAsync();
    expect(urls()).toEqual(['url("b.png")']);
    expect(fading()).toHaveLength(0);
  });

  it('runs no crossfade between two pictures of one Layered Image', async () => {
    const { rerender } = render(view(stackOf('rig', 'day.png')));
    rerender(view(stackOf('rig', 'night.png')));
    await settleAsync();
    expect(layers()).toHaveLength(1);
    expect(fading()).toHaveLength(0);
    // The Layer's own transition takes over: its new look mounts beside the old one.
    expect([...layers()[0].querySelectorAll('img')].map((i) => i.getAttribute('src'))).toContain('night.png');
  });

  it('fades between two different Layered Images', async () => {
    const { rerender } = render(view(stackOf('rig', 'day.png')));
    rerender(view(stackOf('other', 'x.png')));
    await arrive('other.png');
    expect(layers()).toHaveLength(2);
  });

  it('runs no fade for the same image shown again', async () => {
    const { rerender } = render(view('a.png'));
    rerender(view('a.png', { overlay: 0.3 }));
    await settleAsync();
    expect(layers()).toHaveLength(1);
    expect(fading()).toHaveLength(0);
  });

  it('fades to the theme color when the picture goes away, then paints nothing', async () => {
    const { rerender, container } = render(view('a.png', { overlay: 0.4 }));
    rerender(view(null, { overlay: 0.4 }));
    await settleAsync();
    expect(layers()).toHaveLength(2);
    expect(layers()[1].className).toContain('bg-background');
    expect(layers()[1].style.backgroundImage).toBe('');
    expect(fading()).toHaveLength(1);
    expect(screen.queryByTestId('location-backdrop-overlay')).not.toBe(null);
    endFade(fading()[0]);
    expect(container).toBeEmptyDOMElement();
  });

  it('fades a picture in from the theme color', async () => {
    const { rerender } = render(view(null));
    rerender(view('a.png'));
    await arrive('a.png');
    expect(urls()).toEqual(['url("a.png")']);
    expect(fading()).toHaveLength(1);
    endFade(fading()[0]);
    expect(fading()).toHaveLength(0);
  });

  it('keeps one promoted layer at rest and animates only opacity during a fade', async () => {
    const { rerender } = render(view('a.png', { overlay: 0.4 }));
    rerender(view('b.png', { overlay: 0.4 }));
    await arrive('b.png');
    const incoming = fading()[0];
    expect(incoming.style.transform).toBe('translateZ(0px)');
    expect(incoming.style.animation).toBe(cssValue('animation', 'backdrop-fade-in 600ms ease-out both'));
    // The theme-colored layer over the image stays one still layer.
    expect(screen.getAllByTestId('location-backdrop-overlay')).toHaveLength(1);
    expect(screen.getByTestId('location-backdrop-overlay').style.animation).toBe('');
    endFade(incoming);
    expect(layers()).toHaveLength(1);
  });

  it('reports a cut at once, a fade when it starts, and a mask-only change as a cut', async () => {
    const onChange = vi.fn();
    const { rerender } = render(view('a.png', { onChange, mask: 'm1' }));
    expect(onChange).not.toHaveBeenCalled();
    rerender(view('b.png', { onChange, mask: 'm2' }));
    expect(onChange).not.toHaveBeenCalled();
    await arrive('b.png');
    expect(onChange).toHaveBeenLastCalledWith('fade');
    rerender(view('b.png', { onChange, mask: 'm3' }));
    expect(onChange).toHaveBeenLastCalledWith('cut');
    rerender(view('c.png', { onChange, mask: 'm3', instant: true }));
    expect(onChange).toHaveBeenLastCalledWith('cut');
  });
});

/** The backdrop as the game view wires it: the opening place, a loaded save and a move all go through the one hook. */
function Wired({ image, placed }: { image: string | null; placed: boolean }) {
  const swap = useBackdropSwap(placed, { mask: undefined, art: image ?? undefined });
  return <LocationBackdrop image={image} overlay={0} overlayHidden={false} instant={swap.instant} onChange={swap.onChange} />;
}
const wired = (image: string | null, placed = true) => <Wired image={image} placed={placed} />;

/** The masked weather's side of the same wiring: which mask is drawn, and whether the layer is hidden. */
function WiredMask({ image, mask, active = true }: { image: string; mask: string; active?: boolean }) {
  const swap = useBackdropSwap(true, { mask, art: image }, active);
  return (
    <>
      {active && <LocationBackdrop image={image} mask={mask} overlay={0} overlayHidden={false} instant={false} onChange={swap.onChange} />}
      <output data-testid="weather" data-mask={swap.mask.mask} data-hidden={String(swap.hidden)} />
    </>
  );
}
const weather = () => screen.getByTestId('weather');
const maskView = (image: string, mask: string, active = true) => <WiredMask image={image} mask={mask} active={active} />;

describe('the weather mask across a fade', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });

  it('keeps the old mask until halfway, hidden, then shows the new one', async () => {
    const { rerender } = render(maskView('a.png', 'm1'));
    rerender(maskView('b.png', 'm2'));
    expect(weather().dataset.mask).toBe('m1');
    expect(weather().dataset.hidden).toBe('false');
    await arrive('b.png');
    expect(weather().dataset.hidden).toBe('true');
    expect(weather().dataset.mask).toBe('m1');
    act(() => { vi.advanceTimersByTime(300); });
    expect(weather().dataset.mask).toBe('m2');
    expect(weather().dataset.hidden).toBe('false');
  });

  it('never puts a move still decoding over the image that is fading in', async () => {
    const { rerender } = render(maskView('a.png', 'm1'));
    rerender(maskView('b.png', 'm2'));
    await arrive('b.png');
    rerender(maskView('c.png', 'm3'));
    act(() => { vi.advanceTimersByTime(300); });
    expect(weather().dataset.mask).toBe('m2');
  });

  it('follows its target when the backdrop is not mounted', () => {
    const { rerender } = render(maskView('a.png', 'm1'));
    rerender(maskView('a.png', 'm2', false));
    expect(weather().dataset.mask).toBe('m2');
    rerender(maskView('a.png', 'm2', true));
    expect(weather().dataset.mask).toBe('m2');
  });
});

describe('first paint and loaded saves', () => {
  it('shows the opening place at once, even when it replaces the default background', async () => {
    const { rerender } = render(wired('default.jpg', false));
    rerender(wired('opening.png', true));
    await settleAsync();
    expect(urls()).toEqual(['url("opening.png")']);
    // First paint ended with the place: the next move fades.
    rerender(wired('next.png', true));
    await arrive('next.png');
    expect(urls()).toEqual(['url("opening.png")', 'url("next.png")']);
  });

  it('ends first paint at an opening place with no art, so travel from it fades', async () => {
    const { rerender } = render(wired('default.jpg', false));
    rerender(wired(null, true));
    await settleAsync();
    expect(layers()).toHaveLength(0);
    rerender(wired('art.png', true));
    await arrive('art.png');
    expect(fading()).toHaveLength(1);
  });

  it('shows the picture a loaded save brings at once', async () => {
    const { rerender } = render(wired('a.png'));
    await settleAsync();
    game.saveLoads = 1;
    rerender(wired('loaded.png'));
    await settleAsync();
    expect(urls()).toEqual(['url("loaded.png")']);
    expect(fading()).toHaveLength(0);
  });

  it('does not let a load that changed nothing swallow the next travel\'s fade', async () => {
    const { rerender } = render(wired('a.png'));
    await settleAsync();
    game.saveLoads = 1;
    rerender(wired('a.png'));
    await settleAsync();
    rerender(wired('b.png'));
    await arrive('b.png');
    expect(urls()).toEqual(['url("a.png")', 'url("b.png")']);
    expect(fading()).toHaveLength(1);
  });

  it('does not let a load that left no picture swallow the next travel\'s fade', async () => {
    const { rerender } = render(wired(null));
    await settleAsync();
    game.saveLoads = 1;
    rerender(wired(null));
    await settleAsync();
    rerender(wired('b.png'));
    await arrive('b.png');
    expect(fading()).toHaveLength(1);
  });
});
