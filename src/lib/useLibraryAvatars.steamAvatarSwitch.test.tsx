import { describe, expect, it, vi } from 'vitest';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { Entity, WorldOverview } from '@/types';
import { defaultCharacterData } from './legacyVrm';
import { seedAvatarOnLoad } from './useLibraryAvatars';

// Vitest serves the build's define as a global, so the real modules read this value as a `none` build would.
vi.hoisted(() => { (globalThis as Record<string, unknown>).__AVATAR_SET__ = 'none'; });

/** The seed after one save load, on a world with `entities`; returns what it seeded. */
const seededOn = (entities: Partial<Entity>[]) => {
  const setCharacterData = vi.fn();
  const real = createPlaythroughStore(emptyPlaythrough());
  const store = { ...real, setters: { ...real.setters, characterData: setCharacterData } };
  seedAvatarOnLoad(store, null, { entities: entities as Entity[], worldOverview: {} as WorldOverview });
  return setCharacterData;
};

describe('seeding customization on a save load, on a build with no bundled Avatar', () => {
  it("seeds a save on User's Default, whose Avatar may be in the library", () => {
    expect(seededOn([{ id: 'custom', customPersona: true, vrmPick: { kind: 'default' } }])).toHaveBeenCalledWith(defaultCharacterData);
  });

  it('seeds nothing for a world with no Avatar pick', () => {
    expect(seededOn([{ id: 'custom', customPersona: true }])).not.toHaveBeenCalled();
  });
});
