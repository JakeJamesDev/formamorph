import { namesAsStored } from '@/lib/turnParticipants';
import { describe, expect, it } from 'vitest';
import { createGateMemo } from './gateMemo';
import { createPlayReads, type PlayContext, type PlayState, type PlayWorld } from './playReads';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from './playthroughState';
import { playStatWorld } from './statLinks';
import { storeLandTarget } from './turnPipeline/landTarget';
import { migrateWorld } from './version';
import type { InPlayWorld } from './inPlayWorld';
import type { Entity, GameLocation, PersonaRef, PlayerStat, Stat, Trait, Requirement, World } from '@/types';

const raws = import.meta.glob<string>('@/defaultworlds/*.json', { query: '?raw', import: 'default', eager: true });
const WORLDS = Object.entries(raws).map(([path, raw]) => ({ id: path.slice(path.lastIndexOf('/') + 1, -'.json'.length), raw }));

const requirement = (...all: Requirement['all']): Requirement[] => [{ all }];
// The test's own traits: a pick, and an Automatic trait gated on it, whose gate every evaluation reads.
const mark: Trait = { id: 'gm-mark', name: 'Mark', modifiers: [], playerToggle: true };
const echo: Trait = { id: 'gm-echo', name: 'Echo', modifiers: [], mode: 'alwaysOn', requires: requirement({ kind: 'trait', id: 'gm-mark' }) };

/** One write of the scripted turn, landed as one land step, the way a run's writes land. */
interface Step {
  slice: keyof PlaythroughState;
  write: (state: PlayState, world: PlayWorld) => unknown;
}

interface GatedWorld {
  play: PlayWorld;
  personaRef: PersonaRef;
  start: GameLocation | null;
  /** The world's first global stat and one entity's first stat, each below its gate's threshold. */
  startStats: Pick<PlaythroughState, 'globalStats' | 'entityStats'>;
  /** Writes that move those stats across the threshold, where the world has them. */
  statSteps: Step[];
}

/** The bundled world as shipped, with gates added over its own ids. None ships a gate, so the test adds them. */
function gatedWorld(world: World): GatedWorld {
  const resolved = playStatWorld({ stats: world.stats, statGroups: world.statGroups ?? [], entities: world.entities });
  const played = resolved.entities.find((e) => e.persona && !e.customPersona) ?? resolved.entities.find((e) => e.customPersona);
  const others = resolved.entities.filter((e) => e !== played && !e.customPersona);
  const globalStat = resolved.stats[0];
  const holder = others.find((e) => e.stats?.length);
  const above = (stat: Stat) => ({ operator: '>' as const, value: (stat.min + stat.max) / 2, unit: 'raw' as const });
  const gates: Requirement[][] = [
    requirement({ kind: 'trait', id: 'gm-mark' }),
    requirement({ kind: 'trait', id: 'gm-echo', not: true }),
    requirement({ kind: 'time', dayparts: ['night', 'dawn'] }),
    ...(globalStat ? [requirement({ kind: 'stat', id: globalStat.id, ...above(globalStat) })] : []),
    ...(holder ? [requirement({ kind: 'stat', id: holder.stats![0].id, owner: { kind: 'entity', id: holder.id }, ...above(holder.stats![0]) })] : []),
  ];
  const playEntities: Entity[] = resolved.entities.map((e) => {
    const at = others.indexOf(e);
    return at >= 0 && at < gates.length ? { ...e, enabledWhen: gates[at] } : e;
  });
  // Authored stats carry every field a gate reads from a live one.
  const at = (stat: Stat, value: number) => ({ ...stat, value }) as unknown as PlayerStat;
  const statSteps: Step[] = [
    ...(globalStat ? [
      { slice: 'globalStats' as const, write: () => [at(globalStat, globalStat.max)] },
      { slice: 'globalStats' as const, write: () => [at(globalStat, globalStat.min)] },
    ] : []),
    ...(holder ? [{ slice: 'entityStats' as const, write: () => ({ [holder.id]: [at(holder.stats![0], holder.stats![0].max)] }) }] : []),
  ];
  const startStats = {
    globalStats: globalStat ? [at(globalStat, globalStat.min)] : [],
    entityStats: holder ? { [holder.id]: [at(holder.stats![0], holder.stats![0].min)] } : {},
  };
  const start = world.locations.find((l) => l.isStarting) ?? world.locations[0] ?? null;
  const rest = world.locations.filter((l) => l !== start);
  // A world of one place locks its start: a Lock reads locked even where the player stands.
  const locked = rest[1] ?? start;
  const locations = world.locations.map((l) => {
    if (l === rest[0]) return { ...l, enabledWhen: requirement({ kind: 'weather', kinds: ['rain'] }) };
    if (l === locked) return { ...l, unlockedWhen: requirement({ kind: 'trait', id: 'gm-mark' }) };
    return l;
  });
  const statGated = resolved.stats.map((s, i) => (i === 0 ? { ...s, enabledWhen: requirement({ kind: 'trait', id: 'gm-echo' }) } : s));
  return {
    play: {
      traits: [...world.traits, mark, echo], traitGroups: world.traitGroups ?? [], locations, connections: world.connections ?? [],
      playEntities, playStats: statGated, statGroups: world.statGroups ?? [], items: world.items ?? [], slots: world.slots ?? [],
      bodies: world.bodies ?? [], effects: world.effects ?? [], options: world.options ?? [], worldOverview: world.worldOverview,
      currencies: world.currencies ?? [], placements: world.placements ?? [], stats: world.stats, worldPlaceholders: [], placeholderGroups: [],
      placeholders: [], placeholderOwners: new Map(), dictionaries: [],
    },
    personaRef: played ? { source: 'world', entityId: played.id } : { source: 'none' },
    start,
    startStats,
    statSteps,
  };
}

const context: PlayContext = {
  participants: () => namesAsStored,
  libraryPersona: null, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
  switches: { timeContext: false, aiClock: false, startWeatherSet: false },
};

/** Every verdict a reader takes from the In-Play World. */
function verdictsOf(inPlay: InPlayWorld, world: PlayWorld, at: string | undefined) {
  const ids = (list: readonly { id: string }[]) => list.map((x) => x.id);
  return {
    entities: ids(inPlay.entities), running: ids(inPlay.runningEntities), locations: ids(inPlay.locations),
    connections: ids(inPlay.connections), off: [...inPlay.offEntityIds].sort(),
    locked: world.locations.filter((l) => inPlay.isLocked(l.id)).map((l) => l.id),
    enterable: world.locations.filter((l) => inPlay.canEnter(at, l.id)).map((l) => l.id),
    lockLines: world.locations.map((l) => inPlay.lockLine(l.id)),
    routines: world.playEntities.map((e) => inPlay.routinePick(e)),
    offStats: JSON.stringify(inPlay.offStats, (_, v: unknown) => (v instanceof Map ? [...v] : v instanceof Set ? [...v] : v)),
  };
}

/** The scripted turn: each write lands as one land step, the way a run's writes land. */
const STEPS: Step[] = [
  { slice: 'globalTraits', write: () => [mark] },
  { slice: 'gameTime', write: (state) => state.gameTime + 6 },
  { slice: 'weather', write: () => 'rain' },
  { slice: 'currentLocation', write: (_, world) => world.locations[1] ?? null },
  { slice: 'disabledTraitIds', write: () => ['gm-mark'] },
  { slice: 'gameTime', write: (state) => state.gameTime + 12 },
  { slice: 'globalTraits', write: () => [] },
];

describe('the gate memo over every bundled world', () => {
  it.each(WORLDS)('gives $id the same gate results with the memo as without it, over a scripted turn', ({ raw }) => {
    const { play, personaRef, start, startStats, statSteps } = gatedWorld(migrateWorld(JSON.parse(raw)));
    const store = createPlaythroughStore({ ...emptyPlaythrough(), personaRef, currentLocation: start, gameTime: 0, startHour: 8, ...startStats });
    const gates = createGateMemo();
    const both = (state: PlayState) => {
      const at = state.currentLocation?.id;
      const memo = verdictsOf(createPlayReads(state, play, { ...context, gates }).inPlay(), play, at);
      expect(memo).toEqual(verdictsOf(createPlayReads(state, play, context).inPlay(), play, at));
      return memo;
    };
    // Only the gates' own verdicts count as a flip: where the player stands changes `enterable` with no gate.
    const verdictOnly = ({ enterable: _, ...rest }: ReturnType<typeof verdictsOf>) => JSON.stringify(rest);
    const seen = [both(store.snapshot())];
    for (const { slice, write } of [...STEPS, ...statSteps]) {
      storeLandTarget(store).land((step) => {
        both(step.state);
        step.set(slice, write(step.state, play) as never);
        seen.push(both(step.state));
      });
      both(store.snapshot());
    }
    expect(new Set(seen.map(verdictOnly)).size).toBeGreaterThan(1);
    // The stat writes come last, so the verdicts from the last trait step on must change under them.
    const fromStats = seen.slice(STEPS.length).map(verdictOnly);
    if (statSteps.length) expect(new Set(fromStats).size).toBeGreaterThan(1);
  });
});
