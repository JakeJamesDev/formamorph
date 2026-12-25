import type { PersonaPick } from '@/lib/persona';
import EntityStorageService from '@/services/EntityStorageService';
import type { Entity, PersonaRef } from '@/types';
import { libraryPersonaIn } from './crossWorldLoad';
import type { PlayContext } from './playContext';

/** The library entity `id` as stored; null when the library no longer holds it. */
export const storedLibraryEntity = (id: string): Promise<Entity | null> => EntityStorageService.getEntityData(id).catch((error: unknown) => {
  console.warn('A library persona could not be read:', error);
  return null;
});

/** `ref` as a pick from what play holds. Undefined when its entity is not loaded, or the world no longer has it. */
export function heldPersonaPick(play: PlayContext, ref: PersonaRef | undefined): PersonaPick | undefined {
  if (ref?.source === 'world' && !play.read().playWorld.playEntities.some((entity) => entity.id === ref.entityId)) return undefined;
  if (ref?.source !== 'library') return { ref: ref ?? { source: 'none' } };
  // Matched by id: the play context holds the entity of the last render, which can be another persona's.
  const { libraryPersona } = play.read().libraryPersona;
  return libraryPersona?.id === ref.entityId ? { ref, libraryEntity: libraryPersona } : undefined;
}

/** `ref` as a pick, read from the library when play does not hold it. Null when its world or the library no longer has it. */
export async function readPersonaPick(play: PlayContext, ref: PersonaRef | undefined): Promise<PersonaPick | null> {
  const held = heldPersonaPick(play, ref);
  if (held || ref?.source !== 'library') return held ?? null;
  const stored = await storedLibraryEntity(ref.entityId);
  return stored && { ref, libraryEntity: libraryPersonaIn(stored, play.read().playWorld) };
}
