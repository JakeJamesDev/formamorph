import { describe, it, expect } from 'vitest';
import {
  findEntityByCharacterName,
  materializeDiscoveredEntity,
  discoveredAsEntities,
  cleanDiscoveredDescription,
  selectReachableVisitors,
  pruneDiscoveredToHistory,
  pickedAtStart,
  INITIAL_SOURCE_TURN_ID,
} from './runtimeCharacters';
import { drawUnseenOpening, openingPool } from './openings';
import type { ChatMessage, DiscoveredEntity, Entity } from '@/types';
import { AS_LISTED } from '@/test/asListed';
import { idsAt, positionsIn } from './entityPlaces';
import { runtimePositions } from './entityFollowing';
import { renderEntityRoster } from './locationContext';

/** Build an assistant turn message with the given fields. */
function turn(fields: { turnId?: string; narration?: string; entities?: string[]; locationId?: string }): ChatMessage {
  return { role: 'assistant', content: JSON.stringify({ narration: 'n', choices: [], stat_changes: [], ...fields }) };
}

describe('selectReachableVisitors', () => {
  // The player is at House A ('a'); Sarah's House ('b') is one Nearby link away.
  const alice: Entity = { id: 'alice', name: 'Alice', locations: ['a'] };
  const sarah: Entity = { id: 'sarah', name: 'Sarah', locations: ['b'] };
  const authored = [alice, sarah];

  it('pulls in an authored entity in a Nearby place, named this turn and not present', () => {
    expect(selectReachableVisitors(['Sarah'], ['b'], authored, ['alice'])).toEqual([sarah]);
  });

  it('excludes those already present, not nearby, not authored, or not named', () => {
    expect(selectReachableVisitors(['Sarah'], ['b'], authored, ['alice', 'sarah'])).toEqual([]); // already present
    expect(selectReachableVisitors(['Alice'], ['b'], authored, ['alice'])).toEqual([]); // Alice is here, not nearby
    expect(selectReachableVisitors(['Goblin'], ['b'], authored, ['alice'])).toEqual([]); // unauthored / unnamed
    expect(selectReachableVisitors([], ['b'], authored, ['alice'])).toEqual([]); // nobody named
    expect(selectReachableVisitors(['Sarah'], [], authored, [])).toEqual([]); // no Nearby place
  });

  it('reads a moved position over the listed locations', () => {
    expect(selectReachableVisitors(['Sarah'], ['b'], authored, [], { positions: { sarah: 'c' }, generics: {}, hides: {} })).toEqual([]);
    expect(selectReachableVisitors(['Alice'], ['b'], authored, [], { positions: { alice: 'b' }, generics: {}, hides: {} })).toEqual([alice]);
  });
});

describe('findEntityByCharacterName', () => {
  const sergeant: Entity = { id: 's', name: 'Sergeant Aldric' };
  const aldric: Entity = { id: 'a', name: 'Aldric' };

  it('finds a variant of the name', () => {
    expect(findEntityByCharacterName('Aldric', [sergeant])).toBe(sergeant);
  });

  it('prefers the exact name over a variant, whatever the order', () => {
    expect(findEntityByCharacterName(' aldric ', [sergeant, aldric])).toBe(aldric);
  });

  it('returns undefined for a name no entity backs', () => {
    expect(findEntityByCharacterName('Mira', [sergeant, aldric])).toBeUndefined();
  });
});

describe('pruneDiscoveredToHistory', () => {
  const record = (id: string, sourceTurnId: string): DiscoveredEntity => ({
    entity: { id, name: id },
    sourceTurnId,
  });
  const history: ChatMessage[] = [
    turn({ turnId: 't1', narration: 'First.' }),
    turn({ turnId: 't2', narration: 'Second.' }),
  ];

  it('keeps a record whose introducing turn survives the rewind', () => {
    expect(pruneDiscoveredToHistory([record('a', 't1')], history)).toEqual([record('a', 't1')]);
  });

  it('drops a record whose introducing turn was sliced off', () => {
    expect(pruneDiscoveredToHistory([record('a', 't1'), record('b', 't9')], history)).toEqual([record('a', 't1')]);
  });

  it('always keeps a legacy record with no source turn', () => {
    // Legacy saves predate sourceTurnId; the cast models that missing field.
    const legacy = { entity: { id: 'old', name: 'Old' } } as DiscoveredEntity;
    expect(pruneDiscoveredToHistory([legacy], [])).toEqual([legacy]);
  });

  it('always keeps a world-authored initial character (anchored to no turn)', () => {
    expect(pruneDiscoveredToHistory([record('init', INITIAL_SOURCE_TURN_ID)], [])).toEqual([
      record('init', INITIAL_SOURCE_TURN_ID),
    ]);
  });

  it('drops every turn-anchored record against an empty history', () => {
    expect(pruneDiscoveredToHistory([record('a', 't1'), record('b', 't2')], [])).toEqual([]);
  });

  it('returns the input array untouched when nothing drops, so a state setter can skip the update', () => {
    const all = [record('a', 't1'), record('b', 't2')];
    expect(pruneDiscoveredToHistory(all, history)).toBe(all);
  });

  it('ignores user messages and assistant turns without an id when collecting surviving turns', () => {
    const noisy: ChatMessage[] = [
      { role: 'user', content: 'go north' },
      turn({ narration: 'No id.' }),
      turn({ turnId: 't2', narration: 'Second.' }),
    ];
    expect(pruneDiscoveredToHistory([record('a', 't1'), record('b', 't2')], noisy)).toEqual([record('b', 't2')]);
  });
});

describe('materializeDiscoveredEntity', () => {
  it('builds a minimal valid entity with a fresh id and trimmed fields', () => {
    const e = materializeDiscoveredEntity('  Mouse  ', '  A small grey mouse.  ');
    expect(e.name).toBe('Mouse');
    expect(e.aiDescription).toBe('A small grey mouse.');
    expect(typeof e.id).toBe('string');
    expect(e.id.length).toBeGreaterThan(0);
  });
});

describe('cleanDiscoveredDescription', () => {
  it('cuts an echoed prompt-scaffold tail (the Thorne leak)', () => {
    const raw =
      "Thorne stands at his full imposing height, his greatsword held with casual confidence.\n\n" +
      "The passage they first appeared in:\nAldric crouches low, fingers splayed. \"It's mechanical. Some kind of";
    expect(cleanDiscoveredDescription(raw, 'Thorne')).toBe(
      'Thorne stands at his full imposing height, his greatsword held with casual confidence.',
    );
  });

  it('trims a token-capped mid-word tail to the last full sentence (the Cedric cut)', () => {
    const raw =
      "Cedric clutches an ancient tome, robes worn but embroidered with a guild crest. Gray streaks through";
    expect(cleanDiscoveredDescription(raw, 'Cedric')).toBe(
      'Cedric clutches an ancient tome, robes worn but embroidered with a guild crest.',
    );
  });

  it('strips a leading "Name:" echo', () => {
    expect(cleanDiscoveredDescription('Mira: A quiet healer with steady hands.', 'Mira')).toBe(
      'A quiet healer with steady hands.',
    );
  });

  it('strips a leading "Character name: X" echo instead of discarding the whole reply', () => {
    // The label-cut runs over the whole reply, so a leading echo used to truncate at index 0 and
    // throw the description away — the character then stayed due and was re-described from scratch.
    expect(cleanDiscoveredDescription('Character name: Mira\nA quiet healer with steady hands.', 'Mira')).toBe(
      'A quiet healer with steady hands.',
    );
  });

  it('still cuts a "Character name:" echo that comes AFTER the description', () => {
    const raw = 'A quiet healer with steady hands.\n\nCharacter name: Mira\nThe passage they first appeared in: ...';
    expect(cleanDiscoveredDescription(raw, 'Mira')).toBe('A quiet healer with steady hands.');
  });

  it('strips both echo forms when the model stacks them', () => {
    expect(cleanDiscoveredDescription('Character name: Mira\nMira: A quiet healer.', 'Mira')).toBe('A quiet healer.');
  });

  it('strips a <think> block', () => {
    expect(cleanDiscoveredDescription('<think>who is this?</think>A stoic guard.', 'Guard')).toBe('A stoic guard.');
  });

  it('passes a clean description through unchanged', () => {
    const good = 'A lean elven scout, wary and quick, who places himself between strangers and his companions.';
    expect(cleanDiscoveredDescription(good, 'Aldric')).toBe(good);
  });

  it('returns empty when nothing usable remains', () => {
    expect(cleanDiscoveredDescription('The passage they first appeared in:\nsomething', 'X')).toBe('');
    expect(cleanDiscoveredDescription('   ', 'X')).toBe('');
  });
});

describe('discoveredAsEntities', () => {
  const worldEntity: Entity = { id: 'world-a', name: 'Hermit', locations: ['loc-1'] };
  const discovered: DiscoveredEntity[] = [
    { entity: { id: 'disc-1', name: 'Mouse' }, locationId: 'loc-1', sourceTurnId: 't2' },
    { entity: { id: 'disc-2', name: 'Bat' }, locationId: 'loc-9', sourceTurnId: 't3' },
  ];
  // Where the cast stands: each runtime character at its anchor, under the book's positions (Q41).
  const placesOf = (records: readonly DiscoveredEntity[], book: Record<string, string> = {}) =>
    positionsIn({ positions: { ...runtimePositions(records), ...book }, generics: {}, hides: {} });

  it('gives each runtime character no list of places', () => {
    expect(discoveredAsEntities(discovered).map((e) => 'locations' in e)).toEqual([false, false]);
  });

  it('places each one at the location it was invented in, through its Position', () => {
    const cast = [worldEntity, ...discoveredAsEntities(discovered)];
    // Rostering the cave lists the authored hermit and only the mouse; the bat is somewhere else.
    expect(idsAt('loc-1', cast, placesOf(discovered))).toEqual(['world-a', 'disc-1']);
    expect(idsAt('loc-9', cast, placesOf(discovered))).toEqual(['disc-2']);
  });

  it("places one where the book moved it, over its anchor", () => {
    const cast = discoveredAsEntities(discovered);
    expect(idsAt('loc-9', cast, placesOf(discovered, { 'disc-1': 'loc-9' }))).toEqual(['disc-1', 'disc-2']);
  });

  it('leaves an unanchored discovery belonging nowhere rather than everywhere', () => {
    const floating: DiscoveredEntity = { entity: { id: 'disc-3', name: 'Voice' }, sourceTurnId: 't4' };
    expect(idsAt('loc-1', discoveredAsEntities([floating]), placesOf([floating]))).toEqual([]);
  });

  it('rosters at the location it was invented at, alongside the authored cast', () => {
    const all = [worldEntity, ...discoveredAsEntities(discovered)];
    expect(renderEntityRoster(idsAt('loc-1', all, placesOf(discovered)), all, { nameOnly: true })).toBe('Hermit, Mouse');
  });

  it('keeps the saved record as it was, and the Position it reads, through a save and a load', () => {
    const loaded = JSON.parse(JSON.stringify(discovered)) as DiscoveredEntity[];
    expect(loaded).toEqual(discovered);
    expect(loaded.map((d) => Object.keys(d).sort())).toEqual([['entity', 'locationId', 'sourceTurnId'], ['entity', 'locationId', 'sourceTurnId']]);
    const cast = discoveredAsEntities(loaded);
    expect(['loc-1', 'loc-9'].map((place) => idsAt(place, cast, placesOf(loaded)))).toEqual([['disc-1'], ['disc-2']]);
  });

  it('never mutates the stored discovery record', () => {
    discoveredAsEntities(discovered);
    expect('locations' in discovered[0].entity).toBe(false);
  });
});

describe('pickedAtStart', () => {
  const world = { name: 'W', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [],
    openings: [{ id: 'w1', text: 'The world opens.', kind: 'action' as const }] };
  const bard: Entity = { id: 'bard', name: 'Bard', openings: [{ id: 'b1', text: 'The bard tunes up.', kind: 'narration' }] };
  // A character met later in play, given an opening so the rebuild has a wrong row it could pick up.
  const stranger: Entity = { id: 'stranger', name: 'Stranger', openings: [{ id: 's1', text: 'A stranger nods.', kind: 'action' }] };

  it('rebuilds a loaded save’s page-one pool from the entities seeded at the initial turn', () => {
    const saved: DiscoveredEntity[] = JSON.parse(JSON.stringify([
      { entity: bard, locationId: 'dock', sourceTurnId: INITIAL_SOURCE_TURN_ID },
      { entity: stranger, locationId: 'dock', sourceTurnId: 'turn-3' },
    ]));
    const pool = openingPool({ placesOf: AS_LISTED, overview: world, startingLocationId: 'dock', picked: pickedAtStart(saved) });
    expect(pool.map((e) => e.opening.text)).toEqual(['The bard tunes up.']);
    expect(drawUnseenOpening(pool, [], () => 0.5).opening.text).toBe('The bard tunes up.');
  });

  it('falls back to the world’s pool on a save with no seeded entities', () => {
    const saved: DiscoveredEntity[] = [{ entity: stranger, locationId: 'dock', sourceTurnId: 'turn-3' }];
    const pool = openingPool({ placesOf: AS_LISTED, overview: world, startingLocationId: 'dock', picked: pickedAtStart(saved) });
    expect(pool.map((e) => e.opening.text)).toEqual(['The world opens.']);
  });
});
