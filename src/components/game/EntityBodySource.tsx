import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { playsAs } from '@/lib/owners';
import type { Entity } from '@/types';
import { BodySourceLine } from './modifiers/SourceLines';
import { useModifierBreakdowns } from './useModifierBreakdowns';

/** What set an entity's Body, above its Equipped list. Draws nothing when no source sets it. */
export function EntityBodySource({ entity }: { entity: Entity }) {
  const personaRef = usePlaythroughSlice('personaRef');
  const view = useModifierBreakdowns().bodySourceOf(playsAs(entity, personaRef) ? '' : entity.id);
  return view && <BodySourceLine view={view} />;
}
