import { describe, expect, it } from 'vitest';
import type { WorldItemKind } from '@/lib/formaquestion/helpWorldSource';
import { WORLD_KINDS } from '@/lib/formaquestion/worldKinds';
import { worldKindLabel } from './worldKindLabels';

// The prompt reads the registry's names; the player reads the catalog. In English the two must match.
describe('world kind labels', () => {
  it.each(Object.keys(WORLD_KINDS) as WorldItemKind[])('%s reads its prompt name in English', (kind) => {
    expect(worldKindLabel(kind)).toBe(WORLD_KINDS[kind].name);
  });
});
