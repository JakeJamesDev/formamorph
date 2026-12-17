import { useGameView } from '@/contexts/useGameViewSlice';
import { usePlayPage } from '@/contexts/usePlayView';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useCardTurnCounts, useStoryCards } from '../road/useDemoAIOffer';
import { useDemoAIEntryLine } from './demoAISeen';

/** Whether the Demo AI entry line is due. Held by the Middle panel, so a layout switch keeps what it earned. */
export const useEntryLineDue = (): boolean => useDemoAIEntryLine(useGameView('aiGateDue'));

/** The story cards' state. Held by the Middle panel, so a remount of the slot never resets a card's latch. */
export function useStoryCardState() {
  const counts = useCardTurnCounts();
  const { totalPages, isViewingPast } = usePlayPage();
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const isRevealingNarration = useGameView('isRevealingNarration');
  const turnSettled = totalPages > 0 && !isWaitingForAI && !isRevealingNarration && !isViewingPast;
  return useStoryCards({ turns: counts, settled: turnSettled });
}

export type StoryCardState = ReturnType<typeof useStoryCardState>;
