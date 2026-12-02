import type { SandboxTurn } from '@/lib/statCodeExecutor';
import type { AITurnResult } from '@/types';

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
