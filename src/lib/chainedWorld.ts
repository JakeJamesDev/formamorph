import type { SandboxMemory, WorldWrites } from './statCodeExecutor';
import type { SandboxState } from './statCodeTurn';
import { chainEntityWrites } from './entityFollowing';
import { isGeneric, isUnique } from './entityKind';
import { sameCharacterName } from './entityMatch';
import { advancedStatClock, clockHours, dayAndHour, daypart } from './gameClock';
import { retimeCopies } from './modifierSettle';
import { startsMet } from './presence';
import { materializeDiscoveredEntity } from './runtimeCharacters';
import { baseWritesOf } from './worldWrites';
import { isScriptPinOf, pinId } from './scriptPins';
import { nameKey } from './nameKey';
import { namedId } from './namedMemories';

/** The id a turn's own digest row carries when the state names no turn. */
// eslint-disable-next-line no-restricted-syntax -- a row id
const FALLBACK_TURN_ID = 'turn';

/** `rows` with each verb of `writes` laid on its row, as the Memory Manager's buttons settle it. */
function withMemoryVerbs(rows: readonly SandboxMemory[], writes: NonNullable<WorldWrites['memoryWrites']>): readonly SandboxMemory[] {
  let out = rows;
  for (const write of writes) {
    out = out.flatMap((row): SandboxMemory[] => {
      if (row.id !== write.id) return [row];
      switch (write.kind) {
        case 'remove': return [];
        case 'forget': return [{ ...row, pinned: false, forgotten: true, kept: false }];
        case 'pin': return [{ ...row, pinned: true, forgotten: false, kept: true }];
        case 'edit': return [write.custom ? { ...row, text: write.text } : { ...row, text: write.text, pinned: true, forgotten: false, kept: true }];
      }
    });
  }
  return out;
}

/**
 * `state` as the next script reads it after `writes`. A `memories.append` line joins the turn's digest row. A
 * `memories.pin` line, named or not, is a Custom row under its commit-time note id, so a later row verb resolves at commit.
 */
export function withWorldWrites(state: SandboxState, writes: WorldWrites | undefined): SandboxState {
  if (!writes) return state;
  let next = state;

  const picks = baseWritesOf(writes);
  if (picks && next.bodies) {
    next = { ...next, bodies: { ...next.bodies, world: { ...next.bodies.world, basePicks: { ...next.bodies.world.basePicks, ...picks } } } };
  }

  const { places } = next;
  const place = writes.location === undefined ? undefined : places?.locations.find((at) => at.id === writes.location);
  if (places && place) next = { ...next, places: { ...places, location: { id: place.id, name: place.name } } };

  if (writes.minutes !== undefined) {
    const { effects } = next;
    const clock = advancedStatClock(next.clock, writes.minutes);
    // A copy that starts or refreshes at the turn's end moves with it, as the landing moves it (R32).
    const ledger = effects?.ledger && effects.before
      ? retimeCopies(effects.ledger, effects.before, clockHours(next.clock), clockHours(clock), effects.authored) : effects?.ledger;
    next = { ...next, clock, ...(effects && { effects: { ...effects, ledger } }) };
  }

  // A later script reads the weather an earlier one set.
  if (writes.weather !== undefined && next.weather) next = { ...next, weather: { ...next.weather, current: writes.weather } };

  if (writes.memory?.length || writes.pins?.length || writes.namedWrites?.length || writes.memoryWrites?.length) {
    let rows = next.memories ?? [];
    const turnId = next.turn?.id ?? FALLBACK_TURN_ID;
    const timestamp = clockHours(next.clock);
    const { day, hour } = dayAndHour(timestamp, next.clock.calendar);
    const row = (id: string, text: string, custom: boolean): SandboxMemory => ({
      id, turn: next.turn?.number ?? 0, timestamp, day, daypart: daypart(hour, next.clock.calendar), text, custom,
      kept: true, inContext: true, pinned: false, forgotten: false,
    });
    if (writes.memory?.length) {
      const lines = writes.memory.join(' ');
      rows = rows.some((held) => held.id === turnId)
        ? rows.map((held) => (held.id === turnId ? { ...held, text: [held.text, lines].filter(Boolean).join(' ') } : held))
        : [...rows, row(turnId, lines, false)];
    }
    const heldPins = rows.filter((held) => isScriptPinOf(held.id, turnId)).length;
    rows = [...rows, ...(writes.pins ?? []).map((line, i) => row(pinId(turnId, heldPins + i), line, true))];
    // A named write overwrites the memory that holds its name, now anchored at this turn, or adds one; a removal drops it.
    for (const write of writes.namedWrites ?? []) {
      const { name } = write;
      const held = rows.find((at) => at.name && nameKey(at.name) === nameKey(name));
      const others = rows.filter((at) => at !== held);
      rows = 'remove' in write ? others : [...others, { ...row(held?.id ?? namedId(turnId, name), write.text, true), name: held?.name ?? name }];
    }
    if (writes.memoryWrites?.length) rows = withMemoryVerbs(rows, writes.memoryWrites);
    next = { ...next, memories: rows };
  }

  // A described discovery is a character at once, named as the diary and the moves name it: by its name.
  const described = (writes.discover ?? []).filter((found) => found.description !== undefined);
  if (described.length) {
    const { ownerTraits } = next;
    const known = [...ownerTraits.entities ?? [], ...ownerTraits.library ?? []];
    let discovered = [...ownerTraits.discovered ?? []];
    for (const { name, description } of described) {
      if (known.some((held) => sameCharacterName(held.name, name)) || state.ignoresDiscover?.(name)) continue;
      const entity = materializeDiscoveredEntity(name, description ?? '', name.trim());
      const at = discovered.findIndex((held) => sameCharacterName(held.name, name));
      // Only a character an earlier script of the chain made takes a new description.
      if (at < 0) discovered = [...discovered, entity];
      else if (discovered[at].id === entity.id) discovered = discovered.map((held, i) => (i === at ? entity : held));
    }
    next = { ...next, ownerTraits: { ...ownerTraits, discovered } };
  }

  if (writes.entities?.length) {
    const generics = new Set((next.ownerTraits.entities ?? []).filter(isGeneric).map((entity) => entity.id));
    const noKind = new Set((next.ownerTraits.entities ?? []).filter((entity) => !isUnique(entity) && !isGeneric(entity)).map((entity) => entity.id));
    const moved = chainEntityWrites(
      { positions: next.positions ?? {}, followers: next.followers ?? [], waiting: next.waiting ?? [], hides: next.hides ?? {} },
      writes.entities, next.places?.location?.id, (id) => !generics.has(id), (id) => !generics.has(id) && !noKind.has(id),
    );
    next = { ...next, positions: moved.positions, followers: moved.followers, waiting: moved.waiting, hides: moved.hides };
    const meets = writes.entities.flatMap((write) => (write.kind === 'meet' ? [write.entity] : []));
    if (meets.length) {
      const { ownerTraits } = next;
      const cast = [...ownerTraits.entities ?? [], ...ownerTraits.library ?? []];
      const met = ownerTraits.metIds ?? cast.filter((entity) => startsMet(entity, null, [])).map((entity) => entity.id);
      next = { ...next, ownerTraits: { ...ownerTraits, metIds: [...new Set([...met, ...meets])] } };
    }
  }
  return next;
}
