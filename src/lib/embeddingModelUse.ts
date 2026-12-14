import { embeddingModelNeeds, needsEmbeddingModel, addsEmbeddingModelNeed, rowsNeedingModel, type EmbeddingModelSettings } from './embeddingModelNeeds';
import type { EmbeddingModelRow } from './embeddingModelState';
import { disposeEmbeddingModel, leaveEmbeddingModelRow, loadEmbeddingModel } from './embeddingWorkerClient';

/** What a control that changes a model setting does to the model. */
export interface EmbeddingModelControls {
  /** The player used this row, so it shows the load that starts or is in flight. */
  start: (row: EmbeddingModelRow) => void;
  /** The row's setting went off. */
  leave: (row: EmbeddingModelRow) => void;
  /** No setting needs the model any more. */
  dispose: () => void;
}

/** The controls of the real model. A failed download leaves the setting on. */
export const embeddingModelControls: EmbeddingModelControls = {
  start: (row) => { loadEmbeddingModel('game', row).catch(() => {}); }, // the state holds the error
  leave: (row) => { leaveEmbeddingModelRow(row); },
  dispose: () => { void disposeEmbeddingModel('game'); },
};

/** Lets go of the model when its last use ends. A parent going off also ends the use of the rows it feeds. */
export function endModelUse(controls: EmbeddingModelControls, before: EmbeddingModelSettings, after: EmbeddingModelSettings): void {
  const needs = embeddingModelNeeds(after);
  const needing = rowsNeedingModel(needs);
  for (const row of Object.keys(needing) as EmbeddingModelRow[]) if (!needing[row]) controls.leave(row);
  if (needsEmbeddingModel(embeddingModelNeeds(before)) && !needsEmbeddingModel(needs)) controls.dispose();
}

/** Loads the model when a change in this row gives it a use, and lets go of it when the last use ends. */
export function changeModelUse(controls: EmbeddingModelControls, row: EmbeddingModelRow, before: EmbeddingModelSettings, change: Partial<EmbeddingModelSettings>): void {
  const after = { ...before, ...change };
  if (addsEmbeddingModelNeed(embeddingModelNeeds(before), embeddingModelNeeds(after))) controls.start(row);
  else endModelUse(controls, before, after);
}
