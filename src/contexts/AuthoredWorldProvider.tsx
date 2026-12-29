import type { ReactNode } from 'react';
import {
  AuthoredWorldContext, DERIVED_WORLD_CONTEXTS, type AuthoredWorldStore, type DerivedWorld,
} from '@/contexts/authoredWorldStore';

const { allPlaceholders: AllPlaceholders, placeholderOwners: Owners, playStats: PlayStats, playEntities: PlayEntities } = DERIVED_WORLD_CONTEXTS;

/** Binds the per-value world hooks to one world; null hides the world above from each of them. */
export const AuthoredWorldProvider = ({ world, children }: {
  world: { store: AuthoredWorldStore; derived: DerivedWorld } | null;
  children: ReactNode;
}) => (
  <AuthoredWorldContext.Provider value={world?.store ?? null}>
    <AllPlaceholders.Provider value={world?.derived.allPlaceholders ?? null}>
      <Owners.Provider value={world?.derived.placeholderOwners ?? null}>
        <PlayStats.Provider value={world?.derived.playStats ?? null}>
          <PlayEntities.Provider value={world?.derived.playEntities ?? null}>{children}</PlayEntities.Provider>
        </PlayStats.Provider>
      </Owners.Provider>
    </AllPlaceholders.Provider>
  </AuthoredWorldContext.Provider>
);
