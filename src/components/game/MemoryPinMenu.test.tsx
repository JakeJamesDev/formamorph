import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryPinMenu } from './MemoryPinMenu';

type Pin = 'keep' | 'drop' | undefined;

function open(pin: Pin, name: string) {
  const onPin = vi.fn();
  render(<MemoryPinMenu pin={pin} onPin={onPin} />);
  fireEvent.click(screen.getByRole('button', { name }));
  return { onPin };
}

const checked = () => screen.getAllByRole('menuitemradio').filter((item) => item.getAttribute('aria-checked') === 'true').map((item) => item.textContent);

describe('MemoryPinMenu', () => {
  it('names the stored state on the button and ticks it in the menu', async () => {
    open('drop', 'Forgotten');
    await screen.findByRole('menu');
    expect(checked()).toEqual(['Forget']);
  });

  it('ticks Default when nothing is chosen', async () => {
    open(undefined, 'Pin or Forget');
    await screen.findByRole('menu');
    expect(checked()).toEqual(['Default']);
  });

  it('switches straight from one choice to another', async () => {
    const { onPin } = open('keep', 'Pinned');
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Forget' }));
    expect(onPin).toHaveBeenCalledExactlyOnceWith('drop');
  });

  it('clears the pin with Default', async () => {
    const { onPin } = open('keep', 'Pinned');
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Default' }));
    expect(onPin).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('changes nothing when the ticked choice is picked again', async () => {
    const { onPin } = open('drop', 'Forgotten');
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Forget' }));
    expect(onPin).not.toHaveBeenCalled();
  });
});
