import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { EntityListRow } from './EntityListRow';

/**
 * The entity list row renders from its label alone. In Game shows it inside the World Editor, where no
 * game is running and no game state exists to read.
 */

afterEach(cleanup);

describe('EntityListRow outside a running game', () => {
  it('shows the name and opens on click', () => {
    const onClick = vi.fn();
    render(<EntityListRow label="Sedge" onClick={onClick} />);
    fireEvent.click(screen.getByText('Sedge'));
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Remove Sedge' })).toBeNull();
  });

  it('opens from the keyboard through a named button that says which row is selected', () => {
    const onClick = vi.fn();
    render(<EntityListRow label="Sedge" selected onClick={onClick} onRemove={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Sedge', current: true });
    button.focus();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('draws no button for a row that opens nothing', () => {
    render(<EntityListRow label="Sedge" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers removal without opening the row', () => {
    const onClick = vi.fn();
    const onRemove = vi.fn();
    render(<EntityListRow label="Stranger" onClick={onClick} onRemove={onRemove} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Stranger' }));
    expect(onRemove).toHaveBeenCalledOnce();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('hides and shows from the eye without opening the row', () => {
    const onClick = vi.fn();
    const onToggleHidden = vi.fn();
    const row = (hidden: boolean, hideLocked = false) =>
      <EntityListRow label="Hesk" hidden={hidden} hideLocked={hideLocked} onClick={onClick} onToggleHidden={onToggleHidden} onRemove={vi.fn()} />;
    const { rerender } = render(row(false));
    const eye = screen.getByRole('button', { name: 'Hide Hesk', pressed: false });
    fireEvent.click(eye);
    rerender(row(true));
    expect(screen.getByRole('button', { name: 'Show Hesk', pressed: true })).toBe(eye);
    fireEvent.click(eye);
    expect(onToggleHidden).toHaveBeenCalledTimes(2);
    rerender(row(true, true));
    expect(eye).toBeDisabled();
    // The browser gives a click on a disabled button to what holds it.
    fireEvent.click(eye.parentElement!);
    expect(onToggleHidden).toHaveBeenCalledTimes(2);
    expect(onClick).not.toHaveBeenCalled();
    // Remove keeps the end of the row.
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Hesk', 'Show Hesk', 'Remove Hesk']);
  });

  it('marks a follower, and no one else', () => {
    render(<><EntityListRow label="Bram" following /><EntityListRow label="Hesk" /></>);
    expect(screen.getAllByRole('img', { name: 'Following you' })).toHaveLength(1);
    expect(screen.getByText('Bram').closest('div')!.contains(screen.getByRole('img', { name: 'Following you' }))).toBe(true);
  });

  it('puts the You pill after the persona\'s name, and on no other row', () => {
    render(<><EntityListRow label="Kate" you /><EntityListRow label="Hesk" /></>);
    expect(screen.getAllByText('You')).toHaveLength(1);
    expect(screen.getByText('Kate').closest('div')).toHaveTextContent(/^KateYou$/);
  });

  it('fills the selected row and inverts its chrome, and no other row', () => {
    render(<><EntityListRow label="Kate" you following selected /><EntityListRow label="Hesk" you following /></>);
    const kate = screen.getByText('Kate').closest('div')!;
    const hesk = screen.getByText('Hesk').closest('div')!;
    expect(within(kate).getByText('Kate').closest('[aria-current]')).not.toBeNull();
    expect(kate).toHaveClass('bg-primary', 'text-primary-foreground');
    expect(within(kate).getByRole('img', { name: 'Following you' })).toHaveClass('text-primary-foreground');
    expect(within(kate).getByText('You')).toHaveClass('bg-primary-foreground', 'text-primary');
    expect(within(hesk).getByText('Hesk').closest('[aria-current]')).toBeNull();
    expect(hesk).not.toHaveClass('bg-primary');
    expect(within(hesk).getByRole('img', { name: 'Following you' })).toHaveClass('text-muted-foreground');
    expect(within(hesk).getByText('You')).toHaveClass('bg-primary', 'text-primary-foreground');
  });
});
