/**
 * DEV-only stand-in for one component-file import review. Dynamically imported by
 * `#dev?view=mainMenu&modal=importComponent`, so the review is reachable without an exported file that
 * names worlds this machine happens to hold.
 *
 * The file names two worlds. The first downloaded world here stands in for one you already have, so the
 * Add To Your Worlds section draws; with no downloaded world the review shows the other section alone,
 * which is what a file naming only worlds you lack looks like.
 */

import type { ComponentFileLinks } from '@/lib/componentFileLinks';
import type { LinkableContent } from '@/lib/linkedContent';
import EntityStorageService from '@/services/EntityStorageService';
import WorldStorageService from '@/services/WorldStorageService';
import type { Entity } from '@/types';

/** The character the sample file carries. */
export function devImportContent(): LinkableContent {
  return {
    id: 'dev-file-content',
    name: 'Wren the Guide',
    type: 'guide',
    playerDescription: 'A ferrywoman who knows every channel in the fen.',
    aiDescription: 'Wren runs the ferry at dawn and dusk, and trades in directions.',
    tags: ['guide', 'marsh'],
  } as Entity;
}

/** What the sample file says about where it came from and which worlds it suits. */
export async function devImportLinks(): Promise<ComponentFileLinks> {
  const worlds = await WorldStorageService.getWorldMetadata().catch(() => []);
  const installed = worlds.find((world) => world.sourceId);
  return {
    associations: [
      ...(installed ? [{ id: installed.sourceId!, name: installed.name }] : []),
      { id: 'dev-listing-thaw', name: 'The Long Thaw' },
    ],
  };
}

const HELD = { id: 'dev-held-wren', listing: 'dev-listing-wren', world: 'dev-replace-world' } as const;

/**
 * Put an edited copy of the sample character in the library, so the sample file meets the replace question.
 * `inWorld` also links a world to the copy, which opens the update review instead.
 */
export async function devHoldEditedCopy(inWorld: boolean): Promise<ComponentFileLinks> {
  const { name } = devImportContent();
  const now = new Date().toISOString();
  await EntityStorageService.storeEntity({
    id: HELD.id, name, createdAt: now, editedAt: now, dirty: true, sourceId: HELD.listing,
    data: { ...devImportContent(), id: HELD.id, aiDescription: 'Wren keeps the old ferry log.' } as Entity,
  });
  await WorldStorageService.deleteWorld(HELD.world).catch(() => {});
  if (inWorld) {
    await WorldStorageService.storeWorld({
      id: HELD.world, name: 'Sedge Landing',
      data: {
        worldOverview: { name: 'Sedge Landing' }, stats: [], locations: [], traits: [], statUpdates: [], dictionaries: [],
        entities: [{ ...devImportContent(), id: 'dev-copy', link: { libraryId: HELD.id, sourceRevision: 'old' } }],
      },
    });
  }
  return { source: { sourceId: HELD.listing, sourceName: name } };
}
