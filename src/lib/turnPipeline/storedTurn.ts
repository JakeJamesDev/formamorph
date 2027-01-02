import type { SandboxTurn } from '@/lib/statCodeExecutor';
import { parseTurnContent } from '@/lib/turnDigest';
import type { AITurnResult, ChatMessage } from '@/types';

/** A turn as its first text is stored, ahead of its landing. A turn stopped there keeps its empty script record,
 *  and its empty ids take the names a later edit adds. */
export const startedTurn = (narration: string, turnId: string | undefined): AITurnResult =>
  ({ narration, choices: [], stat_changes: [], characterIds: {}, ...(turnId !== undefined ? { turnId } : {}), scriptMemory: { edits: [] } });

/** The page and choices a run reads from a stored turn. */
export const turnReply = (stored: AITurnResult | null): Pick<SandboxTurn, 'narration' | 'choices'> => ({
  narration: stored?.narration ?? '', choices: stored?.choices ?? [],
});

/** The AI's own choices of a stored turn, which a scripted list stands over. */
export const aiChoicesOf = (stored: AITurnResult): string[] => stored.aiChoices ?? stored.choices ?? [];

/** The patch that stores the choices an After the AI batch left: the shown list, with the AI's kept beside it
 *  when a script changed it. */
export const choicesPatch = (aiChoices: readonly string[], scripted: readonly string[] | undefined): Pick<AITurnResult, 'choices' | 'aiChoices'> =>
  (scripted ? { choices: [...scripted], aiChoices: [...aiChoices] } : { choices: [...aiChoices], aiChoices: undefined });

/** `history` with `patch` laid over its latest assistant turn; unchanged when the tail is no assistant turn. */
export const withLatestTurnPatched = (history: readonly ChatMessage[], patch: Partial<AITurnResult>): ChatMessage[] => {
  const updated = [...history];
  const i = updated.length - 1;
  const cur = i >= 0 && updated[i].role === 'assistant' ? parseTurnContent(updated[i].content) : null;
  if (cur) updated[i] = { role: 'assistant', content: JSON.stringify({ ...cur, ...patch }) };
  return updated;
};

/** `history` with its latest message replaced by `turn` when that message is an assistant turn. */
export const withLatestTurnStored = (history: readonly ChatMessage[], turn: AITurnResult): ChatMessage[] => {
  const updated = [...history];
  const i = updated.length - 1;
  if (i >= 0 && updated[i].role === 'assistant') updated[i] = { role: 'assistant', content: JSON.stringify(turn) };
  return updated;
};
