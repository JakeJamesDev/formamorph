import { readChipTexts } from '@/lib/chipFields';
import type { Entity } from '@/types';

/** An entity's own fields that hold a chip, without its own traits and stats. Chip scans and
 *  priming read this. */
export const entityTexts = (e: Entity): string[] => readChipTexts('entity', e, { own: false });
