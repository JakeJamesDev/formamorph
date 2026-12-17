import type { CardCorrection } from '@/components/game/MentionCards';
import { delegate, type FamilyShape } from './delegate';

/** Narration tools: memory, diary and read-aloud regenerate, slash commands and preview, rescan, mention pick and correction. */
export interface NarrationToolActions {
  onRegenerateMemory: (turnId: string, signal: AbortSignal) => Promise<string | null | undefined>;
  onRegenerateDiary: (turnId: string, name: string, signal: AbortSignal) => Promise<string | null | undefined>;
  onRegenerateTTS: (text?: string) => Promise<void> | void;
  onRescanNarration: (page: number, narration: string) => string[];
  onDismissCommandPreview: () => void;
  runSlashCommand: (input: string) => boolean;
  pickable: (turnId: string) => ReadonlySet<string>;
  correctMention: (correction: CardCorrection) => void;
}

export const NARRATION_TOOL_SHAPE: FamilyShape<NarrationToolActions> = {
  onRegenerateMemory: true, onRegenerateDiary: true, onRegenerateTTS: true, onRescanNarration: true,
  onDismissCommandPreview: true, runSlashCommand: true, pickable: true, correctMention: true,
};

export const createNarrationToolActions = (latest: () => NarrationToolActions): NarrationToolActions => delegate(NARRATION_TOOL_SHAPE, latest);
