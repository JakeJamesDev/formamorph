import { useRef, useSyncExternalStore, type ReactNode } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import { useGameView } from '@/contexts/useGameViewSlice';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { isNotice, scriptPrompts } from '@/lib/scriptPrompts';
import { toolCallStatus } from '@/lib/tools/toolCallStatus';
import { BackgroundPassStatus } from './BackgroundPassStatus';
import { RequestStatusRow } from './RequestStatusRow';
import { TOOL_GLYPH, WAITING_FOR_ANSWER_STATUS, requestLabel, requestStatus } from './statusGlyphs/glyphMap';

const isQuestionOpen = () => scriptPrompts.pending().some(({ request }) => !isNotice(request));

/** The status strip's content: the running request, a Tool round or a background pass; null when none runs. */
export function useProgressBar(): ReactNode {
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const aiRequestType = useGameView('aiRequestType');
  const toolLookups = useGameView('toolLookups');
  const passesRunning = useGameView('passesRunning');
  const { showSilentRequests } = useSettings();
  const questionOpen = useSyncExternalStore(scriptPrompts.subscribe, isQuestionOpen);
  // One start per busy stretch, so the timer spans every request of the turn and resets with the next.
  const busyStartedAtRef = useRef<number | null>(null);
  if (!isWaitingForAI) busyStartedAtRef.current = null;
  else busyStartedAtRef.current ??= Date.now();
  const turnStartedAt = busyStartedAtRef.current ?? undefined;

  if (isWaitingForAI && questionOpen) {
    return <RequestStatusRow label={WAITING_FOR_ANSWER_STATUS.label} glyph={WAITING_FOR_ANSWER_STATUS.glyph} startedAt={turnStartedAt} />;
  }
  // The active turn's request takes the status row; a silent memory digest (which runs between turns)
  // shows here too when no turn is in flight, but only when "Show Silent Requests" is enabled. Tool
  // rounds are silent requests, so their line follows the same setting.
  const toolStatus = toolCallStatus(toolLookups);
  if (toolStatus && showSilentRequests) return <RequestStatusRow label={toolStatus} glyph={TOOL_GLYPH} startedAt={turnStartedAt} />;
  if (isWaitingForAI) {
    const status = requestStatus(aiRequestType);
    return <RequestStatusRow label={requestLabel(status)} glyph={status.glyph} startedAt={turnStartedAt} />;
  }
  // Null when no pass runs, so the footer floats no empty strip and the narration takes no strip fade.
  return showSilentRequests && passesRunning.size > 0 ? <BackgroundPassStatus running={passesRunning} /> : null;
}
