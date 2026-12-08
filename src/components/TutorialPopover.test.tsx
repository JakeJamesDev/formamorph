import { describe, expect, it } from 'vitest';
import { useEffect, useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TutorialNote } from './TutorialPopover';
import { ListSearchToolbar } from './ListToolbar';
import { useListSearch } from './listToolbarHooks';
import { findTourAnchor } from '@/lib/authoringTour/useTourAnchor';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';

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

/** A collapsible panel's toggle with a note on it, the way Community Creations' mobile Filters toggle shows it. */
function FiltersToggle() {
  const [toggle, setToggle] = useState<HTMLElement | null>(null);
  return (
    <Collapsible>
      <CollapsibleTrigger asChild><button type="button" ref={setToggle}>Filters</button></CollapsibleTrigger>
      <CollapsibleContent>Filter fields</CollapsibleContent>
      <TutorialNote open title="Filters" footer={<button type="button">Next</button>} anchor={toggle} />
    </Collapsible>
  );
}

describe('TutorialNote on a panel toggle', () => {
  it('stays while the panel it points at is open, since an open panel is what the note invites', async () => {
    render(<FiltersToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(await screen.findByText('Filter fields')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeTruthy();
  });
});
