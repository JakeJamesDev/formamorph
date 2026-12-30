import type { Context, ReactNode } from 'react';
import {
  AuthoredWorldContext, DERIVED_WORLD_CONTEXTS, OUTSIDE_WORLD, type AuthoredWorldStore, type DerivedWorld,
} from '@/contexts/authoredWorldStore';

const DERIVED_KEYS = Object.keys(DERIVED_WORLD_CONTEXTS) as (keyof DerivedWorld)[];

/** Binds the per-value world hooks to one world; null hides the world above from each of them. */
export const AuthoredWorldProvider = ({ world, children }: {
  world: { store: AuthoredWorldStore; derived: DerivedWorld } | null;
  children: ReactNode;
}) => (
  <AuthoredWorldContext.Provider value={world?.store ?? null}>
    {DERIVED_KEYS.reduceRight<ReactNode>((child, key) => {
      // Each key's context takes that key's value, a pairing the reduce loses.
      const Value = DERIVED_WORLD_CONTEXTS[key] as unknown as Context<unknown>;
      return <Value.Provider value={world ? world.derived[key] : OUTSIDE_WORLD}>{child}</Value.Provider>;
    }, children)}
  </AuthoredWorldContext.Provider>
);
