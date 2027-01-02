// The turn a world's own Anatomy draws: its opening scene, with every effect its items and Skills can have.
import { isDaylight, offeredWeatherKinds } from './weather';
import { backingStatIds } from './currency';
import { entityStatsField, playerEffectLines } from './chipValues/chipValues';
import type { ChipScene } from './chipValues/chipScene';
import { chipValues } from './chipValues/chipValues';
import { layerValues, omitValues, readValue } from './promptValues';
import type { AuthoredWorld } from './chipValues/authoredScene';
import { personaStatOwners, statRequestOwners } from './entityStats';
import { defaultCalendar, openingFold, type OpeningFoldWorld } from './openingState';
import { statMovingItems, statMovingSkills } from './missingEffectsChips';
import { wearableSlots } from './bodies';
import { createStatRequest, keyedScene } from './statRequest';
import { heldSkills, YOU, entityOwner, type SkillPlay } from './skillUse';
import { rollSkillOutcomes, skillHolderName } from './skillOutcomes';
import { skillStatIds, type SkillStats } from './skillPass';
import { skillPlayOf } from './skillPlay';
import { traitForceScope } from './traitRuntime';
import { resolveStatGroupTexts, resolveStatNames } from './resolveWorldNames';
import { playStatWorld } from './statLinks';
import { statsOffFor } from './traitEffects';
import type { PreviewTurn } from './previewValuePool';
import type { Effect, PlayerStat, Skill } from '@/types';

export type PreviewWorld = AuthoredWorld & { effects?: Effect[]; skills?: Skill[] };

/** The opening-scene turn of `world`. `scene` is that same opening as the chips read it, so both name one roll. */
export function worldPreviewTurn(world: PreviewWorld, scene: ChipScene): PreviewTurn {
  const { worldOverview, items = [], currencies = [], effects = [], skills = [] } = world;
  const fold = openingFold(world as OpeningFoldWorld);
  const playWorld = fold.state.ownerTraits.world;
  const calendar = defaultCalendar(worldOverview);
  // eslint-disable-next-line i18next/no-literal-string -- a persona source id, not text
  const persona = { source: 'none' as const };
  const resolve = (text: string) => scene.resolve(text);
  const off = (ownerId: string) => statsOffFor(fold.statsOff, ownerId);
  const names = (stats: PlayerStat[]) => resolveStatNames(stats, resolve);
  const groupTexts = (groups: Parameters<typeof resolveStatGroupTexts>[0]) => resolveStatGroupTexts(groups, resolve);
  const present = scene.entities.filter(({ id }) => scene.presentIds.includes(id));
  const played = personaStatOwners(scene.playedEntities ?? [], fold.entityStats, names, off, groupTexts);
  const { stats: authored } = playStatWorld({ stats: world.stats, statGroups: world.statGroups ?? [], entities: world.entities });
  const globalStats = names(scene.stats);
  const statRequest = createStatRequest(globalStats, {
    textPass: false,
    placement: { groups: groupTexts(world.statGroups ?? []), authored },
    persona: played.find((owner) => owner.id === scene.persona?.entity.id),
    played: played.filter((owner) => owner.id !== scene.persona?.entity.id),
    entities: statRequestOwners(present, fold.entityStats, persona, names, off, groupTexts),
    inSceneIds: scene.presentIds,
    omit: backingStatIds(currencies),
  });

  // As play: a chip that names stats reads each one by its key in the request.
  const [plain, keyed] = [chipValues(scene), chipValues(keyedScene(scene, statRequest))];
  const context = layerValues(omitValues(keyed, (key) => readValue(keyed, key) === readValue(plain, key)), statRequest.context);
  // A Skill's row names its stats wherever they are, not only the ones this opening asks about.
  const ungated = () => new Set<string>();
  const everyStat = createStatRequest(globalStats, {
    played: personaStatOwners(scene.playedEntities ?? [], fold.entityStats, names, ungated, groupTexts),
    entities: statRequestOwners(scene.entities, fold.entityStats, persona, names, ungated, groupTexts),
  }).targets;

  const instances = fold.state.itemInstances ?? [];
  const play: SkillPlay = skillPlayOf({
    skills, persona, entities: scene.entities, present: scene.presentIds, entityStats: fold.entityStats,
    cooldowns: undefined, now: 0, traits: fold.traitState, gateWorld: playWorld,
    grants: {
      traits: traitForceScope(fold.traitState, playWorld), instances, ledger: fold.itemEffects.modifiers, items, effects,
    },
  });
  // Every Skill that can change a stat gets a line, under the first who holds it.
  const holders = [YOU, ...scene.entities.map(({ id }) => entityOwner(id))].map((owner) => ({ owner, held: heldSkills(owner, play) }));
  const skillStats: SkillStats[] = statMovingSkills({ skills, effects, stats: world.stats, entities: world.entities }).map((skill) => ({
    holder: skillHolderName(holders.find(({ held }) => held.some(({ id }) => id === skill.id))?.owner ?? YOU, scene),
    skill: resolve(skill.name).trim(),
    ...skillStatIds(skill, effects),
  }));

  return {
    slots: wearableSlots(scene.equipment?.world ?? {}).map((slot) => slot.name),
    weather: {
      current: fold.state.weather?.current ?? 'clear',
      offered: offeredWeatherKinds(worldOverview.weather, isDaylight(0, calendar)),
      startWeatherSet: false,
    },
    calendar,
    statRequest: { ...statRequest, context },
    statItems: statMovingItems(items).map((item) => resolve(item.name)),
    skillStats,
    ...(skillStats.length && { skillRowStats: everyStat }),
    skills: rollSkillOutcomes(play, { seed: '', turn: 0 }, scene),
    toldActions: [],
    heldEffects: playerEffectLines({ ...scene, effects, modifierLedger: fold.itemEffects.modifiers }),
    present: present.map((entity) => ({ entity, stats: entityStatsField(scene, entity) })),
    moves: [],
  };
}
