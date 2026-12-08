import { describe, expect, it } from 'vitest';
import { useEffect, useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TutorialNote } from './TutorialPopover';
import { ListSearchToolbar } from './ListToolbar';
import { useListSearch } from './listToolbarHooks';
import { findTourAnchor } from '@/lib/authoringTour/useTourAnchor';

const mouse = { pointerType: 'mouse', button: 0 };

/** A + menu list with a tour note on its + button, the way the Authoring Tour's add steps show it. */
function AddStep() {
  const search = useListSearch();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  useEffect(() => setAnchor(findTourAnchor('list-add')), []);
  return (
    <>
      <ListSearchToolbar
        search={search}
        placeholder="Filter"
        add={{ label: 'Add', menu: <button type="button">Add Entity</button> }}
      />
      <TutorialNote open title="Add an Entity" footer={<button type="button">Next</button>} anchor={anchor} />
    </>
  );
}

const plus = () => findTourAnchor('list-add')!;
const note = () => screen.queryByRole('dialog', { name: 'Add an Entity' });

describe('TutorialNote on a + menu', () => {
  it('stands down while the menu it points at is open, so the menu can be picked', async () => {
    render(<AddStep />);
    expect(await screen.findByRole('dialog', { name: 'Add an Entity' })).toBeTruthy();

    fireEvent.pointerDown(plus(), mouse);
    expect(await screen.findByRole('button', { name: 'Add Entity' })).toBeTruthy();
    expect(note()).toBeNull();
  });

  it('comes back once the menu closes', async () => {
    render(<AddStep />);
    fireEvent.pointerDown(plus(), mouse);
    await screen.findByRole('button', { name: 'Add Entity' });

    fireEvent.pointerDown(plus(), mouse);
    expect(await screen.findByRole('dialog', { name: 'Add an Entity' })).toBeTruthy();
  });
});
