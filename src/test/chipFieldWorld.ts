import { encodePlaceholderToken, type PlaceholderMode } from '@/lib/placeholders';
import { phValues } from '@/test/placeholderValues';
import type { RuleWorld } from '@/lib/testBench/rules';
import type { Placeholder, PlaceholderPin } from '@/types';

/** Where one Placeholder is placed: a Chip Field, a reworded or plain value, or a Pin. */
export interface Placed {
  /** What a failing test names. */
  field: string;
  id: string;
}

/**
 * A world with a Chip in every Chip Field, each with a Placeholder of its own, and one Pin of every kind. It also
 * holds each state the editor guard needs: a locked location, an entity with its own traits and stats, a linked
 * stat, a Copy and a regex entry.
 */
export function chipFieldWorld(mode: PlaceholderMode = 'world') {
  const placeholders: Placeholder[] = [];
  const texts: Placed[] = [];
  const values: Placed[] = [];
  const pinTexts: Placed[] = [];
  const pinTargets: Placed[] = [];
  const snapshots: Placed[] = [];

  const mint = (list: Placed[], field: string): string => {
    const id = `ph ${field}`;
    list.push({ field, id });
    placeholders.push({ id, name: field, values: phValues([`${field} one`, `${field} two`]) });
    return id;
  };
  const token = (id: string) => encodePlaceholderToken({ id, mode, placementId: `at ${id}` });
  const chip = (field: string) => token(mint(texts, field));
  const valueChip = (field: string) => token(mint(values, field));
  const snapshot = (field: string) => token(mint(snapshots, field));
  const pin = (kind: string): PlaceholderPin =>
    ({ placeholderId: mint(pinTargets, `${kind} pin target`), value: token(mint(pinTexts, `${kind} pin text`)) });

  const described = (at: string) => ({ name: chip(`${at}.name`), playerDescription: chip(`${at}.playerDescription`), aiDescription: chip(`${at}.aiDescription`) });
  const openings = (at: string) => [{ id: `${at} opening`, text: chip(`${at}.openings`), kind: 'narration' as const }];
  const band = (at: string) => ({ id: `${at} band`, threshold: 50, description: chip(`${at}.descriptors`) });

  const blueprint: Placeholder = { id: 'bp', name: 'Garb', groupId: 'phbp', values: phValues(['robe', 'mail']) };
  const copy: Placeholder = {
    id: 'copy', name: 'Garb', blueprintId: 'bp', values: [],
    valueOverrides: { 'v:robe': { text: { value: valueChip('copy.reworded'), blueprint: snapshot('copy.snapshot') } } },
  };
  // A blueprint counts as used through its Copies, so the Copy needs no chip of its own.
  placeholders.push(blueprint, { id: 'plain', name: 'plain', values: [{ id: 'v:plain', text: valueChip('placeholder.value'), pins: [pin('value')] }] });

  const world: RuleWorld = {
    worldOverview: {
      name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, tags: [], systemPrompt: chip('overview.systemPrompt'), readme: chip('overview.readme'),
      introReadme: chip('overview.introReadme'), openings: openings('overview'),
      promptOverrides: {
        systemPrompt: chip('overview.narrationPrompt'), choicesPrompt: chip('overview.choicesPrompt'),
        statUpdatesPrompt: chip('overview.statUpdatesPrompt'), statUpdatesPromptEnabled: false,
      },
    },
    entities: [{
      id: 'entity', ...described('entity'), strangerName: chip('entity.strangerName'), aliases: [chip('entity.aliases')],
      strangerDescription: chip('entity.strangerDescription'), aiSummary: chip('entity.aiSummary'), imageTags: chip('entity.imageTags'),
      pronouns: chip('entity.pronouns'), relationships: [{ targetId: 'other', label: chip('entity.relationships') }],
      openings: openings('entity'),
      placeholders: [copy],
      traits: [{ id: 'own-trait', ...described('own trait'), modifiers: [], placeholderPins: [pin('own trait')] }],
      traitGroups: [{ id: 'own-trait-group', ...described('own trait group'), parentId: null }],
      stats: [{
        id: 'own-stat', name: chip('own stat.name'), type: 'number', description: chip('own stat.description'), min: 0, max: 100,
        regen: 0, descriptors: [{ ...band('own stat'), placeholderPins: [pin('own stat band')] }],
      }],
      statGroups: [{ id: 'own-stat-group', name: chip('own stat group.name'), aiDescription: chip('own stat group.aiDescription'), parentId: null }],
      statLinks: [{
        id: 'link', originalId: 'original', kind: 'stat', originalName: 'Trust', groupId: null,
        overrides: {
          original: {
            description: { value: chip('stat link.description'), blueprint: snapshot('stat link.description snapshot') },
            descriptors: {
              value: [{ ...band('stat link'), placeholderPins: [pin('stat link band')] }],
              blueprint: [{ id: 'old band', threshold: 50, description: snapshot('stat link.descriptors snapshot') }],
            },
          },
        },
      }],
      traitLinks: [{
        id: 'trait-link', originalId: 'oath', kind: 'trait', originalName: 'Oath', groupId: null,
        overrides: { oath: { placeholderPins: { value: [pin('trait link')], blueprint: [] } } },
      }],
    }],
    items: [{
      id: 'item', ...described('item'), unidentifiedName: chip('item.unidentifiedName'),
      unidentifiedDescription: chip('item.unidentifiedDescription'), aiSummary: chip('item.aiSummary'), imageTags: chip('item.imageTags'),
      modifiers: [], equipRequires: [],
    }],
    locations: [
      {
        id: 'harbor', ...described('location'), aiSummary: chip('location.aiSummary'), description: chip('location.description'),
        lockedText: chip('location.lockedText'), imageTags: chip('location.imageTags'), openings: openings('location'),
        unlockedWhen: [{ all: [{ kind: 'trait', id: 'trait', name: 'Sworn' }] }], placeholderPins: [pin('location')], isStarting: true,
      },
      { id: 'fen', name: 'Fen' },
    ],
    connections: [{ id: 'road', a: 'harbor', b: 'fen', aToB: { hint: chip('connection.aToB') }, bToA: { hint: chip('connection.bToA') } }],
    traits: [{ id: 'trait', ...described('trait'), modifiers: [], placeholderPins: [pin('trait')] },
      // Only a Blueprint trait can be linked.
      { id: 'oath', name: 'Oath', modifiers: [], groupId: 'tbp' }],
    traitGroups: [{ id: 'tbp', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'trait-group', ...described('trait group'), parentId: null }],
    stats: [
      {
        id: 'stat', name: chip('stat.name'), type: 'number', description: chip('stat.description'), min: 0, max: 100, regen: 0,
        descriptors: [{ ...band('stat'), placeholderPins: [pin('stat band')] }],
      },
      { id: 'original', name: 'Trust', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], groupId: 'sbp' },
    ],
    statGroups: [
      { id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' },
      { id: 'stat-group', name: chip('stat group.name'), aiDescription: chip('stat group.aiDescription'), parentId: null },
    ],
    dictionaries: [{
      id: 'book', name: 'Book', entries: [
        { id: 'entry', name: chip('entry.name'), key: [chip('entry.key')], secondaryKeys: [chip('entry.secondaryKeys')], value: chip('entry.value') },
        { id: 'regex', name: 'Regex', key: [chip('regex entry.key')], value: 'Lore.', useRegex: true },
      ],
    }],
    statUpdates: [],
    placeholderGroups: [{ id: 'phbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    options: [{
      id: 'option', name: 'Hard Mode', type: 'boolean', default: false, shownToPlayer: true, midGame: false, onPins: [pin('world option')],
    }],
    placeholders,
  };

  return { world, texts, values, pinTexts, pinTargets, snapshots };
}
