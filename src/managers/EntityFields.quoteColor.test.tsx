import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EntityIdentityFields } from './EntityFields';
import { EditorModeContext } from '@/lib/editorMode';
import { QUOTE_SWATCHES, QUOTE_SWATCH_HUE_ORDER, swatchColor } from '@/lib/coref/speakerPalette';
import type { Entity } from '@/types';

// The chip editors need a browser caret; a plain box stands in.
vi.mock('@/components/prompt/PlaceholderField', () => {
  const Box = ({ value, ariaLabel }: { value: string; ariaLabel?: string }) => <input aria-label={ariaLabel} value={value} readOnly />;
  return { default: Box, PlaceholderNameField: Box };
});

function mount(value: Partial<Entity>, advanced = true) {
  const onChange = vi.fn();
  render(
    <EditorModeContext.Provider value={{ mode: advanced ? 'advanced' : 'simple', advanced, setMode: () => {} }}>
      <EntityIdentityFields value={{ id: 'e1', name: 'Sylvie', ...value } as Entity} onChange={onChange} home="world" />
    </EditorModeContext.Provider>,
  );
  return onChange;
}

const trigger = () => screen.getByRole('button', { name: /^Quote Color/ });
const openGrid = async () => userEvent.click(trigger());
const dot = (name: string) => screen.getByRole('gridcell', { name });
const sample = () => screen.getByText(/^“This is how/);
/** The dot at a row and column of the grid. */
const at = (row: number, column: number) => {
  const key = QUOTE_SWATCH_HUE_ORDER[row * 8 + column];
  return dot(key[0].toUpperCase() + key.slice(1));
};

describe('the Quote Color field', () => {
  it('shows Auto for an entity with no pinned swatch', () => {
    mount({});
    expect(trigger()).toHaveTextContent('Auto');
  });

  it('shows the pinned swatch by name', () => {
    mount({ quoteColor: 'teal' });
    expect(trigger()).toHaveTextContent('Teal');
    expect(trigger()).toHaveAccessibleName('Quote Color Teal');
  });

  it('names every dot, one for each swatch', async () => {
    mount({});
    await openGrid();
    const names = screen.getAllByRole('gridcell').map((cell) => cell.getAttribute('aria-label')?.toLowerCase());
    expect(names).toEqual(QUOTE_SWATCH_HUE_ORDER);
    expect(names).toHaveLength(QUOTE_SWATCHES.length);
  });

  it('stores the picked swatch key and closes, each dot filled with its own color', async () => {
    const onChange = mount({});
    await openGrid();
    expect((dot('Plum').firstElementChild as HTMLElement).style.background).toContain(swatchColor('plum'));
    await userEvent.click(dot('Plum'));
    expect(onChange).toHaveBeenCalledWith('quoteColor', 'plum');
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  });

  it('clears the field when Auto is picked', async () => {
    const onChange = mount({ quoteColor: 'teal' });
    await openGrid();
    await userEvent.click(screen.getByRole('button', { name: 'Auto' }));
    expect(onChange).toHaveBeenCalledWith('quoteColor', undefined);
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  });

  it('moves by row and column with the arrow keys, and stops at the edges', async () => {
    mount({ quoteColor: QUOTE_SWATCH_HUE_ORDER[0] });
    await openGrid();
    expect(at(0, 0)).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(at(0, 1)).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(at(1, 1)).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(at(1, 0)).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(at(0, 0)).toHaveFocus();
  });

  it('keeps one tab stop in the grid, on the last focused dot', async () => {
    mount({});
    await openGrid();
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    const stops = screen.getAllByRole('gridcell').filter((cell) => cell.tabIndex === 0);
    expect(stops).toEqual([at(0, 1)]);
  });

  it('shows the sample in the hovered color, then in the focused color', async () => {
    mount({ quoteColor: 'teal' });
    await openGrid();
    expect(sample().style.color).toBe(swatchColor('teal'));
    await userEvent.hover(dot('Plum'));
    expect(sample()).toHaveTextContent('Plum');
    expect(sample().style.color).toBe(swatchColor('plum'));
    await userEvent.keyboard('{ArrowRight}');
    const next = QUOTE_SWATCH_HUE_ORDER[QUOTE_SWATCH_HUE_ORDER.indexOf('teal') + 1];
    expect(sample().style.color).toBe(swatchColor(next));
  });

  it('is an Advanced field', () => {
    mount({}, false);
    expect(screen.queryByRole('button', { name: /^Quote Color/ })).not.toBeInTheDocument();
  });
});
