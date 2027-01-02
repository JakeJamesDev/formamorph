// The exact text of each page the field tables render, one filled fixture per type and variant.
import { describe, expect, it } from 'vitest';
import editorCatalog from '@/i18n/locales/en/editor.json';
import { QUOTE_SWATCHES } from '@/lib/coref/speakerPalette';
import { blankItem } from '@/lib/items';
import type {
  Connection, Dictionary, DictionaryEntry, Effect, Entity, EntityRoutine, GameLocation, Tool, ToolHandler, Trait, Requirement, WorldOption,
  WorldOverview,
  EffectModifierRow, Item, Opening, Skill, Stat, TraitRow,
} from '@/types';
import type { WorldItemKind } from '../helpWorldSource';
import { buildWorldIndex } from '../worldIndex';
import { BOOK_ENTRY_CAP, BOOK_FIELDS } from './bookFields';
import { ENTRY_FIELDS } from './dictionaryFields';
import { DELETED, valueName } from './optionFields';
import { EFFECT_FIELDS, STACK_WORDS } from './effectFields';
import { ENTITY_FIELDS, quoteColorName } from './entityFields';
import { printedFields, type FieldTable } from './fieldTable';
import { LOCATION_FIELDS } from './locationFields';
import { SKILL_FIELDS, SKILL_TARGET_WORDS, SKILL_WHERE_WORDS } from './skillFields';
import { isSkip } from './skips';
import { TRAIT_FIELDS } from './traitFields';
import type { WorldIndexInput } from './worldLists';

const CONDITION: Requirement[] = [{ all: [{ kind: 'trait', id: 'brave' }] }];

const RULED = [{ data: 'data:,p', requires: CONDITION }];

const ROUTINE: Required<EntityRoutine> = {
  id: 'r1', name: 'Routine 1', requires: CONDITION, traversable: ['quay'],
  starts: [
    {
      id: 's1', place: 'gate', weight: 3, schedule: [
        { id: 'a', time: { start: 1200, end: 240 }, strict: true, action: { kind: 'patrol', stops: [{ place: 'gate', idle: 5 }, { place: 'mill', idle: 10 }] } },
        { id: 'b', time: { start: 300, end: 360 }, action: { kind: 'wander', places: [{ place: 'mill', weight: 2 }, { place: 'quay', weight: 1 }], idle: 15 } },
        { id: 'c', time: { start: 360, end: 420 }, action: { kind: 'away' } },
        { id: 'd', time: 'allDay', action: { kind: 'stay', place: 'gate' } },
      ],
    },
    { id: 's2', place: 'quay', weight: 1, schedule: [], beginsFollowing: true },
  ],
};

const OPENINGS: Opening[] = [
  { id: 'op1', name: 'gate_night', text: 'The gate is shut.\n\nYou knock.', kind: 'narration', time: 'night', weather: 'rain' },
  { id: 'op2', text: 'I wait by the wall.', kind: 'action', self: true },
];
const PIN = { placeholderId: 'sky', value: 'old spelling', valueId: 'v1' };
const HERS = { id: 'hers', name: 'Hers', modifiers: [] };
const KEEPS: Stat = { id: 'resolve', name: 'Resolve', type: 'number', min: 0, max: 5, regen: 0, description: '', descriptors: [] };

const MARA: Required<Entity> = {
  id: 'mara', name: 'Mara', aliases: ['Em'], pronouns: 'she/her', quoteColor: 'teal', persona: true, personaOnly: false, customPersona: false,
  body: { kind: 'none' }, type: 'Keeper', strangerName: 'A Figure', strangerDescription: 'A shape at the gate.',
  playerDescription: 'A widow.', aiDescription: 'She keeps the gate.', aiSummary: 'The gatekeeper.', images: RULED, tags: ['guard'], imageTags: 'woman',
  sound: { name: 'bell', data: 'data:,x', type: 'audio/wav' }, model: { name: 'mara', data: 'data:,x', type: 'audio/wav' }, vrmPick: { kind: 'world', id: 'v' },
  locations: [], enabledWhen: CONDITION, kind: 'unique', routines: [ROUTINE], knownIn: ['mill'], onMap: 'never',
  relationships: [{ targetId: 'bram', label: 'brother' }], groupId: 'folk', order: 2, placeholders: [], openings: OPENINGS, openingWeights: { op1: 3 },
  traits: [HERS], traitGroups: [], traitLinks: [{ id: 'l1', originalId: 'brave', kind: 'trait', originalName: 'Brave', groupId: null }],
  traitPlacement: { groupId: null, order: 1 }, stats: [KEEPS], statGroups: [],
  statLinks: [{ id: 'l2', originalId: 'nerve', kind: 'stat', originalName: 'Nerve', groupId: null }],
  statPlacement: { groupId: null, order: 1 }, sharedPlaceholders: [], blueprints: [], locationRefs: [], link: undefined as unknown as Required<Entity>['link'],
  skills: ['mend', 'lost'],
};

const GATE: Required<GameLocation> = {
  id: 'gate', name: 'North Gate', playerDescription: 'A tall gate.', aiDescription: 'The gate creaks.', aiSummary: 'A gate.', description: 'Old text.',
  images: RULED, imageTags: 'gate', ambientSound: { name: 'wind', data: 'data:,x', type: 'audio/wav' }, isStarting: true, parentId: 'mill', sheltered: true,
  enabledWhen: CONDITION, unlockedWhen: CONDITION, lockedText: 'Barred.', canvasPosition: { x: 1, y: 2 }, placeholderPins: [PIN],
  openings: OPENINGS.slice(0, 1), openingWeights: { op1: 2 },
};

const PLACES: GameLocation[] = [GATE, { id: 'mill', name: 'Old Mill' }, { id: 'quay', name: 'Quay' }];

const PATHS: Connection[] = [
  { id: 'c1', a: 'gate', b: 'quay', aToB: { hint: 'down the steps' }, bToA: { hint: 'up the steps' } },
  { id: 'c2', a: 'mill', b: 'gate', aToB: { hint: 'along the race' }, distance: 'far' },
];

const BRAVE: Required<Trait> = {
  id: 'brave', name: 'Brave', playerDescription: 'You stand firm.', aiDescription: 'They do not flinch.', groupId: 'nerve', isDefault: true, order: 1,
  playerToggle: true, placeholderPins: [PIN], requires: [{ all: [{ kind: 'playingAs', id: 'mara' }] }], mode: 'alwaysOn', morphPins: [{ name: 'Fat', value: 0.5 }],
  colorPins: [{ channel: 'hair', color: '#112233' }],
  scripts: [{ id: 's', timing: 'before', code: 'return 1;' }],
  modifiers: [
    { id: 'm1', kind: 'stat', statId: 'grit', facet: 'value', amount: 5 },
    { id: 'm2', kind: 'stat', statId: 'grit', facet: 'regen', amount: -2, regenUnit: 'days', duration: { kind: 'time', hours: 1 } },
    { id: 'm3', kind: 'trait', traitId: 'calm' },
    { id: 'm4', kind: 'effect', effectId: 'venom' },
    { id: 'm5', kind: 'body', pick: { kind: 'none' } },
  ],
};

const ENTRY: Required<DictionaryEntry> = {
  id: 'tide', name: 'Tide', key: ['tide', 'ebb'], value: 'The tide turns at noon.', enabled: false, constant: true, secondaryKeys: ['moon'],
  secondaryAll: true, secondaryExclude: true, useRegex: true, matchWholeWords: true, caseSensitive: true, recursive: true, position: 'before',
  scanDepth: 3, priority: 1, tokenBudget: 100, extensions: { a: 1 },
};

const VENOM: Required<Effect> = {
  id: 'venom', name: 'Venom', description: 'Burns the blood.', duration: { kind: 'time', hours: 8 }, stackMode: 'stack', maxCopies: 3, perSource: true,
  modifiers: [
    { id: 'e1', kind: 'stat', statId: 'grit', facet: 'regen', amount: -2, regenUnit: 'days' },
    { id: 'e2', kind: 'trait', traitId: 'calm' },
    { id: 'e3', kind: 'body', pick: { kind: 'none' } },
  ],
  hidden: true, tags: ['poison', 'curse'], tellNarrator: false, scripts: [{ id: 't', timing: 'eachTurn', name: 'Sting', code: 'return 2;' }],
  groupId: 'ills', order: 1,
};

const MEND: Required<Skill> = {
  id: 'mend', name: 'Mend', description: 'Closes a cut.', aiDescription: 'Knits the skin.', cost: { statId: 'grit', amount: 3 }, cooldown: 2,
  requires: CONDITION, target: 'allies', where: 'outOfCombat', successChance: 75,
  rows: [
    { id: 'k1', kind: 'stat', statId: 'grit', facet: 'value', amount: 5 },
    { id: 'k2', kind: 'stat', statId: 'grit', facet: 'max', amount: -1, on: 'user' },
    { id: 'k3', kind: 'effect', effectId: 'venom', power: 2 },
    { id: 'k4', kind: 'removeEffects', pick: { kind: 'effect', effectId: 'venom' }, on: 'user' },
    { id: 'k5', kind: 'removeEffects', pick: { kind: 'tag', tag: 'poison' } },
  ],
  scripts: [{ id: 'u', timing: 'used', name: 'Glow', code: 'return 3;' }], groupId: 'arts', order: 1,
};

const BOOK: Required<Dictionary> = {
  id: 'b', name: 'Lore', description: 'Tides and oaths.', enabled: false, tags: ['sea'], thumbnail: null, entries: [],
  placeholders: [{ id: 'moon', name: 'Moon', values: [{ id: 'v1', text: 'full' }] }], sharedPlaceholders: [], link: undefined as unknown as Required<Dictionary>['link'],
};

const overview = (patch: Partial<WorldOverview> = {}): WorldOverview =>
  ({
    name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [], weather: { allowed: ['clear', 'rain'] },
    vrmStore: { v: { name: 'Mara Rig' } } as unknown as WorldOverview['vrmStore'], ...patch,
  });

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput => ({
  worldOverview: overview(),
  stats: [
    { id: 'grit', name: 'Grit', type: 'number', min: 0, max: 10, regen: 0, description: '', descriptors: [] },
    { id: 'nerve', name: 'Nerve', type: 'number', min: 0, max: 100, regen: 0, description: '', descriptors: [], groupId: 'bp' },
  ],
  statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
  traitGroups: [{ id: 'nerve', name: 'Nerves', parentId: null }],
  bodies: [{ id: 'tall', name: 'Tall', entries: [], backdrop: { kind: 'plain' }, aspect: 1 }],
  placeholders: [{ id: 'sky', name: 'Sky', values: [{ id: 'v1', text: 'full' }] }],
  locations: PLACES, connections: PATHS, entities: [MARA], traits: [BRAVE], effects: [VENOM], skills: [MEND],
  dictionaries: [{ id: 'b', name: 'Lore', entries: [ENTRY] }], ...patch,
});

const pageOf = (input: WorldIndexInput, worldKind: WorldItemKind, id: string): string =>
  buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind, id, name: id }).map((section) => section.markdown).join('\n\n');

describe('a filled entity', () => {
  it('reads a Unique one tab by tab', () => {
    expect(pageOf(world(), 'entity', 'mara')).toMatchInlineSnapshot(`
      "# Mara

      Entity

      ### Profile
      Persona: Playable · Type: Keeper · Pronouns: she/her · Aliases: Em · Quote Color: Teal · Stranger Name: A Figure · Avatar: Mara Rig

      **Tags:** guard

      **Relationships:**
      - Unknown Entity’s Role: brother

      **Visibility Rules:**
      - Image 1: Mara has Brave

      ### Descriptions
      **Player Description:** A widow.

      **AI Description:** She keeps the gate.

      **AI Summary:** The gatekeeper.

      **Stranger Description:** A shape at the gate.

      ### Items
      Body: None

      **Starting Items:** none

      ### Skills
      Skills: Mend, a deleted Skill

      ### Presence
      Unique · On Map: Never

      **Enabled:** Mara has Brave

      **Can Be At:**
      - North Gate: begins here (75%); patrols here (20:00 – 04:00); stays here (The rest of the day)
      - Quay: begins here (25%); wanders here (05:00 – 06:00); can be led here

      **Known In:** Old Mill

      **Routine:** Routine 1

      **Requires:** Mara has Brave

      **Starts:**
      - North Gate, 75% chance
        - 20:00 – 04:00: patrols North Gate (idle 5 min), Old Mill (idle 10 min) (Locked)
        - 05:00 – 06:00: wanders Old Mill (weight 2), Quay (weight 1) · idle 15 min
        - 06:00 – 07:00: is away
        - The rest of the day: stays at North Gate
      - Quay, 25% chance, Follows the Player

      **Can Also Go:** Only Quay

      ### Traits
      **Own:** Hers

      **Linked:**
      - Brave: no changes

      ### Stats
      **Own:** Resolve

      **Linked:**
      - Nerve: no changes

      ### Placeholders
      None

      ### Openings
      **gate_night** · Narration · Time: Night · Weather: Rain · Weight: 3
      The gate is shut.

      You knock.

      **Opening 2** ("I wait by the wall.") · Player Action · Time: World Default · Weather: World Default · Weight: 1 · Self
      I wait by the wall."
    `);
  });

  it('reads a Generic one', () => {
    expect(pageOf(world({ entities: [{ ...MARA, kind: 'generic' }] }), 'entity', 'mara')).toMatchInlineSnapshot(`
      "# Mara

      Entity

      ### Profile
      Persona: Playable · Type: Keeper · Pronouns: she/her · Aliases: Em · Quote Color: Teal · Stranger Name: A Figure · Avatar: Mara Rig

      **Tags:** guard

      **Relationships:**
      - Unknown Entity’s Role: brother

      **Visibility Rules:**
      - Image 1: Mara has Brave

      ### Descriptions
      **Player Description:** A widow.

      **AI Description:** She keeps the gate.

      **AI Summary:** The gatekeeper.

      **Stranger Description:** A shape at the gate.

      ### Items
      Body: None

      **Starting Items:** none

      ### Skills
      Skills: Mend, a deleted Skill

      ### Presence
      Generic · On Map: Never

      **Enabled:** Mara has Brave

      **Can Be At:**
      - North Gate: begins here; patrols here (20:00 – 04:00); stays here (The rest of the day)
      - Quay: begins here; wanders here (05:00 – 06:00)

      **Known In:** Old Mill

      **Routine:** Routine 1

      **Requires:** Mara has Brave

      **Starts:**
      - North Gate
        - 20:00 – 04:00: patrols North Gate (idle 5 min), Old Mill (idle 10 min)
        - 05:00 – 06:00: wanders Old Mill (weight 2), Quay (weight 1) · idle 15 min
        - 06:00 – 07:00: is away
        - The rest of the day: stays at North Gate
      - Quay

      ### Traits
      **Own:** Hers

      **Linked:**
      - Brave: no changes

      ### Stats
      **Own:** Resolve

      **Linked:**
      - Nerve: no changes

      ### Placeholders
      None

      ### Openings
      **gate_night** · Narration · Time: Night · Weather: Rain · Weight: 3
      The gate is shut.

      You knock.

      **Opening 2** ("I wait by the wall.") · Player Action · Time: World Default · Weather: World Default · Weight: 1 · Self
      I wait by the wall."
    `);
  });

  it('reads one with no kind by its locations, with no Quote Color of its own', () => {
    const plain: Entity = { id: 'bram', name: 'Bram', locations: ['mill'], knownIn: 'nowhere', quoteColor: 'not-a-swatch' };
    expect(pageOf(world({ entities: [plain] }), 'entity', 'bram')).toMatchInlineSnapshot(`
      "# Bram

      Entity

      ### Profile
      Persona: Cast

      ### Items
      Body: Default (Tall)

      **Starting Items:** none

      ### Presence
      On Map: Always

      **Enabled:** none

      **Locations:** Old Mill

      **Known In:** nowhere

      ### Placeholders
      None"
    `);
  });

  it('names each Quote Color as the editor does', () => {
    const named = editorCatalog.entityFields.quoteSwatches;
    expect(QUOTE_SWATCHES.map(quoteColorName)).toEqual(QUOTE_SWATCHES.map((key) => named[key]));
  });
});

describe('a filled location', () => {
  it('reads tab by tab, each Connection from its own end', () => {
    expect(pageOf(world(), 'location', 'gate')).toMatchInlineSnapshot(`
      "# North Gate

      Location

      ### Details
      Starting Location · Inside: Old Mill · Sheltered

      **Player Description:** A tall gate.

      **AI Description:** The gate creaks.

      **AI Summary:** A gate.

      ### Presence
      **Enabled:** Brave is active

      **Unlocked:** Brave is active

      **Locked Text:** Barred.

      **Entities Here:**
      - Mara: begins here (75%); patrols here (20:00 – 04:00); stays here (The rest of the day)

      ### Connections
      **Connections:**
      - Quay: Travel Both Ways, Distance Nearby
        - Travel Hint to Quay: down the steps
        - Travel Hint to North Gate: up the steps
      - Old Mill: Travel To Here, Distance Far
        - Travel Hint to North Gate: along the race

      ### Items
      **Starting Items:** none

      ### Media
      **Visibility Rules:**
      - Image 1: Brave is active

      ### Pins
      **Placeholder Pins:**
      - Sky = "full"

      ### Openings
      **gate_night** · Narration · Time: Night · Weather: Rain · Weight: 2
      The gate is shut.

      You knock."
    `);
  });
});

describe('a filled trait', () => {
  it('reads tab by tab, with its stat rows', () => {
    expect(pageOf(world(), 'trait', 'brave')).toMatchInlineSnapshot(`
      "# Brave

      Trait

      ### Details
      **Player Description:** You stand firm.

      **AI Description:** They do not flinch.

      **Used by:**
      - Entity Mara (links it)
      - Entity Mara (Enabled)
      - Entity Mara (Routine 1, Requires)
      - Entity Mara (Visibility Rule of Image 1)
      - Location North Gate (Enabled)
      - Location North Gate (Unlocked)
      - Location North Gate (Visibility Rule of Image 1)
      - Skill Mend (Requirements)

      ### Availability
      On by default · Player can switch it · Always on

      **Requires:** the player is Mara

      **Group:** Nerves

      Pick Count: Any

      **Members:** Brave

      ### Modifiers
      - Grit: +5
      - Grit Regen: -48 per day
      - Trait a deleted trait
      - Effect Venom
      - Body None

      ### Appearance
      **Sliders:**
      - Fat: Set To 0.5

      **Colors:**
      - Hair: Set To #112233

      ### Pins
      **Placeholder Pins:**
      - Sky = "full"

      ### Scripts
      **Script (before):**
      \`\`\`js
      return 1;
      \`\`\`"
    `);
  });

  it('names its owner, and reads a row’s stat from the owner unless the row names the global one', () => {
    const own = { id: 'grit', name: 'Her Grit', type: 'number', min: 0, max: 10, regen: 0, description: '', descriptors: [] } as const;
    const trait: Trait = {
      id: 'firm', name: 'Firm', mode: 'hidden', modifiers: [
        { id: 'm1', kind: 'stat', statId: 'grit', facet: 'value', amount: 1 },
        { id: 'm2', kind: 'stat', statId: 'grit', facet: 'max', amount: 2, target: 'global' },
      ],
    };
    const owner: Entity = { id: 'ana', name: 'Ana', stats: [{ ...own, descriptors: [] }], traits: [trait] };
    expect(pageOf(world({ entities: [owner] }), 'trait', 'firm')).toMatchInlineSnapshot(`
      "# Firm

      Trait of Ana

      ### Details
      **Used by:**
      No Condition, row or link names it.

      ### Availability
      Hidden

      **Requires:** none

      ### Modifiers
      - Her Grit: +1
      - Max Grit: +2

      ### Pins
      **Placeholder Pins:** none"
    `);
  });

  it('says None with no rows', () => {
    expect(pageOf(world({ traits: [{ id: 'calm', name: 'Calm', modifiers: [] }] }), 'trait', 'calm')).toMatchInlineSnapshot(`
      "# Calm

      Trait

      ### Details
      **Used by:**
      - Effect Venom (gives it)

      ### Availability
      **Requires:** none

      ### Modifiers
      None

      ### Pins
      **Placeholder Pins:** none"
    `);
  });
});

describe('a filled dictionary entry', () => {
  const entryPage = (entry: DictionaryEntry, book: Partial<Dictionary> = {}) =>
    pageOf(world({ dictionaries: [{ id: 'b', name: 'Lore', entries: [entry], ...book }] }), 'dictionary', 'tide');

  it('reads tab by tab', () => {
    expect(entryPage(ENTRY, { enabled: false })).toBe([
      '# Tide', '', 'Entry in Lore', '',
      '### Details', 'Off · Whole Words: on · Case-Sensitive: on · Book off', '',
      '**Trigger Keywords:** tide, ebb', '', '**Value:** The tide turns at noon.', '',
      '### Matching', 'Always Inject: on · Regex: on · Recursive: on · Scan Depth: 3 · Position: Background · Require All: on · Exclude: on', '',
      '**Secondary Keywords:** moon',
    ].join('\n'));
  });

  it('states each setting left at its default, and no secondary switch without secondary keywords', () => {
    const page = entryPage({ id: 'tide', name: 'Tide', key: ['tide'], value: 'Noon.' });
    expect(page).toContain('### Details\nWhole Words: off · Case-Sensitive: off\n');
    expect(page.split('### Matching\n')[1]).toBe('Always Inject: off · Regex: off · Recursive: off · Scan Depth: All history · Position: Foreground');
  });

  it('states a secondary switch that is off', () => {
    expect(entryPage({ ...ENTRY, secondaryAll: false, secondaryExclude: false })).toContain('Require All: off · Exclude: off');
  });
});

describe('a filled dictionary', () => {
  const dictionaryPage = (book: Dictionary) => pageOf(world({ dictionaries: [book] }), 'book', book.id);
  const entries = (count: number): DictionaryEntry[] => Array.from({ length: count }, (_, at) => ({ id: `e${at}`, name: `Entry ${at}`, key: [], value: '' }));

  it('reads tab by tab, an entry by its first keyword and marked when off', () => {
    expect(dictionaryPage({ ...BOOK, entries: [...entries(1), { id: 'k', name: '', key: ['ashen pact'], value: '', enabled: false }] })).toBe([
      '# Lore', '', 'Dictionary', '',
      '### Details', 'Off', '', '**Description:** Tides and oaths.', '',
      '**Entries:**', '- Entry 0', '- ashen pact (off)', '',
      '### Placeholders', '- Moon (Variable): "full"',
    ].join('\n'));
  });

  it('says None for no entries and no placeholders, and nothing for no description', () => {
    expect(dictionaryPage({ id: 'b', name: 'Lore', entries: [] })).toBe('# Lore\n\nDictionary\n\n### Details\n**Entries:** None\n\n### Placeholders\nNone');
  });

  it.each([
    [BOOK_ENTRY_CAP, undefined],
    [BOOK_ENTRY_CAP + 1, 'and 1 more entry'],
    [BOOK_ENTRY_CAP + 3, 'and 3 more entries'],
  ])('cuts %i entry names with a count', (count, line) => {
    const page = dictionaryPage({ id: 'b', name: 'Lore', entries: entries(count) });
    expect(page).toContain(`- Entry ${BOOK_ENTRY_CAP - 1}\n`);
    expect(page).not.toContain(`- Entry ${BOOK_ENTRY_CAP}\n`);
    expect(/- (and \d+ more [a-z]+)/.exec(page)?.[1]).toBe(line);
  });
});

const option = <T extends WorldOption>(value: T) => pageOf(world({ options: [value] }), 'option', value.id);
const base = { shownToPlayer: false, midGame: true, playerDescription: 'How hard it is.' };

const ROPE = blankItem('rope');
const FILLED = {
  items: [{ ...ROPE, name: 'Rope', slotRule: { mode: 'either' as const, slotIds: ['hand', 'back'] } }],
  slots: [{ id: 'hand', name: 'Hand' }, { id: 'back', name: 'Back' }],
};

describe('a World Option of each type', () => {
  it('choice: each value with its pins, stat changes and Starting Items, or one line when it has none', () => {
    expect(pageOf(world({
      ...FILLED,
      options: [{
        id: 'o', name: 'Harshness', type: 'choice', ...base, default: 'hard',
        values: [
          { id: 'soft', name: 'Soft', modifiers: [], placeholderPins: [], placements: [] },
          {
            id: 'hard', name: 'Hard', placeholderPins: [PIN],
            modifiers: [
              { id: 'm1', kind: 'stat', statId: 'grit', facet: 'value', amount: 5 },
              { id: 'm2', kind: 'stat', statId: 'grit', facet: 'regen', amount: -2, regenUnit: 'days' },
              { id: 'm3', kind: 'stat', statId: 'resolve', ownerId: 'mara', facet: 'max', amount: 3 },
            ],
            placements: [
              { id: 'p1', where: { kind: 'you' }, quantity: 2, source: { kind: 'item', itemId: 'rope' } },
              { id: 'p2', where: { kind: 'entity', id: 'mara' }, quantity: 1, hidden: true, equipped: true, slotId: 'back', source: { kind: 'item', itemId: 'rope' } },
              { id: 'p3', where: { kind: 'location', id: 'mill' }, quantity: 1, source: { kind: 'item', itemId: 'gone' } },
            ],
          },
          { id: 'mild', name: 'Mild', placeholderPins: [PIN] },
        ],
      }],
    }), 'option', 'o')).toMatchInlineSnapshot(`
      "# Harshness

      World Option (choice) · Hidden · Player can change it in play

      **Player Description:** How hard it is.

      **Values:**
      - Soft: no Placeholder Pins, stat changes or Starting Items
      - Hard (default)
        - Placeholder Pins:
          - Sky = "full"
        - Stat Changes:
          - Grit Starting Value: +5
          - Grit Regen: -48 per day
          - Max Resolve of Mara: +3
        - Starting Items:
          - Rope: 2 (Recipient: You)
          - Rope: 1 (Recipient: Mara, Hidden, Equipped, Slot: Back)
          - Unnamed Item: 1 (Recipient: Old Mill)
      - Mild
        - Placeholder Pins:
          - Sky = "full"
        - Stat Changes: none
        - Starting Items: none"
    `);
  });

  it('boolean: both states, the empty one on one line', () => {
    expect(option({
      id: 'o', name: 'Night', type: 'boolean', ...base, default: true,
      onModifiers: [{ id: 'm1', kind: 'stat', statId: 'grit', facet: 'min', amount: 1 }],
    })).toMatchInlineSnapshot(`
      "# Night

      World Option (boolean) · Hidden · Player can change it in play

      **Player Description:** How hard it is.

      **Default:** On

      **Values:**
      - On
        - Placeholder Pins: none
        - Stat Changes:
          - Min Grit: +1
        - Starting Items: none
      - Off: no Placeholder Pins, stat changes or Starting Items"
    `);
  });

  it('boolean: pins and Starting Items of the Off state', () => {
    expect(pageOf(world({
      ...FILLED,
      options: [{
        id: 'o', name: 'Night', type: 'boolean', ...base, default: false,
        offPins: [PIN],
        offPlacements: [{ id: 'p1', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'rope' } }],
      }],
    }), 'option', 'o')).toMatchInlineSnapshot(`
      "# Night

      World Option (boolean) · Hidden · Player can change it in play

      **Player Description:** How hard it is.

      **Default:** Off

      **Values:**
      - On: no Placeholder Pins, stat changes or Starting Items
      - Off
        - Placeholder Pins:
          - Sky = "full"
        - Stat Changes: none
        - Starting Items:
          - Rope: 1 (Recipient: You)"
    `);
  });

  it('number: the step, 1 when unset', () => {
    const days = { id: 'o', name: 'Days', type: 'number' as const, ...base, min: 1, max: 9, default: 3 };
    expect(option({ ...days, step: 2 })).toMatchInlineSnapshot(`
      "# Days

      World Option (number) · Hidden · Player can change it in play

      **Player Description:** How hard it is.

      **Range:** 1 to 9, step 2, default 3"
    `);
    expect(option(days)).toContain('**Range:** 1 to 9, step 1, default 3');
  });

  it('uses the editor\u2019s words for an unnamed value and a deleted target', () => {
    const words = editorCatalog.useWorldOptionsAdapter;
    expect(DELETED).toEqual(words.deletedOne);
    const unnamed = { name: '' };
    expect(valueName(unnamed, [unnamed])).toBe(words.valueNumbered.replace('{{number}}', '1'));
  });

  it('names an unnamed value, the editor\u2019s step and default, and no id for a recipient that is gone', () => {
    expect(option({
      id: 'o', name: 'Harshness', type: 'choice', ...base, default: 'b',
      values: [{ id: 'a', name: 'Soft' }, { id: 'b', name: '' }],
    })).toContain('- Value 2 (default): no Placeholder Pins');
    expect(option({ id: 'o', name: 'Days', type: 'number', ...base, min: 0, max: 10, step: 1.6, default: 3 }))
      .toContain('**Range:** 0 to 10, step 2, default 4');
    expect(option({
      id: 'o', name: 'Night', type: 'boolean', ...base, default: false,
      onPlacements: [{ id: 'p1', where: { kind: 'entity', id: 'gone-entity' }, quantity: 1, source: { kind: 'item', itemId: 'gone' } }],
    })).toContain('- Unnamed Item: 1 (Recipient: not set)');
  });

  it('preset: each row by name, marked where it cannot apply', () => {
    expect(pageOf(world({
      options: [
        { id: 'size', name: 'Size', type: 'choice', shownToPlayer: true, midGame: false, default: 'small', values: [{ id: 'small', name: 'Small' }, { id: 'big', name: 'Big' }] },
        { id: 'night', name: 'Night', type: 'boolean', shownToPlayer: false, midGame: false, default: false },
        {
          id: 'o', name: 'Start', type: 'preset', mode: 'snapshot', playerDescription: 'A quick setup.',
          values: [
            {
              id: 'v', name: 'Ranger', description: 'Lives outside.',
              rows: [
                { kind: 'option', optionId: 'size', value: 'big' },
                { kind: 'option', optionId: 'night', value: true },
                { kind: 'trait', traitId: 'brave', on: true },
                { kind: 'trait', traitId: 'hers', ownerId: 'mara', on: false },
                { kind: 'persona', entityId: 'mara' },
                { kind: 'location', locationId: 'mill' },
              ],
            },
            {
              id: 'w', name: 'Broken', description: '',
              rows: [
                { kind: 'option', optionId: 'gone', value: 'x' },
                { kind: 'option', optionId: 'size', value: 'gone' },
                { kind: 'trait', traitId: 'gone', on: true },
                { kind: 'persona', entityId: 'gone' },
                { kind: 'location', locationId: 'gone' },
              ],
            },
            { id: 'x', name: 'Empty', description: '', rows: [] },
          ],
        },
      ],
    }), 'option', 'o')).toMatchInlineSnapshot(`
      "# Start

      World Option (preset) · Resets unset Options and traits to the defaults

      **Player Description:** A quick setup.

      **Values:**
      - Ranger: Lives outside.
        - Size: Big
        - Night: On (can't apply)
        - Trait Brave: On (can't apply)
        - Trait Hers of Mara: Off
        - Persona: Mara
        - Starting Location: Old Mill (can't apply)
      - Broken
        - a deleted Option
        - Size (can't apply)
        - a deleted trait
        - a deleted persona
        - a deleted location
      - Empty"
    `);
  });
});

const TOOL: Tool = {
  id: 't', name: 'lookup_lore', description: 'Reads lore.', offeredTo: ['narration'], callLimit: 2, emptyResult: 'Nothing.', intents: ['World'],
  params: [
    { name: 'topic', type: 'enum', description: 'What to read', required: true, options: ['tide', 'gate'] },
    { name: 'note', type: 'string', description: '', required: false, options: [] },
  ],
  handler: { kind: 'lookup', source: 'dictionary', param: 'topic', returns: 'full' },
};
const tool = (handler: ToolHandler) => pageOf(world({ tools: [{ ...TOOL, handler }] }), 'tool', 't');

describe('a World Tool of each handler', () => {
  it('lookup, with its parameters', () => {
    expect(tool(TOOL.handler)).toMatchInlineSnapshot(`
      "# lookup_lore

      World Tool · Offered To: narration · Call Limit: 2

      **Description:** Reads lore.

      **Parameters:**
      - topic (enum, required): What to read
        - Allowed Values: tide, gate
      - note (string)

      **Looks Up:** dictionary by topic, full text

      **Empty Result:** Nothing."
    `);
  });

  it('template', () => {
    expect(tool({ kind: 'template', body: 'The {topic}.' })).toMatchInlineSnapshot(`
      "# lookup_lore

      World Tool · Offered To: narration · Call Limit: 2

      **Description:** Reads lore.

      **Parameters:**
      - topic (enum, required): What to read
        - Allowed Values: tide, gate
      - note (string)

      **Template:**
      \`\`\`js
      The {topic}.
      \`\`\`

      **Empty Result:** Nothing."
    `);
  });

  it('script at the call, which has no Reply or Stack Calls', () => {
    expect(tool({ kind: 'script', code: 'return 1;', reply: 'Unused.', stack: true })).toMatchInlineSnapshot(`
      "# lookup_lore

      World Tool · Offered To: narration · Call Limit: 2

      **Description:** Reads lore.

      **Parameters:**
      - topic (enum, required): What to read
        - Allowed Values: tide, gate
      - note (string)

      **Script (call):**
      \`\`\`js
      return 1;
      \`\`\`

      **Empty Result:** Nothing."
    `);
  });

  it('script after the call, with a blank Reply read as the default', () => {
    expect(tool({ kind: 'script', code: 'return 1;', timing: 'after', reply: ' ' })).toMatchInlineSnapshot(`
      "# lookup_lore

      World Tool · Offered To: narration · Call Limit: 2

      **Description:** Reads lore.

      **Parameters:**
      - topic (enum, required): What to read
        - Allowed Values: tide, gate
      - note (string)

      **Script (after):**
      \`\`\`js
      return 1;
      \`\`\`

      **Reply:** Done.

      **Stack Calls:** Off

      **Empty Result:** Nothing."
    `);
  });

  it('script on each sentence, with its Reply and Stack Calls', () => {
    expect(tool({ kind: 'script', code: 'return 1;', timing: 'output', reply: 'Armed.', stack: true })).toMatchInlineSnapshot(`
      "# lookup_lore

      World Tool · Offered To: narration · Call Limit: 2

      **Description:** Reads lore.

      **Parameters:**
      - topic (enum, required): What to read
        - Allowed Values: tide, gate
      - note (string)

      **Script (output):**
      \`\`\`js
      return 1;
      \`\`\`

      **Reply:** Armed.

      **Stack Calls:** On

      **Empty Result:** Nothing."
    `);
  });
});

describe('the world’s own script and prompts', () => {
  it('reads a world script', () => {
    expect(pageOf(world({ scripts: [{ id: 'w', timing: 'before', code: 'return 2;' }] }), 'script', 'w')).toMatchInlineSnapshot(`
      "# World Script (before)

      World Script · Timing: before

      \`\`\`js
      return 2;
      \`\`\`"
    `);
  });

  it('gives each prompt a page, a switched-off one marked', () => {
    const input = world({
      worldOverview: overview({
        systemPrompt: 'A salt marsh.',
        promptOverrides: { systemPrompt: 'Narrate slowly.', choicesPrompt: 'Three choices.', choicesPromptEnabled: false, statUpdatesPrompt: 'Count.' },
      }),
    });
    expect(['systemPrompt', 'narration', 'choices', 'statUpdates'].map((id) => pageOf(input, 'prompt', id))).toMatchInlineSnapshot(`
      [
        "# AI-Facing Description

      World Prompt

      A salt marsh.",
        "# Narration Prompt

      World Prompt

      Narrate slowly.",
        "# Choices Prompt

      World Prompt · Not applied

      Three choices.",
        "# Stat Updates Prompt

      World Prompt

      Count.",
      ]
    `);
  });
});

/** For each field, a change the page must show, unless the table skips the field. */
const ENTITY_CHANGES: { [K in keyof Required<Entity>]: Entity[K] } = {
  id: 'ana', name: 'Ana', aliases: ['An'], pronouns: 'he/him', quoteColor: 'pink', persona: false, personaOnly: true, customPersona: true,
  body: undefined, type: 'Cook', strangerName: 'Someone', strangerDescription: 'A blur.', playerDescription: 'A cook.', aiDescription: 'They cook.',
  aiSummary: 'The cook.', images: undefined, tags: ['cook'], imageTags: 'man', sound: undefined, model: undefined, vrmPick: undefined,
  locations: ['quay'], enabledWhen: [], kind: 'generic', routines: [{ ...ROUTINE, traversable: 'anywhere' }], knownIn: 'nowhere', onMap: 'always',
  relationships: [], groupId: null, order: 3, placeholders: [{ id: 'p', name: 'Hue', values: [{ id: 'v', text: 'red' }] }], openings: undefined,
  openingWeights: undefined, traits: [{ ...BRAVE, id: 'own', name: 'Own' }], traitGroups: undefined, traitLinks: undefined, traitPlacement: undefined, stats: undefined,
  statGroups: undefined, statLinks: undefined, statPlacement: undefined, sharedPlaceholders: undefined, blueprints: undefined, locationRefs: undefined, link: undefined,
  skills: undefined,
};
const SKILL_CHANGES: { [K in keyof Required<Skill>]: Skill[K] } = {
  id: 'burn', name: 'Burn', description: 'Sets a fire.', aiDescription: 'It smokes.', cost: undefined, cooldown: undefined, requires: undefined, target: 'self',
  where: undefined, successChance: undefined, rows: [], scripts: undefined, groupId: null, order: 2,
};
const LOCATION_CHANGES: { [K in keyof Required<GameLocation>]: GameLocation[K] } = {
  id: 'hall', name: 'Hall', playerDescription: 'A hall.', aiDescription: 'It echoes.', aiSummary: 'A hall.', description: 'Older text.', images: undefined,
  imageTags: 'hall', ambientSound: undefined, isStarting: false, parentId: 'quay', sheltered: undefined, enabledWhen: [], unlockedWhen: [], lockedText: 'Shut.',
  canvasPosition: undefined, placeholderPins: undefined, openings: undefined, openingWeights: undefined,
};
const TRAIT_CHANGES: { [K in keyof Required<Trait>]: Trait[K] } = {
  id: 'bold', name: 'Bold', playerDescription: 'Bold.', aiDescription: 'Bold.', modifiers: [], groupId: null, isDefault: false, order: 2, playerToggle: false,
  placeholderPins: undefined, requires: [], mode: 'hidden', scripts: [], morphPins: undefined, colorPins: undefined,
};
const EFFECT_CHANGES: { [K in keyof Required<Effect>]: Effect[K] } = {
  id: 'ache', name: 'Ache', description: 'It aches.', duration: { kind: 'instant' }, stackMode: 'extend', maxCopies: 9, perSource: undefined,
  modifiers: [], hidden: undefined, tags: ['ache'], tellNarrator: undefined, scripts: [], groupId: null, order: 2,
};
const ENTRY_CHANGES: { [K in keyof Required<DictionaryEntry>]: DictionaryEntry[K] } = {
  id: 'flood', name: 'Flood', key: ['flood'], value: 'It floods.', enabled: true, constant: false, secondaryKeys: ['rain'], secondaryAll: false,
  secondaryExclude: false, useRegex: false, matchWholeWords: false, caseSensitive: false, recursive: false, position: 'after', scanDepth: 9,
  priority: 2, tokenBudget: 1, extensions: undefined,
};

type AnyTable = FieldTable<Record<string, unknown>, string>;
type Needs = Record<string, object>;
const BOOK_CHANGES: { [K in keyof Required<Dictionary>]: Dictionary[K] } = {
  id: 'other', name: 'Other', description: 'Other.', enabled: true, tags: [], thumbnail: undefined, entries: [ENTRY], placeholders: [],
  sharedPlaceholders: undefined, link: undefined,
};

const asTable = (table: unknown) => table as AnyTable;

// The page reads from the item's own stored values, so a field that is read only in one state says so in `needs`.
describe.each([
  {
    kind: 'entity', table: asTable(ENTITY_FIELDS), filled: MARA as object, changes: ENTITY_CHANGES as object,
    page: (value: object) => pageOf(world({ entities: [value as Entity] }), 'entity', (value as Entity).id),
    needs: { locations: { kind: undefined, routines: undefined } } as Needs,
  },
  {
    kind: 'location', table: asTable(LOCATION_FIELDS), filled: GATE as object, changes: LOCATION_CHANGES as object,
    // No Connections or entities here: both find the location by id, and the exact text above covers them.
    page: (value: object) => pageOf(world({ locations: [value as GameLocation, ...PLACES.slice(1)], connections: [], entities: [] }), 'location', (value as GameLocation).id),
    needs: { description: { playerDescription: undefined } } as Needs,
    // The headings come from the whole world, Connections and entities included.
    whole: () => pageOf(world(), 'location', 'gate'),
  },
  {
    kind: 'trait', table: asTable(TRAIT_FIELDS), filled: BRAVE as object, changes: TRAIT_CHANGES as object,
    // No links or givers: the used-by block finds them by id, and its own tests cover that.
    page: (value: object) => pageOf(world({ traits: [value as Trait], entities: [], effects: [], skills: [], locations: [], connections: [] }), 'trait', (value as Trait).id),
    needs: {} as Needs,
  },
  {
    kind: 'effect', table: asTable(EFFECT_FIELDS), filled: VENOM as object, changes: EFFECT_CHANGES as object,
    // Nothing gives it: the used-by block finds givers by id, and its own tests cover that.
    page: (value: object) => pageOf(world({ effects: [value as Effect], traits: [], entities: [], skills: [] }), 'effect', (value as Effect).id),
    needs: {} as Needs,
  },
  {
    kind: 'Skill', table: asTable(SKILL_FIELDS), filled: MEND as object, changes: SKILL_CHANGES as object,
    // No entity has it: the used-by block finds holders by id, and its own test covers that.
    page: (value: object) => pageOf(world({ skills: [value as Skill], entities: [] }), 'skill', (value as Skill).id),
    needs: {} as Needs,
  },
  {
    kind: 'dictionary entry', table: asTable(ENTRY_FIELDS), filled: ENTRY as object, changes: ENTRY_CHANGES as object,
    page: (value: object) => pageOf(world({ dictionaries: [{ id: 'b', name: 'Lore', entries: [value as DictionaryEntry] }] }), 'dictionary', (value as DictionaryEntry).id),
    needs: {} as Needs,
  },
  {
    kind: 'dictionary', table: asTable(BOOK_FIELDS), filled: BOOK as object, changes: BOOK_CHANGES as object,
    page: (value: object) => pageOf(world({ dictionaries: [value as Dictionary] }), 'book', (value as Dictionary).id),
    needs: {} as Needs,
  },
])('the $kind table', ({ table, filled, changes, page, needs, whole = () => page(filled) }) => {
  it.each(Object.keys(table.fields))('prints or skips %s as it says', (name) => {
    const before = { ...filled, ...needs[name] };
    const changed = page({ ...before, [name]: (changes as Record<string, unknown>)[name] }) !== page(before);
    expect(changed).toBe(!isSkip(table.fields[name]));
  });

  it('has facts or a reason for every editor tab, and a heading for each tab with facts', () => {
    const printed = new Set(printedFields(table).map((entry) => entry.tab));
    expect([...new Set([...printed, ...Object.keys(table.noFacts)])].sort()).toEqual(table.tabs.map((tab) => tab.value).sort());
    const headings = [...whole().matchAll(/^### (.+)$/gm)].map(([, label]) => label);
    expect(headings).toEqual(table.tabs.filter((tab) => printed.has(tab.value)).map((tab) => tab.label));
  });
});

describe('the Effect page', () => {
  const page = (effect: Partial<Effect> = {}, patch: Partial<WorldIndexInput> = {}) =>
    pageOf(world({ entities: [], traits: [], skills: [], effects: [{ ...VENOM, ...effect }], ...patch }), 'effect', 'venom');
  const gives = (power?: number): TraitRow => ({ id: 'g', kind: 'effect', effectId: 'venom', ...(power !== undefined && { power }) });
  const trait = (name: string, modifiers: TraitRow[] = [gives()]): Trait => ({ id: name.toLowerCase(), name, modifiers });
  const ring = (modifiers: Item['modifiers'], name = 'Ring'): Item => ({ ...blankItem(name.toLowerCase(), name), modifiers });

  it('reads a filled one tab by tab', () => {
    expect(page({}, { traits: [{ id: 'calm', name: 'Calm', modifiers: [] }] })).toMatchInlineSnapshot(`
      "# Venom

      Effect

      ### Profile
      Tags: poison, curse · Hidden · Tell the AI: off · Duration: 8 hours · When Applied Again: Stack, up to 3 copies · Separate by Source

      **Description:** Burns the blood.

      **Used by:**
      No item, Skill or trait gives it.

      ### Modifiers
      - Grit Regen: -48 per day
      - Trait Calm
      - Body None

      ### Scripts
      **Script Sting (eachTurn):**
      \`\`\`js
      return 2;
      \`\`\`"
    `);
  });

  it('reads a plain one, told and visible, with nothing that gives it', () => {
    const plain = { description: '', stackMode: undefined, maxCopies: undefined, perSource: undefined, modifiers: [], hidden: undefined, tags: undefined, tellNarrator: undefined, scripts: undefined };
    expect(page({ ...plain, duration: { kind: 'permanent' } })).toMatchInlineSnapshot(`
      "# Venom

      Effect

      ### Profile
      Tell the AI: on · Duration: Until Removed · When Applied Again: Refresh

      **Used by:**
      No item, Skill or trait gives it.

      ### Modifiers
      None"
    `);
  });

  it('lists each item row and trait row that gives it, with its owner', () => {
    const shown = page({}, {
      items: [
        ring([{ ...gives(2), when: 'equipped' }, { id: 'u', kind: 'effect', effectId: 'venom', when: 'used', duration: { kind: 'time', hours: 2 } }]),
        ring([{ id: 'o', kind: 'effect', effectId: 'other', when: 'used' }], 'Blade'),
      ],
      traits: [trait('Cursed', [gives(3)])],
      entities: [{
        ...MARA, traits: [trait('Sick')],
        traitLinks: [{ id: 'l', originalId: 'cursed', kind: 'trait', originalName: 'Cursed', groupId: null, overrides: { cursed: { modifiers: { value: [gives(5)], blueprint: [] } } } }],
      }],
    });
    expect(shown.split('**Used by:**\n')[1].split('\n\n')[0].split('\n')).toEqual([
      '- Item Ring (While Equipped, at power 2)',
      '- Item Ring (After Use, for 2 hours)',
      '- Trait Cursed (at power 3)',
      '- Trait Sick of Mara',
      '- Trait Cursed, linked on Mara (at power 5)',
    ]);
  });

  it('lists a Skill that applies it, and none that only removes it', () => {
    const skill = (name: string, rows: Skill['rows']): Skill => ({ id: name, name, description: '', target: 'one', rows });
    const shown = page({}, { skills: [skill('Bite', [{ id: 'a', kind: 'effect', effectId: 'venom', power: 2 }]), skill('Cure', [{ id: 'b', kind: 'removeEffects', pick: { kind: 'effect', effectId: 'venom' } }])] });
    expect(shown.split('**Used by:**\n')[1].split('\n\n')[0]).toBe('- Skill Bite (at power 2)');
  });

  it('prints a scaled power of a Skill as its equation', () => {
    const scale = { atLeast: 0.5, terms: [{ id: 't', of: 'user' as const, statId: 'gone', part: 'value' as const, multiplier: 0.5 }] };
    const skill: Skill = { id: 'Bite', name: 'Bite', description: '', target: 'one', rows: [
      { id: 'a', kind: 'effect', effectId: 'venom', scale },
      { id: 'b', kind: 'effect', effectId: 'venom', power: -1, scale, duration: { kind: 'time', hours: 2 } },
    ] };
    expect(page({}, { skills: [skill] }).split('**Used by:**\n')[1].split('\n\n')[0].split('\n')).toEqual([
      '- Skill Bite (at power 1 + 0.5 × a deleted stat of the user, at least 0.5)',
      '- Skill Bite (at power -1 + 0.5 × a deleted stat of the user, at least 0.5, for 2 hours)',
    ]);
  });

  it('names the stack modes as the editor does', () => {
    const { refresh, extend, stack } = editorCatalog.effectManager.stackModes;
    expect(STACK_WORDS).toEqual({ refresh, extend, stack });
  });

  it('cuts a long list with a count', () => {
    const traits = Array.from({ length: 32 }, (_, i) => trait(`T${i + 1}`));
    const shown = page({}, { traits });
    expect(shown).toContain('- Trait T30\n- and 2 more');
    expect(shown).not.toContain('- Trait T31');
  });
});

describe('the Skill page', () => {
  it('reads a filled one tab by tab, with the entities that have it', () => {
    expect(pageOf(world(), 'skill', 'mend')).toMatchInlineSnapshot(`
      "# Mend

      Skill

      ### Profile
      **Description:** Closes a cut.

      **AI Description:** Knits the skin.

      **Used by:**
      - Entity Mara

      ### Use
      Cost: 3 Grit · Cooldown: 2 hours · Target: All Allies · Where: Out of Combat · Success Chance: 75%

      **Requirements:** the user has Brave

      ### Results
      - On the target: Grit +5
      - On the user: Max Grit -1
      - On the target: apply Effect Venom at power 2 for 8 hours
      - On the user: remove Effect Venom
      - On the target: remove every Effect tagged poison

      ### Scripts
      **Script Glow (used):**
      \`\`\`js
      return 3;
      \`\`\`"
    `);
  });

  it('prints a scaled row as its equation, with its direction, limits and rounding', () => {
    const skill: Skill = { id: 'mend', name: 'Mend', description: '', target: 'one', rows: [
      { id: 'a', kind: 'stat', statId: 'grit', facet: 'value', amount: 20, scale: { direction: 'lower', atLeast: 1, atMost: 30, terms: [
        { id: 't1', of: 'user', statId: 'grit', part: 'value', multiplier: 0.5 },
        { id: 't2', of: 'target', statId: 'grit', part: 'max', multiplier: -0.25 },
      ] } },
      { id: 'b', on: 'user', kind: 'stat', statId: 'grit', facet: 'max', amount: -10, scale: { direction: 'raise', round: false, atMost: 9, terms: [
        { id: 't3', of: 'target', statId: 'grit', part: 'missing', multiplier: 2 },
        { id: 't4', of: 'user', statId: 'gone', part: 'percent', multiplier: 1 },
      ] } },
      { id: 'c', kind: 'effect', effectId: 'venom', duration: { kind: 'instant' }, scale: { terms: [{ id: 't5', of: 'user', statId: 'grit', part: 'value', multiplier: 2 }] } },
    ] };
    expect(pageOf(world({ skills: [skill] }), 'skill', 'mend').split('### Results\n')[1].split('\n')).toEqual([
      '- On the target: Grit -(20 + 0.5 × Grit of the user - 0.25 × max Grit of the target), rounded to a whole number, at least 1 and at most 30',
      '- On the user: Max Grit +(-10 + 2 × missing Grit of the target + 1 × a deleted stat percent of the user), not rounded, at most 9',
      '- On the target: apply Effect Venom at power 1 + 2 × Grit of the user instantly',
    ]);
  });

  it('reads a plain one as free, ready each turn, usable anywhere and sure to hit', () => {
    const plain: Skill = { id: 'mend', name: 'Mend', description: '', target: 'one', rows: [] };
    expect(pageOf(world({ skills: [plain], entities: [] }), 'skill', 'mend')).toMatchInlineSnapshot(`
      "# Mend

      Skill

      ### Profile
      **Used by:**
      No entity has it, and nothing gives it.

      ### Use
      Cost: Free · Cooldown: None · Target: One Entity · Where: Both · Success Chance: 100%

      **Requirements:** none

      ### Results
      None"
    `);
  });

  it('lists everything that grants it, and each source’s own page names it', () => {
    const grant = { id: 'g', kind: 'skill' as const, skillId: 'mend' };
    const input = world({
      traits: [{ id: 'mage', name: 'Mage', modifiers: [grant, { ...grant, id: 'g2' }] }], effects: [{ ...VENOM, name: 'Blessed', modifiers: [grant] }],
      items: [{ id: 'wand', name: 'Wand', modifiers: [{ ...grant, when: 'equipped' }, { ...grant, id: 'g3', when: 'owned' }], equipRequires: [] }],
      entities: [{
        id: 'wren', name: 'Wren', traits: [{ id: 'own', name: 'Healer', modifiers: [grant] }],
        traitLinks: [{ id: 'l', originalId: 'mage', kind: 'trait', originalName: 'Mage', groupId: null, overrides: { mage: { modifiers: { value: [grant], blueprint: [] } } } }],
      }],
    });
    expect(pageOf(input, 'skill', 'mend').split('**Used by:**\n')[1].split('\n\n')[0].split('\n')).toEqual([
      '- Item Wand (While Equipped)', '- Item Wand (While Owned)', '- Effect Blessed', '- Trait Mage', '- Trait Healer of Wren', '- Trait Mage, linked on Wren',
    ]);
    expect(pageOf(input, 'trait', 'mage')).toContain('- Skill Mend');
    expect(pageOf(input, 'effect', 'venom')).toContain('- Skill Mend');
    expect(pageOf(input, 'item', 'wand')).toContain('- While Equipped: Skill Mend');
  });

  it('names the targets and Where as the editor does', () => {
    expect(SKILL_TARGET_WORDS).toEqual(editorCatalog.skillManager.targets);
    expect(SKILL_WHERE_WORDS).toEqual(editorCatalog.skillManager.wheres);
  });
});

describe('an item row that applies an Effect', () => {
  const rowsOf = (row: Partial<EffectModifierRow> & { when: Item['modifiers'][number]['when'] }) =>
    pageOf(world({ items: [{ ...blankItem('ring', 'Ring'), modifiers: [{ id: 'm', kind: 'effect', effectId: 'venom', ...row }] }] }), 'item', 'ring')
      .split('### Modifiers\n')[1].split('\n')[0];

  it.each([
    ['used', undefined, '- After Use: Effect Venom for 8 hours'],
    ['firstObtain', { kind: 'permanent' }, '- On First Obtain: Effect Venom until removed'],
    ['used', { kind: 'instant' }, '- After Use: Effect Venom instantly'],
    ['equipped', { kind: 'permanent' }, '- While Equipped: Effect Venom'],
    ['owned', undefined, '- While Owned: Effect Venom'],
  ] as const)('%s with %j reads how long it lasts', (when, duration, line) => {
    expect(rowsOf({ when, ...(duration && { duration }) })).toBe(line);
  });
});
