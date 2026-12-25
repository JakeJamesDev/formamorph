/**
 * One Test Code run: a box's code run once on the authored world at turn one, with no playthrough. The editor's
 * Test Code button and Formaquestion's code test both run through here, so both report the same writes.
 */
import { blueprintGroupStats, playStatWorld, statBlueprintIds } from './statLinks';
import { allPlaceholders, placeholderOwners } from '@/lib/placeholderHomes';
import { codePinText } from '@/lib/placeholderPins';
import { PLACEHOLDER_PATH_SEPARATOR } from '@/lib/placeholders';
import {
  clampToOwnRange, CODE_BOUND_FIELDS, entityTraitsPath, memberPath, optionsCodeMap, traitWritesPath, SELF_WRITABLE_FIELDS, type CodeBoundField,
  type OwnerStatWrites, type PlaceholderWrite, type SandboxPlace, type ScriptPayment, type StatCodeResult, type StatWrite, type TraitWrite, type WorldWrites,
} from '@/lib/statCodeExecutor';
import { uiCodeText, type CodeText, type MissingName } from '@/lib/statCodeAnalysis';
import { formatList } from '@/i18n/formatLocale';
import { cardWorldNames, codeLocationsOf, type StatCodeNames } from '@/lib/statCodeBoxOptions';
import { statCodeName, statCodeNamed } from '@/lib/statCodeNames';
import { blueprintItemIds } from '@/lib/traitTree';
import { placeholderPathExpression, placeholderPathLabel } from '@/lib/statCodePaths';
import { isEffectTiming, isItemTiming } from '@/lib/scripts';
import { customPersonaEntity } from '@/lib/blueprints';
import { SAMPLE_EACH_TURN_ARGS, sampleSkillArgs, type SkillUseArgs } from '@/lib/triggerArgs';
import type { ScriptPromptHost } from '@/lib/scriptPrompts';
import type { ToolArgs } from '@/lib/tools/toolRunner';
import { openingHomeOf, type LivePlaces, type OpeningFoldWorld, type OpeningPersona } from '@/lib/openingState';
import { turnOneTurn } from '@/lib/turnPipeline/turnOneRead';
import {
  ownerOfHome, PENDING_PERSONA_ID, snapshotOf, type SandboxSnapshot, type ScriptRunUnit, type SnapshotOptions, type UnitHome,
} from '@/lib/sandboxSnapshot';
import type { MediaList, ScriptTiming, Stat, Trait, World } from '@/types';
import { isLayerWrite, type MediaWrite } from '@/lib/mediaOverrides';
import type { EffectCodeWrite } from '@/lib/modifierSettle';
import type { OpeningKey } from '@/lib/drawnOpening';

/** Test Code names each bound a run wrote with its Details field label. */
function boundLine(tx: CodeText, field: CodeBoundField, value: number): string {
  switch (field) {
    case 'min': return tx(($) => $.game.codeReport.testRun.bound.min, { value });
    case 'max': return tx(($) => $.game.codeReport.testRun.bound.max, { value });
    case 'regen': return tx(($) => $.game.codeReport.testRun.bound.regen, { value });
  }
}

/** The kinds of write a run can drop, each with its own line. */
type DroppedKind = 'unknownStats' | 'switchedOffStats' | 'unknownPlaceholders' | 'ownerlessPlaceholders' | 'unknownTraits' | 'acquired'
  | 'unknownEntities' | 'unknownLore' | 'unknownMemories' | 'unknownOptions' | 'readOnly';

/** The line of a dropped kind of write, or none when no names are left. */
function droppedLine(tx: CodeText, kind: DroppedKind, names: readonly string[] | undefined): string[] {
  if (!names?.length) return [];
  const writes = formatList(names, 'unit');
  switch (kind) {
    case 'unknownStats': return [tx(($) => $.game.codeReport.testRun.dropped.unknownStats, { writes })];
    case 'switchedOffStats': return [tx(($) => $.game.codeReport.testRun.dropped.switchedOffStats, { writes })];
    case 'unknownPlaceholders': return [tx(($) => $.game.codeReport.testRun.dropped.unknownPlaceholders, { writes })];
    case 'ownerlessPlaceholders': return [tx(($) => $.game.codeReport.testRun.dropped.ownerlessPlaceholders, { writes })];
    case 'unknownTraits': return [tx(($) => $.game.codeReport.testRun.dropped.unknownTraits, { writes })];
    case 'acquired': return [tx(($) => $.game.codeReport.testRun.dropped.acquired, { writes })];
    case 'unknownEntities': return [tx(($) => $.game.codeReport.testRun.dropped.unknownEntities, { writes })];
    case 'unknownLore': return [tx(($) => $.game.codeReport.testRun.dropped.unknownLore, { writes })];
    case 'unknownMemories': return [tx(($) => $.game.codeReport.testRun.dropped.unknownMemories, { writes })];
    case 'unknownOptions': return [tx(($) => $.game.codeReport.testRun.dropped.unknownOptions, { writes })];
    case 'readOnly': return [tx(($) => $.game.codeReport.testRun.dropped.readOnly, { writes })];
  }
}

/** The parts of an authored world a stat's code reaches. */
export type StatCodeWorld = Pick<World, 'stats' | 'statGroups' | 'traits' | 'traitGroups' | 'entities' | 'entityGroups' | 'placeholders' | 'placeholderGroups' | 'dictionaries'>
  & Partial<Pick<World, 'locations' | 'currencies'>> & LivePlacesWorld;

/** A world whose run reads where the cast stands now. With `livePlaces`, an entity it does not place stands
 *  nowhere; without, the run reads the Sample Placement (Q42). */
export interface LivePlacesWorld {
  livePlaces?: LivePlaces;
}

/** The names of `world` as the stat panel reads them: the global stats without Blueprints, and each entity's
 *  with its links. */
export function statCodeNames(world: StatCodeWorld): StatCodeNames {
  return cardWorldNames({
    ...world, traitGroups: world.traitGroups ?? [], placeholders: allPlaceholders(world), placeholderOwners: placeholderOwners(world),
  });
}

/** The home of the stat code names `name`, by code name first, then by authored name: a global stat, then a
 *  Blueprint stat, then an entity's own stat in authored order. */
export function statHomeNamed(world: StatCodeWorld, names: StatCodeNames, name: string): UnitHome | undefined {
  const list = allPlaceholders(world);
  const link = { stats: world.stats, statGroups: world.statGroups ?? [] };
  const play = playStatWorld({ ...link, entities: world.entities });
  const hit = (authored: readonly Stat[], coded: readonly Stat[]): Stat | undefined => {
    const byCode = coded.find((stat) => stat.name === name);
    if (byCode) return byCode;
    const byAuthored = authored.find((stat) => stat.name === name);
    return byAuthored && coded.find((stat) => stat.id === byAuthored.id);
  };
  const worldStat = hit(play.stats, names.codeNamedStats);
  if (worldStat) return { kind: 'globalStat', stat: worldStat };
  const blueprintIds = statBlueprintIds(link);
  const blueprints = world.stats.filter((stat) => blueprintIds.has(stat.id));
  const blueprint = hit(blueprints, statCodeNamed(blueprints, list));
  if (blueprint) {
    const group = world.stats.find((stat) => stat.id === blueprint.id)!;
    return { kind: 'blueprintStat', stat: blueprint, groupStats: statCodeNamed(blueprintGroupStats(link, group), list) };
  }
  for (const entity of play.entities) {
    const coded = names.entityStats[entity.id];
    const owned = coded && hit(entity.stats ?? [], coded);
    if (owned) return { kind: 'entityStat', entityId: entity.id, stat: owned };
  }
  return undefined;
}

/** The home of the trait `name` names, by code name first, then by authored name: a global trait, then a
 *  Blueprint trait, then an entity's own trait in authored order. */
export function traitHomeNamed(world: StatCodeWorld, name: string): UnitHome | undefined {
  const list = allPlaceholders(world);
  const hit = (traits: readonly Trait[]) => {
    const found = traits.find((trait) => statCodeName(trait.name, list) === name) ?? traits.find((trait) => trait.name === name);
    return found && { id: found.id, name: statCodeName(found.name, list) };
  };
  const blueprintIds = blueprintItemIds({ traits: world.traits, traitGroups: world.traitGroups ?? [] });
  const global = hit(world.traits.filter((trait) => !blueprintIds.has(trait.id)));
  if (global) return { kind: 'trait', trait: global, entityId: null };
  const blueprint = hit(world.traits.filter((trait) => blueprintIds.has(trait.id)));
  if (blueprint) return { kind: 'blueprintTrait', trait: blueprint };
  for (const entity of world.entities) {
    const owned = hit(entity.traits ?? []);
    if (owned) return { kind: 'trait', trait: owned, entityId: entity.id };
  }
  return undefined;
}

/** What one run did. */
export interface TestCodeReport {
  /** Why the run failed; every write is then dropped. Null when it ran. */
  error: string | null;
  /** The value the code set, by return or by `self.value`; null when it left the value alone. */
  value: number | null;
  /** Each bound, placeholder and trait switch the run wrote, as one line each. */
  writes: string[];
  /** Each `persona` trait switch, placeholder write and stat write, which lands on the played persona in a real
   *  turn. Present only on a run that takes the persona as pending. */
  pending?: string[];
  /** The stats the run made up for names the world does not have yet. Present only on a run given them. */
  assumed?: string[];
  /** Each kind of write the run dropped, as one line each with the names. */
  dropped: string[];
  /** The sentence a During AI Output run left. */
  sentence?: string;
  /** What a run given `args` returned, as text; null when it returned nothing. Absent on a run with no `args`. */
  reply?: string | null;
}

/** How a run reads a world still being built. */
export interface TestRunOptions {
  /** Take `persona` as the persona to be played: it holds every trait and placeholder a persona-capable
   *  entity holds, and its writes are pending. */
  pendingPersona?: boolean;
  /** The persona the caller holds, so `met` reads the start rule under it. Absent, no persona plays. */
  persona?: OpeningPersona;
  /** Names the world does not have yet. Each stat among them runs as a number at 0 in 0–100, and a write
   *  to any of them is left out of `dropped`. */
  missing?: readonly MissingName[];
  /** The sentence a During AI Output run rewrites. Absent, it reads blank. */
  sentence?: string;
  /** Who answers `player.*`. Absent, the game's prompt store does. */
  prompts?: ScriptPromptHost;
  /** A World Tool's call arguments. Given, `args` exists and the report carries the script's `reply`. */
  args?: ToolArgs;
  /** The Opening picked beside Test Code, which `opening` reads. Absent, None. */
  opening?: OpeningKey | null;
  /** The use a Skill's script reads. Absent, a hit on the user alone. */
  skillUse?: SkillUseArgs;
  /** The words of the report. Default: the UI Language. */
  text?: CodeText;
}

/** The keys of a missing name from its map's root, `persona` first under `persona`. */
export const missingSegments = ({ root, segments }: MissingName): readonly string[] =>
  // eslint-disable-next-line i18next/no-literal-string -- a script global name
  (root === 'persona' ? ['persona', ...segments] : segments);

/** A trait by its owner: null for the world's `traits`, '' for `persona`, else the entity's code name. */
const traitKey = (owner: string | null, name: string) => JSON.stringify([owner, name]);

/** Which dropped writes a run keeps: all but those to a name the world does not have yet, or under one. */
function droppedFilter(missing: readonly MissingName[]) {
  const traits = new Set<string>();
  const entities = new Set<string>();
  const labels: string[] = [];
  for (const name of missing) {
    const { kind, root, segments } = name;
    if (kind === 'trait') traits.add(traitKey(root === 'traits' ? null : root === 'persona' ? '' : segments[0], segments[segments.length - 1]));
    if (kind === 'entity') entities.add(segments[0]);
    if (kind === 'entity' || kind === 'dictionary' || kind === 'placeholder') labels.push(placeholderPathLabel(missingSegments(name)));
  }
  return {
    trait: (owner: string | null) => (name: string) => !traits.has(traitKey(owner, name)),
    entity: (name: string) => !entities.has(name),
    placeholder: (label: string) => !labels.some((at) => label === at || label.startsWith(`${at}${PLACEHOLDER_PATH_SEPARATOR}`)),
  };
}

/** Keeps every dropped write. */
const KEEP_DROPPED: ReturnType<typeof droppedFilter> = { trait: () => () => true, entity: () => true, placeholder: () => true };

const switchLine = (tx: CodeText, at: string, { name, enabled }: TraitWrite) => (enabled
  ? tx(($) => $.game.codeReport.testRun.switchedOn, { name: `${at}${name}` })
  : tx(($) => $.game.codeReport.testRun.switchedOff, { name: `${at}${name}` }));

/** One line per field a run wrote to another stat, as code names it: `stats.Luck.max = 12`. `map` is the stat
 *  map the code wrote through. */
const statWriteLines = (map: string, { name, ...fields }: StatWrite) =>
  SELF_WRITABLE_FIELDS.flatMap((field) => {
    const written = fields[field as keyof typeof fields];
    return written === undefined ? [] : [`${memberPath(map, name)}.${field} = ${written}`];
  });

/** The stat map code wrote through to reach each owner a run wrote to: `owner.stats` for the home's Owner,
 *  `persona.stats` for the stand-in persona and the Custom Persona, else the entity's by its code name. */
function ownerMaps(entityNames: ReadonlyMap<string, string>, home: UnitHome, playedId: string | undefined) {
  const owner = ownerOfHome(home);
  // The executor keys an Owner entry with no entity as ''.
  const ownerId = owner.kind === 'none' ? undefined : owner.kind === 'entity' ? owner.entityId : '';
  return ({ ownerId: wrote }: OwnerStatWrites): { map: string; pending: boolean } => {
    if (wrote === PENDING_PERSONA_ID) return { map: 'persona.stats', pending: true };
    if (wrote === ownerId || (ownerId === '' && wrote === playedId)) return { map: 'owner.stats', pending: false };
    if (wrote === playedId) return { map: 'persona.stats', pending: false };
    // eslint-disable-next-line i18next/no-literal-string -- a code path
    return { map: `${memberPath('entities', entityNames.get(wrote) ?? wrote)}.stats`, pending: false };
  };
}

/** One line for a move, one for the advances together, and one per discovery, memory line, pin, diary line and
 *  entity write. */
const worldWriteLines = (
  tx: CodeText, writes: WorldWrites | undefined, locations: readonly SandboxPlace[], entityNames: ReadonlyMap<string, string>,
): string[] => {
  if (!writes) return [];
  const { location, minutes, discover = [], memory = [], pins = [], namedWrites = [], diary = [], entities: entityWrites = [] } = writes;
  const entityName = (entity: string) => entityNames.get(entity) ?? entity;
  const placeName = (id: string) => locations.find((place) => place.id === id)?.name ?? id;
  /* eslint-disable i18next/no-literal-string -- each line echoes the code call that wrote it */
  return [
    ...(location === undefined ? [] : [`location.move: ${placeName(location)}`]),
    ...(minutes === undefined ? [] : [tx(($) => $.game.codeReport.testRun.advance, { minutes })]),
    ...(writes.weather === undefined ? [] : [`world.weather: ${writes.weather}`]),
    ...discover.map(({ name, description }) => (description === undefined ? `discover: ${name}` : tx(($) => $.game.codeReport.testRun.discoverDescribed, { name }))),
    ...memory.map((line) => `memories.append: ${line}`),
    ...pins.map((line) => `memories.pin: ${line}`),
    ...namedWrites.map((write) => ('remove' in write ? `memories[${JSON.stringify(write.name)}].remove()` : `memories.pin: ${write.name}: ${write.text}`)),
    ...diary.map(({ entity, line }) => `diary: ${entityName(entity)}: ${line}`),
    ...entityWrites.map((write) => `${memberPath('entities', entityName(write.entity))}.${write.kind === 'move' ? `move: ${placeName(write.location)}` : `${write.kind}()`}`),
  ];
  /* eslint-enable i18next/no-literal-string */
};

/** One line per media assignment, as code would write it: a Layer write names its Layer, field and value. */
/* eslint-disable i18next/no-literal-string -- each line echoes the code call that wrote it, its option names included */
const mediaWriteLines = (
  writes: readonly MediaWrite[], list: MediaList | undefined, locations: readonly SandboxPlace[], entityNames: ReadonlyMap<string, string>,
): string[] => writes.map((write) => {
  const { owner } = write;
  const entity = (id: string) => (id ? memberPath('entities', entityNames.get(id) ?? id) : 'persona');
  const at = owner.kind === 'entity' ? entity(owner.id)
    : owner.kind === 'instance' ? `${entity(owner.entityId)}.instances`
      : owner.kind === 'location' ? memberPath('locations', locations.find((place) => place.id === owner.id)?.name ?? owner.id)
        : owner.kind === 'item' ? 'instance' : 'world';
  const named = (id: string) => JSON.stringify(list?.[id]?.name ?? id);
  if (!isLayerWrite(write)) return `${at}.${write.field} = ${write.mediaId === null ? 'null' : named(write.mediaId)}`;
  const rig = list?.[write.entryId];
  const layer = rig?.kind === 'layered' ? rig.layers.find((one) => one.id === write.layerId)?.name ?? write.layerId : write.layerId;
  const value = write.value === null ? 'null' : write.field === 'variant' ? named(String(write.value)) : JSON.stringify(write.value);
  return `${at}.layers[${JSON.stringify(layer)}].${write.field} = ${value}`;
});

/** One line per Effect call, as code names the Effect and its holder. */
const effectWriteLines = (
  writes: readonly EffectCodeWrite[], effectName: (id: string) => string, entityNames: ReadonlyMap<string, string>,
): string[] => writes.map((write) => {
  const you = write.holder.kind === 'you';
  const nameOf = (who: EffectCodeWrite['holder']) => (who.kind === 'you' ? 'persona' : entityNames.get(who.id) ?? who.id);
  const holder = nameOf(write.holder);
  if (write.kind === 'removeTag') return `${you ? 'persona' : memberPath('entities', holder)}.removeEffects: ${write.tag}`;
  const at = memberPath('effects', effectName(write.effectId));
  if (write.kind === 'remove') return `${at}.remove: ${holder}`;
  const lasts = !write.duration ? '' : write.duration.kind === 'time' ? `, ${write.duration.hours} hours` : `, ${write.duration.kind}`;
  const power = write.power === undefined ? '' : `, power ${write.power}`;
  const from = write.from ? `, from ${nameOf(write.from)}` : '';
  return `${at}.apply: ${holder}${lasts}${power}${from}`;
});

/** One line per `pay` call as code names its Currency: the amount and parties, and why a refused one failed. */
const paymentLines = (
  payments: readonly ScriptPayment[], currencyName: (id: string) => string, entityNames: ReadonlyMap<string, string>,
): string[] => {
  const party = (who: NonNullable<ScriptPayment['payer']>) => (who.kind === 'you' ? 'persona' : entityNames.get(who.id) ?? who.id);
  return payments.map(({ currencyId, payer, payee, amount, paid, reason }) => {
    const parties = [...(payer ? [`from ${party(payer)}`] : []), ...(payee ? [`to ${party(payee)}`] : [])];
    return `${memberPath('currencies', currencyName(currencyId))}.pay: ${[amount, ...parties].join(' ')}${paid ? '' : `, refused: ${reason}`}`;
  });
};
/* eslint-enable i18next/no-literal-string */

/** Test Code's snapshot of `world` at turn one for a `timing` run, through the Script Landing's assembly over the
 *  turn-one read (Script Landing Q23). No playthrough: no picks and no rolls (Q3). The editor holds no discovered
 *  cast, so a `diary` name it lacks is a warning (Q46). */
export const testCodeSnapshotOf = (
  world: OpeningFoldWorld & LivePlacesWorld, timing: ScriptTiming,
  { persona, opening, ...overlays }: Pick<SnapshotOptions, 'pendingPersona' | 'assumedStats'> & { persona?: OpeningPersona; opening?: OpeningKey | null } = {},
): SandboxSnapshot => snapshotOf(turnOneTurn(world, timing, { persona, opening }).state, { openCast: true, ...overlays });

/**
 * Runs `code` from the `timing` box of `home` on `world` at turn one. Applies nothing. With `pendingPersona`, a
 * `persona` write to a trait or placeholder a persona-capable entity holds is reported as pending.
 */
export async function runTestCode(
  code: string, timing: ScriptTiming, home: UnitHome, world: OpeningFoldWorld & LivePlacesWorld,
  { pendingPersona: pending = false, persona, missing, sentence, prompts, args, opening, skillUse, text }: TestRunOptions = {},
): Promise<TestCodeReport> {
  const seeded = openingHomeOf(home);
  const assumed = assumedStatsOf(missing);
  const snapshot = testCodeSnapshotOf(world, timing, { pendingPersona: pending, persona, opening, ...(assumed.length && { assumedStats: assumed }) });
  const unit: ScriptRunUnit = {
    home: seeded, timing, code,
    ...(timing === 'output' && { narration: sentence ?? '' }),
    ...(timing === 'switch' && { switched: 'sample' as const }),
    // A Skill's When Used shares its timing id with an item's.
    ...(seeded.kind === 'skill' ? { skillUse: skillUse ?? sampleSkillArgs(seeded.user) } : isItemTiming(timing) && { itemEvent: 'sample' as const }),
    ...(prompts && { prompts }), ...(args ? { args } : isEffectTiming(timing) && { args: SAMPLE_EACH_TURN_ARGS }),
  };
  const outcome = await snapshot.run(unit);
  const { unkept: _unkept, ...report } = codeReportOf(outcome, seeded, world, { pendingPersona: pending, missing, text });
  return { ...report, ...(args && !report.error && { reply: outcome.reply ?? null }) };
}

/** The stats a run makes up for the names in `missing`. */
const assumedStatsOf = (missing: readonly MissingName[] = []): string[] =>
  [...new Set(missing.filter(({ kind }) => kind === 'stat').map(({ segments }) => segments[0]))];

/** What the script of `home` left in `world`, as Test Code words it. `unkept` holds the `writes` lines the Test
 *  Bench's Skills game doesn't keep: pins, World Options, dictionary entries, choices, the clock, the scene and media. */
export function codeReportOf(
  outcome: StatCodeResult, home: UnitHome, world: OpeningFoldWorld,
  { pendingPersona: pending = false, missing, text }: Pick<TestRunOptions, 'pendingPersona' | 'missing' | 'text'> = {},
): TestCodeReport & { unkept: string[] } {
  const tx = text ?? uiCodeText();
  const stat = 'stat' in home ? home.stat : null;
  const list = allPlaceholders(world);
  const entityNames = new Map((world.entities ?? []).map((entity) => [entity.id, statCodeName(entity.name, list)]));
  const { locations } = codeLocationsOf(world.locations ?? [], list);
  const currencyName = (id: string) => statCodeName(world.currencies?.find((currency) => currency.id === id)?.name ?? id, list);
  const effectName = (id: string) => statCodeName(world.effects?.find((effect) => effect.id === id)?.name ?? id, list);
  const assumed = assumedStatsOf(missing);
  const assumedField = missing ? { assumed } : {};
  if (outcome.error) return { error: outcome.error, value: null, writes: [], ...(pending && { pending: [] }), ...assumedField, dropped: [], unkept: [] };
  // The executor names the empty persona '', and the empty `owner` too, which it marks.
  const personaWrites = pending ? outcome.entities?.find((row) => row.entity === '' && !row.owner) : undefined;
  // Under a pending persona, only the stand-in's placeholder node is rooted at `persona`.
  const isPersonaPin = (entry: PlaceholderWrite) => pending && entry.path[0] === 'persona';
  const pinLine = (entry: PlaceholderWrite, at: string) => ('unpin' in entry ? tx(($) => $.game.codeReport.testRun.unpinned, { name: at }) : `${at} = ${codePinText(entry.value)}`);
  // Each owner's stat writes under the map code wrote through; the stand-in persona's are pending.
  const mapOf = ownerMaps(entityNames, home, customPersonaEntity(world.entities ?? [])?.id);
  const ownerLines = (outcome.ownerStatWrites ?? []).map((row) => {
    const { map, pending: toPersona } = mapOf(row);
    return { pending: toPersona, lines: row.writes.flatMap((write) => statWriteLines(map, write)) };
  });
  // The path the code wrote, not the placeholder's bare name: that is what the author typed.
  const pinLines = (outcome.placeholders ?? []).filter((entry) => !isPersonaPin(entry)).map((entry) => pinLine(entry, placeholderPathLabel(entry.path)));
  const optionWrites = outcome.optionWrites ?? [];
  const writtenOptions = (world.options ?? []).filter((option) => optionWrites.some(({ id }) => id === option.id));
  const optionValues = optionsCodeMap(writtenOptions, Object.fromEntries(optionWrites.map(({ id, value }) => [id, value])));
  const sceneLines = [
    // eslint-disable-next-line i18next/no-literal-string -- a script global name
    ...Object.entries(optionValues).map(([name, value]) => `${memberPath('options', name)} = ${JSON.stringify(value)}`),
    ...(outcome.lore ?? []).map(({ path, value }) => `${path} = ${value}`),
    // eslint-disable-next-line i18next/no-literal-string -- a code line
    ...(outcome.choices ? [`turn.choices = ${JSON.stringify(outcome.choices)}`] : []),
    ...worldWriteLines(tx, outcome.worldWrites, locations, entityNames),
    ...mediaWriteLines(outcome.mediaWrites ?? [], world.worldOverview?.mediaList, locations, entityNames),
  ];
  const writes = [
    ...CODE_BOUND_FIELDS.flatMap((field) => {
      const bound = outcome.bounds?.[field];
      return bound === undefined ? [] : [boundLine(tx, field, bound)];
    }),
    ...(outcome.hidden === undefined ? [] : [tx(($) => $.game.codeReport.testRun.hidden, { value: String(outcome.hidden) })]),
    // eslint-disable-next-line i18next/no-literal-string -- a script global name
    ...(outcome.statWrites ?? []).flatMap((write) => statWriteLines('stats', write)),
    ...ownerLines.filter((row) => !row.pending).flatMap((row) => row.lines),
    ...pinLines,
    ...(outcome.traits ?? []).map((entry) => switchLine(tx, '', entry)),
    ...(outcome.entities ?? []).filter((entry) => entry !== personaWrites).flatMap((row) =>
      (row.traits ?? []).map((entry) => switchLine(tx, `${traitWritesPath(row)}.`, entry))),
    ...sceneLines,
    ...paymentLines(outcome.payments ?? [], currencyName, entityNames),
    ...effectWriteLines(outcome.worldWrites?.effects ?? [], effectName, entityNames),
  ];
  const keep = missing ? droppedFilter(missing) : KEEP_DROPPED;
  const dropped = [
    ...droppedLine(tx, 'unknownStats', outcome.unknownStatWrites),
    ...droppedLine(tx, 'switchedOffStats', outcome.disabledStatWrites),
    ...droppedLine(tx, 'unknownPlaceholders', outcome.unknownPlaceholders?.filter(keep.placeholder)),
    ...droppedLine(tx, 'ownerlessPlaceholders', outcome.unknownOwnerPlaceholders?.filter(keep.placeholder)),
    ...droppedLine(tx, 'unknownTraits', outcome.unknownTraits?.filter(keep.trait(null))),
    ...droppedLine(tx, 'acquired', outcome.acquiredWrites),
    ...droppedLine(tx, 'unknownEntities', outcome.unknownEntities?.filter(keep.entity)),
    ...droppedLine(tx, 'unknownLore', outcome.unknownLore),
    // eslint-disable-next-line i18next/no-literal-string -- a code path
    ...droppedLine(tx, 'unknownMemories', outcome.unknownMemories?.map((name) => `memories[${JSON.stringify(name)}]`)),
    ...droppedLine(tx, 'unknownOptions', outcome.unknownOptions),
    ...droppedLine(tx, 'readOnly', outcome.readOnlyWrites),
    ...(outcome.maybeDiary ?? []).map((name) => tx(($) => $.game.codeReport.testRun.maybeDiary, { name })),
    ...(outcome.entities ?? []).flatMap((row) => {
      const { entity, unknownTraits, acquiredWrites } = row;
      const at = (names: string[]) => names.map((name) => `${traitWritesPath(row)}.${name}`);
      // No missing name sits under `owner`, so its unknown traits all stay.
      const kept = row.owner ? () => true : keep.trait(entity);
      return [
        ...droppedLine(tx, 'unknownTraits', unknownTraits && at(unknownTraits.filter(kept))),
        ...droppedLine(tx, 'acquired', acquiredWrites && at(acquiredWrites)),
      ];
    }),
  ];
  return {
    // Applies nothing, so the value lands in the range the run left on itself.
    error: null, value: outcome.value === null || !stat ? null : clampToOwnRange(outcome.value, stat, outcome.bounds), writes,
    ...(pending && {
      pending: [
        ...(personaWrites?.traits ?? []).map((entry) => switchLine(tx, `${entityTraitsPath('')}.`, entry)),
        ...(outcome.placeholders ?? []).filter(isPersonaPin).map((entry) => pinLine(entry, placeholderPathExpression(entry.path, 'persona'))),
        ...ownerLines.filter((row) => row.pending).flatMap((row) => row.lines),
      ],
    }),
    ...assumedField,
    dropped,
    ...(outcome.sentence !== undefined && { sentence: outcome.sentence }),
    unkept: [...pinLines, ...sceneLines],
  };
}
