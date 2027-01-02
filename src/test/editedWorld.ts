// The World Editor's linking hook over a world it can write to. Import `fake-indexeddb/auto` before this file, and run
// under jsdom.

import { useState } from 'react';
import { renderHook } from '@testing-library/react';
import { useLibraryLinking } from '@/lib/useLibraryLinking';
import { blueprintWorld } from '@/test/worldArrivalKinds';
import type { Dictionary, Entity, MediaList, Placeholder, WorldVrmStore } from '@/types';

export interface Held {
  entities?: Entity[];
  dictionaries?: Dictionary[];
  mediaList?: MediaList;
  /** The load the world came from. Without one, nothing is repaired. */
  worldLoad?: object;
  isLoadPending?: () => boolean;
}

const noop = () => {};

export function useEditedWorld(initial: Held) {
  const [world] = useState(blueprintWorld);
  const [entities, setEntities] = useState(initial.entities ?? []);
  const [dictionaries, setDictionaries] = useState(initial.dictionaries ?? []);
  const [placeholders, setPlaceholders] = useState<Placeholder[]>(world.placeholders!);
  const [vrmStore, setVrmStore] = useState<WorldVrmStore>();
  const [mediaList, setMediaList] = useState<MediaList | undefined>(initial.mediaList ?? {});
  const [worldLoad, setWorldLoad] = useState(initial.worldLoad);
  const linking = useLibraryLinking({
    items: [], worldOptions: [], worldId: 'w', worldName: 'Sedge', worldLoad, isLoadPending: initial.isLoadPending, entities, dictionaries,
    placeholders, worldPlaceholders: placeholders, placeholderGroups: world.placeholderGroups!, locations: [],
    traits: world.traits!, traitGroups: world.traitGroups!, stats: world.stats!, statGroups: world.statGroups!,
    updateEntity: noop, updateDictionary: noop, setEntities, setDictionaries, addEntityToWorld: noop, addBookToWorld: noop,
    addPlaceholder: (added) => setPlaceholders((held) => [...held, added]), addLocation: noop,
    vrmStore, setVrmStore, mediaList, setMediaList, setOwnedLibraryIds: noop, reopenPicker: noop,
    exportEntity: noop, exportDictionary: noop, supporterCopy: null,
  });
  return { linking, entities, dictionaries, placeholders, vrmStore, mediaList, setEntities, setVrmStore, setWorldLoad };
}

export const openEditor = (initial: Held) => renderHook(() => useEditedWorld(initial));
