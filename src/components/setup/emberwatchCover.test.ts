import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { coverData } from '@/lib/mediaImages';
import { bundledWorldText } from '@/test/bundledWorldFiles';
import type { World } from '@/types';

it("ships the cover of the bundled Emberwatch, so the step shows the world's own image", () => {
  const { worldOverview } = JSON.parse(bundledWorldText('emberwatch')) as World;
  const shipped = readFileSync('src/components/setup/emberwatchCover.webp').toString('base64');
  // A plain comparison: a failed match would print both images.
  expect(coverData(worldOverview)?.split(',')[1] === shipped).toBe(true);
});
