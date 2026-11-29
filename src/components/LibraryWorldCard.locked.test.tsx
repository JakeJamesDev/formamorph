import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import type { WorldRecord } from '@/components/WorldDetails';

const requestClientUpdate = vi.fn();
vi.mock('@/components/modals/UpdateRequiredDialog', () => ({ requestClientUpdate: (r: unknown) => requestClientUpdate(r) }));

import { LibraryWorldCard } from './LibraryWorldCard';
import { READABLE_FORMATS } from '@/lib/contentFormat';

/** A stored world whose content this app cannot read, as the library lists it. */
const locked = (): WorldRecord => ({
  id: 'world-1', name: 'Glass Archive', description: '', thumbnail: '', tags: [], lockedFormat: READABLE_FORMATS.world + 1,
});

const view = (world: WorldRecord, layout: 'grid' | 'detailed', compact = false) => {
  const onSelect = vi.fn();
  render(
    <DndContext>
      <SortableContext items={[world.id]}>
        <LibraryWorldCard world={world} contests={[]} layout={layout} compact={compact} onSelect={onSelect} />
      </SortableContext>
    </DndContext>,
  );
  return onSelect;
};

afterEach(() => { cleanup(); requestClientUpdate.mockClear(); });

describe('a locked library tile', () => {
  it.each(['grid', 'detailed'] as const)('names the world and what it needs, and Update raises the update offer (%s)', (layout) => {
    const onSelect = view(locked(), layout);

    expect(screen.getByText('Glass Archive')).toBeTruthy();
    expect(screen.getByText('Needs a newer Formamorph')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(requestClientUpdate).toHaveBeenCalledWith({ feature: 'This world', minVersion: '' });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('opens nothing when the tile itself is clicked', () => {
    const onSelect = view(locked(), 'grid');

    fireEvent.click(document.querySelector('[class*="rounded-lg"]')!);

    expect(onSelect).not.toHaveBeenCalled();
  });

  it('keeps Update on the smallest tile', () => {
    view(locked(), 'grid', true);

    expect(screen.getByRole('button', { name: 'Update' })).toBeTruthy();
  });

  it('opens a world once it is no longer locked', () => {
    const onSelect = view({ ...locked(), lockedFormat: undefined }, 'grid');

    fireEvent.click(document.querySelector('[class*="rounded-lg"]')!);

    expect(onSelect).toHaveBeenCalledWith('world-1');
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull();
  });
});
