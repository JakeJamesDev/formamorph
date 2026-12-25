import { useGameData } from '@/contexts/GameDataContext';
import { useGameView } from '@/contexts/useGameViewSlice';
import { usePlayPage } from '@/contexts/usePlayView';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useCardTurnCounts, useStoryCards } from '../road/useDemoAIOffer';
import { useDemoAIEntryLine } from './demoAISeen';
import { useLikePrompt } from './useLikePrompt';

/** Whether the Demo AI entry line is due. Held by the Middle panel, so a layout switch keeps what it earned. */
export const useEntryLineDue = (): boolean => useDemoAIEntryLine(useGameView('aiGateDue'));

/** The story cards' and like prompt's state. Held by the Middle panel, so a remount of the slot never resets a card's latch. */
export function useStoryCardState() {
  const counts = useCardTurnCounts();
  const { totalPages, isViewingPast } = usePlayPage();
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const isRevealingNarration = useGameView('isRevealingNarration');
  const turnRunning = isWaitingForAI || isRevealingNarration;
  const turnSettled = totalPages > 0 && !turnRunning && !isViewingPast;
  const { worldId } = useGameData();
  const history = usePlaythroughSlice('fullMessageHistory');
  const like = useLikePrompt(worldId ? String(worldId) : null, turnRunning, history);
  return useStoryCards({ turns: counts, settled: turnSettled, running: turnRunning, like });
}

export type StoryCardState = ReturnType<typeof useStoryCardState>;
