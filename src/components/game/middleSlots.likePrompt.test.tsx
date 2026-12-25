import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoryCardSlot } from './middleSlots';
import type { StoryCardState } from './useMiddleCards';

vi.mock('@/contexts/GameDataContext', () => ({ useGameData: () => ({ worldOverview: { name: 'Sedge Landing' } }) }));

afterEach(cleanup);

const closedCard = { showing: false, claimed: false, dismiss: () => {} };

/** The slot's state with the like prompt offered, and the Demo AI card on screen or not. */
const slot = (demoShowing: boolean, close: () => void): StoryCardState => ({
  demo: { ...closedCard, showing: demoShowing },
  engine: closedCard,
  mentions: { ...closedCard, accepted: false, accept: () => {}, asking: false, answer: () => null },
  like: { listingId: 'listing-1', close },
});

describe('the like prompt in the card slot', () => {
  it('closes through the slot', () => {
    const close = vi.fn();
    render(<StoryCardSlot cards={slot(false, close)} onOpenRoadScene={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Not Now' }));
    expect(close).toHaveBeenCalled();
  });

  it('gives way to a card that is on screen', () => {
    render(<StoryCardSlot cards={slot(true, () => {})} onOpenRoadScene={() => {}} />);
    expect(screen.getByTestId('story-card')).toBeInTheDocument();
    expect(screen.queryByTestId('like-prompt')).not.toBeInTheDocument();
  });
});
