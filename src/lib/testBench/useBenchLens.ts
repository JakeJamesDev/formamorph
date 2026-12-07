import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildLens, EMPTY_LENS, lensLocationOptions, lensNoneLabel, lensPersonaOptions,
  lensWithPersona, seedLens, type BenchLens, type LensOption, type LensState, type LensWorld,
} from './lens';
import { readLensState, writeLensState } from './lensStore';
import type { WorldOptionValueOf } from '@/types';

export interface BenchLensHandle {
  lens: BenchLens;
  personaOptions: LensOption[];
  /** What the None row reads as. Null when the world does not offer it. */
  noneLabel: string;
  locationOptions: LensOption[];
  setPersona: (personaId: string | null) => void;
  setLocation: (locationId: string | null) => void;
  /** Picks one World Option's value for every instrument (Q25). */
  setOptionValue: (optionId: string, value: WorldOptionValueOf) => void;
}

/**
 * The Bench's lens: seeded when the Bench opens, then the author's own until they change it. Seeding reads
 * the session's stored selection first and the editor's current location only where that has nothing to say,
 * so re-opening the Bench opens where the author left it rather than wherever the editor happens to be.
 *
 * The editor's selection is read at the moment of opening and not after — moving the list selection with the
 * Bench open would otherwise re-aim the lens under an author who is mid-test.
 */
export function useBenchLens(
  worldId: string | null | undefined,
  world: LensWorld,
  { open, selectedLocationId, requestedLocationId, requestKey }: {
    open: boolean;
    selectedLocationId: string | null;
    /** A location an outside request aims the lens at. It wins the next seed and is never stored. */
    requestedLocationId?: string;
    requestKey?: string;
  },
): BenchLensHandle {
  const [state, setState] = useState<LensState>(EMPTY_LENS);
  // Read at seed time rather than depended on, so neither an edit nor a selection re-seeds a lens in use.
  const latest = useRef({ world, selectedLocationId });
  latest.current = { world, selectedLocationId };
  const routed = useRef<string | null>(null);
  // A place the world does not author (found during play) leaves the lens where the seed puts it.
  const authored = (id: string) => (latest.current.world.locations ?? []).some((l) => l.id === id);
  const openRef = useRef(open);
  openRef.current = open;

  // Opening the Bench is the only thing that seeds. Re-running it would be harmless — a seed reads the
  // stored selection, which is the author's own the moment they pick one — but nothing else should ask.
  useEffect(() => {
    if (!open || !worldId) return;
    const seeded = seedLens(latest.current.world, readLensState(worldId), latest.current.selectedLocationId);
    const aimed = routed.current;
    routed.current = null;
    setState(aimed && authored(aimed) ? { ...seeded, locationId: aimed, locationChosen: true } : seeded);
  }, [open, worldId]);

  // A request aims the next seed, or the open lens at once.
  useEffect(() => {
    if (!requestedLocationId || !authored(requestedLocationId)) return;
    if (!openRef.current) { routed.current = requestedLocationId; return; }
    setState((s) => ({ ...s, locationId: requestedLocationId, locationChosen: true }));
  }, [requestedLocationId, requestKey]);

  // Written where the selection changes rather than on a state effect, so the seed itself — which is either
  // what storage already holds or a world the author hasn't chosen anything in yet — never writes a record.
  const apply = useCallback((next: LensState) => {
    if (worldId) writeLensState(worldId, next);
    setState(next);
  }, [worldId]);

  const lens = useMemo(() => buildLens(world, state), [world, state]);

  return {
    lens,
    personaOptions: useMemo(() => lensPersonaOptions(world), [world]),
    noneLabel: useMemo(() => lensNoneLabel(world), [world]),
    locationOptions: useMemo(() => lensLocationOptions(world), [world]),
    setPersona: useCallback((personaId: string | null) => apply(lensWithPersona(world, state, personaId)), [apply, state, world]),
    setLocation: useCallback((locationId: string | null) => apply({ ...state, locationId, locationChosen: true }), [apply, state]),
    setOptionValue: useCallback(
      (optionId: string, value: WorldOptionValueOf) => apply({ ...state, optionValues: { ...state.optionValues, [optionId]: value } }),
      [apply, state],
    ),
  };
}
