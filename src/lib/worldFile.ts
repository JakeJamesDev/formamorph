import type { World } from '@/types';
import { serializeJsonBlob } from './jsonFileWorkerUtils';
import { stampContent } from './contentFormat';

/** Serializes a world into the importable file format without modifying its authored content. */
export function serializeWorldFile(world: World): Promise<Blob> {
  const { id: _id, ...worldFields } = world;
  return serializeJsonBlob(stampContent('world', worldFields), 2);
}
