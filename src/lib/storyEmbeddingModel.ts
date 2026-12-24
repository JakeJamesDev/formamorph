import { loadEmbeddingModel, openCachedEmbeddingModel } from './embeddingWorkerClient';
import { semanticDownloadMayStart } from './firstTimeFlow';
import { isSemanticModelTold } from './firstTimeFlowStore';

/**
 * Gets the embedding model for a story that opens. A model on the device opens at once. A missing one downloads
 * only for a player who was told of it. Neither happens when `wanted` ends while the cache answers.
 */
export async function openModelForStory(wanted: () => boolean): Promise<void> {
  if (await openCachedEmbeddingModel('game', { get aborted() { return !wanted(); } })) return;
  if (semanticDownloadMayStart({ told: isSemanticModelTold(), needed: wanted(), onDevice: false })) await loadEmbeddingModel('game');
}
