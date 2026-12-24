import { readChipTexts } from '@/lib/chipFields';
import type { WorldOverview } from '@/types';

/** The overview's fields that hold a chip. Chip scans, placement letters and priming all read this. */
export const overviewTexts = (overview: WorldOverview | null | undefined): string[] =>
  (overview ? readChipTexts('overview', overview) : []);
