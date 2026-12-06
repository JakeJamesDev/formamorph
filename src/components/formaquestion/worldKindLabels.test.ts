import { describe, expect, it } from 'vitest';
import { WORLD_KIND_NAMES } from '@/lib/formaquestion/worldIndex';
import type { WorldItemKind } from '@/lib/formaquestion/helpWorldSource';
import { worldKindLabel } from './worldKindLabels';

// The prompt reads WORLD_KIND_NAMES; the player reads the catalog. In English the two must match.
describe('world kind labels', () => {
  it.each(Object.entries(WORLD_KIND_NAMES) as [WorldItemKind, string][])('%s reads its prompt name in English', (kind, name) => {
    expect(worldKindLabel(kind)).toBe(name);
  });
});
