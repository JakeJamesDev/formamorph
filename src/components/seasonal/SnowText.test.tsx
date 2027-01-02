import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeasonCapsProvider } from './SeasonCap';
import { SnowText } from './SnowText';

const dark = () => document.querySelector('[data-season-on-snow]');

/** Places every element's box at `left` on the window's bottom edge, where jsdom reports zeros. */
function placeAt(left: number) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(() => ({ left, top: window.innerHeight - 30, width: 80, height: 16 }) as DOMRect);
}
const menu = (depth: number | null) => (
  <SeasonCapsProvider depth={depth} motion={false}><button><SnowText>v1</SnowText></button></SeasonCapsProvider>
);

afterEach(() => { vi.restoreAllMocks(); });

describe('SnowText', () => {
  it('darkens the text over a drift, and keeps one name for the button', () => {
    placeAt(20);
    render(menu(1));
    expect(dark()).toHaveTextContent('v1');
    expect(screen.getByRole('button', { name: 'v1' })).toBeInTheDocument();
  });

  it('follows the text when a button beside it moves it off the snow', () => {
    placeAt(20);
    const { rerender } = render(menu(1));
    placeAt(window.innerWidth / 2);
    rerender(menu(1));
    expect(dark()).toBeNull();
  });

  it('leaves the text alone outside the season', () => {
    placeAt(20);
    render(menu(null));
    expect(dark()).toBeNull();
  });
});
