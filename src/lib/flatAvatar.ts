/** The Avatar record from before the library wrapper, for readers that open the store without the library. */
import type { StoredModelRecord } from '@/services/ModelStorageService';

/** File fields at the top level, where today's record keeps them under `data`. */
export interface FlatAvatar {
  id: string;
  name?: string;
  type?: string;
  blob: Blob;
  size?: number;
  addedAt?: string;
}

const isFlat = (record: object): record is FlatAvatar => !('data' in record) && 'blob' in record;

/** `record` in today's shape. */
export function wrappedAvatar(record: StoredModelRecord | FlatAvatar): StoredModelRecord {
  if (!isFlat(record)) return record;
  return {
    id: record.id,
    name: record.name || record.id,
    createdAt: record.addedAt,
    data: { type: record.type ?? 'model/vrm', blob: record.blob, size: record.size ?? record.blob.size },
  };
}
