import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { Command, CommandItem, CommandList } from './command';

const mouse = { pointerType: 'mouse', button: 0 };

function List({ pressOpen = true, onPick = () => {}, onToggle, onInsert }: {
  pressOpen?: boolean; onPick?: (row: string) => void; onToggle?: () => void; onInsert?: () => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild pressOpen={pressOpen}>
        <button type="button" onClick={onToggle}>Open</button>
      </PopoverTrigger>
      <PopoverContent>
        <button type="button" onClick={() => onPick('Plain')}>Plain</button>
        <div role="option" aria-selected={false} aria-disabled="true" onClick={() => onPick('Off')}>Off</div>
        <button type="button" onMouseDown={(event) => { event.preventDefault(); onInsert?.(); }}>Insert</button>
        <input aria-label="Search" />
        <Command><CommandList><CommandItem onSelect={() => onPick('Listed')}>Listed</CommandItem></CommandList></Command>
      </PopoverContent>
    </Popover>
  );
}

const trigger = () => screen.getByRole('button', { name: 'Open' });
const isOpen = () => trigger().getAttribute('data-state') === 'open';

describe('PopoverTrigger pressOpen', () => {
  it('opens on a mouse press, before the release', () => {
    render(<List />);
    fireEvent.pointerDown(trigger(), mouse);
    expect(isOpen()).toBe(true);
  });

  it('stays open after the click its own release fires', () => {
    const onToggle = vi.fn();
    render(<List onToggle={onToggle} />);
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.pointerUp(trigger(), mouse);
    fireEvent.click(trigger(), { detail: 1 });
    expect(isOpen()).toBe(true);
    // The child's own handler ran for the press, never again for the swallowed release.
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('closes on a second press', () => {
    render(<List />);
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.click(trigger(), { detail: 1 });
    fireEvent.pointerDown(trigger(), mouse);
    expect(isOpen()).toBe(false);
  });

  it('picks the plain row the press is released over', () => {
    const onPick = vi.fn();
    render(<List onPick={onPick} />);
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.pointerUp(screen.getByRole('button', { name: 'Plain' }), mouse);
    expect(onPick).toHaveBeenCalledWith('Plain');
  });

  it('picks the list item the press is released over', () => {
    const onPick = vi.fn();
    render(<List onPick={onPick} />);
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.pointerUp(screen.getByRole('option', { name: 'Listed' }), mouse);
    expect(onPick).toHaveBeenCalledWith('Listed');
  });

  it('picks a row that acts on mousedown, once', () => {
    const onInsert = vi.fn();
    render(<List onInsert={onInsert} />);
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.pointerUp(screen.getByRole('button', { name: 'Insert' }), mouse);
    expect(onInsert).toHaveBeenCalledOnce();
  });

  it('picks nothing on a release over the trigger, a field or a disabled row', () => {
    const onPick = vi.fn();
    render(<List onPick={onPick} />);
    // Each release gets its own press, so each one has a pick armed.
    for (const target of [() => trigger(), () => screen.getByLabelText('Search'), () => screen.getByRole('option', { name: 'Off' })]) {
      if (isOpen()) fireEvent.pointerDown(trigger(), mouse);
      fireEvent.pointerDown(trigger(), mouse);
      fireEvent.pointerUp(target(), mouse);
    }
    expect(onPick).not.toHaveBeenCalled();
  });

  it('takes a touch tap after a press that was dragged off', () => {
    render(<List />);
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.pointerUp(document.body, mouse);
    fireEvent.pointerDown(trigger(), { pointerType: 'touch', button: 0 });
    fireEvent.click(trigger(), { detail: 1 });
    expect(isOpen()).toBe(false);
  });

  it('stays open on a plain press and release when the trigger sits inside another popup', () => {
    render(
      <Popover open>
        <PopoverContent><List /></PopoverContent>
      </Popover>,
    );
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.pointerUp(trigger(), mouse);
    expect(isOpen()).toBe(true);
  });

  it('leaves touch and keys on click', () => {
    render(<List />);
    fireEvent.pointerDown(trigger(), { pointerType: 'touch', button: 0 });
    expect(isOpen()).toBe(false);
    fireEvent.click(trigger(), { detail: 1 });
    expect(isOpen()).toBe(true);
  });

  it('takes a key click after a press that was dragged off, with no click of its own', () => {
    render(<List />);
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.pointerUp(document.body, mouse);
    fireEvent.click(trigger(), { detail: 0 });
    expect(isOpen()).toBe(false);
  });

  it('opens on click without the opt-in', () => {
    render(<List pressOpen={false} />);
    fireEvent.pointerDown(trigger(), mouse);
    expect(isOpen()).toBe(false);
  });
});
