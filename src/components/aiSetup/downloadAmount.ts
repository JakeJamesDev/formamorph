import type { TFunction } from 'i18next';
import { downloadPercent } from '@/lib/aiSetup/aiSetupStore';
import type { LocalDownloadProgress } from '@/lib/imageGen/desktop';
import { formatModelSize } from '@/lib/localModels';

/** How much of a model is on disk, such as `1.2 GB / 2.8 GB (42%)`. */
export const downloadAmount = (t: TFunction<'game'>, progress: LocalDownloadProgress): string => t(($) => $.game.setup.ai.amount, {
  received: formatModelSize(progress.received), total: formatModelSize(progress.total), percent: downloadPercent(progress),
});
