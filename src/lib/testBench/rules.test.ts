import { describe, it, expect } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { traitRows } from '@/test/traitRows';
import type {
  Daypart, Dictionary, DictionaryEntry, Entity, GameLocation, Placeholder, PlaceholderPin, Stat, Trait, TraitGroup, TraitLink,
  GalleryImage, Item, MediaList, Opening, Script, Skill, StatGroup, StatCondition, Tool, Condition, Requirement, WorldOverview,
} from '@/types';
import { estimateTokens } from '@/lib/memoryUtils';
import { IMAGE_CAPS } from '@/lib/imageOptim';
import { blankItem } from '@/lib/items';
import { phValueId, phValues } from '@/test/placeholderValues';
import {
  applyRuleFix, ownerWorldOf, runRules, groupFindings, isAdvancedRule, isRuleFixable, selectMatchingFindings,
  MATCHING_RULES, RULES, SCRIPT_EXECUTION, SCRIPT_UNKNOWN_NAME, type RuleWorld,
} from './rules';
import { primeOpeningRolls } from './opening';
import { syncBlueprintCopies } from '@/lib/blueprintCopies';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { placeholderSelection } from '@/lib/placeholderTree';
import { boxScripts } from '@/test/scriptFixtures';
import { scriptEntryKey } from '@/lib/worldScripts';
import { routinePlaces, startsOf, applyingRoutine } from '@/lib/entityKind';
import type { EntityStart, ScheduleRow } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import { oneRoutine } from '@/test/routines';
import { entityImages } from '@/lib/entityImages';
import { coverData } from '@/lib/mediaImages';
import { chipFieldWorld } from '@/test/chipFieldWorld';

/** A described entity at the starting location — what keeps the completeness rules quiet about a fixture
 *  that is about something else entirely. */
const resident: Entity = {
  id: 'resident', name: 'Odd Wick', playerDescription: 'The lamp-keeper.',
  aiDescription: 'Keeps the harbor lamps lit.', locations: ['harbor'],
};

// A structurally sound base world — a flagged starting location, a readme, and one resident keeping the
// harbor occupied — so each pack's tests see only the defects they author in, and a clean fixture really
// does raise zero findings.
const base = (overrides: Partial<RuleWorld> = {}): RuleWorld => ({
  worldOverview: {
    name: 'Sedge Landing', description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.',
  } as WorldOverview,
  stats: [],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }],
  entities: [resident],
  traits: [], statUpdates: [], dictionaries: [], placeholders: [],
  ...overrides,
});

// The alias tests' shorthand: the roster, placed at the starting location and described so presence and
// completeness rules stay quiet; a test overrides exactly the fields its defect is about.
const world = (entities: Entity[]): RuleWorld =>
  base({
    entities: entities.map((e) => ({
      locations: ['harbor'], playerDescription: 'Seen around.', aiDescription: 'A fen regular.', ...e,
    })),
  });

const stat = (overrides: Partial<Stat> & { id: string; name: string }): Stat => ({
  type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], ...overrides,
});

/** An Enabled gate that never holds: an empty Opening list. */
const OFF: Pick<Stat, 'enabledWhen'> = { enabledWhen: [{ all: [{ kind: 'opening', openings: [] }] }] };

const trait = (overrides: Partial<Trait> & { id: string; name: string }): Trait =>
  ({ modifiers: [], ...overrides });

const entry = (overrides: Partial<DictionaryEntry> & { id: string; name: string }): DictionaryEntry =>
  ({ key: [], value: 'Some lore.', ...overrides });

const book = (entries: DictionaryEntry[]): Dictionary => ({ id: 'b1', name: 'Book', entries });

const only = (w: RuleWorld, ruleId: string) => runRules(w).filter((f) => f.ruleId === ruleId);

// Every defect the alias-hygiene pack was written for, in one roster: three articled aliases, a
// plural-tolerant collision between two of them, and an alias repeating its own entity's name.
const defective: Entity[] = [
  { id: 'e1', name: 'Maren', aliases: ['the visitor', 'Maren'] },
  { id: 'e2', name: 'Old Tobb', aliases: ['the fishmonger'] },
  { id: 'e3', name: 'Harbor Cats', aliases: ['the visitors'] },
];

// The same roster with each defect actually repaired — articles stripped, the collision renamed away,
// the self-duplicate dropped.
const corrected: Entity[] = [
  { id: 'e1', name: 'Maren', aliases: ['visitor'] },
  { id: 'e2', name: 'Old Tobb', aliases: ['fishmonger'] },
  { id: 'e3', name: 'Harbor Cats', aliases: ['strays'] },
];

const ofRule = (entities: Entity[], ruleId: string) =>
  runRules(world(entities)).filter((f) => f.ruleId === ruleId);

describe('alias hygiene rules', () => {
  it('flags every alias that begins with an article', () => {
    const found = ofRule(defective, 'alias-leading-article');
    expect(found.map((f) => f.items.map((i) => i.id))).toEqual([['e1'], ['e2'], ['e3']]);
    expect(found[0].message).toContain('the visitor');
    expect(found[0].severity).toBe('warning');
  });

  it('leaves an alias alone when the article is part of a word', () => {
    // "Theodora" starts with the letters of "the" but is not an articled phrase.
    expect(ofRule([{ id: 'e1', name: 'Maren', aliases: ['Theodora', 'Anvil'] }], 'alias-leading-article')).toEqual([]);
  });

  it('flags two entities whose written forms match the same text, plurals included', () => {
    const found = ofRule(defective, 'entity-match-collision');
    expect(found).toHaveLength(1);
    // "the visitor" and "the visitors" are one text to the matcher, so a mention of either detects both.
    expect(found[0].items.map((i) => i.id)).toEqual(['e1', 'e3']);
    expect(found[0].message).toContain('Maren');
    expect(found[0].message).toContain('Harbor Cats');
  });

  it('does not say “either … both” when three entities share the text', () => {
    const [found] = ofRule([
      { id: 'e1', name: 'Gull' },
      { id: 'e2', name: 'Harbor Cats', aliases: ['gulls'] },
      { id: 'e3', name: 'Maren', aliases: ['Gull'] },
    ], 'entity-match-collision');
    expect(found.items).toHaveLength(3);
    expect(found.message).toContain('any one detects them all');
  });

  it('does not read an entity as colliding with itself', () => {
    // Name and alias share a key here; that is the self-duplicate rule's business, not a collision.
    expect(ofRule([{ id: 'e1', name: 'Maren', aliases: ['Maren'] }], 'entity-match-collision')).toEqual([]);
  });

  it('flags an alias that repeats its own entity name', () => {
    const found = ofRule(defective, 'alias-self-duplicate');
    expect(found).toHaveLength(1);
    expect(found[0].items.map((i) => i.id)).toEqual(['e1']);
    expect(found[0].severity).toBe('info');
  });

  it('counts a plural of the entity name as a repeat', () => {
    expect(ofRule([{ id: 'e1', name: 'Harbor Cats', aliases: ['Harbor Cat'] }], 'alias-self-duplicate')).toHaveLength(1);
  });

  it('leaves a lowercase alias of a one-word name alone', () => {
    // A one-word name only matches capitalized, so this alias is the only thing catching lowercase prose.
    expect(ofRule([{ id: 'e1', name: 'Ghost', aliases: ['ghost'] }], 'alias-self-duplicate')).toEqual([]);
    expect(ofRule([{ id: 'e1', name: 'Wolf', aliases: ['wolves'] }], 'alias-self-duplicate')).toEqual([]);
  });

  it('still flags a capitalized repeat of a one-word name', () => {
    expect(ofRule([{ id: 'e1', name: 'Ghost', aliases: ['Ghosts'] }], 'alias-self-duplicate')).toHaveLength(1);
  });

  it('flags a lowercase repeat of a multi-word name, which matches every casing already', () => {
    expect(ofRule([{ id: 'e1', name: 'Harbor Cats', aliases: ['harbor cat'] }], 'alias-self-duplicate')).toHaveLength(1);
  });

  it('leaves an articled repeat of an articled name to the sharper article rule', () => {
    // Deleting it would lose what stripping the article buys: a bare "Beast" the articled name never matches.
    const articled = world([{ id: 'e1', name: 'The Beast', aliases: ['the beast'] }]);
    expect(only(articled, 'alias-self-duplicate')).toEqual([]);
    // Fix All runs every rule's fix, so the repeat fix has to spare it too.
    expect(applyRuleFix(articled, 'alias-self-duplicate').entities?.[0].aliases).toEqual(['the beast']);
    const stripped = applyRuleFix(articled, 'alias-leading-article');
    expect(stripped.entities?.[0].aliases).toEqual(['beast']);
    // Stripped, it is no longer the name's text at all — so the repeat rule stays quiet rather than
    // reclaiming the alias the article fix just made useful.
    expect(only(stripped, 'alias-self-duplicate')).toEqual([]);
  });

  it('keeps the lowercase alias when the repeat rule is fixed', () => {
    const before = world([{ id: 'e1', name: 'Ghost', aliases: ['ghost', 'Ghost'] }]);
    const after = applyRuleFix(before, 'alias-self-duplicate');
    expect(after.entities?.[0].aliases).toEqual(['ghost']);
  });

  it('says nothing about a world whose aliases are clean', () => {
    expect(runRules(world(corrected))).toEqual([]);
  });

  it('says nothing about entities with no aliases, or blank ones', () => {
    expect(runRules(world([
      { id: 'e1', name: 'Maren' },
      { id: 'e2', name: 'Old Tobb', aliases: ['', '   '] },
    ]))).toEqual([]);
  });

  it('compares placeholder chips as the text they stand for, and names them as the list does', () => {
    // A name written as a chip has to be compared as its resolved value, or an authored collision hides.
    // The finding then names the entity the way the editor's list labels it: by the chip, not by a value.
    const chip = '{{ph:p1:world:Visitor}}';
    const findings = runRules({
      ...world([
        { id: 'e1', name: chip },
        { id: 'e2', name: 'Maren', aliases: ['Maren'] },
      ]),
      placeholders: [{ id: 'p1', name: 'Visitor', values: phValues(['Maren']) }],
    });
    const collision = findings.filter((f) => f.ruleId === 'entity-match-collision');
    expect(collision).toHaveLength(1);
    expect(collision[0].items.map((i) => i.name)).toEqual(['Visitor', 'Maren']);
  });
});

describe('grouping findings for the Issues list', () => {
  it('collapses same-rule findings into one row naming every item', () => {
    const groups = groupFindings(runRules(world(defective)));
    const articles = groups.find((g) => g.ruleId === 'alias-leading-article')!;
    expect(articles.findings).toHaveLength(3);
    expect(articles.items.map((i) => i.name)).toEqual(['Maren', 'Old Tobb', 'Harbor Cats']);
    // Three findings read as one problem, so the row's headline counts rather than naming one alias.
    expect(articles.headline).toContain('3');
  });

  it('keeps a lone finding’s own wording as the headline', () => {
    const groups = groupFindings(runRules(world([
      { id: 'e1', name: 'Maren', aliases: ['the visitor'] },
    ])));
    expect(groups).toHaveLength(1);
    expect(groups[0].headline).toContain('the visitor');
  });

  it('orders groups errors first, then warnings, then info', () => {
    const groups = groupFindings(runRules(world(defective)));
    expect(groups.map((g) => g.severity)).toEqual(['warning', 'warning', 'info']);
  });

  it('counts collisions in the row rather than naming one of them', () => {
    const groups = groupFindings(runRules(world([
      { id: 'e1', name: 'Maren', aliases: ['Tobb'] },
      { id: 'e2', name: 'Old Tobb', aliases: ['Tobb'] },
      { id: 'e3', name: 'Harbor Cats', aliases: ['Gull'] },
      { id: 'e4', name: 'Gulls' },
    ])));
    const collisions = groups.find((g) => g.ruleId === 'entity-match-collision')!;
    expect(collisions.findings).toHaveLength(2);
    expect(collisions.headline).toContain('2 written forms');
  });

  it('names each item once even when several findings share it', () => {
    const groups = groupFindings(runRules(world([
      { id: 'e1', name: 'Maren', aliases: ['the visitor', 'the stranger'] },
    ])));
    expect(groups[0].findings).toHaveLength(2);
    expect(groups[0].items).toHaveLength(1);
  });
});

describe('reference-integrity rules', () => {
  it('flags an entity placed at a location that no longer exists', () => {
    const found = only(base({ entities: [{ id: 'e1', name: 'Maren', locations: ['gone'] }] }), 'entity-location-orphan');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].items.map((i) => i.id)).toEqual(['e1']);
  });

  it('is silent once the entity is placed at a real location', () => {
    expect(runRules(world([{ id: 'e1', name: 'Maren' }]))).toEqual([]);
  });

  it('flags a linked copy connected to a Placeholder the world has deleted', () => {
    const found = only(base({
      dictionaries: [{
        id: 'b1', name: 'Court Terms', enabled: true, entries: [],
        link: { libraryId: 'lib-1', connections: { 'src-cap': 'deleted-placeholder' } },
      }],
    }), 'link-connection-broken');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['b1']);
    // The way in is the copy's own tab, where Save Connections lives.
    expect(found[0].items[0].section).toBe('dictionary');
  });

  it('is silent once the connection names something the world still holds', () => {
    const connected = base({
      placeholders: [{ id: 'w-cap', name: 'Capital', values: phValues(['Sedge']) }],
      entities: [{ ...resident, link: { libraryId: 'lib-1', connections: { 'src-cap': 'w-cap' } } }],
    });
    expect(only(connected, 'link-connection-broken')).toEqual([]);
  });

  it('flags a linked copy whose connected location is gone', () => {
    const found = only(base({
      entities: [{ ...resident, link: { libraryId: 'lib-1', connections: { 'src-inn': 'gone-location' } } }],
    }), 'link-connection-broken');
    expect(found.map((f) => f.items[0].id)).toEqual(['resident']);
  });

  it('flags an item that becomes a deleted item when used up, and quiets when the target exists or Uses is blank', () => {
    const becomes = (itemId: string, uses?: number) => base({
      items: [
        { id: 'potion', name: 'Potion', modifiers: [], equipRequires: [], uses, whenEmpty: { kind: 'becomes', itemId } },
        { id: 'bottle', name: 'Empty Bottle', modifiers: [], equipRequires: [] },
      ],
    });
    const found = only(becomes('gone', 1), 'item-becomes-missing-item');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].items).toEqual([{ id: 'potion', name: 'Potion', section: 'items' }]);
    expect(only(becomes('bottle', 1), 'item-becomes-missing-item')).toEqual([]);
    expect(only(becomes('gone'), 'item-becomes-missing-item')).toEqual([]);
  });

  describe('entity trait stat changes with no target', () => {
    const rule = 'trait-stat-no-target';
    const hp = stat({ id: 'hp', name: 'Health' });
    const vigor = stat({ id: 'vigor', name: 'Vigor' });
    const raise = (statId: string) => traitRows([{ statId, value: 5, type: 'max' as const }]);
    const bram = (traits: Trait[], over: Partial<Entity> = {}): Entity => ({ ...resident, id: 'bram', name: 'Bram', stats: [vigor], traits, ...over });

    it('flags a cast entity’s trait that changes a stat that neither the entity nor the world has', () => {
      const found = only(base({ stats: [hp], entities: [bram([
        trait({ id: 'boast', name: 'Boast', modifiers: raise('hp') }),
        trait({ id: 'grim', name: 'Grim', modifiers: raise('gone') }),
        trait({ id: 'hardy', name: 'Hardy', modifiers: raise('vigor') }),
        trait({ id: 'draft', name: 'Draft', modifiers: raise('') }),
      ])] }), rule);
      expect(found.map((f) => f.message)).toEqual(['“Grim” on “Bram” changes a stat that “Bram” doesn’t own']);
      expect(found.map((f) => [f.severity, f.section, f.items[0].id])).toEqual([['warning', 'traits', 'grim']]);
    });

    it('lets a trait on any entity name a global stat (Q18, Q30)', () => {
      for (const mark of [{}, { persona: true }, { customPersona: true }]) {
        const w = base({ stats: [hp], entities: [bram([trait({ id: 'boast', name: 'Boast', modifiers: raise('hp') })], mark)] });
        expect(only(w, rule)).toEqual([]);
      }
    });

    it('reads a row with the global target as the global stat alone, even past an own stat with its id', () => {
      const playerRow = (statId: string) => traitRows([{ statId, value: 5, type: 'max' as const, target: 'global' as const }]);
      const persona = (statId: string) => base({ stats: [hp], entities: [bram([trait({ id: 'oath', name: 'Oath', modifiers: playerRow(statId) })], { persona: true })] });
      expect(only(persona('hp'), rule)).toEqual([]);
      expect(only(persona('vigor'), rule).map((f) => f.items[0].id)).toEqual(['oath']);
    });

    it('checks a linked trait as its owner reads it, opening the link', () => {
      const linkTo = (overrides?: TraitLink['overrides']): TraitLink => ({
        id: 'l-boast', originalId: 'boast', kind: 'trait', originalName: 'Boast', groupId: null, order: 0, ...(overrides ? { overrides } : {}),
      });
      const blueprints: TraitGroup = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' };
      const shared = { stats: [hp], traitGroups: [blueprints], traits: [trait({ id: 'boast', name: 'Boast', groupId: 'bp', modifiers: raise('ghost') })] };
      const found = only(base({ ...shared, entities: [bram([], { traitLinks: [linkTo()] })] }), rule);
      expect(found.map((f) => f.items[0].id)).toEqual(['l-boast']);
      const retargeted = { boast: { modifiers: { value: raise('vigor'), blueprint: raise('ghost') } } };
      expect(only(base({ ...shared, entities: [bram([], { traitLinks: [linkTo(retargeted)] })] }), rule)).toEqual([]);
    });

    it('reads a linked Blueprint stat as the entity’s own, and a Blueprint as no player stat', () => {
      const trust = stat({ id: 'trust', name: 'Trust', groupId: 'sbp' });
      const shared = { stats: [hp, trust], statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' as const }] };
      const boast = trait({ id: 'boast', name: 'Boast', modifiers: raise('trust') });
      const statLinks = [{ id: 'l-trust', originalId: 'trust', kind: 'stat' as const, originalName: 'Trust', groupId: null }];
      expect(only(base({ ...shared, entities: [bram([boast], { statLinks })] }), rule)).toEqual([]);
      const persona = bram([boast], { persona: true });
      expect(only(base({ ...shared, entities: [persona] }), rule).map((f) => f.items[0].id)).toEqual(['boast']);
    });
  });

  it('flags a pin to a placeholder that doesn’t exist, from any of the four sources, opening on the source', () => {
    const hue: Placeholder = { id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) };
    const gone = { placeholderId: 'gone', value: 'red' };
    const found = only(base({
      placeholders: [hue, { id: 'p2', name: 'Region', values: [{ id: 'v-n', text: 'Northern', pins: [gone] }] }],
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [gone] })],
      locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, placeholderPins: [gone] }],
      stats: [stat({ id: 's1', name: 'Hunger', descriptors: [{ id: 'd1', threshold: 20, description: 'Starving', placeholderPins: [gone] }] })],
    }), 'placeholder-pin-broken');
    expect(found.map((f) => f.message)).toEqual([
      '“Hunger ≤ 20” pins a placeholder that doesn’t exist',
      '“Location: Harbor Steps” pins a placeholder that doesn’t exist',
      '“Trait: Dyed” pins a placeholder that doesn’t exist',
      '“Region = Northern” pins a placeholder that doesn’t exist',
    ]);
    expect(found.every((f) => f.severity === 'error' && f.section === 'placeholders')).toBe(true);
    expect(found.map((f) => f.items[0])).toEqual([
      { id: 's1', name: 'Hunger ≤ 20', section: 'stats' },
      { id: 'harbor', name: 'Harbor Steps', section: 'locations' },
      { id: 't1', name: 'Dyed', section: 'traits' },
      { id: 'p2', name: 'Region = Northern', section: 'placeholders' },
    ]);
  });

  it('quiets once the pinned placeholder exists, and never counts an empty pin row', () => {
    const pinned = (placeholderId: string) => base({
      placeholders: [{ id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) }],
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [{ placeholderId, value: 'red' }] })],
      locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, placeholderPins: [{ placeholderId, value: 'blue' }] }],
    });
    expect(only(pinned('gone'), 'placeholder-pin-broken')).toHaveLength(2);
    expect(only(pinned('p1'), 'placeholder-pin-broken')).toEqual([]);
    // A fresh Add Placeholder Pin row is an edit in progress, not a pin to a deleted placeholder.
    expect(only(pinned(''), 'placeholder-pin-broken')).toEqual([]);
  });

  // Pinning off-list is the feature, not a fault: a trait may force a value nobody else rolls.
  it('says nothing about a pin to a value the placeholder doesn’t offer', () => {
    const pinned = (value: string) => base({
      placeholders: [{ id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) }],
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [{ placeholderId: 'p1', value }] })],
    });
    expect(runRules(pinned('green')).map((f) => f.ruleId)).toEqual(['placeholder-pinned-unused']);
    expect(runRules(pinned('red')).map((f) => f.ruleId)).toEqual(['placeholder-pinned-unused']);
  });

  it('flags a chip pointing at a placeholder that doesn’t exist, opening on the owner’s own tab', () => {
    const chipped = (id: string) => ({
      ...world([{ id: 'e1', name: 'Maren', aiDescription: `A {{ph:${id}:world:pl1}} of the fen.` }]),
      placeholders: [{ id: 'p1', name: 'Visitor', values: phValues(['Maren']) }],
    });
    const found = only(chipped('gone'), 'chip-unknown-placeholder');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    // The rule lives on the Placeholders tab, but this finding's item is an entity — Open lands there.
    expect(found[0].section).toBe('placeholders');
    expect(found[0].items[0]).toMatchObject({ id: 'e1', section: 'entities' });
    expect(runRules(chipped('p1'))).toEqual([]);
  });

  it('collapses two broken pins into one counted row', () => {
    const groups = groupFindings(runRules(base({
      traits: [
        trait({ id: 't1', name: 'Dyed', placeholderPins: [{ placeholderId: 'gone', value: 'red' }] }),
        trait({ id: 't2', name: 'Woven', placeholderPins: [{ placeholderId: 'lost', value: 'blue' }] }),
      ],
    })));
    const pins = groups.find((g) => g.ruleId === 'placeholder-pin-broken')!;
    expect(pins.headline).toContain('2 placeholder pins');
    expect(pins.items.map((i) => i.id)).toEqual(['t1', 't2']);
  });

  it('finds a broken chip in a trait group name', () => {
    const found = only(base({
      traitGroups: [{ id: 'g1', name: 'Callings {{ph:gone:world:pl1}}', parentId: null }],
    }), 'chip-unknown-placeholder');
    expect(found).toHaveLength(1);
    expect(found[0].items[0]).toMatchObject({ id: 'g1', section: 'traits' });
  });

  it('reports a broken chip in the overview as the overview', () => {
    const found = only(base({
      worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: 'You are {{ph:gone:world:pl1}}.' } as WorldOverview,
    }), 'chip-unknown-placeholder');
    expect(found).toHaveLength(1);
    expect(found[0].items[0]).toMatchObject({ id: 'overview', section: 'overview' });
  });

  it('reports a broken chip in a custom prompt as the overview', () => {
    const found = only(base({
      worldOverview: {
        name: 'Sedge Landing', description: '', systemPrompt: '',
        promptOverrides: { systemPrompt: 'Narrate. {{ph:gone:world:pl1}}' },
      } as WorldOverview,
    }), 'chip-unknown-placeholder');
    expect(found).toHaveLength(1);
    expect(found[0].items[0]).toMatchObject({ id: 'overview', section: 'overview' });
  });

  describe('a chip in a Travel Hint', () => {
    const hinted = (id: string) => base({
      locations: [...base().locations, { id: 'landing', name: 'Landing' }] as GameLocation[],
      connections: [{ id: 'c1', a: 'harbor', b: 'landing', bToA: { hint: `past the {{ph:${id}:unique:pl1}} buoy` } }],
      placeholders: [{ id: 'p1', name: 'Buoy Color', values: phValues(['red']) }],
    });

    it('is flagged when its placeholder is gone, filed under the location the leg leaves', () => {
      const found = only(hinted('gone'), 'chip-unknown-placeholder');
      expect(found).toHaveLength(1);
      expect(found[0].items[0]).toEqual({ id: 'landing', name: 'Landing → Harbor Steps Travel Hint', section: 'locations' });
    });

    it('counts as a placement of its placeholder', () => {
      expect(only(hinted('p1'), 'placeholder-unused')).toEqual([]);
      expect(only(hinted('p1'), 'chip-unknown-placeholder')).toEqual([]);
      expect(only(base({ placeholders: [{ id: 'p1', name: 'Buoy Color', values: phValues(['red']) }] }), 'placeholder-unused'))
        .toHaveLength(1);
    });

    it('is rolled when the Bench primes an opening', () => {
      const w = hinted('p1');
      const rolled = { ...w, placeholders: [{ id: 'p1', name: 'Buoy Color', values: phValues(['red', 'green']) }] };
      expect(Object.values(primeOpeningRolls(rolled, {}, (values) => values[1].text).unique ?? {})).toEqual(['green']);
    });
  });

  it('reads a chip in a stat description or descriptor as a placement, since both fields resolve', () => {
    const w = base({
      placeholders: [{ id: 'p1', name: 'Vice', values: phValues(['ale']) }],
      // Threshold at Max so this fixture is banding-clean — the chips are the only thing to read.
      stats: [stat({
        id: 's1', name: 'Vigor', description: 'Craving for {{ph:p1:world:pl1}}.',
        descriptors: [{ id: 1, threshold: 100, description: 'Weak from {{ph:p1:world:pl2}}.' }],
      })],
    });
    expect(runRules(w)).toEqual([]);
  });

  it('flags a chip in stat text that points at a placeholder that does not exist', () => {
    const w = base({
      stats: [stat({ id: 's1', name: 'Vigor', descriptors: [{ id: 1, threshold: 100, description: 'Weak from {{ph:gone:world:pl1}}.' }] })],
    });
    const found = only(w, 'chip-unknown-placeholder');
    expect(found).toHaveLength(1);
    expect(found[0].items.map((i) => i.id)).toEqual(['s1']);
  });

  describe('a script assigning a Body name', () => {
    const bodyWorld = (code: string) => base({
      bodies: [bodyFixture({ id: 'b1', name: 'Wolf', entries: [] }), bodyFixture({ id: 'b2', name: 'Two Words', entries: [] })],
      stats: [stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: code }) })],
    });

    it('flags a literal name the world has no Body for', () => {
      const found = only(bodyWorld('persona.body = "Wolff";'), 'script-unknown-body');
      expect(found).toHaveLength(1);
      expect(found[0].severity).toBe('error');
      expect(found[0].message).toContain('“Wolff”');
      expect(found[0].items.map((i) => i.id)).toEqual(['s1']);
    });

    it('flags each owner path once per name and stays quiet on real names', () => {
      const code = 'entities.Rex.body = "Dragon"; entities["Rex"].body = \'Dragon\'; owner.body = "Wolf"; persona.body = "Two Words";';
      expect(only(bodyWorld(code), 'script-unknown-body').map((f) => f.message)).toHaveLength(1);
      expect(only(bodyWorld('persona.body = "Wolf"; entities.Rex.body = "Two Words";'), 'script-unknown-body')).toEqual([]);
    });

    it('skips a comparison, a read and a computed name', () => {
      expect(only(bodyWorld('if (persona.body === "Nope") return 1; const n = persona.body; persona.body = pick;'), 'script-unknown-body')).toEqual([]);
      expect(only(bodyWorld('persona.body = `Wolf ${1}`;'), 'script-unknown-body')).toEqual([]);
    });

    it('flags every name when the world has no Bodies', () => {
      const none = base({ stats: [stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: 'persona.body = "Wolf";' }) })] });
      expect(only(none, 'script-unknown-body')).toHaveLength(1);
    });
  });

  describe('a script naming a Media Entry', () => {
    const mediaWorld = (code: string, names: string[] = ['Wounded']) => {
      const world = base({ stats: [stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: code }) })] });
      const mediaList = Object.fromEntries(names.map((name, i) => [`m${i}`, { id: `m${i}`, name, kind: 'image' as const, data: 'data:image/webp;base64,AA==' }]));
      return { ...world, worldOverview: { ...world.worldOverview, mediaList } };
    };

    it('flags a name the list lacks, once, naming it', () => {
      const found = only(mediaWorld('entities.Rex.image = "Woundd"; if (persona.image === "Woundd") {}'), 'script-unknown-media');
      expect(found).toHaveLength(1);
      expect(found[0].severity).toBe('warning');
      expect(found[0].message).toContain('“Woundd”');
      expect(found[0].items.map((i) => i.id)).toEqual(['s1']);
    });

    it('reads a comparison on either side and a branch no run reaches', () => {
      expect(only(mediaWorld('if (false) { if ("Gone" != location.image) {} }'), 'script-unknown-media')).toHaveLength(1);
    });

    it('stays quiet on a real name, a computed name, and a literal beside no media member', () => {
      expect(only(mediaWorld('entities.Rex.image = "Wounded"; world.music = pick; persona.image = `Wo${1}`;'), 'script-unknown-media')).toEqual([]);
      expect(only(mediaWorld('const o = { image: "x" }; o.image = "Nope"; persona.name = "Nope"; stats.Mana.image = "x";'), 'script-unknown-media')).toEqual([]);
    });

    it('flags every name when the world has no list', () => {
      expect(only(base({ stats: [stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: 'persona.image = "Wounded";' }) })] }), 'script-unknown-media'))
        .toHaveLength(1);
    });
  });

  it('warns about a compared stat name that doesn’t exist, in either comparison direction', () => {
    const coded = (code: string) => base({
      stats: [
        stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: code }) }),
        stat({ id: 's2', name: 'Vigor' }),
      ],
    });
    const typo = coded('const a = Object.values(stats).find(s => s.name === "Manna")?.value ?? 0;\nreturn a;');
    const found = only(typo, 'script-doubtful-name');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('Manna');
    expect(found[0].items.map((i) => i.id)).toEqual(['s1']);
    expect(only(typo, 'script-unknown-stat')).toEqual([]);

    const reversed = only(coded('const v = Object.values(stats).filter(s => "Vigour" == s.name);\nreturn v.length;'), 'script-doubtful-name');
    expect(reversed).toHaveLength(1);
    expect(reversed[0].message).toContain('Vigour');

    const chained = only(coded('const v = Object.values(stats).filter(s => "Vigour" === s?.name);\nreturn v.length;'), 'script-doubtful-name');
    expect(chained).toHaveLength(1);

    // Scoped to the name rules: the fixture's code reads no clock variable, which is the stat-sanity pack's business.
    const real = coded('const a = Object.values(stats).find(s => s.name === "Vigor")?.value ?? 0;\nreturn a;');
    expect(only(real, 'script-doubtful-name')).toEqual([]);
    expect(only(real, 'script-unknown-stat')).toEqual([]);
  });

  it('leaves dynamic name lookups alone — there is no literal to check', () => {
    const w = base({
      stats: [stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: 'const n = "Ma";\nconst a = Object.values(stats).find(s => s.name === `${n}na`);\nreturn a?.value ?? 0;' }) })],
    });
    expect(only(w, 'script-unknown-stat')).toEqual([]);
    expect(only(w, 'script-doubtful-name')).toEqual([]);
  });

  it('flags a stat name that doesn’t exist in the map form too, dot and bracket alike', () => {
    const coded = (code: string) => base({
      stats: [
        stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: code }) }),
        stat({ id: 's2', name: 'Vigor' }),
      ],
    });
    const dotTypo = only(coded('return stats.Vigro.value;'), 'script-unknown-stat');
    expect(dotTypo).toHaveLength(1);
    expect(dotTypo[0].message).toContain('Vigro');

    const bracketTypo = only(coded('return stats["Vigro"].value;'), 'script-unknown-stat');
    expect(bracketTypo).toHaveLength(1);
    expect(bracketTypo[0].message).toContain('Vigro');

    expect(only(coded('return stats.Vigor.value;'), 'script-unknown-stat')).toEqual([]);
    expect(only(coded('return stats["Vigor"].value;'), 'script-unknown-stat')).toEqual([]);
  });

  it('checks a read through another owner’s stats against that owner, not the world', () => {
    const bram: Entity = { ...resident, id: 'bram', name: 'Bram', persona: true, stats: [stat({ id: 'trust', name: 'Trust' })] };
    const coded = (code: string) => base({
      stats: [stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: code }) }), stat({ id: 's2', name: 'Vigor' })], entities: [resident, bram],
    });
    expect(only(coded('return entities.Bram?.stats["Trust"].value + persona.stats.Trust.value;'), 'script-unknown-stat')).toEqual([]);
    // A world stat's name is no entity's.
    expect(only(coded('return entities.Bram.stats.Vigor.value;'), 'script-unknown-stat').map((f) => f.message)).toEqual([
      '“Mana · After the AI” looks up the unknown stat name “Vigor” on “Bram”',
    ]);
    // The world's own map still checks, beside a qualified read in the same code.
    const mixed = only(coded('return entities.Bram.stats.Trust.value + stats.Vigro.value;'), 'script-unknown-stat');
    expect(mixed.map((f) => f.message)).toEqual([expect.stringContaining('Vigro')]);
  });

  describe('across owners', () => {
    const RULE = 'script-unknown-stat';
    const blueprints = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
    const creature = (over: Partial<Entity> = {}): Entity => ({
      ...resident, id: 'creature', name: 'The Creature', stats: [stat({ id: 'rage', name: 'Rage' })], ...over,
    });
    const messages = (w: RuleWorld) => only(w, RULE).map((f) => f.message);
    const worldBox = (code: string, entities: Entity[] = [creature()]) =>
      base({ stats: [stat({ id: 'alarm', name: 'Alarm', scripts: boxScripts({ after: code }) }), stat({ id: 'dest', name: 'Destruction' })], entities });
    const ownedBox = (code: string) => base({
      stats: [stat({ id: 'dest', name: 'Destruction' })],
      entities: [creature({ stats: [stat({ id: 'rage', name: 'Rage' }), stat({ id: 'fury', name: 'Fury', scripts: boxScripts({ after: code }) })] })],
    });

    it('checks an owned box’s stats against the world and owner.stats against its owner', () => {
      expect(messages(ownedBox('return stats.Destruction.value + owner.stats.Rage.value + owner.stats["Fury"].value;'))).toEqual([]);
      const found = only(ownedBox('return stats.Rage.value + owner.stats.Rgae.value;'), RULE);
      expect(found.map((f) => f.message)).toEqual([
        '“Fury · After the AI” of “The Creature” looks up the unknown stat name “Rage”',
        '“Fury · After the AI” of “The Creature” looks up the unknown stat name “Rgae” on its owner',
      ]);
      expect(found[0].items).toEqual([{ id: 'creature', name: 'The Creature', section: 'entities' }]);
    });

    it('reports an unknown name after entities and persona in an owned box and a world box', () => {
      expect(messages(ownedBox('entities["The Creature"].stats.Rgae.value = 1; persona.stats.Stamina.max = 2;'))).toEqual([
        '“Fury · After the AI” of “The Creature” looks up the unknown stat name “Rgae” on “The Creature”',
        '“Fury · After the AI” of “The Creature” looks up the stat “Stamina” on the persona, but no playable entity has it',
      ]);
      expect(messages(worldBox('entities["The Creature"].stats.Rgae.value = 1; persona.stats.Stamina.max = 2;'))).toEqual([
        '“Alarm · After the AI” looks up the unknown stat name “Rgae” on “The Creature”',
        '“Alarm · After the AI” looks up the stat “Stamina” on the persona, but no playable entity has it',
      ]);
    });

    it('names a missing entity, and leaves a computed entity name alone', () => {
      expect(messages(worldBox('return entities.Brm.stats.Rage.value;'))).toEqual([
        '“Alarm · After the AI” looks up a stat on the unknown entity name “Brm”',
      ]);
      expect(messages(worldBox('const who = "Brm"; return entities[who].stats.Rage.value;'))).toEqual([]);
    });

    it('reads persona.stats against every entity that can be played, and reports a name none of them has', () => {
      const tobb = creature({ id: 'tobb', name: 'Tobb', persona: true, stats: [stat({ id: 'stam', name: 'Stamina' })] });
      const maren = creature({ id: 'maren', name: 'Maren', customPersona: true, stats: [] });
      const bram = creature({ id: 'bram', name: 'Bram', stats: [stat({ id: 'grit', name: 'Grit' })] });
      expect(messages(worldBox('return persona.stats.Stamina.value;', [tobb, maren, bram]))).toEqual([]);
      expect(messages(worldBox('return persona.stats.Grit.value;', [tobb, maren, bram]))).toEqual([
        '“Alarm · After the AI” looks up the stat “Grit” on the persona, but no playable entity has it',
      ]);
    });

    it('reports owner.stats in a global stat’s script, since a global stat has no owner', () => {
      expect(messages(worldBox('owner.stats.Rage.value = 1;'))).toEqual([
        '“Alarm · After the AI” looks up “Rage” on its owner, but a global stat has no owner',
      ]);
    });

    it('checks a Blueprint box’s owner.stats against its Blueprint group, and its stats against the world', () => {
      const guards = { id: 'guards', name: 'Guards', parentId: 'bp' };
      const blueprint = (code: string) => base({
        statGroups: [blueprints, guards],
        stats: [
          stat({ id: 'dest', name: 'Destruction' }),
          stat({ id: 'guard', name: 'Guard', groupId: 'guards', scripts: boxScripts({ after: code }) }),
          stat({ id: 'watch', name: 'Watch', groupId: 'guards' }),
        ],
        entities: [creature()],
      });
      expect(messages(blueprint('return owner.stats.Watch.value + stats.Destruction.value;'))).toEqual([]);
      const w = blueprint('return stats.Watch.value + owner.stats.Rage.value;');
      const found = only(w, RULE);
      expect(found.map((f) => f.message)).toEqual([
        '“Guard · After the AI” looks up the unknown stat name “Watch”',
      ]);
      expect(found[0].items).toEqual([{ id: 'guard', name: 'Guard', section: 'stats' }]);
      // An owner can hold more than the group, so an owner.stats miss is only a warning.
      expect(only(w, 'script-unknown-blueprint-owner-stat').map(({ severity, message, items }) => ({ severity, message, items }))).toEqual([{
        severity: 'warning',
        message: '“Guard · After the AI” looks up the stat “Rage” on its owner, which its Blueprint group doesn’t have',
        items: [{ id: 'guard', name: 'Guard', section: 'stats' }],
      }]);
      // An owner's own box reads the owner's stats, so its miss stays an error.
      expect(only(ownedBox('return owner.stats.Rgae.value;'), 'script-unknown-blueprint-owner-stat')).toEqual([]);
    });

    it('scans an owner’s own code on a linked stat once, with its entity as owner', () => {
      const guard = stat({ id: 'guard', name: 'Guard', groupId: 'bp', scripts: boxScripts({ after: 'return owner.stats.Guard.value + stats.Vigro.value;' }) });
      const owner = (code?: string) => creature({
        statLinks: [{
          id: 'link', originalId: 'guard', kind: 'stat', originalName: 'Guard', groupId: null,
          ...(code ? { overrides: { guard: { scripts: { value: boxScripts({ after: code }), blueprint: guard.scripts ?? [] } } } } : {}),
        }],
      });
      const linked = (code?: string) => messages(base({ statGroups: [blueprints], stats: [guard], entities: [owner(code)] }));
      // The owner's copy holds the Blueprint's code, which the Blueprint's own row already reports.
      const own = '“Guard · After the AI” looks up the unknown stat name “Vigro”';
      expect(linked()).toEqual([own]);
      expect(linked('return owner.stats.Rage.value + owner.stats.Rgae.value;')).toEqual([
        own, '“Guard · After the AI” of “The Creature” looks up the unknown stat name “Rgae” on its owner',
      ]);
    });
  });

  it('leaves a computed map key alone — there is no literal to check', () => {
    const w = base({
      stats: [stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: 'const key = "Vigor";\nreturn stats[key].value;' }) })],
    });
    expect(only(w, 'script-unknown-stat')).toEqual([]);
  });

  it('knows a chip-bearing stat by its code name, and not by what the chip rolled', () => {
    const coded = (code: string) => base({
      placeholders: [{ id: 'ph-beast', name: 'Beast', values: phValues(['Wolf', 'Bear']) }],
      stats: [
        stat({ id: 's1', name: 'Mana', scripts: boxScripts({ after: code }) }),
        stat({ id: 's2', name: '{{ph:ph-beast:world:p1}} Power' }),
      ],
    });
    expect(only(coded('return stats["Beast Power"].value;'), 'script-unknown-stat')).toEqual([]);
    const rolled = only(coded('return stats["Wolf Power"].value;'), 'script-unknown-stat');
    expect(rolled).toHaveLength(1);
    expect(rolled[0].message).toContain('Wolf Power');
  });

  it('reports the miss in either box, and names the box it read it in', () => {
    const boxed = (over: Partial<Stat>) => base({
      stats: [stat({ id: 's1', name: 'Mana', ...over }), stat({ id: 's2', name: 'Vigor' })],
    });
    const miss = 'return stats["Vigour"].value;';
    const hit = 'return stats["Vigor"].value;';

    const beforeOnly = only(boxed({ scripts: boxScripts({ before: miss, after: hit }) }), 'script-unknown-stat');
    expect(beforeOnly).toHaveLength(1);
    expect(beforeOnly[0].message).toBe(
      '“Mana · Before the AI” looks up the unknown stat name “Vigour”',
    );

    const afterOnly = only(boxed({ scripts: boxScripts({ before: hit, after: miss }) }), 'script-unknown-stat');
    expect(afterOnly).toHaveLength(1);
    expect(afterOnly[0].message).toBe(
      '“Mana · After the AI” looks up the unknown stat name “Vigour”',
    );

    // One miss per box, so an author who typed it twice is told twice rather than once.
    expect(only(boxed({ scripts: boxScripts({ before: miss, after: miss }) }), 'script-unknown-stat').map((f) => f.message)).toEqual([
      '“Mana · Before the AI” looks up the unknown stat name “Vigour”',
      '“Mana · After the AI” looks up the unknown stat name “Vigour”',
    ]);
  });

  it('warns that delta reads zero in the before box, and stays silent about the after box', () => {
    const boxed = (over: Partial<Stat>) => base({ stats: [stat({ id: 's1', name: 'Mana', ...over })] });
    const reads = 'return self.value + self.delta.ai.value;';

    const found = only(boxed({ scripts: boxScripts({ before: reads }) }), 'script-before-reads-delta');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toBe(
      '“Mana · Before the AI” reads delta, but it runs before the AI and before Regen, so every delta is zero',
    );
    expect(found[0].items.map((i) => i.id)).toEqual(['s1']);

    // The after box is where delta means something, so the same text there raises nothing.
    expect(only(boxed({ scripts: boxScripts({ after: reads }) }), 'script-before-reads-delta')).toEqual([]);
  });

  it('reads delta through the bracket form too, and leaves a variable of that name alone', () => {
    const before = (beforeCode: string) => only(
      base({ stats: [stat({ id: 's1', name: 'Mana', scripts: boxScripts({ before: beforeCode }) })] }),
      'script-before-reads-delta',
    );
    expect(before('return stats.Mana["delta"].total.value;')).toHaveLength(1);
    expect(before('return self?.delta.regen.value;')).toHaveLength(1);
    // An author's own `delta` is not the sandbox's: nothing injects a bare one, so nothing is stranded.
    expect(before('const delta = 3;\nreturn self.value + delta;')).toEqual([]);
  });

  it('reads every before script on a stat, not only the first', () => {
    const scripts: Script[] = [
      { id: 'b1', timing: 'before', code: 'return 1;' },
      { id: 'b2', timing: 'before', code: 'return self.value + self.delta.ai.value;' },
    ];
    expect(only(base({ stats: [stat({ id: 's1', name: 'Mana', scripts })] }), 'script-before-reads-delta')).toHaveLength(1);
  });

  it('names each before script that reads delta, by its name', () => {
    const scripts: Script[] = [
      { id: 'b1', name: 'Drain', timing: 'before', code: 'return self.delta.ai.value;' },
      { id: 'b2', name: 'Gain', timing: 'before', code: 'return self.delta.regen.value;' },
    ];
    expect(only(base({ stats: [stat({ id: 's1', name: 'Mana', scripts })] }), 'script-before-reads-delta').map((f) => f.message)).toEqual([
      '“Drain” (Before the AI) on “Mana” reads delta, but it runs before the AI and before Regen, so every delta is zero',
      '“Gain” (Before the AI) on “Mana” reads delta, but it runs before the AI and before Regen, so every delta is zero',
    ]);
  });
});

describe('script rules read trait and world scripts', () => {
  const UNKNOWN = 'script-unknown-stat';
  const DELTA = 'script-before-reads-delta';
  const blueprints = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
  const vigor = stat({ id: 'vigor', name: 'Vigor' });
  const after = (code: string): Script[] => [{ id: 'sc', timing: 'after', code }];
  const before = (code: string): Script[] => [{ id: 'sc', timing: 'before', code }];
  const summaryOf = (ruleId: string) => RULES.find((rule) => rule.id === ruleId)!.summary(2);
  const withTrait = (scripts: Script[], over: Partial<RuleWorld> = {}) =>
    base({ stats: [vigor], traits: [trait({ id: 'brave', name: 'Brave', scripts })], ...over });
  const withWorldScript = (scripts: Script[]) => base({ stats: [vigor], scripts });
  const worldItem = { id: scriptEntryKey({ kind: 'world' }, 'sc'), name: 'World · After the AI', section: 'scripts' };

  it('flags an unknown stat in a global trait script, filed under Traits', () => {
    const found = only(withTrait(after('return stats.Vigro.value;')), UNKNOWN);
    expect(found.map(({ message, items }) => ({ message, items }))).toEqual([{
      message: '“Brave · After the AI” looks up the unknown stat name “Vigro”',
      items: [{ id: 'brave', name: 'Brave', section: 'traits' }],
    }]);
    expect(only(withTrait(after('return stats.Vigor.value;')), UNKNOWN)).toEqual([]);
  });

  it('flags an unknown stat in a world script, filed under Scripts', () => {
    const found = only(withWorldScript(after('const v = stats.Vigour; return 0;')), UNKNOWN);
    expect(found.map(({ message, items }) => ({ message, items }))).toEqual([{
      message: '“World · After the AI” looks up the unknown stat name “Vigour”',
      items: [worldItem],
    }]);
  });

  it('files an entity’s own trait script under Entities', () => {
    const ash: Entity = { ...resident, id: 'ash', name: 'Ash', traits: [trait({ id: 'own', name: 'Grim', scripts: after('return stats.Vigro.value;') })] };
    const found = only(base({ stats: [vigor], entities: [resident, ash] }), UNKNOWN);
    expect(found.map(({ message, items }) => ({ message, items }))).toEqual([{
      message: '“Grim · After the AI” of “Ash” looks up the unknown stat name “Vigro”',
      items: [{ id: 'ash', name: 'Ash', section: 'entities' }],
    }]);
  });

  it('files a stat script under Stats', () => {
    const found = only(base({ stats: [stat({ id: 's1', name: 'Mana', scripts: after('return stats.Vigro.value;') })] }), UNKNOWN);
    expect(found[0].items).toEqual([{ id: 's1', name: 'Mana', section: 'stats' }]);
  });

  it('reports owner.stats in a world script and a global trait script, which have no owner', () => {
    expect(only(withWorldScript(after('return owner.stats.Vigor.value;')), UNKNOWN).map((f) => f.message)).toEqual([
      '“World · After the AI” looks up “Vigor” on its owner, but a world script has no owner',
    ]);
    expect(only(withTrait(after('return owner.stats.Vigor.value;')), UNKNOWN).map((f) => f.message)).toEqual([
      '“Brave · After the AI” looks up “Vigor” on its owner, but a global trait has no owner',
    ]);
  });

  describe('a Blueprint trait', () => {
    const guard = (code: string) => trait({ id: 'guard', name: 'Guard', groupId: 'bp', scripts: after(code) });
    const linker = (id: string, name: string, stats: Stat[], scripts?: Script[]): Entity => ({
      ...resident, id, name, stats,
      traitLinks: [{
        id: `l-${id}`, originalId: 'guard', kind: 'trait', originalName: 'Guard', groupId: null,
        ...(scripts ? { overrides: { guard: { scripts: { value: scripts, blueprint: [] } } } } : {}),
      }],
    });
    const blueprintWorld = (code: string, entities: Entity[]) =>
      base({ stats: [vigor], traitGroups: [blueprints], traits: [guard(code)], entities: [resident, ...entities] });
    const rage = stat({ id: 'rage', name: 'Rage' });

    it('judges owner.stats against each entity that links it, and names the one that misses', () => {
      const w = blueprintWorld('return owner.stats.Rage.value;', [linker('ash', 'Ash', [rage]), linker('bree', 'Bree', [])]);
      expect(only(w, UNKNOWN).map(({ message, items }) => ({ message, items }))).toEqual([{
        message: '“Guard · After the AI” looks up the stat “Rage” on its owner, which “Bree” doesn’t have',
        items: [{ id: 'guard', name: 'Guard', section: 'traits' }],
      }]);
      expect(only(w, 'script-unknown-blueprint-owner-stat')).toEqual([]);
    });

    it('raises nothing on owner.stats when no entity links it, since it never runs', () => {
      expect(only(blueprintWorld('return owner.stats.Rage.value;', []), UNKNOWN)).toEqual([]);
    });

    it('leaves out an entity whose link overrides the scripts, and checks that entity’s own copy instead', () => {
      const w = blueprintWorld('return owner.stats.Rage.value;', [linker('ash', 'Ash', [rage]), linker('bree', 'Bree', [], after('return 1;'))]);
      expect(only(w, UNKNOWN)).toEqual([]);
      const typo = blueprintWorld('return 1;', [linker('bree', 'Bree', [], after('return owner.stats.Rgae.value;'))]);
      expect(only(typo, UNKNOWN).map(({ message, items }) => ({ message, items }))).toEqual([{
        message: '“Guard · After the AI” of “Bree” looks up the unknown stat name “Rgae” on its owner',
        items: [{ id: 'bree', name: 'Bree', section: 'entities' }],
      }]);
    });
  });

  it('warns on a trait and a world Before the AI script that reads delta', () => {
    const reads = 'return stats.Vigor.delta.ai.value;';
    expect(only(withTrait(before(reads)), DELTA).map(({ severity, message, items }) => ({ severity, message, items }))).toEqual([{
      severity: 'warning',
      message: '“Brave · Before the AI” reads delta, but it runs before the AI and before Regen, so every delta is zero',
      items: [{ id: 'brave', name: 'Brave', section: 'traits' }],
    }]);
    expect(only(withWorldScript(before(reads)), DELTA).map(({ message, items }) => ({ message, items }))).toEqual([{
      message: '“World · Before the AI” reads delta, but it runs before the AI and before Regen, so every delta is zero',
      items: [{ ...worldItem, name: 'World · Before the AI' }],
    }]);
    expect(only(withTrait(after(reads)), DELTA)).toEqual([]);
  });

  it('warns on an entity’s own Before the AI stat script that reads delta', () => {
    const ash: Entity = { ...resident, id: 'ash', name: 'Ash', stats: [stat({ id: 'grit', name: 'Grit', scripts: before('return self.delta.ai.value;') })] };
    expect(only(base({ entities: [resident, ash] }), DELTA).map((f) => f.items)).toEqual([[{ id: 'ash', name: 'Ash', section: 'entities' }]]);
  });

  it('counts scripts, not stats, in the summaries', () => {
    expect(summaryOf(UNKNOWN)).toBe('2 scripts look up unknown stat names');
    expect(summaryOf(DELTA)).toBe('2 scripts read delta in their Before the AI timing, where every delta is zero');
  });
});

describe('script two writers rule', () => {
  const RULE = 'script-two-writers';
  const coded = (stats: Stat[]) => only(base({ stats }), RULE);

  it('warns once, naming both boxes, when a hub and the target’s own box write one field', () => {
    const found = coded([
      stat({ id: 'h', name: 'Health', scripts: boxScripts({ after: 'self.value = 10;' }) }),
      stat({ id: 'd', name: 'Fate', scripts: boxScripts({ after: 'stats.Health.value = 1;' }) }),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toBe(
      'Two scripts write the value of “Health”, in this order: “Health · After the AI”, then “Fate · After the AI”. Each reads what the one before it wrote.',
    );
    expect(found[0].items.map((i) => i.id)).toEqual(['h']);
  });

  it('warns once when two hubs write one field, and names each script a hub writes from', () => {
    const found = coded([
      stat({ id: 'h', name: 'Health' }),
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'stats.Health.max = 5;' }) }),
      stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats.Health.max = 6;' }) }),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].message).toBe(
      'Two scripts write the max of “Health”, in this order: “Fate · After the AI”, then “Luck · After the AI”. Each reads what the one before it wrote.',
    );
  });

  it('keeps writers of different timings apart, so a before hub and an after hub stay quiet', () => {
    expect(coded([
      stat({ id: 'h', name: 'Health' }),
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ before: 'stats.Health.max = 5;' }) }),
      stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats.Health.max = 6;' }) }),
    ])).toEqual([]);
  });

  it('names a named script by its name, timing and stat', () => {
    const [found] = coded([
      stat({ id: 'h', name: 'Health', scripts: [{ id: 's1', name: 'Clamp', timing: 'after', code: 'self.value = 1;' }] }),
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'stats.Health.value = 2;' }) }),
    ]);
    expect(found.message).toBe('Two scripts write the value of “Health”, in this order: “Clamp” (After the AI) on “Health”, then “Fate · After the AI”. Each reads what the one before it wrote.');
  });

  it('counts a world script and a trait script as writers', () => {
    const found = only(base({
      scripts: [{ id: 'w1', timing: 'after', code: 'stats.Health.value = 1;' }],
      stats: [stat({ id: 'h', name: 'Health' })],
      traits: [{ id: 't1', name: 'Brave', modifiers: [], scripts: [{ id: 'ts', timing: 'after', code: 'stats.Health.value = 2;' }] }],
    }), RULE);
    expect(found.map((f) => f.message)).toEqual([
      'Two scripts write the value of “Health”, in this order: “World · After the AI”, then “Brave · After the AI”. Each reads what the one before it wrote.',
    ]);
    // A named world script names the world as its home.
    const named = only(base({
      scripts: [{ id: 'w1', name: 'Tide', timing: 'after', code: 'stats.Health.value = 1;' }],
      stats: [stat({ id: 'h', name: 'Health', scripts: boxScripts({ after: 'self.value = 2;' }) })],
    }), RULE);
    expect(named.map((f) => f.message)).toEqual([
      'Two scripts write the value of “Health”, in this order: “Tide” (After the AI) on the world, then “Health · After the AI”. Each reads what the one before it wrote.',
    ]);
  });

  it('counts two scripts of one timing on one stat as two writers', () => {
    const scripts: Script[] = [
      { id: 'a1', timing: 'after', code: 'stats.Health.value = 1;' },
      { id: 'a2', timing: 'after', code: 'stats.Health.value = 2;' },
    ];
    expect(coded([stat({ id: 'h', name: 'Health' }), stat({ id: 'a', name: 'Fate', scripts })])).toHaveLength(1);
  });

  it('counts the dot and the bracket literal, and says nothing of a computed name', () => {
    const health = stat({ id: 'h', name: 'Health' });
    const pair = (a: string, b: string) => coded([
      health, stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: a }) }), stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: b }) }),
    ]);
    expect(pair('stats.Health.value = 1;', 'stats["Health"]["value"] += 1;')).toHaveLength(1);
    expect(pair('stats.Health.value = 1;', 'const n = "Health"; stats[n].value = 2;')).toEqual([]);
    expect(pair('stats.Health.value = 1;', 'stats[`Health`].value = 2;')).toHaveLength(1);
  });

  it('warns per field, so two writers on different fields stay quiet', () => {
    expect(coded([
      stat({ id: 'h', name: 'Health' }),
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'stats.Health.value = 1;' }) }),
      stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats.Health.max = 9;' }) }),
    ])).toEqual([]);
  });

  it('stays quiet for one writer, a read, and one box writing a field twice', () => {
    expect(coded([stat({ id: 'h', name: 'Health', scripts: boxScripts({ after: 'self.value = 1;' }) })])).toEqual([]);
    expect(coded([
      stat({ id: 'h', name: 'Health' }),
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'return stats.Health.value + 1;' }) }),
      stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats.Health.value = 1;\nstats.Health.value += 2;' }) }),
    ])).toEqual([]);
  });

  it('stays quiet for the before and the after script of one stat, which never run in one timing', () => {
    expect(coded([stat({ id: 'h', name: 'Health', scripts: boxScripts({ before: 'self.value = 1;', after: 'self.value += 2;' }) })])).toEqual([]);
  });

  it('lists the writers in the Scripts tab’s order, which a drag changes', () => {
    const script = (name: string, order?: number): Script => ({ id: name, name, timing: 'after', code: 'stats.Health.value = 1;', ...(order === undefined ? {} : { order }) });
    const names = (scripts: Script[]) => only(base({ stats: [stat({ id: 'h', name: 'Health' })], scripts }), RULE)[0].message;
    expect(names([script('Alpha'), script('Beta')])).toMatch(/Alpha.*then.*Beta/);
    expect(names([script('Alpha', 1), script('Beta', 0)])).toMatch(/Beta.*then.*Alpha/);
  });

  it('counts the scripts when more than two write one field, and names each', () => {
    const [found] = coded([
      stat({ id: 'h', name: 'Health', scripts: boxScripts({ after: 'self.max = 1;' }) }),
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'stats.Health.max = 2;' }) }),
      stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats.Health.max = 3;' }) }),
    ]);
    expect(found.message).toBe(
      '3 scripts write the max of “Health”, in this order: “Health · After the AI”, then “Fate · After the AI”, then “Luck · After the AI”. Each reads what the one before it wrote.',
    );
  });

  it('ignores a write to a stat the owner lacks', () => {
    expect(coded([
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'stats.Missing.value = 1;' }) }),
      stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats.Missing.value = 2;' }) }),
    ])).toEqual([]);
  });

  // A static rule can't tell when an Enabled gate holds, so a gated stat reads as one that can be live.
  it('resolves a shared name as the sandbox does: the later stat wins, gated or not', () => {
    const writers = [
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'stats.Health.value = 1;' }) }),
      stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats.Health.value = 2;' }) }),
    ];
    const later = coded([stat({ id: 'h1', name: 'Health' }), stat({ id: 'h2', name: 'Health' }), ...writers]);
    expect(later.map((f) => f.items[0].id)).toEqual(['h2']);
    const gated = coded([stat({ id: 'h1', name: 'Health' }), stat({ id: 'h2', name: 'Health', ...OFF }), ...writers]);
    expect(gated.map((f) => f.items[0].id)).toEqual(['h2']);
  });

  it('counts a gated stat’s box as a writer, and a gated stat as a target', () => {
    expect(coded([
      stat({ id: 'h', name: 'Health', scripts: boxScripts({ after: 'self.value = 1;' }) }),
      stat({ id: 'a', name: 'Fate', ...OFF, scripts: boxScripts({ after: 'stats.Health.value = 2;' }) }),
    ]).map((f) => f.items[0].id)).toEqual(['h']);
    expect(coded([
      stat({ id: 'h', name: 'Health', ...OFF }),
      stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'stats.Health.value = 1;' }) }),
      stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats.Health.value = 2;' }) }),
    ]).map((f) => f.items[0].id)).toEqual(['h']);
  });

  it('reads a stat by its code name when the name carries a chip', () => {
    const found = only(base({
      placeholders: [{ id: 'ph-beast', name: 'Beast', values: phValues(['Wolf', 'Bear']) }],
      stats: [
        stat({ id: 'h', name: '{{ph:ph-beast:world:p1}} Power' }),
        stat({ id: 'a', name: 'Fate', scripts: boxScripts({ after: 'stats["Beast Power"].value = 1;' }) }),
        stat({ id: 'b', name: 'Luck', scripts: boxScripts({ after: 'stats["Beast Power"].value = 2;' }) }),
      ],
    }), RULE);
    expect(found).toHaveLength(1);
  });

  describe('per owner', () => {
    const blueprints = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
    const guard = stat({ id: 'guard', name: 'Guard', groupId: 'bp', scripts: boxScripts({ after: 'self.value = 2;' }) });
    const link = (id: string) => ({ id, originalId: 'guard', kind: 'stat' as const, originalName: 'Guard', groupId: null });
    const owner = (id: string, over: Partial<Entity> = {}): Entity => ({
      id, name: id, locations: ['harbor'], playerDescription: 'Seen.', aiDescription: 'A regular.', statLinks: [link(`${id}-link`)], ...over,
    });
    const hub = stat({ id: 'hub', name: 'Hub', scripts: boxScripts({ after: 'owner.stats.Guard.value = 1;' }) });

    it('warns for the owner whose copy two boxes write, and for no one else', () => {
      const found = only(base({
        statGroups: [blueprints], stats: [guard],
        entities: [owner('Maren', { stats: [hub] }), owner('Tobb')],
      }), RULE);
      expect(found).toHaveLength(1);
      expect(found[0].message).toBe(
        'Two scripts write the value of “Guard” on “Maren”, in this order: “Hub · After the AI”, then “Guard · After the AI”. Each reads what the one before it wrote.',
      );
      expect(found[0].items).toEqual([{ id: 'Maren', name: 'Maren', section: 'entities' }]);
    });

    it('reads each owner’s copy of a Blueprint stat as its own, so two owners writing theirs raise nothing', () => {
      expect(only(base({
        statGroups: [blueprints], stats: [guard], entities: [owner('Maren'), owner('Tobb')],
      }), RULE)).toEqual([]);
    });

    it('warns once per owner that holds the same pair of writers', () => {
      const found = only(base({
        statGroups: [blueprints], stats: [guard],
        entities: [owner('Maren', { stats: [hub] }), owner('Tobb', { stats: [hub] })],
      }), RULE);
      expect(found.map((f) => f.items[0].id)).toEqual(['Maren', 'Tobb']);
    });

    it('keeps the world’s stats and an entity’s apart, though their names match', () => {
      const maren = (code: string) => only(base({
        stats: [stat({ id: 'ph', name: 'Health', scripts: boxScripts({ after: 'self.value = 1;' }) })],
        entities: [owner('Maren', {
          statLinks: [],
          stats: [stat({ id: 'eh', name: 'Health' }), stat({ id: 'ef', name: 'Fate', scripts: boxScripts({ after: code }) })],
        })],
      }), RULE);
      expect(maren('owner.stats.Health.value = 2;')).toEqual([]);
      // `stats` is the world's in every box, so the same write without `owner` races the world's own box.
      expect(maren('stats.Health.value = 2;').map((f) => f.items[0].id)).toEqual(['ph']);
    });

    it('leaves a Blueprint stat out of the player’s owner', () => {
      // Were Guard the player's, its box and Fate's own box would both write Fate's value.
      const reaching = stat({ id: 'guard', name: 'Guard', groupId: 'bp', scripts: boxScripts({ after: 'stats.Fate.value = 3;' }) });
      expect(only(base({
        statGroups: [blueprints],
        stats: [reaching, stat({ id: 'p', name: 'Fate', scripts: boxScripts({ after: 'self.value = 1;' }) })],
      }), RULE)).toEqual([]);
    });
  });

  describe('across owners', () => {
    const blueprints = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
    const destruction = (code?: string) => stat({ id: 'dest', name: 'Destruction', ...(code ? { scripts: boxScripts({ after: code }) } : {}) });
    const creature = (stats: Stat[], over: Partial<Entity> = {}): Entity => ({
      id: 'creature', name: 'The Creature', locations: ['harbor'], playerDescription: 'Huge.', aiDescription: 'A beast.', stats, ...over,
    });
    const rage = (code?: string) => stat({ id: 'rage', name: 'Rage', ...(code ? { scripts: boxScripts({ after: code }) } : {}) });

    it('warns once, naming both writers, when a Creature box and a world box write one world field', () => {
      const found = only(base({
        stats: [destruction('self.value = 1;')],
        entities: [creature([rage('stats.Destruction.value = 50;')])],
      }), RULE);
      expect(found).toHaveLength(1);
      expect(found[0].message).toBe(
        'Two scripts write the value of “Destruction”, in this order: “Destruction · After the AI”, then “Rage · After the AI” of “The Creature”. Each reads what the one before it wrote.',
      );
      expect(found[0].items).toEqual([{ id: 'dest', name: 'Destruction' }]);
    });

    it('counts owner.stats, entities["Name"].stats, persona.stats and self as one target when they reach one stat', () => {
      const found = only(base({
        stats: [
          stat({ id: 'w1', name: 'Alarm', scripts: boxScripts({ after: 'entities["The Creature"].stats.Rage.max = 5;' }) }),
          stat({ id: 'w2', name: 'Dread', scripts: boxScripts({ after: 'persona.stats["Rage"].max = 6;' }) }),
        ],
        entities: [creature([rage('self.max = 7;'), stat({ id: 'fury', name: 'Fury', scripts: boxScripts({ after: 'owner.stats.Rage.max = 8;' }) })], { persona: true })],
      }), RULE);
      expect(found).toHaveLength(1);
      expect(found[0].message).toBe(
        '4 scripts write the max of “Rage” on “The Creature”, in this order: “Alarm · After the AI”, then “Dread · After the AI”, '
        + 'then “Rage · After the AI”, then “Fury · After the AI”. Each reads what the one before it wrote.',
      );
      expect(found[0].items).toEqual([{ id: 'creature', name: 'The Creature', section: 'entities' }]);
    });

    it('reads entities.Name by dot as well, and leaves a computed entity name out of reach', () => {
      const pair = (code: string) => only(base({
        stats: [stat({ id: 'w1', name: 'Alarm', scripts: boxScripts({ after: code }) })],
        entities: [creature([rage('self.value = 1;')])],
      }), RULE);
      expect(pair('entities.Bram.stats.Rage.value = 2;')).toEqual([]);
      expect(pair('const who = "The Creature"; entities[who].stats.Rage.value = 2;')).toEqual([]);
      const dotted = only(base({
        stats: [stat({ id: 'w1', name: 'Alarm', scripts: boxScripts({ after: 'entities.Bram.stats.Rage.value = 2;' }) })],
        entities: [creature([rage('self.value = 1;')], { id: 'bram', name: 'Bram' })],
      }), RULE);
      expect(dotted.map((f) => f.items[0].id)).toEqual(['bram']);
    });

    it('reaches every entity that can be played through persona, and no other', () => {
      const tobb: Entity = creature([rage('self.value = 1;')], { id: 'tobb', name: 'Tobb', persona: true });
      const maren: Entity = creature([rage('self.value = 1;')], { id: 'maren', name: 'Maren', customPersona: true });
      const bram: Entity = creature([rage('self.value = 1;')], { id: 'bram', name: 'Bram' });
      const found = only(base({
        stats: [stat({ id: 'w1', name: 'Alarm', scripts: boxScripts({ after: 'persona.stats.Rage.value = 2;' }) })],
        entities: [tobb, maren, bram],
      }), RULE);
      expect(found.map((f) => f.items[0].id)).toEqual(['tobb', 'maren']);
    });

    it('reaches no stat through owner in a world box, since a world stat has no owner', () => {
      expect(only(base({
        stats: [destruction('self.value = 1;'), stat({ id: 'w1', name: 'Alarm', scripts: boxScripts({ after: 'owner.stats.Destruction.value = 2;' }) })],
      }), RULE)).toEqual([]);
    });

    it('counts each owner of a Blueprint box as a writer of a world field', () => {
      const guard = stat({ id: 'guard', name: 'Guard', groupId: 'bp', scripts: boxScripts({ after: 'stats.Destruction.value += 1;' }) });
      const owner = (id: string): Entity => ({
        id, name: id, locations: ['harbor'], playerDescription: 'Seen.', aiDescription: 'A regular.',
        statLinks: [{ id: `${id}-link`, originalId: 'guard', kind: 'stat', originalName: 'Guard', groupId: null }],
      });
      const owners = (...ids: string[]) => only(base({
        statGroups: [blueprints], stats: [destruction(), guard], entities: ids.map(owner),
      }), RULE);
      const found = owners('Maren', 'Tobb');
      expect(found).toHaveLength(1);
      expect(found[0].message).toBe(
        'Two scripts write the value of “Destruction”, in this order: “Guard · After the AI” of “Maren”, then “Guard · After the AI” of “Tobb”. Each reads what the one before it wrote.',
      );
      expect(owners('Maren')).toEqual([]);
    });
  });
});

describe('dictionary rules', () => {
  it('flags an entry with no keywords that isn’t constant, and quiets once either is supplied', () => {
    const found = only(base({ dictionaries: [book([entry({ id: 'd1', name: 'Herbs' })])] }), 'dictionary-entry-inert');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].items.map((i) => i.id)).toEqual(['d1']);
    expect(runRules(base({ dictionaries: [book([entry({ id: 'd1', name: 'Herbs', constant: true })])] }))).toEqual([]);
    expect(runRules(base({ dictionaries: [book([entry({ id: 'd1', name: 'Herbs', key: ['herb'] })])] }))).toEqual([]);
  });

  it('flags secondary keywords with no primary ones as their own sharper problem', () => {
    const w = base({ dictionaries: [book([entry({ id: 'd1', name: 'Herbs', secondaryKeys: ['fen'] })])] });
    const found = only(w, 'dictionary-secondary-without-primary');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    // The sharper diagnosis owns this entry; the bare no-keywords rule stays out of it.
    expect(only(w, 'dictionary-entry-inert')).toEqual([]);
    expect(runRules(base({
      dictionaries: [book([entry({ id: 'd1', name: 'Herbs', key: ['herb'], secondaryKeys: ['fen'] })])],
    }))).toEqual([]);
  });

  it('flags a regex keyword that doesn’t compile, primary or secondary, only under useRegex', () => {
    const broken = base({ dictionaries: [book([entry({ id: 'd1', name: 'Herbs', key: ['(unclosed'], useRegex: true })])] });
    const found = only(broken, 'dictionary-regex-invalid');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].message).toContain('(unclosed');

    const secondary = base({
      dictionaries: [book([entry({ id: 'd1', name: 'Herbs', key: ['herb'], secondaryKeys: ['('], useRegex: true })])],
    });
    expect(only(secondary, 'dictionary-regex-invalid')).toHaveLength(1);

    // Without useRegex the same text is a literal substring, and a valid pattern is fine.
    expect(runRules(base({ dictionaries: [book([entry({ id: 'd1', name: 'Herbs', key: ['(unclosed'] })])] }))).toEqual([]);
    expect(runRules(base({
      dictionaries: [book([entry({ id: 'd1', name: 'Herbs', key: ['herb(s)?'], useRegex: true })])],
    }))).toEqual([]);
  });
});

describe('reachability rules', () => {
  it('flags a world where no location is a starting location, with the Locations tab as the way in', () => {
    const found = only(base({ locations: [{ id: 'harbor', name: 'Fen' }] }), 'no-starting-location');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].section).toBe('locations');
    expect(runRules(base({ locations: [{ id: 'harbor', name: 'Fen', isStarting: true }] }))).toEqual([]);
  });

  it('flags the legacy isStartLocation field, which the game no longer reads', () => {
    const withLegacy = base({
      locations: [{ id: 'harbor', name: 'Fen', isStartLocation: true } as GameLocation],
    });
    const found = only(withLegacy, 'legacy-start-location');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['harbor']);
    expect(found[0].message).toContain('Mark it as a starting location instead.');
    expect(runRules(base({ locations: [{ id: 'harbor', name: 'Fen', isStarting: true }] }))).toEqual([]);
  });

  it('only advises deleting the field once a live flag already carries the start intent', () => {
    // The checkbox is checked and the warning still shows — right, the dead key still ships in every
    // export — but "flag it as a starting location instead" would be telling the author to do a done thing.
    const found = only(base({
      locations: [{ id: 'harbor', name: 'Fen', isStarting: true, isStartLocation: true } as GameLocation],
    }), 'legacy-start-location');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('Delete the field.');
    expect(found[0].message).not.toContain('starting location instead');
  });

  it('fires on a false-valued legacy field too, but only advises deleting it', () => {
    // Presence is the defect — a dead key lingering — but a false value carries no start intent.
    const found = only(base({
      locations: [{ id: 'l1', name: 'Fen', isStarting: true, isStartLocation: false } as GameLocation],
    }), 'legacy-start-location');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('Delete the field.');
    expect(found[0].message).not.toContain('starting location instead');
  });

  it('flags an entity placed in no location, and quiets once it is placed', () => {
    const found = only(base({ entities: [{ id: 'e1', name: 'Farm Visitors' }] }), 'entity-nowhere');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['e1']);
    expect(runRules(world([{ id: 'e1', name: 'Farm Visitors' }]))).toEqual([]);
  });

  it('flags an entity with no code name once the world has scripts, and quiets once it is named', () => {
    const coded = (name: string, code = 'return 1;') => base({
      entities: [{ id: 'e1', name, locations: ['l1'] }],
      stats: [stat({ id: 's1', name: 'Vigor', scripts: boxScripts({ after: code }) })],
    });
    const found = only(coded(''), 'entity-no-code-name');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['e1']);
    expect(found[0].message).toBe('An entity has no name, so scripts can’t look it up');
    expect(RULES.find((rule) => rule.id === 'entity-no-code-name')?.summary(2)).toBe('2 entities have no code name, so scripts can’t look them up');
    // A name of only a chip no placeholder answers is written, but reads as no code name.
    const [chipOnly] = only(coded('{{ph:gone:world:Gone}}'), 'entity-no-code-name');
    expect(chipOnly.message).toMatch(/^“.+” has no code name, so scripts can’t look it up$/);
    expect(only(coded('Maren'), 'entity-no-code-name')).toEqual([]);
    expect(only(coded('', ''), 'entity-no-code-name')).toEqual([]);
  });

  it('catches the Centaur Breeder class of defects together', () => {
    // The real pre-sweep shape: a legacy start flag standing in for isStarting, and a cast member in no location.
    const w = base({
      locations: [{ id: 'pasture', name: 'Pasture', isStartLocation: true } as GameLocation],
      entities: [{ id: 'e1', name: 'Farm Visitors' }],
    });
    const ids = new Set(runRules(w).map((f) => f.ruleId));
    expect(ids).toContain('no-starting-location');
    expect(ids).toContain('legacy-start-location');
    expect(ids).toContain('entity-nowhere');
  });

  it('stays silent on a plain world that uses none of the advanced features', () => {
    expect(runRules({
      ...world([{ id: 'e1', name: 'Maren' }]),
      stats: [stat({ id: 's1', name: 'Vigor' })],
      dictionaries: [book([entry({ id: 'd1', name: 'Fen Lore', key: ['fen'] })])],
      traits: [trait({ id: 't1', name: 'Hardy' })],
    })).toEqual([]);
  });
});

describe('stat sanity rules', () => {
  // A stat opens at its authored value (Q8).
  const oneStat = (over: Partial<Stat>, traits: Trait[] = []) =>
    base({ stats: [stat({ id: 's1', name: 'Fertility', ...over })], traits });

  it('flags a starting value outside the stat’s own range, either end', () => {
    const high = only(oneStat({ value: 120 }), 'stat-starting-out-of-range');
    expect(high).toHaveLength(1);
    expect(high[0].severity).toBe('error');
    expect(high[0].items.map((i) => i.id)).toEqual(['s1']);
    expect(high[0].message).toContain('120');
    expect(only(oneStat({ value: -5 }), 'stat-starting-out-of-range')).toHaveLength(1);
    // Both bounds are inclusive, and a stat with no authored start opens at its floor.
    expect(runRules(oneStat({ value: 100 }))).toEqual([]);
    expect(runRules(oneStat({ value: 0 }))).toEqual([]);
    expect(runRules(oneStat({}))).toEqual([]);
  });

  it('reads the start from the authored value, never from `starting` (Q8)', () => {
    expect(only(oneStat({ value: 250 }), 'stat-starting-out-of-range')).toHaveLength(1);
    expect(only(oneStat({ starting: 50, value: 250 }), 'stat-starting-out-of-range')).toHaveLength(1);
    expect(only(oneStat({ starting: 250, value: 50 }), 'stat-starting-out-of-range')).toEqual([]);
  });

  const banded = (over: Partial<Stat>) => oneStat({
    descriptors: [{ id: 'd1', threshold: 30, description: 'barren' }, { id: 'd2', threshold: 60, description: 'fertile' }],
    ...over,
  });

  it('flags a starting value that lands above every descriptor band', () => {
    const found = only(banded({ value: 80 }), 'stat-start-no-descriptor');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('Fertility');
    // A band at 60 covers the value 60 and nothing above it.
    expect(only(banded({ value: 60 }), 'stat-start-no-descriptor')).toEqual([]);
  });

  it('states the start and where coverage stops in the same units, so the two are comparable', () => {
    const message = only(banded({ value: 80 }), 'stat-start-no-descriptor')[0].message;
    // Raw thresholds, so both numbers are stat values: the start, and the top band's own ceiling.
    expect(message).toContain('starts at 80 of 100');
    expect(message).toContain('stops at 60 of 100');
  });

  it('reads thresholds as raw stat values, so a wider range leaves the bands where they were', () => {
    // The rockets case: raising max cannot move a raw band, so 80 stays above the 60 band either way.
    expect(only(banded({ max: 200, value: 80 }), 'stat-start-no-descriptor')).toHaveLength(1);
    expect(only(banded({ max: 200, value: 50 }), 'stat-start-no-descriptor')).toEqual([]);
  });

  it('reads them as percentages of min→max when the stat opts in, and says so in percent', () => {
    // Min 0 / max 200 puts the value 80 at 40% — inside the 60 band.
    const proportional = (over: Partial<Stat>) => banded({ max: 200, thresholdUnit: 'percent', ...over });
    expect(only(proportional({ value: 80 }), 'stat-start-no-descriptor')).toEqual([]);
    const found = only(proportional({ value: 140 }), 'stat-start-no-descriptor');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('starts at 70%');
    expect(found[0].message).toContain('stops at 60%');
  });

  it('flags a threshold that sits outside the values the stat can ever hold', () => {
    // A 0–10 stat still banded 30/60: the percent numbers the old reading left behind.
    const found = only(banded({ max: 10 }), 'stat-descriptor-out-of-range');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('30 of 10');
    expect(found[0].message).toContain('never reaches it');
  });

  it('flags a threshold under the floor, which no value can reach downward', () => {
    const found = only(banded({ min: 50, max: 100, value: 60, descriptors: [
      { id: 'd1', threshold: 20, description: 'barren' },
      { id: 'd2', threshold: 100, description: 'fertile' },
    ] }), 'stat-descriptor-out-of-range');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('never falls that low');
  });

  it('says nothing about thresholds inside the range, under either unit', () => {
    expect(only(banded({ max: 100 }), 'stat-descriptor-out-of-range')).toEqual([]);
    expect(only(banded({ max: 10, thresholdUnit: 'percent' }), 'stat-descriptor-out-of-range')).toEqual([]);
  });

  it('measures a percent stat’s thresholds against 0–100, not against its own ceiling', () => {
    const found = only(banded({
      max: 10, thresholdUnit: 'percent',
      descriptors: [{ id: 'd1', threshold: 150, description: 'impossible' }],
    }), 'stat-descriptor-out-of-range');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('150%');
  });

  it('flags bands that stop short of Max, naming where coverage ends in the stat’s own unit', () => {
    // The Vane Hollow shape: thresholds read as band floors, so the author's top band covers nothing above it.
    const found = only(banded({ value: 50 }), 'stat-descriptor-coverage-gap');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('stop at 60 of 100');
  });

  it('says nothing when the bands reach Max, or when there are no bands at all', () => {
    expect(only(banded({ descriptors: [
      { id: 'd1', threshold: 30, description: 'barren' }, { id: 'd2', threshold: 100, description: 'fertile' },
    ] }), 'stat-descriptor-coverage-gap')).toEqual([]);
    expect(only(oneStat({}), 'stat-descriptor-coverage-gap')).toEqual([]);
  });

  it('reads the gap through the stat’s unit, so a percent stat is judged against 100%', () => {
    const found = only(banded({ max: 10, thresholdUnit: 'percent', value: 5 }), 'stat-descriptor-coverage-gap');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('stop at 60%');
    expect(only(banded({
      max: 10, thresholdUnit: 'percent', value: 5,
      descriptors: [{ id: 'd1', threshold: 100, description: 'full' }],
    }), 'stat-descriptor-coverage-gap')).toEqual([]);
  });

  it('fires alongside the start finding when the game also opens in the gap — this row carries the fix', () => {
    const ids = runRules(banded({ value: 80 })).map((f) => f.ruleId);
    expect(ids).toContain('stat-start-no-descriptor');
    expect(ids).toContain('stat-descriptor-coverage-gap');
  });

  it('raises only the top band to Max, in the stat’s own unit, leaving the rest untouched', () => {
    const fixedRaw = applyRuleFix(banded({ value: 50 }), 'stat-descriptor-coverage-gap');
    expect(fixedRaw.stats[0].descriptors.map((d) => d.threshold)).toEqual([30, 100]);
    const fixedPct = applyRuleFix(
      banded({ max: 10, thresholdUnit: 'percent', value: 5 }), 'stat-descriptor-coverage-gap');
    expect(fixedPct.stats[0].descriptors.map((d) => d.threshold)).toEqual([30, 100]);
  });

  it('says nothing about a stat that carries no descriptors at all', () => {
    // Descriptors are optional; a stat without them isn't missing a band, it just has no status to report.
    expect(runRules(oneStat({ value: 80 }))).toEqual([]);
  });

  it('leaves the descriptor band alone when the starting value is out of range in the first place', () => {
    // Out-of-range is the sharper diagnosis and already fires; a second row about its band is noise.
    expect(only(banded({ value: 500 }), 'stat-start-no-descriptor')).toEqual([]);
  });

  it('flags two descriptors sharing a threshold, since only the first can ever apply', () => {
    const found = only(oneStat({
      descriptors: [
        { id: 'd1', threshold: 30, description: 'barren' },
        { id: 'd2', threshold: 60, description: 'fertile' },
        { id: 'd3', threshold: 60, description: 'teeming' },
        { id: 'd4', threshold: 100, description: 'brimming' },
      ],
    }), 'stat-descriptor-duplicate-threshold');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('60');
    expect(found[0].message).toContain('teeming');
  });

  it('says nothing about descriptors listed out of order — the band lookup sorts them', () => {
    // Verified against lib/statContext: the matcher sorts ascending before picking, so authored order
    // never decides which band wins.
    expect(runRules(oneStat({
      descriptors: [
        { id: 'd1', threshold: 100, description: 'brimming' },
        { id: 'd2', threshold: 30, description: 'barren' },
      ],
    }))).toEqual([]);
  });

  it('flags a percentage stat whose bounds aren’t 0 and 100', () => {
    const found = only(oneStat({ type: 'percentage', min: 10, max: 50, value: 20 }), 'stat-percentage-bounds');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('10');
    expect(found[0].message).toContain('50');
    expect(runRules(oneStat({ type: 'percentage', min: 0, max: 100 }))).toEqual([]);
    // A number stat is free to use any range it likes.
    expect(runRules(oneStat({ min: 10, max: 50, value: 20 }))).toEqual([]);
  });

  it('flags a trait’s negative starting delta on a stat already resting at its floor', () => {
    // The Centaur Breeder shape: a race penalty written against a stat that opens at zero, so the clamp
    // eats the whole thing and every race starts identical.
    const found = only(
      oneStat({ value: 0 }, [trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] })]),
      'stat-trait-delta-clamped',
    );
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['s1', 't1']);
    expect(found[0].items[1].section).toBe('traits');
  });

  it('reads a persona entity’s owned trait for a clamped starting delta', () => {
    const ashen = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] });
    const w = { ...oneStat({ value: 0 }), entities: [resident, { id: 'e-you', name: 'Wanderer', customPersona: true, traits: [ashen] }] };
    expect(only(w, 'stat-trait-delta-clamped').map((f) => f.items.map((i) => i.id))).toEqual([['s1', 't1']]);
  });

  it('counts the floor the trait itself raises, not just the authored min', () => {
    // A trait that lifts the min to where the stat already sits leaves its own penalty nowhere to go.
    const raises = trait({
      id: 't1',
      name: 'Ashen',
      modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'min', amount: 10 }, { id: 'r1', kind: 'stat', statId: 's1', facet: 'value', amount: -5 }],
    });
    expect(only(oneStat({ value: 10 }, [raises]), 'stat-trait-delta-clamped')).toHaveLength(1);
  });

  it('says nothing when part of the delta actually lands', () => {
    // 12 − 5 clamps to the floor at 10, so 2 points moved: the penalty is real, just smaller than written.
    // Only a delta that moves nothing at all is the defect.
    const partial = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -5 }] });
    expect(runRules(oneStat({ min: 10, value: 12 }, [partial]))).toEqual([]);
    expect(runRules(oneStat({ value: 40 }, [partial]))).toEqual([]);
  });

  it('says nothing about a positive delta, or one on a stat the trait leaves room under', () => {
    const bonus = trait({ id: 't1', name: 'Blessed', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: 10 }] });
    expect(runRules(oneStat({ value: 0 }, [bonus]))).toEqual([]);
  });

  it('flags a trait’s starting delta on a stat whose code recomputes it from scratch', () => {
    // Fertility's code recovers toward a fixed number, healing every race's penalty away within two turns.
    const ashen = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] });
    const found = only(oneStat({ value: 40, scripts: boxScripts({ after: 'return Math.round((stats.find(s => s.name === "Vigor")?.value ?? 0) / 2);' }) }, [ashen]), 'script-overrides-trait');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['s1', 't1']);
    expect(found[0].items[1].section).toBe('traits');
  });

  it('judges each box on its own and names the one that recomputes', () => {
    const ashen = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] });
    const reads = 'return self.value + 1;';
    const recomputes = 'return 25;';
    // The after box reads the stat, so only the before box erases what the trait set.
    const beforeOnly = only(oneStat({ value: 40, scripts: boxScripts({ before: recomputes, after: reads }) }, [ashen]), 'script-overrides-trait');
    expect(beforeOnly.map((f) => f.message)).toEqual([
      '“Ashen” lowers “Fertility” by 10, but that stat’s Before the AI script recomputes its value without '
      + 'reading it, so the next run overwrites the change',
    ]);
    const afterOnly = only(oneStat({ value: 40, scripts: boxScripts({ before: reads, after: recomputes }) }, [ashen]), 'script-overrides-trait');
    expect(afterOnly.map((f) => f.message)).toEqual([
      '“Ashen” lowers “Fertility” by 10, but that stat’s After the AI script recomputes its value without '
      + 'reading it, so the next run overwrites the change',
    ]);
    // Both boxes recompute. One trait change is still one finding, so the collapsed row's count stays a
    // count of trait changes; the message names both boxes instead.
    const both = only(oneStat({ value: 40, scripts: boxScripts({ before: recomputes, after: recomputes }) }, [ashen]), 'script-overrides-trait');
    expect(both.map((f) => f.message)).toEqual([
      '“Ashen” lowers “Fertility” by 10, but that stat’s Before the AI and After the AI scripts recompute its '
      + 'value without reading it, so the next run overwrites the change',
    ]);
  });

  it('says nothing when the code builds on the stat’s own value, which is what the trait moved', () => {
    const ashen = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] });
    // Both ways code can find itself by a literal: its own id, and its own name.
    const byId = 'const me = Object.values(stats).find(s => s.id === "s1"); return Math.min(me.value + 1, me.max);';
    const byName = 'const me = Object.values(stats).find(s => s.name === "Fertility"); return me.value + 1;';
    expect(only(oneStat({ value: 40, scripts: boxScripts({ after: byId }) }, [ashen]), 'script-overrides-trait')).toEqual([]);
    expect(only(oneStat({ value: 40, scripts: boxScripts({ after: byName }) }, [ashen]), 'script-overrides-trait')).toEqual([]);
  });

  it('says nothing when the code reads the self map entry, by bare self or by its own name', () => {
    const ashen = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] });
    const bareSelf = 'return Math.min(self.value + 1, self.max);';
    const dotName = 'return stats.Fertility.value + 1;';
    const bracketName = 'return stats["Fertility"].value + 1;';
    expect(only(oneStat({ value: 40, scripts: boxScripts({ after: bareSelf }) }, [ashen]), 'script-overrides-trait')).toEqual([]);
    expect(only(oneStat({ value: 40, scripts: boxScripts({ after: dotName }) }, [ashen]), 'script-overrides-trait')).toEqual([]);
    expect(only(oneStat({ value: 40, scripts: boxScripts({ after: bracketName }) }, [ashen]), 'script-overrides-trait')).toEqual([]);
  });

  it('reads a chip-bearing stat’s own name as its code name, not as what the chip rolled', () => {
    const ashen = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] });
    const chipped = (code: string) => base({
      placeholders: [{ id: 'ph-beast', name: 'Beast', values: phValues(['Wolf', 'Bear']) }],
      stats: [stat({ id: 's1', name: '{{ph:ph-beast:world:p1}} Power', value: 40, scripts: boxScripts({ after: code }) })],
      traits: [ashen],
    });
    expect(only(chipped('return stats["Beast Power"].value + 1;'), 'script-overrides-trait')).toEqual([]);
    expect(only(chipped('return stats["Wolf Power"].value + 1;'), 'script-overrides-trait')).toHaveLength(1);
  });

  it('still flags code that only reads another stat through the map', () => {
    const ashen = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] });
    const other = base({
      stats: [
        stat({ id: 's1', name: 'Fertility', value: 40, scripts: boxScripts({ after: 'return stats.Vigor.value;' }) }),
        stat({ id: 's2', name: 'Vigor' }),
      ],
      traits: [ashen],
    });
    expect(only(other, 'script-overrides-trait')).toHaveLength(1);
  });

  it('reads a stat’s own id as a lookup only where it is quoted', () => {
    // A short legacy id inside an ordinary number would otherwise read as a self-lookup and quiet the rule.
    const ashen = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: '1', facet: 'value', amount: -10 }] });
    const shortId = (code: string) => base({
      stats: [stat({ id: '1', name: 'Fertility', min: 0, max: 100, value: 40, scripts: boxScripts({ after: code }) })],
      traits: [ashen],
    });
    expect(only(shortId('return 100;'), 'script-overrides-trait')).toHaveLength(1);
    expect(only(shortId('return stats.find(s => s.id === "1").value + 1;'), 'script-overrides-trait')).toEqual([]);
  });

  it('says nothing when a trait moves a bound rather than the value', () => {
    const wider = trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'max', amount: -10 }] });
    expect(only(oneStat({ value: 40, scripts: boxScripts({ after: 'return 25;' }) }, [wider]), 'script-overrides-trait')).toEqual([]);
  });

  it('flags a codeless stat locked in both directions with nothing else able to move it', () => {
    const found = only(oneStat({ noIncrease: true, noDecrease: true }), 'stat-ai-lock-frozen');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].message).toContain('Fertility');
  });

  it('says nothing when something can still move the locked stat', () => {
    const locks = { noIncrease: true, noDecrease: true } as const;
    // Each of the three movers on its own is enough.
    expect(runRules(oneStat({ ...locks, regen: 2 }))).toEqual([]);
    expect(only(oneStat({ ...locks, scripts: boxScripts({ after: 'return 25;' }), value: 25 }), 'stat-ai-lock-frozen')).toEqual([]);
    // Either box counts as code: a stat moved only before the AI is not frozen.
    expect(only(oneStat({ ...locks, scripts: boxScripts({ before: 'return 25;' }), value: 25 }), 'stat-ai-lock-frozen')).toEqual([]);
    expect(runRules(oneStat(
      { ...locks, value: 40 },
      [trait({ id: 't1', name: 'Ashen', modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'value', amount: -10 }] })],
    ))).toEqual([]);
    // And a lock in one direction only leaves the other direction open.
    expect(runRules(oneStat({ noIncrease: true }))).toEqual([]);
  });

  it('stays silent on a plain, well-formed set of stats', () => {
    expect(runRules(base({
      stats: [
        stat({
          id: 's1',
          name: 'Fertility',
          value: 20,
          descriptors: [{ id: 'd1', threshold: 30, description: 'barren' }, { id: 'd2', threshold: 100, description: 'fertile' }],
        }),
        stat({ id: 's2', name: 'Vigor', type: 'percentage', min: 0, max: 100, value: 50 }),
      ],
      traits: [trait({ id: 't1', name: 'Hardy', modifiers: [{ id: 'r0', kind: 'stat', statId: 's2', facet: 'value', amount: 10 }] })],
    }))).toEqual([]);
  });
});

describe('the unused-placeholder rule', () => {
  it('flags a placeholder nothing in the world reaches for', () => {
    const found = only(base({ placeholders: [{ id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) }] }), 'placeholder-unused');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].items.map((i) => i.id)).toEqual(['p1']);
    expect(found[0].message).toContain('Hue');
  });

  it('routes a pinned but unplaced placeholder to the pinned rule, never this one', () => {
    expect(only(base({
      placeholders: [{ id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) }],
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [{ placeholderId: 'p1', value: 'red' }] })],
    }), 'placeholder-unused')).toEqual([]);
  });

  it('routes a placeholder pinned only by an owned trait to the pinned rule', () => {
    const w = base({
      placeholders: [{ id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) }],
      entities: [resident, { id: 'e-you', name: 'Wanderer', customPersona: true, traits: [
        trait({ id: 't1', name: 'Dyed', placeholderPins: [{ placeholderId: 'p1', value: 'red' }] }),
      ] }],
    });
    expect(only(w, 'placeholder-unused')).toEqual([]);
    expect(only(w, 'placeholder-pinned-unused').map((f) => f.items.map((i) => i.id))).toEqual([['p1', 't1']]);
  });

  it.each(['strangerName', 'strangerDescription'] as const)('counts a trait-pinned chip placed only in %s as a use', (field) => {
    const w = base({
      placeholders: [{ id: 'p1', name: 'Guise', values: phValues(['a hooded figure', 'a lizard']) }],
      traits: [trait({ id: 't1', name: 'Seen', placeholderPins: [{ placeholderId: 'p1', value: 'a lizard' }] })],
      entities: [resident, { id: 'e2', name: 'Mimi', [field]: '{{ph:p1:world:pl1}}' }],
    });
    expect(only(w, 'placeholder-pinned-unused')).toEqual([]);
    expect(only(w, 'placeholder-unused')).toEqual([]);
  });

  it('counts a chip in a stat description as a use', () => {
    const w = base({
      placeholders: [{ id: 'p1', name: 'Vice', values: phValues(['ale']) }],
      stats: [stat({ id: 's1', name: 'Vigor', description: 'Craving for {{ph:p1:world:pl1}}.' })],
    });
    expect(only(w, 'placeholder-unused')).toEqual([]);
  });

  it('counts a chip in a custom prompt as a use, switched on or not', () => {
    // The rule's fix deletes what it flags, so a miss here deletes a placeholder a prompt still reads.
    for (const choicesPromptEnabled of [true, false]) {
      expect(only(base({
        worldOverview: {
          name: 'Sedge Landing', description: '', systemPrompt: '',
          promptOverrides: { choicesPrompt: 'Offer replies. {{ph:p1:world:pl1}}', choicesPromptEnabled },
        } as WorldOverview,
        placeholders: [{ id: 'p1', name: 'Tone', values: phValues(['calm']) }],
      }), 'placeholder-unused')).toEqual([]);
    }
  });

  it("counts a chip in an entity's own trait or trait group as a use", () => {
    // Play rolls an owner's own trait text, so the Fix must never delete a placeholder only it places.
    const owning = (field: Partial<Entity>) => base({
      placeholders: [{ id: 'p1', name: 'Strain', values: phValues(['quick', 'deep']) }],
      entities: [resident, { id: 'e-you', name: 'Wanderer', customPersona: true, ...field }],
    });
    expect(only(owning({ traits: [trait({ id: 't1', name: 'Strain', mode: 'hidden', aiDescription: 'Carries {{ph:p1:world:pl1}}.' })] }),
      'placeholder-unused')).toEqual([]);
    expect(only(owning({ traitGroups: [{ id: 'g1', name: 'Infection', parentId: null, order: 0, aiDescription: 'The {{ph:p1:world:pl1}} strain:' }] }),
      'placeholder-unused')).toEqual([]);
  });

  it('counts a chip in an old stat update prompt as a use', () => {
    expect(only(base({
      statUpdates: [{ id: 'u1', name: 'Hourly Drain', prompt: 'Drain {{ph:p1:world:pl1}}.', stats: [], messageHistory: [] }],
      placeholders: [{ id: 'p1', name: 'Weather', values: phValues(['rain']) }],
    }), 'placeholder-unused')).toEqual([]);
  });

  it('counts a chip in the world blurb as a use', () => {
    expect(only(base({
      worldOverview: { name: 'Sedge Landing', description: 'A fen of {{ph:p1:world:pl1}}.', systemPrompt: '' } as WorldOverview,
      placeholders: [{ id: 'p1', name: 'Weather', values: phValues(['rain']) }],
    }), 'placeholder-unused')).toEqual([]);
  });
});

describe('the unused-placeholder rules over blueprints and copies', () => {
  const garb = { id: 'garb', name: 'Class Garb', values: phValues(['a tabard']), groupId: 'bp' };
  const groups = [{ id: 'bp', name: 'Blueprints', parentId: null, order: 0, system: 'blueprints' as const }];
  const pins = [{ placeholderId: 'garb', value: 'a tabard' }];
  const copyOnAlbus = (text?: string): Entity => ({
    ...resident, id: 'albus', name: 'Albus', ...(text ? { aiDescription: text } : {}),
    placeholders: [{ id: 'c-garb', name: 'Class Garb', values: [], blueprintId: 'garb' }],
  });

  it('reads a blueprint as placed wherever a copy of it is, and never lists a copy', () => {
    const placed = base({ placeholders: [garb], placeholderGroups: groups, entities: [copyOnAlbus('Wears {{ph:c-garb:world:pl1}}.')] });
    expect(runRules(placed).map((f) => f.ruleId)).toEqual([]);
    const pinned = base({ ...placed, traits: [trait({ id: 't1', name: 'Paladin', placeholderPins: pins })] });
    expect(runRules(pinned).map((f) => f.ruleId)).toEqual([]);
  });

  it('still flags a pinned blueprint whose copies sit in no text', () => {
    const unplaced = base({ placeholders: [garb], placeholderGroups: groups, entities: [copyOnAlbus()], traits: [trait({ id: 't1', name: 'Paladin', placeholderPins: pins })] });
    const found = runRules(unplaced);
    expect(found.map((f) => f.ruleId)).toEqual(['placeholder-pinned-unused']);
    expect(found[0].items.map((i) => i.id)).toEqual(['garb', 't1']);
  });
});

describe('the pinned-but-unplaced rule', () => {
  const pinnedOnly = base({
    placeholders: [{ id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) }],
    traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [{ placeholderId: 'p1', value: 'red' }] })],
  });

  it('flags a placeholder a trait pins but no text places, naming both sides', () => {
    const found = only(pinnedOnly, 'placeholder-pinned-unused');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    // The placeholder is the defect; each pinning trait rides along as its own way in, labeled with
    // what it pins so the chip reads on its own.
    expect(found[0].items.map((i) => [i.id, i.section])).toEqual([['p1', undefined], ['t1', 'traits']]);
    expect(found[0].items[1].name).toBe('Trait: Dyed (pins “Hue”)');
    expect(found[0].message).toContain('Hue');
    expect(found[0].message).toContain('Dyed');
  });

  it('labels a trait with every flagged placeholder it pins, identically in each finding', () => {
    // The grouped row dedups items by id, keeping the first occurrence — so the one chip that survives
    // must already name both placeholders, or the second finding loses its trait entirely.
    const found = only(base({
      placeholders: [
        { id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) },
        { id: 'p2', name: 'Tint', values: phValues(['warm', 'cool']) },
      ],
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [
        { placeholderId: 'p1', value: 'red' }, { placeholderId: 'p2', value: 'warm' },
      ] })],
    }), 'placeholder-pinned-unused');
    expect(found).toHaveLength(2);
    expect(found[0].items[1].name).toBe('Trait: Dyed (pins “Hue” and “Tint”)');
    expect(found[1].items[1].name).toBe(found[0].items[1].name);
  });

  it('keeps a pin to a placed placeholder out of the label — that pin is not the problem', () => {
    const found = only(base({
      worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: 'A fen of {{ph:p2:world:pl1}}.' } as WorldOverview,
      placeholders: [
        { id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) },
        { id: 'p2', name: 'Tint', values: phValues(['warm', 'cool']) },
      ],
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [
        { placeholderId: 'p1', value: 'red' }, { placeholderId: 'p2', value: 'warm' },
      ] })],
    }), 'placeholder-pinned-unused');
    expect(found).toHaveLength(1);
    expect(found[0].items[1].name).toBe('Trait: Dyed (pins “Hue”)');
  });

  it('says nothing once the pinned placeholder is placed somewhere', () => {
    expect(runRules({
      ...pinnedOnly,
      worldOverview: { ...pinnedOnly.worldOverview, readme: 'A fen of {{ph:p1:world:pl1}}.' } as WorldOverview,
    })).toEqual([]);
  });

  it('counts an empty-value pin as pinned — intent, not effect, is what the rule reads', () => {
    const w = base({
      placeholders: [{ id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) }],
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [{ placeholderId: 'p1', value: '' }] })],
    });
    expect(only(w, 'placeholder-pinned-unused')).toHaveLength(1);
    // And never the plain rule — its delete-fix would orphan the pin.
    expect(only(w, 'placeholder-unused')).toEqual([]);
  });

  it('leaves a pin naming an unknown placeholder to the invalid-pin rule', () => {
    const w = base({
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [{ placeholderId: 'gone', value: 'red' }] })],
    });
    expect(only(w, 'placeholder-pinned-unused')).toEqual([]);
    expect(only(w, 'placeholder-pin-broken')).toHaveLength(1);
  });

  it('offers no fix — only the author knows where the chip belongs', () => {
    expect(isRuleFixable('placeholder-pinned-unused')).toBe(false);
    expect(applyRuleFix(pinnedOnly, 'placeholder-pinned-unused')).toBe(pinnedOnly);
  });
});

describe('World Doctor on a placeholder that only a pin holds', () => {
  const hue = { id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) };
  const tint = { id: 'p2', name: 'Tint', values: phValues(['warm', 'cool']) };
  const red = { placeholderId: 'p1', value: 'red' };
  const warm = { placeholderId: 'p2', value: 'warm' };
  const band = (id: string, placeholderPins: PlaceholderPin[]) => ({ id, threshold: 50, description: '', placeholderPins });
  const trust = (over: Partial<Stat> = {}): Stat => ({
    id: 'trust', name: 'Trust', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], ...over,
  });
  const linkedBand = {
    id: 'e', name: 'Molly', statLinks: [{
      id: 'l', originalId: 'trust', kind: 'stat' as const, originalName: 'Trust', groupId: null,
      overrides: { trust: { descriptors: { value: [band('b', [red])], blueprint: [] } } },
    }],
  };
  const linkedTrait = {
    id: 'e', name: 'Molly', traitLinks: [{
      id: 'l', originalId: 'oath', kind: 'trait' as const, originalName: 'Oath', groupId: null,
      overrides: { oath: { placeholderPins: { value: [red], blueprint: [] } } },
    }],
  };
  const pinned = (w: RuleWorld) => only(w, 'placeholder-pinned-unused');
  const entries = (w: RuleWorld) => groupFindings(pinned(w))[0]?.items.map((i) => [i.id, i.name, i.section]);

  it('keeps the placeholder of every kind of pin through Fix, and the text each pin holds', () => {
    const { world, pinTargets, pinTexts } = chipFieldWorld();
    const after = new Set(allPlaceholders(applyRuleFix(world, 'placeholder-unused')).map((p) => p.id));
    const warned = new Set(pinned(world).map((f) => f.items[0].id));
    for (const { field, id } of pinTargets) {
      expect(after, field).toContain(id);
      expect(warned, field).toContain(id);
    }
    for (const { field, id } of pinTexts) expect(after, field).toContain(id);
  });

  it.each([
    ['stat Link band', linkedBand],
    ['trait Link', linkedTrait],
  ])('keeps a placeholder that a %s pins after the original is gone', (_kind, entity) => {
    const world = base({ placeholders: [hue], entities: [entity] });
    expect(allPlaceholders(applyRuleFix(world, 'placeholder-unused')).map((p) => p.id)).toEqual(['p1']);
    const original = entity === linkedBand ? 'Trust' : 'Oath';
    expect(entries(world)).toEqual([['p1', 'Hue', undefined], ['e', `Molly's ${original} (pins “Hue”)`, 'entities']]);
  });

  it('names a working link’s pin once, and opens it on the link’s owner', () => {
    const world = base({ placeholders: [hue], stats: [trust()], entities: [linkedBand] });
    expect(entries(world)?.slice(1)).toEqual([['e', 'Molly\'s Trust ≤ 50 (pins “Hue”)', 'entities']]);
  });

  it('opens a working trait Link’s pin on the link’s own row, not on the original trait', () => {
    const world = base({
      placeholders: [hue], entities: [linkedTrait],
      traitGroups: [{ id: 'tbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      traits: [trait({ id: 'oath', name: 'Oath', groupId: 'tbp' })],
    });
    expect(entries(world)?.slice(1)).toEqual([['l', 'Trait: Molly\'s Oath (pins “Hue”)', 'traits']]);
  });

  it('gives two sources on one record a single entry that names every pinned placeholder', () => {
    const world = base({ placeholders: [hue, tint], stats: [trust({ descriptors: [band('a', [red]), { ...band('b', [warm]), threshold: 80 }] })] });
    expect(entries(world)?.filter(([id]) => id === 'trust')).toEqual([
      ['trust', 'Trust ≤ 50 and Trust ≤ 80 (pins “Hue” and “Tint”)', 'stats'],
    ]);
  });

  it('says what a pinned placeholder pins itself, on its one entry', () => {
    const world = base({ placeholders: [{ ...hue, values: [{ id: 'v', text: 'red', pins: [warm] }] }, tint], locations: [{ id: 'fen', name: 'Fen', placeholderPins: [red] }] });
    expect(entries(world)?.find(([id]) => id === 'p1')?.[1]).toContain('(pins “Tint”)');
  });

  it('warns once on the blueprint when its copies are pinned', () => {
    const copy = (id: string) => ({ id, name: 'Garb', blueprintId: 'garb', values: [] });
    const world = base({
      placeholders: [{ id: 'garb', name: 'Garb', values: phValues(['robe', 'mail']) }],
      entities: [{ id: 'e', name: 'Molly', placeholders: [copy('c1'), copy('c2')] }],
      locations: [{ id: 'fen', name: 'Fen', placeholderPins: [{ placeholderId: 'c1', value: 'robe' }, { placeholderId: 'c2', value: 'mail' }] }],
    });
    expect(pinned(world).map((f) => f.items[0].id)).toEqual(['garb']);
    expect(only(world, 'placeholder-unused')).toEqual([]);
  });

  it('does not count a pin row that names no placeholder', () => {
    const world = base({ placeholders: [hue], locations: [{ id: 'fen', name: 'Fen', placeholderPins: [{ placeholderId: '', value: 'red' }] }] });
    expect(only(world, 'placeholder-unused')).toHaveLength(1);
    expect(pinned(world)).toEqual([]);
  });
});

describe('the deferred reference checks', () => {
  const nested = (parentId: string) => base({
    locations: [
      { id: 'harbor', name: 'Harbor Steps', isStarting: true },
      { id: 'loft', name: 'The Loft', parentId },
    ],
    entities: [resident, { ...resident, id: 'e-loft', name: 'Tallow', locations: ['loft'] }],
  });

  it('flags a location whose parent points at nothing, and quiets under a real parent', () => {
    const found = only(nested('gone'), 'location-parent-orphan');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].section).toBe('locations');
    expect(found[0].items.map((i) => i.id)).toEqual(['loft']);
    expect(runRules(nested('harbor'))).toEqual([]);
  });

  it('leaves a top-level location alone, null or absent alike', () => {
    const flat = base({
      locations: [
        { id: 'harbor', name: 'Harbor Steps', isStarting: true, parentId: null },
        { id: 'loft', name: 'The Loft' },
      ],
      entities: [resident, { ...resident, id: 'e-loft', name: 'Tallow', locations: ['loft'] }],
    });
    expect(runRules(flat)).toEqual([]);
  });

  it('promotes the orphan to top-level as its fix — the dead parent already contributed nothing', () => {
    const before = nested('gone');
    const fixed = applyRuleFix(before, 'location-parent-orphan');
    expect(fixed.locations[1].parentId).toBeNull();
    // The location that was fine keeps its identity, so only the repair is written back.
    expect(fixed.locations[0]).toBe(before.locations[0]);
    expect(only(fixed, 'location-parent-orphan')).toEqual([]);
  });

  const linked = (from: string, to: string) => base({
    locations: [
      { id: 'harbor', name: 'Harbor Steps', isStarting: true },
      { id: 'market', name: 'The Long Market' },
    ],
    entities: [resident, { ...resident, id: 'e-m', name: 'Stallkeep', locations: ['market'] }],
    connections: [{ id: 'c1', a: from, b: to, aToB: {}, bToA: {} }],
  });

  it('flags a travel link with a dead endpoint, naming the end that still exists', () => {
    const found = only(linked('harbor', 'gone'), 'connection-endpoint-orphan');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('from “Harbor Steps”');
    expect(found[0].items.map((i) => i.id)).toEqual(['harbor']);
    expect(only(linked('gone', 'market'), 'connection-endpoint-orphan')[0].message).toContain('to “The Long Market”');
    expect(runRules(linked('harbor', 'market'))).toEqual([]);
  });

  it('still reports a link both of whose ends are gone', () => {
    const found = only(linked('gone', 'lost'), 'connection-endpoint-orphan');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('connects two locations that don’t exist');
  });

  const updating = (target: string) => base({
    stats: [stat({ id: 's1', name: 'Mana' })],
    statUpdates: [{ id: 'u1', name: 'Hourly Drain', prompt: 'Drain it.', stats: [target], messageHistory: [] }],
  });

  it('flags a stat update targeting a stat name that doesn’t exist — a rename detaches silently', () => {
    const found = only(updating('Manna'), 'stat-update-unknown-stat');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('Manna');
    expect(found[0].items.map((i) => i.id)).toEqual(['u1']);
    expect(runRules(updating('Mana'))).toEqual([]);
  });
});

describe('entity completeness rules', () => {
  it('flags a lowercase multi-word alias with no capitalized twin, and quiets once the twin exists', () => {
    const aliased = (aliases: string[]) => world([{ id: 'e1', name: 'Maren', aliases }]);
    const found = only(aliased(['old fishmonger']), 'alias-lowercase-no-twin');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].message).toContain('“Old fishmonger”');
    expect(runRules(aliased(['old fishmonger', 'Old fishmonger']))).toEqual([]);
  });

  it('leaves single-word and already-capitalized aliases alone', () => {
    expect(only(world([{ id: 'e1', name: 'Maren', aliases: ['fishmonger', 'Old Hand'] }]), 'alias-lowercase-no-twin')).toEqual([]);
  });

  it('leaves a lowercase copy of a multi-word name to the repeat rule alone', () => {
    // The name is the capitalized twin — it matches any casing — so asking for one too would contradict
    // the repeat finding, which is about to delete this alias.
    const repeated = world([{ id: 'e1', name: 'Pumpkin Queen', aliases: ['pumpkin queen'] }]);
    expect(only(repeated, 'alias-lowercase-no-twin')).toEqual([]);
    expect(runRules(repeated).map((f) => f.ruleId)).toEqual(['alias-self-duplicate']);
  });

  it('leaves an articled alias to the sharper article rule until its fix strips it', () => {
    const articled = world([{ id: 'e1', name: 'Maren', aliases: ['the old hand'] }]);
    expect(only(articled, 'alias-lowercase-no-twin')).toEqual([]);
    // Once the article fix runs, what remains is a lowercase phrase — and this rule picks it up.
    expect(only(applyRuleFix(articled, 'alias-leading-article'), 'alias-lowercase-no-twin')).toHaveLength(1);
  });

  it('flags an entity name that doubles as a Wildcard value, plural tolerance included', () => {
    const pooled = (values: string[]) => ({
      ...world([{ id: 'e1', name: 'Gull', aiDescription: 'Fond of {{ph:p1:world:pl1}}.' }]),
      placeholders: [{ id: 'p1', name: 'Coin Bird', values: phValues(values) }],
    });
    const found = only(pooled(['gulls', 'wren']), 'entity-name-in-wildcard-pool');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['e1', 'p1']);
    expect(found[0].items[1].section).toBe('placeholders');
    expect(only(pooled(['heron', 'wren']), 'entity-name-in-wildcard-pool')).toEqual([]);
  });

  it('leaves a Variable alone — one fixed value is not a roll that can impersonate anyone', () => {
    const w = {
      ...world([{ id: 'e1', name: 'Gull', aiDescription: 'Fond of {{ph:p1:world:pl1}}.' }]),
      placeholders: [{ id: 'p1', name: 'Coin Bird', values: phValues(['gull']) }],
    };
    expect(only(w, 'entity-name-in-wildcard-pool')).toEqual([]);
  });

  it('flags each description gap under its own rule, naming which audience is blind', () => {
    const bare = only(world([{ id: 'e1', name: 'Maren', playerDescription: '', aiDescription: '' }]), 'entity-missing-both-descriptions');
    expect(bare).toHaveLength(1);
    expect(bare[0].severity).toBe('info');
    expect(bare[0].message).toContain('neither a player nor an AI description');
    expect(bare[0].message).toContain('so the AI gets only its name');
    const aiOnly = only(world([{ id: 'e1', name: 'Maren', aiDescription: '' }]), 'entity-missing-ai-description');
    expect(aiOnly[0].message).toContain('no AI description');
    expect(aiOnly[0].message).toContain('so the AI gets only its name');
    const playerOnly = only(world([{ id: 'e1', name: 'Maren', playerDescription: ' ' }]), 'entity-missing-player-description');
    expect(playerOnly[0].message).toContain('no player description');
    expect(runRules(world([{ id: 'e1', name: 'Maren' }]))).toEqual([]);
  });

  it('raises exactly one description rule per entity — a double gap is the both-rule alone', () => {
    const descriptionRules = new Set([
      'entity-missing-player-description', 'entity-missing-ai-description', 'entity-missing-both-descriptions',
    ]);
    const raisedFor = (entity: Entity) =>
      runRules(world([entity])).filter((f) => descriptionRules.has(f.ruleId)).map((f) => f.ruleId);
    expect(raisedFor({ id: 'e1', name: 'Maren', playerDescription: '', aiDescription: '' }))
      .toEqual(['entity-missing-both-descriptions']);
    expect(raisedFor({ id: 'e1', name: 'Maren', playerDescription: '' }))
      .toEqual(['entity-missing-player-description']);
    expect(raisedFor({ id: 'e1', name: 'Maren', aiDescription: '' }))
      .toEqual(['entity-missing-ai-description']);
  });

  it('still flags a missing AI description behind a summary, but says what the summary does reach', () => {
    // The delivery asymmetry, told straight: the summary-preferring prompts are served, the narrator's
    // here-roster is not. "Only its name" would be flatly untrue of an entity carrying a summary.
    const found = only(
      world([{ id: 'e1', name: 'Maren', aiDescription: '', aiSummary: 'A fen trader.' }]),
      'entity-missing-ai-description',
    );
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].message).toContain('no AI description');
    expect(found[0].message).toContain('The Narration Prompt’s list of entities here gets only its name');
    expect(found[0].message).toContain('every other prompt gets its AI summary');
    expect(found[0].message).not.toContain('so the AI gets only its name');
  });

  it('flags a long AI description with no AI summary, in ~tokens', () => {
    const longText = 'A fen tale. '.repeat(60);
    const found = only(world([{ id: 'e1', name: 'Maren', aiDescription: longText }]), 'entity-long-description-no-summary');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].message).toMatch(/~\d+ tokens/);
    // A summary redirects the summary-reading passes, which is what the rule asks for — nothing left to say.
    expect(only(
      world([{ id: 'e1', name: 'Maren', aiDescription: longText, aiSummary: 'A fen tale.' }]),
      'entity-long-description-no-summary',
    )).toEqual([]);
    expect(runRules(world([{ id: 'e1', name: 'Maren', aiDescription: 'Short.' }]))).toEqual([]);
  });

  it('flags a long location description too — the same field at the same per-turn cost', () => {
    const longText = 'Reeds and black water. '.repeat(40);
    const found = only(base({
      locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, aiDescription: longText }],
    }), 'entity-long-description-no-summary');
    expect(found).toHaveLength(1);
    expect(found[0].items[0]).toMatchObject({ id: 'harbor', section: 'locations' });
    expect(only(base({
      locations: [{
        id: 'harbor', name: 'Harbor Steps', isStarting: true, aiDescription: longText, aiSummary: 'The steps.',
      }],
    }), 'entity-long-description-no-summary')).toEqual([]);
  });

  it('flags a summary that saves almost nothing, and prints the whole trade', () => {
    // 600 characters of description leave every prompt to save ~30 tokens a turn. The old bound saw a long
    // description, assumed the summary was earning its place, and said nothing.
    const found = only(world([{
      id: 'e1', name: 'Maren', aiDescription: 'A fen tale. '.repeat(50), aiSummary: 'A fen tale. '.repeat(40),
    }]), 'ai-summary-hides-description');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].message).toContain('~150-token AI description and a ~120-token AI summary');
    expect(found[0].message).toContain('only saves ~30 tokens a turn');
  });

  it('lets a marginal ratio pass once the absolute savings are real', () => {
    // The Rhea Belle case: a summary a hair over half its description, still clearing the savings floor
    // every turn. Calling that "saves almost nothing" was flatly untrue, so the rule stays quiet.
    const found = only(world([{
      id: 'e1', name: 'Maren', aiDescription: 'A fen tale. '.repeat(32), aiSummary: 'A fen tale. '.repeat(17),
    }]), 'ai-summary-hides-description');
    expect(found).toEqual([]);
  });

  it('collapses several of them into a row that still names the failed trade', () => {
    const poor = { aiDescription: 'A fen tale. '.repeat(50), aiSummary: 'A fen tale. '.repeat(40) };
    const groups = groupFindings(runRules(world([
      { id: 'e1', name: 'Maren', ...poor }, { id: 'e2', name: 'Old Tobb', ...poor },
    ])));
    const row = groups.find((g) => g.ruleId === 'ai-summary-hides-description');
    expect(row?.headline).toContain('2');
    expect(row?.headline).toContain('save almost nothing');
  });

  it('flags a summary longer than the description it hides — a strictly worse trade', () => {
    const found = only(world([{
      id: 'e1', name: 'Maren', aiDescription: 'A fen tale. '.repeat(20), aiSummary: 'A fen tale. '.repeat(30),
    }]), 'ai-summary-hides-description');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('~90-token AI summary');
    expect(found[0].message).toContain('~60-token AI description');
    expect(found[0].message).toContain('~30 tokens more');
  });

  it('says nothing about a summary that really compresses, short description or long', () => {
    // Both directions the old absolute bound got wrong: it nagged the tight summary over a short
    // description, and it could never praise one over a long description because it never looked.
    for (const aiDescription of ['A fen tale. '.repeat(20), 'A fen tale. '.repeat(60)]) {
      expect(only(
        world([{ id: 'e1', name: 'Maren', aiDescription, aiSummary: 'A trader.' }]),
        'ai-summary-hides-description',
      )).toEqual([]);
    }
    // A summary with no full description hides nothing.
    expect(only(
      world([{ id: 'e1', name: 'Maren', aiDescription: '', aiSummary: 'A trader.' }]),
      'ai-summary-hides-description',
    )).toEqual([]);
  });

  it('stays quiet under the floor however bad the ratio is', () => {
    // A description repeated verbatim as its own summary is the worst ratio there is, saving nothing at
    // all — and still not worth a row while the whole description costs less than a sentence of narration.
    const under = 'A fen tale. '.repeat(13);
    expect(estimateTokens(under.length)).toBe(39);
    expect(only(
      world([{ id: 'e1', name: 'Maren', aiDescription: under, aiSummary: under }]),
      'ai-summary-hides-description',
    )).toEqual([]);
    // One token more of description, the same ratio, and the row is worth showing.
    const atFloor = `${under}word`;
    expect(estimateTokens(atFloor.length)).toBe(40);
    expect(only(
      world([{ id: 'e1', name: 'Maren', aiDescription: atFloor, aiSummary: atFloor }]),
      'ai-summary-hides-description',
    )).toHaveLength(1);
  });

  it('never raises both summary rules over one item, whatever the author wrote', () => {
    const lengths = ['', 'A fen trader.', 'A fen tale. '.repeat(13), 'A fen tale. '.repeat(20),
      'A fen tale. '.repeat(40), 'A fen tale. '.repeat(60)];
    for (const aiDescription of lengths) {
      for (const aiSummary of lengths) {
        const raised = runRules(world([{ id: 'e1', name: 'Maren', aiDescription, aiSummary }]))
          .filter((f) => f.ruleId === 'entity-long-description-no-summary' || f.ruleId === 'ai-summary-hides-description');
        expect(raised.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('measures both rules on resolved chip text, not the chip syntax the author typed', () => {
    const chips = (count: number) => '{{ph:p1:world:pl1}}'.repeat(count);
    const chipWorld = (aiDescription: string, values: string[], over: Partial<Entity> = {}): RuleWorld => ({
      ...world([{ id: 'e1', name: 'Maren', aiDescription, ...over }]),
      placeholders: [{ id: 'p1', name: 'Coin Bird', values: phValues(values) }],
    });
    // 480 characters of prose and ten chips: 670 raw, so a raw-length estimate calls it long — and 520 once
    // the chips resolve to a bird, which is what the prompt actually pays for.
    const wordy = `${'A fen tale. '.repeat(40)}${chips(10)}`;
    expect(estimateTokens(wordy.length)).toBeGreaterThan(150);
    expect(only(chipWorld(wordy, ['gull']), 'entity-long-description-no-summary')).toEqual([]);
    // The same text with a chip that really is long resolves past the bound, and the rule fires.
    expect(only(
      chipWorld(wordy, ['A fen tale. '.repeat(20)]), 'entity-long-description-no-summary',
    )).toHaveLength(1);
    // Both sides of the ratio resolve. One chip of summary is five tokens of syntax and sixty tokens of
    // delivered text, so measuring what the author typed would hide a summary that compresses nothing.
    const brief = 'A fen tale. '.repeat(20);
    expect(only(
      chipWorld(brief, ['A fen tale. '.repeat(20)], { aiSummary: chips(1) }), 'ai-summary-hides-description',
    )).toHaveLength(1);
    expect(only(
      chipWorld(brief, ['gull'], { aiSummary: chips(1) }), 'ai-summary-hides-description',
    )).toEqual([]);
  });

  it('covers a location’s AI summary too, opening on the Locations tab', () => {
    const found = only(base({
      locations: [{
        id: 'harbor', name: 'Harbor Steps', isStarting: true,
        aiDescription: 'Reeds and black water. '.repeat(20), aiSummary: 'Reeds and black water. '.repeat(15),
      }],
    }), 'ai-summary-hides-description');
    expect(found).toHaveLength(1);
    expect(found[0].items[0]).toMatchObject({ id: 'harbor', section: 'locations' });
  });

  it('flags a location containing no entities, and quiets once someone lives there', () => {
    const market = (occupants: Entity[]) => base({
      locations: [
        { id: 'harbor', name: 'Harbor Steps', isStarting: true },
        { id: 'market', name: 'The Long Market' },
      ],
      entities: [resident, ...occupants],
    });
    const found = only(market([]), 'location-no-entities');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].items.map((i) => i.id)).toEqual(['market']);
    expect(runRules(market([{ ...resident, id: 'e-m', name: 'Stallkeep', locations: ['market'] }]))).toEqual([]);
  });
});

describe('rules that read an entity routine', () => {
  const start = (id: string, place: string, schedule: EntityStart['schedule'] = []): EntityStart =>
    ({ id, place, weight: 1, schedule });
  const stayRow = (place: string): ScheduleRow => ({ id: 'r1', time: 'allDay', action: { kind: 'stay', place } });
  const described = { playerDescription: 'Seen around.', aiDescription: 'A fen regular.' };
  /** An entity with a kind, `locations` as the routine derives it. */
  const kinded = (starts: EntityStart[], over: Partial<Entity> = {}): Entity => ({
    id: 'k1', name: 'Pip', ...described, routines: oneRoutine(starts), kind: 'unique', locations: routinePlaces(starts), ...over,
  });
  const companion = kinded([start('s1', PLAYER_START)]);

  describe('entity-nowhere', () => {
    it('leaves a Unique entity whose only Start is Player’s Starting Location alone', () => {
      expect(only(base({ entities: [resident, companion] }), 'entity-nowhere')).toEqual([]);
    });

    it('leaves a Generic entity that begins at Player’s Starting Location alone', () => {
      expect(only(base({ entities: [resident, { ...companion, kind: 'generic' }] }), 'entity-nowhere')).toEqual([]);
    });

    it('still flags an entity with a kind and no Start', () => {
      const found = only(base({ entities: [resident, kinded([])] }), 'entity-nowhere');
      expect(found.map((f) => f.items[0].id)).toEqual(['k1']);
    });

    it('still flags an entity with no kind and no location', () => {
      const found = only(base({ entities: [resident, { id: 'n1', name: 'Drift', ...described }] }), 'entity-nowhere');
      expect(found.map((f) => f.items[0].id)).toEqual(['n1']);
    });
  });

  describe('entity-location-orphan', () => {
    const cases: [string, Entity][] = [
      ['a Start', kinded([start('s1', 'harbor'), start('s2', 'gone')])],
      ['a row', kinded([start('s1', 'harbor', [stayRow('gone')])])],
      ['a Can Also Go entry', kinded([start('s1', 'harbor')], { routines: oneRoutine([], ['gone']) })],
    ];

    it.each(cases)('reports %s that names a missing location, fixes it, and finds nothing after', (_label, entity) => {
      const w = base({ entities: [resident, entity] });
      expect(only(w, 'entity-location-orphan').map((f) => f.items[0].id)).toEqual(['k1']);
      const fixed = applyRuleFix(w, 'entity-location-orphan');
      expect(only(fixed, 'entity-location-orphan')).toEqual([]);
      const after = fixed.entities.find((e) => e.id === 'k1')!;
      expect(after.locations).toBe(entity.locations);
      expect(JSON.stringify({ starts: startsOf(after), traversable: applyingRoutine(after)?.traversable })).not.toContain('gone');
    });

    it('does not report a Start at Player’s Starting Location', () => {
      expect(only(base({ entities: [resident, companion] }), 'entity-location-orphan')).toEqual([]);
    });

    it('writes no list for an entity with a kind', () => {
      const entity: Entity = { ...kinded([start('s1', 'harbor'), start('s2', 'gone')]) };
      delete entity.locations;
      const fixed = applyRuleFix(base({ entities: [resident, entity] }), 'entity-location-orphan');
      expect(fixed.entities.find((e) => e.id === 'k1')).not.toHaveProperty('locations');
    });

    it('keeps the old check and fix for an entity with no kind', () => {
      const w = base({ entities: [resident, { id: 'n1', name: 'Maren', locations: ['harbor', 'gone'] }] });
      expect(only(w, 'entity-location-orphan')).toHaveLength(1);
      expect(applyRuleFix(w, 'entity-location-orphan').entities[1].locations).toEqual(['harbor']);
    });
  });

  describe('entity-row-unreachable', () => {
    const world = (entity: Entity) => base({
      locations: [
        { id: 'harbor', name: 'Harbor Steps', isStarting: true },
        { id: 'market', name: 'The Long Market' },
        { id: 'island', name: 'Lone Island' },
      ],
      connections: [{ id: 'c1', a: 'harbor', b: 'market', aToB: {}, bToA: {} }],
      entities: [resident, entity],
    });

    it('flags a row place the Start has no path to, naming it', () => {
      const found = only(world(kinded([start('s1', 'harbor', [stayRow('island')])])), 'entity-row-unreachable');
      expect(found).toHaveLength(1);
      expect(found[0].items[0].id).toBe('k1');
      expect(found[0].message).toContain('Lone Island');
      expect(found[0].message).toContain('has a Routine row at');
    });

    it('leaves a connected row place, a Start at Player’s Starting Location and a missing place alone', () => {
      expect(only(world(kinded([start('s1', 'harbor', [stayRow('market')])])), 'entity-row-unreachable')).toEqual([]);
      expect(only(world(kinded([start('s1', PLAYER_START, [stayRow('island')])])), 'entity-row-unreachable')).toEqual([]);
      expect(only(world(kinded([start('s1', 'harbor', [stayRow('gone')])])), 'entity-row-unreachable')).toEqual([]);
      // A Start at a place the world lacks is the orphan rule's finding.
      expect(only(world(kinded([start('s1', 'gone', [stayRow('island')])])), 'entity-row-unreachable')).toEqual([]);
    });
  });

  describe('location-no-entities', () => {
    it('counts only the flagged location as occupied by an entity that begins at Player’s Starting Location', () => {
      const w = base({
        locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }, { id: 'market', name: 'The Long Market' }],
        entities: [companion],
      });
      expect(only(w, 'location-no-entities').map((f) => f.items[0].id)).toEqual(['market']);
    });

    const withMarket = (entities: Entity[]) => base({
      locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }, { id: 'market', name: 'The Long Market' }],
      entities,
    });

    it('counts the starting location as occupied by an entity that begins at Player’s Starting Location', () => {
      const found = only(withMarket([companion]), 'location-no-entities');
      expect(found.map((f) => f.items[0].id)).toEqual(['market']);
    });

    it('does not count the Custom Persona entity, which is the player', () => {
      const found = only(withMarket([{ ...companion, customPersona: true }]), 'location-no-entities');
      expect(found.map((f) => f.items[0].id)).toEqual(['harbor', 'market']);
    });

    it('counts every location as occupied by that entity when the world flags no starting location', () => {
      const unflagged = base({
        locations: [{ id: 'harbor', name: 'Harbor Steps' }, { id: 'market', name: 'The Long Market' }],
        entities: [companion],
      });
      expect(only(unflagged, 'location-no-entities')).toEqual([]);
    });

    it('flags the starting location when nobody begins there', () => {
      const found = only(withMarket([]), 'location-no-entities');
      expect(found.map((f) => f.items[0].id)).toEqual(['harbor', 'market']);
    });
  });
});

describe('trait group rules', () => {
  // `max: null` is a group with no limit.
  const grouped = (over: { min?: number; max?: number | null; defaults?: number; members?: number }) => {
    const { min, max = 1, defaults = 0, members = 2 } = over;
    return base({
      traitGroups: [{
        id: 'g1', name: 'Origin', parentId: null,
        ...(max === null ? {} : { maxPicks: max }), ...(min === undefined ? {} : { minPicks: min }),
      }],
      traits: Array.from({ length: members }, (_, i) => trait({
        id: `t${i + 1}`, name: `Origin ${i + 1}`, groupId: 'g1', isDefault: i < defaults,
      })),
    });
  };

  it('flags an exclusive group defaulting two traits at once', () => {
    const found = only(grouped({ defaults: 2 }), 'trait-group-defaults-over-max');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('Origin 1 and Origin 2');
    expect(found[0].items.map((i) => i.id)).toEqual(['g1', 't1', 't2']);
    expect(runRules(grouped({ defaults: 1 }))).toEqual([]);
  });

  it('flags defaults over any maximum, and passes defaults at the maximum', () => {
    const found = only(grouped({ max: 2, members: 3, defaults: 3 }), 'trait-group-defaults-over-max');
    expect(found).toHaveLength(1);
    expect(found[0].message).toBe('“Origin” allows 2 active traits but marks Origin 1, Origin 2, and Origin 3 as defaults, so only 2 can apply');
    expect(only(grouped({ max: 2, members: 3, defaults: 2 }), 'trait-group-defaults-over-max')).toEqual([]);
  });

  it('flags Automatic traits that can be active together past the max, naming them', () => {
    const w = grouped({ members: 3 });
    const fixed = { ...w, traits: w.traits!.map((t) => (t.id === 't3' ? t : { ...t, mode: 'alwaysOn' as const })) };
    const found = only(fixed, 'trait-group-always-on-over-max');
    expect(found.map((f) => f.message)).toEqual([
      '“Origin” allows at most 1 pick but Origin 1 and Origin 2 are Automatic and can be active together',
    ]);
    expect(found[0].items.map((i) => i.id)).toEqual(['g1', 't1', 't2']);
  });

  it('never counts an Automatic trait’s Default toward defaults over the max', () => {
    const w = grouped({ defaults: 2 });
    const one = { ...w, traits: w.traits!.map((t) => (t.id === 't2' ? { ...t, mode: 'alwaysOn' as const } : t)) };
    expect(only(one, 'trait-group-defaults-over-max')).toEqual([]);
  });

  it('lets a group with no maximum default whatever it likes', () => {
    expect(only(grouped({ max: null, defaults: 2 }), 'trait-group-defaults-over-max')).toEqual([]);
  });

  it('flags a minimum above the maximum, and passes a minimum at it', () => {
    const found = only(grouped({ min: 3, max: 2, members: 3, defaults: 2 }), 'trait-group-min-above-max');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].message).toBe('“Origin” needs at least 3 picks but allows at most 2');
    expect(found[0].items.map((i) => i.id)).toEqual(['g1']);
    expect(only(grouped({ min: 2, max: 2, members: 3, defaults: 2 }), 'trait-group-min-above-max')).toEqual([]);
  });

  it('flags a group whose defaults fall short of its minimum, and passes once they meet it', () => {
    const found = only(grouped({ min: 2, max: null, members: 3, defaults: 1 }), 'trait-group-defaults-below-min');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].message).toBe('“Origin” needs at least 2 picks but a new game starts with 1, so the defaults don’t meet the minimum');
    expect(found[0].items.map((i) => i.id)).toEqual(['g1', 't1']);
    expect(only(grouped({ min: 2, max: null, members: 3, defaults: 2 }), 'trait-group-defaults-below-min')).toEqual([]);
    expect(only(grouped({ members: 3, defaults: 0 }), 'trait-group-defaults-below-min')).toEqual([]);
  });

  it('counts a gated default that starts unselected as missing', () => {
    const w = base({
      traitGroups: [{ id: 'g1', name: 'Origin', parentId: null, minPicks: 1 }],
      traits: [
        trait({ id: 't1', name: 'Origin 1', groupId: 'g1', isDefault: true, requires: [{ all: [{ kind: 'trait', id: 'key' }] }] }),
        trait({ id: 't2', name: 'Origin 2', groupId: 'g1' }),
        trait({ id: 'key', name: 'Key' }),
      ],
    });
    expect(only(w, 'trait-group-defaults-below-min')).toHaveLength(1);
  });

  it('flags a group whose minimum outruns the traits that can unlock, naming the stuck ones', () => {
    const stuck = (min: number) => base({
      traitGroups: [{ id: 'g1', name: 'Origin', parentId: null, minPicks: min }],
      traits: [
        trait({ id: 't1', name: 'Origin 1', groupId: 'g1', isDefault: true }),
        trait({ id: 't2', name: 'Origin 2', groupId: 'g1', requires: [{ all: [{ kind: 'trait', id: 'loop' }] }] }),
        trait({ id: 'loop', name: 'Loop', requires: [{ all: [{ kind: 'trait', id: 't2' }] }] }),
      ],
    });
    const found = only(stuck(2), 'trait-group-min-unreachable');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].message).toBe('“Origin” needs at least 2 picks but only 1 of its traits can ever unlock');
    expect(found[0].items.map((i) => i.id)).toEqual(['g1', 't2']);
    expect(only(stuck(1), 'trait-group-min-unreachable')).toEqual([]);
  });

  it('leaves the defaults finding to the unreachable one for the same group', () => {
    const w = grouped({ min: 3, max: null, members: 2, defaults: 2 });
    expect(only(w, 'trait-group-min-unreachable')).toHaveLength(1);
    expect(only(grouped({ min: 3, max: null, members: 2, defaults: 0 }), 'trait-group-defaults-below-min')).toEqual([]);
  });

  it('leaves the defaults finding to the minimum-above-maximum one for the same group', () => {
    const w = grouped({ min: 3, max: 2, members: 4, defaults: 0 });
    expect(only(w, 'trait-group-min-above-max')).toHaveLength(1);
    expect(only(w, 'trait-group-defaults-below-min')).toEqual([]);
  });

  it('passes a group whose count is met by its defaults', () => {
    expect(runRules(grouped({ min: 1, max: 1, members: 2, defaults: 1 }))).toEqual([]);
  });

  it('flags an exclusive group holding fewer than two traits — a choice that isn’t a choice', () => {
    const one = only(grouped({ members: 1 }), 'trait-group-too-small');
    expect(one).toHaveLength(1);
    expect(one[0].severity).toBe('info');
    expect(one[0].message).toContain('only one trait');
    expect(only(grouped({ members: 0 }), 'trait-group-too-small')[0].message).toContain('no traits');
    expect(runRules(grouped({ members: 2 }))).toEqual([]);
  });

  it('leaves a small non-exclusive group alone — a folder is not a choice', () => {
    expect(only(grouped({ max: null, members: 1 }), 'trait-group-too-small')).toEqual([]);
  });
});

describe('trait gate rules', () => {
  const needs = (id: string, ...requires: Condition[]): Condition[] => [{ kind: 'trait', id }, ...requires];
  // Each entry is a Requirement of its own: any one opens the trait.
  const gated = (id: string, requires: Condition[], over: Partial<Trait> = {}): Trait =>
    trait({ id, name: id.toUpperCase(), requires: requires.map((r) => ({ all: [r] })), ...over });
  const rowed = (id: string, requires: Requirement[], over: Partial<Trait> = {}): Trait =>
    trait({ id, name: id.toUpperCase(), requires, ...over });
  const ref = (id: string): Extract<Condition, { kind: 'trait' }> => ({ kind: 'trait', id });
  const not = (condition: Condition): Condition => ({ ...condition, not: true }) as Condition;
  const ash: Entity = { ...resident, id: 'ash', name: 'Ash', persona: true };
  const gates = (traits: Trait[], over: Partial<RuleWorld> = {}) => base({ traits, ...over });
  const ids = (found: ReturnType<typeof runRules>) => found.map((f) => f.items.map((i) => i.id));

  describe('never-unlockable sets', () => {
    const rule = 'trait-requirement-never-unlockable';

    it('flags two traits that only require each other, naming both', () => {
      const found = only(gates([gated('a', needs('b')), gated('b', needs('a'))]), rule);
      expect(ids(found)).toEqual([['a', 'b']]);
      expect(found[0].severity).toBe('error');
      expect(found[0].message).toBe('“A” and “B” can never unlock, because no pick or persona meets their requirements');
    });

    it('lists each separate set as its own finding', () => {
      const w = gates([gated('a', needs('b')), gated('b', needs('a')), gated('c', needs('d')), gated('d', needs('c'))]);
      expect(ids(only(w, rule))).toEqual([['a', 'b'], ['c', 'd']]);
    });

    it('flags a trait whose only Condition is its own pick-one sibling', () => {
      const w = gates(
        [gated('a', needs('b'), { groupId: 'g' }), trait({ id: 'b', name: 'B', groupId: 'g' })],
        { traitGroups: [{ id: 'g', name: 'Stance', parentId: null, maxPicks: 1 }] },
      );
      const found = only(w, rule);
      expect(ids(found)).toEqual([['a']]);
      expect(found[0].message).toBe('“A” can never unlock, because no pick or persona meets its requirements');
    });

    it('passes a loop that opens through a third trait', () => {
      const w = gates([gated('a', needs('b', { kind: 'trait', id: 'c' })), gated('b', needs('a')), trait({ id: 'c', name: 'C' })]);
      expect(runRules(w)).toEqual([]);
    });

    it('flags a loop that closes through a group', () => {
      const w = gates(
        [gated('a', [{ kind: 'group', id: 'g' }]), gated('b', needs('a'), { groupId: 'g' })],
        { traitGroups: [{ id: 'g', name: 'Bond', parentId: null }] },
      );
      expect(ids(only(w, rule)).map((set) => [...set].sort())).toEqual([['a', 'b']]);
    });

    it('opens a chain rooted in a persona, and not in an entity that is not one', () => {
      const chain = [gated('a', [{ kind: 'playingAs', id: 'ash' }]), gated('b', needs('a'))];
      expect(runRules(gates(chain, { entities: [resident, ash] }))).toEqual([]);
      expect(ids(only(gates(chain, { entities: [resident, { ...ash, persona: false }] }), rule))).toEqual([['a', 'b']]);
    });

    it('opens through a named entity that owns the target, and stays stuck behind one that does not', () => {
      const paladin = trait({ id: 'paladin', name: 'Paladin' });
      const named = (id: string) => gated('sq', [{ kind: 'trait', id: 'paladin', owner: { kind: 'entity', id } }]);
      expect(runRules(gates([named('ash')], { entities: [resident, { ...ash, traits: [paladin] }] }))).toEqual([]);
      // A Blueprints Paladin is not Ash's until Ash links it, so "Ash: Paladin" stays stuck (Q10 reads global items only).
      const blueprints = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
      expect(ids(only(gates([named('ash'), { ...paladin, groupId: 'bp' }], { traitGroups: [blueprints], entities: [resident, ash] }), rule))).toEqual([['sq']]);
      // Q10: the world's own Paladin is global, so "Ash: Paladin" reads global scope and opens.
      expect(only(gates([named('ash'), paladin], { entities: [resident, ash] }), rule)).toEqual([]);
    });

    it('leaves a trait stuck only behind a deleted target to the unresolved rule, dependents included', () => {
      const w = gates([gated('t', needs('gone')), gated('u', needs('t'))]);
      expect(runRules(w).map((f) => [f.ruleId, f.items.map((i) => i.id)]))
        .toEqual([['trait-requirement-unresolved', ['t']]]);
    });

    it('shows a loop hidden behind a deleted target once the author removes the dead Condition', () => {
      const loop = (a: Condition[]) => gates([gated('a', a), gated('b', needs('a'))]);
      expect(only(loop(needs('gone', { kind: 'trait', id: 'b' })), rule)).toEqual([]);
      expect(ids(only(loop(needs('b')), rule))).toEqual([['a', 'b']]);
    });

    it('needs every Condition of a Requirement, so one stuck Condition closes the Requirement', () => {
      const w = (more: Requirement[]) => gates([
        rowed('a', [{ all: [ref('b'), ref('c')] }, ...more]), gated('c', needs('a')), trait({ id: 'b', name: 'B' }), trait({ id: 'd', name: 'D' }),
      ]);
      expect(ids(only(w([]), rule))).toEqual([['a', 'c']]);
      // A second Requirement that holds opens the trait.
      expect(only(w([{ all: [ref('d')] }]), rule)).toEqual([]);
    });

    it('counts every Not Condition as holding (Q15)', () => {
      // Automatic B keeps "not B" from ever holding; the check is optimistic and passes it.
      const w = gates([rowed('a', [{ all: [not(ref('b'))] }]), trait({ id: 'b', name: 'B', mode: 'alwaysOn' })]);
      expect(only(w, rule)).toEqual([]);
    });
  });

  describe('unstable loops', () => {
    const rule = 'trait-requirement-unstable';

    it('flags a loop through one Not, naming every trait in it', () => {
      const found = only(gates([gated('a', needs('b')), rowed('b', [{ all: [not(ref('a'))] }])]), rule);
      expect(ids(found)).toEqual([['a', 'b']]);
      expect(found[0].severity).toBe('error');
      expect(found[0].message).toBe('“A” and “B” can never settle, because their requirements loop through a Not');
    });

    it('flags a loop through three Nots', () => {
      const w = gates([rowed('a', [{ all: [not(ref('b'))] }]), rowed('b', [{ all: [not(ref('c'))] }]), rowed('c', [{ all: [not(ref('a'))] }])]);
      expect(ids(only(w, rule))).toEqual([['a', 'b', 'c']]);
    });

    it('flags a loop that closes through a Not on a group', () => {
      const w = gates(
        [gated('a', needs('b'), { groupId: 'g' }), rowed('b', [{ all: [not({ kind: 'group', id: 'g' })] }])],
        { traitGroups: [{ id: 'g', name: 'Class', parentId: null }] },
      );
      expect(ids(only(w, rule))).toEqual([['a', 'b']]);
    });

    it('passes two traits that exclude each other, and a loop through two Nots (Q32)', () => {
      expect(runRules(gates([rowed('a', [{ all: [not(ref('b'))] }]), rowed('b', [{ all: [not(ref('a'))] }])]))).toEqual([]);
      const even = gates([rowed('a', [{ all: [not(ref('b'))] }]), gated('b', needs('c')), rowed('c', [{ all: [not(ref('a'))] }])]);
      expect(runRules(even)).toEqual([]);
    });

    it('leaves a loop with no Not to the never-unlockable rule', () => {
      expect(runRules(gates([gated('a', needs('b')), gated('b', needs('a'))])).map((f) => f.ruleId)).toEqual(['trait-requirement-never-unlockable']);
    });

    it('never reads an exclusive sibling in the trait’s own tree, so a pick-one pair is no loop', () => {
      const w = gates(
        [rowed('a', [{ all: [not(ref('b'))] }], { groupId: 'g' }), gated('b', needs('a'), { groupId: 'g' })],
        { traitGroups: [{ id: 'g', name: 'Stance', parentId: null, maxPicks: 1 }] },
      );
      expect(only(w, rule)).toEqual([]);
    });

    it('flags a loop that crosses owners', () => {
      const ward = trait({ id: 'ward', name: 'Ward', requires: [{ all: [{ kind: 'trait', id: 'a', owner: { kind: 'you' }, not: true }] }] });
      const w = gates([gated('a', [{ kind: 'trait', id: 'ward', owner: { kind: 'entity', id: 'bree' } }])], {
        entities: [resident, { ...resident, id: 'bree', name: 'Bree', traits: [ward] }],
      });
      const found = only(w, rule);
      expect(found.map((f) => f.message)).toEqual(['“A” and “Ward” on “Bree” can never settle, because their requirements loop through a Not']);
      expect(ids(found)).toEqual([['a', 'ward']]);
    });

    it('still flags a loop through a Requirement whose other Requirement names a deleted target', () => {
      const w = gates([rowed('a', [{ all: [not(ref('b'))] }, { all: [{ kind: 'trait', id: 'gone', name: 'Tamed' }] }]), gated('b', needs('a'))]);
      expect(ids(only(w, rule))).toEqual([['a', 'b']]);
    });

    // Q6: a world group counts global items only, so Albus placed in Class never joins the loop, played or not.
    it('reports a loop once and never grows it through an entity placed in the group', () => {
      const squire = trait({ id: 'squire', name: 'Squire', requires: [{ all: [ref('b')] }] });
      const albus: Entity = { ...resident, id: 'albus', name: 'Albus', persona: true, traits: [squire], traitPlacement: { groupId: 'g', order: 0 } };
      const w = gates([gated('a', needs('b'), { groupId: 'g' }), rowed('b', [{ all: [not({ kind: 'group', id: 'g' })] }])], {
        traitGroups: [{ id: 'g', name: 'Class', parentId: null }], entities: [resident, albus],
      });
      expect(ids(only(w, rule))).toEqual([['a', 'b']]);
    });

    it('never reads a trait’s own activity, so "not any Class" on a Class trait is no loop (Q26)', () => {
      const w = gates(
        [rowed('scout', [{ all: [not({ kind: 'group', id: 'g' })] }], { groupId: 'g' })],
        { traitGroups: [{ id: 'g', name: 'Class', parentId: null }] },
      );
      expect(runRules(w)).toEqual([]);
    });
  });

  describe('Requirements that never hold', () => {
    const rule = 'trait-requirement-row-never-holds';
    const paladin = trait({ id: 'paladin', name: 'Paladin', groupId: 'knights' });
    const traitGroups = [{ id: 'class', name: 'Class', parentId: null }, { id: 'knights', name: 'Knights', parentId: 'class' }];

    it('flags a Requirement that names a target both plain and Not', () => {
      const found = only(gates([rowed('a', [{ all: [ref('paladin'), not(ref('paladin'))] }]), paladin], { traitGroups }), rule);
      expect(ids(found)).toEqual([['a']]);
      expect(found[0].severity).toBe('warning');
      expect(found[0].message).toBe('“A” has a requirement that can never be met: “Paladin is active and Paladin is not active”');
    });

    it('flags a trait plain and any group above it Not, under the same owner (Q34)', () => {
      const w = (group: string) => gates([rowed('a', [{ all: [ref('paladin'), not({ kind: 'group', id: group })] }]), paladin], { traitGroups });
      expect(only(w('knights'), rule).map((f) => f.message)).toEqual(['“A” has a requirement that can never be met: “Paladin is active and no trait in Knights is active”']);
      expect(only(w('class'), rule).map((f) => f.message)).toEqual(['“A” has a requirement that can never be met: “Paladin is active and no trait in Class is active”']);
    });

    it('flags "playing as" both plain and Not', () => {
      const asAsh = { kind: 'playingAs' as const, id: 'ash' };
      const found = only(gates([rowed('a', [{ all: [asAsh, not(asAsh)] }])], { entities: [resident, ash] }), rule);
      expect(found.map((f) => f.message)).toEqual(['“A” has a requirement that can never be met: “the player is Ash and the player is not Ash”']);
    });

    it('flags a pair that names one owner two ways', () => {
      // On a global target, "You:" reads global scope, as no owner does (Q10).
      const youNot = { ...ref('paladin'), owner: { kind: 'you' as const }, not: true as const };
      const found = only(gates([rowed('a', [{ all: [ref('paladin'), youNot] }]), paladin], { traitGroups }), rule);
      expect(found.map((f) => f.message)).toEqual(['“A” has a requirement that can never be met: “Paladin is active and the player doesn\'t have Paladin”']);
    });

    it('passes the same pair under two owners, or split across two Requirements', () => {
      const ashPaladin = { ...ref('paladin'), owner: { kind: 'entity' as const, id: 'ash' }, not: true as const };
      const split = gates([rowed('a', [{ all: [ref('paladin')] }, { all: [not(ref('paladin'))] }]), paladin], { traitGroups });
      expect(only(split, rule)).toEqual([]);
      const owners = gates([rowed('a', [{ all: [ref('paladin'), ashPaladin] }]), paladin], { traitGroups, entities: [resident, { ...ash, traits: [paladin] }] });
      expect(only(owners, rule)).toEqual([]);
      // Q10: an Ash that lacks the global Paladin reads global scope, so the pair names one owner.
      expect(only(gates([rowed('a', [{ all: [ref('paladin'), ashPaladin] }]), paladin], { traitGroups, entities: [resident, ash] }), rule)).toHaveLength(1);
    });
  });

  describe('unresolved Conditions', () => {
    const rule = 'trait-requirement-unresolved';

    it('names each deleted trait, group, and entity by its stored name', () => {
      const w = gates([gated('a', [
        { kind: 'trait', id: 'x', name: 'Tamed' },
        { kind: 'group', id: 'y', name: 'Bond' },
        { kind: 'playingAs', id: 'z', name: 'Ash' },
      ])]);
      const found = only(w, rule);
      expect(ids(found)).toEqual([['a'], ['a'], ['a']]);
      expect(found[0].severity).toBe('error');
      expect(found.map((f) => f.message)).toEqual([
        '“A” requires “Tamed is active”, which this world no longer has',
        '“A” requires “a trait in Bond is active”, which this world no longer has',
        '“A” requires “the player is Ash”, which this world no longer has',
      ]);
    });

    it('reports each dead Condition inside a Requirement, and names the Requirement it breaks', () => {
      const w = gates([trait({
        id: 'a', name: 'A',
        requires: [{ all: [{ kind: 'trait', id: 'b' }, { kind: 'trait', id: 'x', name: 'Tamed' }, { kind: 'group', id: 'y', name: 'Bond', not: true }] }],
      }), trait({ id: 'b', name: 'B' })]);
      expect(only(w, rule).map((f) => f.message)).toEqual([
        '“A” requires “Tamed is active”, which this world no longer has, so “B is active, Tamed is active, and no trait in Bond is active” never holds',
        '“A” requires “no trait in Bond is active”, which names something this world no longer has, so “B is active, Tamed is active, and no trait in Bond is active” never holds',
      ]);
    });

    it('reads a Condition with no stored name as its editor chip does', () => {
      const w = gates([gated('a', [{ kind: 'trait', id: 'x' }]), gated('b', [{ kind: 'group', id: 'y' }]), gated('c', [{ kind: 'playingAs', id: 'z' }])]);
      expect(only(w, rule).map((f) => f.message)).toEqual([
        '“A” requires “a missing trait is active”, which this world no longer has',
        '“B” requires “a trait in a missing group is active”, which this world no longer has',
        '“C” requires “the player is a missing persona”, which this world no longer has',
      ]);
    });

    it('lists only the dead Conditions of a trait that has live ones too', () => {
      const found = only(gates([gated('a', needs('b', { kind: 'trait', id: 'x', name: 'Tamed' })), trait({ id: 'b', name: 'B' })]), rule);
      expect(found[0].message).toBe('“A” requires “Tamed is active”, which this world no longer has');
    });

    it('resolves a target by id, whatever name it was stored under', () => {
      const w = gates([gated('a', [{ kind: 'trait', id: 'b', name: 'Old Name' }]), trait({ id: 'b', name: 'B' })]);
      expect(runRules(w)).toEqual([]);
    });
  });

  describe('stat Conditions', () => {
    const rage = stat({ id: 'rage', name: 'Rage', min: 0, max: 100, starting: 50 });
    const atLeast = (id: string, value: number, over: Partial<StatCondition> = {}): StatCondition =>
      ({ kind: 'stat', id, operator: '>=', value, unit: 'raw', ...over });
    const berserk = (condition: StatCondition, over: Partial<Trait> = {}) => gated('berserk', [condition], over);
    const messages = (w: RuleWorld, rule: string) => only(w, rule).map((f) => f.message);

    describe('unresolved Conditions', () => {
      const rule = 'trait-requirement-unresolved';

      it('names a stat the world lacks, and passes the same Condition once the stat exists', () => {
        const condition = atLeast('rage', 80, { name: 'Rage' });
        expect(messages(gates([berserk(condition)]), rule)).toEqual([
          '“BERSERK” requires “Rage is at least 80”, which names a stat its owner doesn’t have',
        ]);
        expect(runRules(gates([berserk(condition)], { stats: [rage] }))).toEqual([]);
      });

      it('reads a stat on another owner, and flags one that owner does not own', () => {
        const ashOwns = (stats: Stat[]): Entity => ({ ...resident, id: 'ash', name: 'Ash', stats });
        const condition = atLeast('hunger', 70, { name: 'Hunger', owner: { kind: 'entity', id: 'ash' } });
        const hunger = stat({ id: 'hunger', name: 'Hunger', starting: 10 });
        expect(runRules(gates([berserk(condition)], { entities: [resident, ashOwns([hunger])] }))).toEqual([]);
        const onAsh = atLeast('rage', 80, { name: 'Rage', owner: { kind: 'entity', id: 'ash' } });
        expect(messages(gates([berserk(onAsh)], { entities: [resident, ashOwns([])] }), rule))
          .toEqual(['“BERSERK” requires “Ash\'s Rage is at least 80”, which names a stat its owner doesn’t have']);
        // Q10: a global Rage Ash does not own reads global scope.
        expect(messages(gates([berserk(onAsh)], { stats: [rage], entities: [resident, ashOwns([])] }), rule)).toEqual([]);
      });

      it('resolves a stat whose Enabled gate never holds', () => {
        const off = stat({ id: 'rage', name: 'Rage', ...OFF });
        const w = gates([berserk(atLeast('rage', 80))], { stats: [off] });
        expect(only(w, rule)).toEqual([]);
      });
    });

    describe('trait gate reads own stat', () => {
      const rule = 'trait-gate-reads-own-stat';
      const gate = atLeast('rage', 80);

      const regen = { modifiers: [{ id: 'r0', kind: 'stat' as const, statId: 'rage', facet: 'regen' as const, amount: -5 }] };

      it('fires for a regen change', () => {
        const found = only(gates([berserk(gate, regen)], { stats: [rage] }), rule);
        expect(ids(found)).toEqual([['berserk']]);
        expect(found[0].message).toBe('“BERSERK” requires “Rage” and changes the Regen of “Rage”. Its own Regen can switch it off. Base the requirement on another stat.');
      });

      // The gate leaves the trait's own rows out (Q32), so only regen can still move the value it reads.
      it.each([
        ['a value change', { modifiers: [{ id: 'r0', kind: 'stat' as const, statId: 'rage', facet: 'value' as const, amount: 5 }] }],
        ['a max change', { modifiers: [{ id: 'r0', kind: 'stat' as const, statId: 'rage', facet: 'max' as const, amount: 20 }] }],
      ])('stays silent for %s', (_, effect) => {
        expect(only(gates([berserk(gate, effect)], { stats: [rage] }), rule)).toEqual([]);
      });

      it('stays silent when the trait changes another stat, or no gate reads the stat', () => {
        const calm = stat({ id: 'calm', name: 'Calm' });
        expect(only(gates([berserk(gate, { modifiers: [{ id: 'r0', kind: 'stat' as const, statId: 'calm', facet: 'regen' as const, amount: -5 }] })], { stats: [rage, calm] }), rule)).toEqual([]);
        expect(only(gates([trait({ id: 'plain', name: 'Plain', ...regen })], { stats: [rage] }), rule)).toEqual([]);
      });

      it('reports one stat once however many Conditions read it', () => {
        const twice = rowed('berserk', [{ all: [gate] }, { all: [atLeast('rage', 60)] }], regen);
        expect(only(gates([twice], { stats: [rage] }), rule)).toHaveLength(1);
      });

      it('reads a trait an entity owns', () => {
        const owner: Entity = { ...resident, id: 'ash', name: 'Ash', stats: [rage], traits: [berserk(gate, regen)] };
        expect(ids(only(gates([], { entities: [resident, owner] }), rule))).toEqual([['berserk']]);
      });
    });

    describe('global trait on the same owner (Q6, Q14)', () => {
      const rule = 'trait-requirement-global-same-owner';
      const blueprints = { id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
      const paladin = trait({ id: 'paladin', name: 'Paladin', groupId: 'blueprints' });
      const linksPaladin: Entity = {
        ...ash, traitLinks: [{ id: 'l-paladin', originalId: 'paladin', kind: 'trait', originalName: 'Paladin', groupId: null }],
      };
      const w = (traits: Trait[], over: Partial<RuleWorld> = {}) =>
        gates([paladin, ...traits], { traitGroups: [blueprints], entities: [resident, linksPaladin], ...over });

      it('fires on a global trait that requires an entity’s trait from the same owner', () => {
        const found = only(w([gated('squire', [ref('paladin')])]), rule);
        expect(ids(found)).toEqual([['squire']]);
        expect(found[0].severity).toBe('warning');
        expect(found[0].message).toBe('“SQUIRE” is a global trait and requires “Paladin is active” from the same owner. Only entities have it, so the requirement never holds. Pick “You” or an entity as the owner.');
      });

      it('fires on a global trait that requires an entity’s stat from the same owner', () => {
        const owned: Entity = { ...linksPaladin, stats: [rage] };
        expect(ids(only(w([berserk(atLeast('rage', 80))], { entities: [resident, owned] }), rule))).toEqual([['berserk']]);
        expect(only(w([berserk(atLeast('rage', 80))], { stats: [rage], entities: [resident, owned] }), rule)).toEqual([]);
      });

      it('stays quiet on a named owner, a global target, an entity trait on a global target, and a same-entity pair', () => {
        expect(only(w([gated('squire', [{ kind: 'trait', id: 'paladin', owner: { kind: 'you' } }])]), rule)).toEqual([]);
        expect(only(w([trait({ id: 'brave', name: 'Brave' }), gated('squire', [ref('brave')])]), rule)).toEqual([]);
        // Q10 reads an entity trait's global target from global scope, so it pairs nothing.
        const reverse: Entity = { ...ash, traits: [gated('vow', [ref('brave')])] };
        expect(only(w([trait({ id: 'brave', name: 'Brave' })], { entities: [resident, reverse] }), rule)).toEqual([]);
        const own: Entity = { ...ash, traits: [trait({ id: 'oath', name: 'Oath' }), gated('vow', [ref('oath')])] };
        expect(only(w([], { entities: [resident, own] }), rule)).toEqual([]);
        // A Blueprints trait is no global trait: its linker is its owner.
        expect(only(w([gated('smite', [ref('paladin')], { groupId: 'blueprints' })]), rule)).toEqual([]);
      });
    });

    describe('per owner', () => {
      const bree = (over: Partial<Entity> = {}): Entity => ({ ...resident, id: 'bree', name: 'Bree', ...over });
      const onBree = { kind: 'entity' as const, id: 'bree' };

      it('reads the stat of the owner the Condition names, not another owner’s with the same id', () => {
        const effect = { modifiers: [{ id: 'r0', kind: 'stat' as const, statId: 'rage', facet: 'regen' as const, amount: -5 }] };
        const ash = (condition: StatCondition): Entity => ({ ...resident, id: 'ash', name: 'Ash', stats: [rage], traits: [berserk(condition, effect)] });
        const rule = 'trait-gate-reads-own-stat';
        // Ash's trait changes Ash's Rage; the Condition reads Bree's.
        expect(only(gates([], { entities: [resident, ash(atLeast('rage', 80, { owner: onBree })), bree({ stats: [rage] })] }), rule)).toEqual([]);
        expect(only(gates([], { entities: [resident, ash(atLeast('rage', 80))] }), rule)).toHaveLength(1);
      });

      it('reads the range of the owner the Condition names', () => {
        const flat = stat({ id: 'rage', name: 'Rage', min: 10, max: 10, starting: 10 });
        const rule = 'requirement-percent-zero-span';
        const w = (owner?: StatCondition['owner']) => gates([berserk(atLeast('rage', 50, { unit: 'percent', ...(owner ? { owner } : {}) }))], {
          stats: [rage], entities: [resident, bree({ stats: [flat] })],
        });
        expect(only(w(onBree), rule)).toHaveLength(1);
        expect(only(w(), rule)).toEqual([]);
      });

      it('leaves a stat that is switched off on its owner to the stats rules', () => {
        const off = stat({ id: 'rage', name: 'Rage', ...OFF });
        const w = gates([berserk(atLeast('rage', 80, { owner: onBree }))], { stats: [rage], entities: [resident, bree({ stats: [off] })] });
        expect(only(w, 'trait-requirement-unresolved')).toEqual([]);
      });

      it('reports a link only for a Condition its own override adds', () => {
        const rule = 'trait-gate-reads-own-stat';
        const smite = trait({ id: 'smite', name: 'Smite', groupId: 'blueprints', modifiers: [{ id: 'r0', kind: 'stat', statId: 'rage', facet: 'regen', amount: -5 }] });
        const link = (overrides?: TraitLink['overrides']): TraitLink =>
          ({ id: 'l-smite', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null, ...(overrides ? { overrides } : {}) });
        const w = (traitLink: TraitLink) => gates([smite], {
          traitGroups: [{ id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' }],
          entities: [resident, bree({ stats: [rage], traitLinks: [traitLink] })],
        });
        const gate = { smite: { requires: { value: [{ all: [atLeast('rage', 80)] }], blueprint: [] } } };
        const found = only(w(link(gate)), rule);
        expect(found.map((f) => f.message)).toEqual([
          '“Smite” on “Bree” requires “Rage” and changes the Regen of “Rage”. Its own Regen can switch it off. Base the requirement on another stat.',
        ]);
        expect(ids(found)).toEqual([['l-smite']]);
        expect(only(w(link()), rule)).toEqual([]);
      });

      describe('a Blueprint trait gated on a Blueprint stat', () => {
        const rule = 'trait-requirement-unresolved';
        const fury = stat({ id: 'fury', name: 'Fury', groupId: 'heat' });
        const smite = trait({ id: 'smite', name: 'Smite', groupId: 'blueprints', requires: [{ all: [atLeast('fury', 100, { name: 'Fury', unit: 'percent' })] }] });
        const traitLink = (id: string): TraitLink => ({ id, originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null });
        const statLink = { id: 'l-heat', originalId: 'heat', kind: 'group' as const, originalName: 'Heat', groupId: null };
        const w = (entities: Entity[]) => gates([smite], {
          stats: [fury],
          statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'heat', name: 'Heat', parentId: 'sbp' }],
          traitGroups: [{ id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' }],
          entities: [resident, ...entities],
        });

        it('judges the Condition through each link, not against global scope', () => {
          expect(only(w([bree({ statLinks: [statLink], traitLinks: [traitLink('b-smite')] })]), rule)).toEqual([]);
        });

        it('names a linking entity that lacks the stat, on its link', () => {
          const cole: Entity = { ...resident, id: 'cole', name: 'Cole', traitLinks: [traitLink('c-smite')] };
          const found = only(w([bree({ statLinks: [statLink], traitLinks: [traitLink('b-smite')] }), cole]), rule);
          expect(found.map((f) => f.message)).toEqual(['“Smite” on “Cole” requires “Cole\'s Fury is at least 100%”, which names a stat its owner doesn’t have']);
          expect(ids(found)).toEqual([['c-smite']]);
        });

        it('reports the original when no entity links it', () => {
          expect(ids(only(w([]), rule))).toEqual([['smite']]);
        });
      });
    });

    describe('percent on a zero-span stat', () => {
      const rule = 'requirement-percent-zero-span';
      const flat = stat({ id: 'rage', name: 'Rage', min: 10, max: 10, starting: 10 });
      const percent = atLeast('rage', 50, { unit: 'percent' });

      it('fires for a percent Condition on a stat whose min equals its max', () => {
        const found = only(gates([berserk(percent)], { stats: [flat] }), rule);
        expect(ids(found)).toEqual([['berserk']]);
        expect(found[0].message).toBe(
          '“BERSERK” requires “Rage is at least 50%”, but “Rage” has the same min and max, so it always reads 0%. Use a raw number or widen its range.',
        );
      });

      it('stays silent on a raw Condition, or on a stat with a range', () => {
        expect(only(gates([berserk(atLeast('rage', 50))], { stats: [flat] }), rule)).toEqual([]);
        expect(only(gates([berserk(percent)], { stats: [rage] }), rule)).toEqual([]);
      });
    });

    describe('static analyses', () => {
      it('treats a stat-gated trait as unlockable both ways', () => {
        // A threshold the stat can reach, and one it can never reach at its authored start, both pass.
        const never = ['trait-requirement-never-unlockable', 'trait-requirement-row-never-holds', 'trait-requirement-unstable'];
        for (const value of [80, 500]) {
          const w = gates([berserk(atLeast('rage', value))], { stats: [rage] });
          for (const rule of never) expect(only(w, rule)).toEqual([]);
        }
      });

      it('still reports a trait whose trait Conditions can never be met', () => {
        const loop = [rowed('a', [{ all: [atLeast('rage', 80), ref('c')] }]), gated('c', needs('a'))];
        expect(ids(only(gates(loop, { stats: [rage] }), 'trait-requirement-never-unlockable'))).toEqual([['a', 'c']]);
      });

      it('still reports a Requirement whose trait Conditions clash', () => {
        const clash = rowed('a', [{ all: [atLeast('rage', 80), ref('b'), not(ref('b'))] }]);
        const w = gates([clash, trait({ id: 'b', name: 'B' })], { stats: [rage] });
        expect(only(w, 'trait-requirement-row-never-holds')).toHaveLength(1);
      });
    });
  });

  const PICTURE = 'data:image/webp;base64,AAAA';
  const blueprints: StatGroup = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' };
  const atLeastOne = (id: string, owner?: StatCondition['owner']): StatCondition =>
    ({ kind: 'stat', id, name: 'Mana', operator: '>=', value: 1, unit: 'raw', ...(owner ? { owner } : {}) });

  describe('a missing target in an entity gate outside its traits', () => {
    const rule = 'entity-gate-missing-target';
    const calm = stat({ id: 'calm', name: 'Calm', min: 0, max: 5 });
    const inGate: Record<string, (requirements: Requirement[]) => Partial<Entity>> = {
      '“Ash”, Enabled': (requirements) => ({ enabledWhen: requirements }),
      '“Ash”, Routine “Night”': (requirements) => ({ routines: [{ id: 'r', name: 'Night', requires: requirements, starts: [] }] }),
      '“Ash”, stat “Calm”': (requirements) => ({ stats: [{ ...calm, enabledWhen: requirements }] }),
    };
    const lamp: Item = { ...blankItem('Lamp'), id: 'lamp', name: 'Lamp' };
    const hasLamp = (over: Partial<Extract<Condition, { kind: 'item' }>> = {}): Condition =>
      ({ kind: 'item', id: 'lamp', status: 'owned', ...over });
    const holding = (over: Partial<Entity>, world: Partial<RuleWorld> = {}) =>
      gates([], { items: [lamp], entities: [resident, { ...resident, id: 'ash', name: 'Ash', ...over }], ...world });

    describe.each(Object.keys(inGate))('%s', (subject) => {
      const all = (...conditions: Condition[]) => inGate[subject]([{ all: conditions }]);

      it('fires for a blank item and a blank World Option', () => {
        const found = only(holding(all(hasLamp({ id: '', name: 'Lantern' }))), rule);
        expect(found.map((f) => [f.severity, f.message])).toEqual([['error', `${subject} requires “Ash owns Lantern”, which this world no longer has`]]);
        expect(ids(found)).toEqual([['ash']]);
        expect(only(holding(all({ kind: 'option', id: '', name: 'Style', valueId: '', valueName: 'Grim' })), rule)).toHaveLength(1);
      });

      it('stays silent while the target exists', () => {
        expect(only(holding(all(hasLamp())), rule)).toEqual([]);
      });

      it('names the Requirement that can no longer hold, and reports only the lost Condition', () => {
        const found = only(holding(all(hasLamp(), hasLamp({ id: '', name: 'Lantern' }))), rule);
        expect(found.map((f) => f.message)).toEqual([expect.stringMatching(/“Ash owns Lantern”, which this world no longer has, so “.*Lamp and .*Lantern” never holds$/)]);
      });
    });

    it('reports a stat its owner lacks, and leaves one switched off to the stats rules', () => {
      const w = (own: Stat[]) => holding(
        { stats: own, enabledWhen: [{ all: [{ kind: 'stat', id: 'rage', name: 'Rage', operator: '>=', value: 1, unit: 'raw' }] }] },
        { stats: [] },
      );
      expect(only(w([]), rule).map((f) => f.message)).toEqual([expect.stringContaining('names a stat its owner doesn’t have')]);
      // OFF names no Opening, so the stat's own gate reports; the Enabled gate that reads the stat does not.
      expect(only(w([stat({ id: 'rage', name: 'Rage', ...OFF })]), rule).map((f) => f.message))
        .toEqual([expect.stringContaining('“Ash”, stat “Rage” requires')]);
    });

    it('reads You as every entity the player can play as', () => {
      const w = (over: Partial<Entity>) => gates([], { entities: [
        { ...resident, ...over, stats: [stat({ id: 'mana', name: 'Mana' })] },
        { ...resident, id: 'ash', name: 'Ash', enabledWhen: [{ all: [atLeastOne('mana', { kind: 'you' })] }] },
      ] });
      expect(only(w({ persona: true }), rule)).toEqual([]);
      expect(only(w({}), rule)).toHaveLength(1);
    });

    it('reports a linked stat whose own Enabled override names a lost target', () => {
      const w = (id: string) => holding(
        { statLinks: [{ id: 'k', originalId: 'calm', kind: 'stat', originalName: 'Calm', groupId: null, overrides: { calm: { enabledWhen: { value: [{ all: [hasLamp({ id })] }], blueprint: [] } } } }] },
        { stats: [{ ...calm, groupId: 'bp' }], statGroups: [blueprints] },
      );
      expect(only(w('lamp'), rule)).toEqual([]);
      expect(only(w(''), rule).map((f) => f.message)).toEqual([expect.stringContaining('“Ash”, stat “Calm” requires')]);
    });

    describe('for a linked stat', () => {
      const link = { id: 'k', originalId: 'calm', kind: 'stat' as const, originalName: 'Calm', groupId: null };
      const mana = stat({ id: 'mana', name: 'Mana', groupId: 'bp' });
      const ash = (over: Partial<Entity>) => ({ ...resident, id: 'ash', name: 'Ash', ...over });
      const w = (own: Partial<Entity>, stats: Stat[]) => gates([], { stats, statGroups: [blueprints], entities: [resident, ash(own)] });
      const needsMana = { ...calm, groupId: 'bp', enabledWhen: [{ all: [atLeastOne('mana')] }] };

      it('ignores an override of a stat that left the linked group', () => {
        const requirements = [{ all: [hasLamp({ id: '', name: 'Lantern' })] }];
        const inner: StatGroup = { id: 'inner', name: 'Moods', parentId: 'bp' };
        const grouped = (groupId: string) => gates([], {
          stats: [{ ...calm, groupId }], statGroups: [blueprints, inner],
          entities: [resident, ash({ statLinks: [{ ...link, originalId: 'inner', kind: 'group', originalName: 'Moods', overrides: { calm: { enabledWhen: { value: requirements, blueprint: [] } } } }] })],
        });
        expect(only(grouped('inner'), rule)).toHaveLength(1);
        expect(only(grouped('bp'), rule)).toEqual([]);
      });

      it('reports a Blueprint Condition the entity can never meet, on the entity', () => {
        const found = only(w({ statLinks: [link] }, [needsMana, mana]), rule);
        expect(found.map((f) => f.message)).toEqual([expect.stringMatching(/^“Ash”, stat “Calm” requires “.*Mana.*”, which names a stat its owner doesn’t have$/)]);
        expect(ids(found)).toEqual([['ash']]);
        const both = [link, { ...link, id: 'm', originalId: 'mana', originalName: 'Mana' }];
        expect(only(w({ statLinks: both }, [needsMana, mana]), rule)).toEqual([]);
      });

      it('leaves what the world lost to the Blueprint itself', () => {
        const lost = w({ statLinks: [link] }, [{ ...calm, groupId: 'bp', enabledWhen: [{ all: [atLeastOne('mana'), hasLamp({ id: '', name: 'Lantern' })] }] }]);
        expect(only(lost, rule)).toEqual([]);
        expect(only(lost, 'stat-gate-missing-target')).toHaveLength(2);
      });

      it('judges only its own Requirements where it overrides them', () => {
        const overrides = { calm: { enabledWhen: { value: [], blueprint: needsMana.enabledWhen } } };
        expect(only(w({ statLinks: [{ ...link, overrides }] }, [needsMana, mana]), rule)).toEqual([]);
      });
    });
  });

  describe('a missing target in a gate of the world itself', () => {
    const calm = stat({ id: 'calm', name: 'Calm', min: 0, max: 5 });
    const smite: Skill = { id: 'smite', name: 'Smite', description: '', target: 'self', rows: [] };
    const pier: GameLocation = { id: 'pier', name: 'Pier', playerDescription: '', aiDescription: '' };
    const lamp: Item = { ...blankItem('Lamp'), id: 'lamp', name: 'Lamp' };
    const has = (id: string): Condition => ({ kind: 'item', id, name: 'Lantern', status: 'owned' });
    const hosts: { rule: string; subject: string; id: string; section: string; put: (requirements: Requirement[]) => Partial<RuleWorld> }[] = [
      { rule: 'stat-gate-missing-target', subject: '“Calm”, Enabled', id: 'calm', section: 'stats', put: (requirements) => ({ stats: [{ ...calm, enabledWhen: requirements }] }) },
      { rule: 'stat-gate-missing-target', subject: '“Calm”, Enabled', id: 'calm', section: 'stats', put: (requirements) => ({ stats: [{ ...calm, groupId: 'bp', enabledWhen: requirements }], statGroups: [blueprints] }) },
      { rule: 'location-gate-missing-target', subject: '“Pier”, Enabled', id: 'pier', section: 'locations', put: (requirements) => ({ locations: [...base().locations, { ...pier, enabledWhen: requirements }] }) },
      { rule: 'location-gate-missing-target', subject: '“Pier”, Unlocked', id: 'pier', section: 'locations', put: (requirements) => ({ locations: [...base().locations, { ...pier, unlockedWhen: requirements }] }) },
      { rule: 'skill-requirement-missing-target', subject: '“Smite”', id: 'smite', section: 'skills', put: (requirements) => ({ skills: [{ ...smite, requires: requirements }] }) },
      { rule: 'image-rule-missing-target', subject: '“Pier”, image 1', id: 'pier', section: 'locations', put: (requirements) => ({ locations: [...base().locations, { ...pier, images: [{ data: PICTURE, requires: requirements }] }] }) },
      { rule: 'image-rule-missing-target', subject: '“Flask”, image 1', id: 'flask', section: 'items', put: (requirements) => ({ items: [lamp, { ...blankItem('Flask'), id: 'flask', name: 'Flask', images: [{ data: PICTURE, requires: requirements }] }] }) },
      { rule: 'equip-requirement-missing-target', subject: 'Equipping “Flask”', id: 'flask', section: 'items', put: (requirements) => ({ items: [lamp, { ...blankItem('Flask'), id: 'flask', name: 'Flask', equipRequires: requirements }] }) },
      { rule: 'image-rule-missing-target', subject: '“Map Background”, image 2', id: 'map:map:image:1', section: 'media', put: (requirements) => ({ worldOverview: { ...base().worldOverview, mapBackground: { images: [{ data: PICTURE }, { data: PICTURE, requires: requirements }], frame: { x: 0, y: 0, width: 8, height: 8 }, opacity: 1 } } }) },
    ];
    const label = ['world stat', 'Blueprint stat', 'location Enabled', 'location Unlocked', 'Skill', 'location image', 'item image', 'item Equip Requirements', 'Map Background image'];
    const requirementsLost = (i: number, all: Condition[], over: Partial<RuleWorld> = {}) =>
      only(gates([], { items: [lamp], ...over, ...hosts[i].put([{ all }]) }), hosts[i].rule);

    it.each(label.map((name, i) => [name, i] as const))('%s: fires for a lost target only, and names the Requirement', (_name, i) => {
      const { subject, id, section } = hosts[i];
      expect(requirementsLost(i, [has('lamp')])).toEqual([]);
      const found = requirementsLost(i, [has('')]);
      expect(found.map((f) => [f.severity, f.section, f.items.map((x) => x.id)])).toEqual([['error', section, [id]]]);
      expect(found[0].message).toMatch(new RegExp(`^${subject} requires “.*Lantern”, which this world no longer has$`));
      expect(requirementsLost(i, [has('lamp'), has('')]).map((f) => f.message)).toEqual([expect.stringMatching(/, so “.*” never holds$/)]);
    });

    // Who holds the stat decides whether a Condition with no owner can read it.
    const mana = stat({ id: 'mana', name: 'Mana' });
    const held = (persona: boolean) => ({ entities: [{ ...resident, ...(persona ? { persona } : {}), stats: [mana] }] });
    it.each([
      ['world stat', 0, 1], ['Blueprint stat', 1, 0], ['location Enabled', 2, 1], ['location Unlocked', 3, 1], ['Skill', 4, 0], ['location image', 5, 1], ['item image', 6, 0],
      ['item Equip Requirements', 7, 0], ['Map Background image', 8, 1],
    ] as const)('%s: a stat Condition with no owner', (_name, i, whenNoPersona) => {
      expect(requirementsLost(i, [atLeastOne('mana')], held(true))).toEqual([]);
      expect(requirementsLost(i, [atLeastOne('mana')], held(false))).toHaveLength(whenNoPersona);
      expect(requirementsLost(i, [atLeastOne('gone')], held(true)).map((f) => f.message)).toEqual([expect.stringContaining('names a stat its owner doesn’t have')]);
    });

    it('stays silent for a Blueprint stat that reads another one no entity links', () => {
      const w = gates([], { statGroups: [blueprints], stats: [{ ...mana, groupId: 'bp' }, { ...calm, groupId: 'bp', enabledWhen: [{ all: [atLeastOne('mana')] }] }] });
      expect(only(w, 'stat-gate-missing-target')).toEqual([]);
    });
  });

  describe('a Condition on Openings, time, weather or You, in every gate', () => {
    const opening = (id: string) => ({ id, name: id, text: 'The bell rings.', kind: 'narration' }) as Opening;
    const mediaList: MediaList = {
      body: { id: 'body', name: 'body', kind: 'image', data: 'data:image/webp;base64,AAAA' },
      hurt: { id: 'hurt', name: 'hurt', kind: 'image', data: 'data:image/webp;base64,BBBB' },
    };
    type Put = (requirements: Requirement[]) => { traits?: Trait[]; ash?: Partial<Entity>; rig?: Requirement[] };
    const hosts: [name: string, rule: string, subject: string, put: Put][] = [
      ['a trait', 'trait-requirement-unresolved', '“Oath”', (requirements) => ({ traits: [trait({ id: 'oath', name: 'Oath', requires: requirements })] })],
      ['an entity', 'entity-gate-missing-target', '“Ash”, Enabled', (requirements) => ({ ash: { enabledWhen: requirements } })],
      ['an image', 'image-rule-missing-target', '“Ash”, image 1', (requirements) => ({ ash: { images: [{ data: 'data:image/webp;base64,AAAA', requires: requirements }] } })],
      ['a Layered Image', 'layered-rule-missing-target', '“Wick Rig · Face”, “hurt”', (requirements) => ({ ash: { images: [{ mediaId: 'rig' }] }, rig: requirements })],
    ];
    const build = (put: Put, all: Condition[], openings: Opening[] = [], mira: Partial<Entity> = {}) => {
      const { traits = [], ash = {}, rig } = put([{ all }]);
      const layers = rig && [{ id: 'body', name: 'Body', variants: [{ mediaId: 'body' }] }, { id: 'face', name: 'Face', variants: [{ mediaId: 'hurt', requires: rig }] }];
      return gates(traits, {
        worldOverview: { ...base().worldOverview, openings, mediaList: { ...mediaList, ...(layers && { rig: { id: 'rig', name: 'Wick Rig', kind: 'layered', layers } }) } },
        entities: [{ ...resident, ...mira }, { ...resident, id: 'ash', name: 'Ash', ...ash }],
      });
    };
    const onOpening = (...openings: string[]): Condition => ({ kind: 'opening', openings: openings.map((openingId) => ({ ownerId: null, openingId })) });
    const night: Condition = { kind: 'time', dayparts: ['night'] };

    describe.each(hosts)('%s', (_name, rule, subject, put) => {
      const found = (all: Condition[], openings?: Opening[], mira?: Partial<Entity>) => only(build(put, all, openings, mira), rule).map((f) => f.message);

      it('reports a deleted Opening, the last one included', () => {
        expect(found([onOpening('ambush')], [opening('ambush')])).toEqual([]);
        expect(found([onOpening('ambush')], [opening('dawn')])).toHaveLength(1);
        expect(found([onOpening('ambush')])).toHaveLength(1);
      });

      it('says a Requirement never holds only when no Opening it names is left', () => {
        const held = [opening('dawn')];
        expect(found([onOpening('ambush'), night], held)).toEqual([expect.stringContaining('never holds')]);
        for (const condition of [onOpening('ambush', 'dawn'), { ...onOpening('ambush'), not: true } as Condition]) {
          expect(found([condition, night], held)).toEqual([expect.not.stringContaining('never holds')]);
        }
      });

      it.each<[string, Condition]>([
        ['time of day', { kind: 'time', dayparts: [] }], ['weather', { kind: 'weather', kinds: [] }], ['Opening', { kind: 'opening', openings: [] }],
      ])('says no %s is picked, not that the world lost it', (_kind, condition) => {
        expect(found([condition])).toEqual([expect.stringMatching(/ requires “.*”, which has nothing picked$/)]);
        expect(found([condition])[0].startsWith(subject)).toBe(true);
      });

      it('reads You as every entity the player can play as', () => {
        const you = [atLeastOne('mana', { kind: 'you' })];
        const stats = [stat({ id: 'mana', name: 'Mana' })];
        expect(found(you, [], { persona: true, stats })).toEqual([]);
        expect(found(you, [], { stats })).toHaveLength(1);
      });
    });
  });

  describe('image Visibility rules', () => {
    const rage = stat({ id: 'rage', name: 'Rage', min: 0, max: 100, starting: 50 });
    const atLeast = (id: string, value: number, over: Partial<StatCondition> = {}): StatCondition =>
      ({ kind: 'stat', id, operator: '>=', value, unit: 'raw', ...over });
    const tamed = trait({ id: 'tamed', name: 'Tamed' });
    const hasTamed: Condition = { kind: 'trait', id: 'tamed', name: 'Tamed' };
    const image = (...requirements: Condition[][]): GalleryImage =>
      ({ data: 'data:image/webp;base64,AAAA', ...(requirements.length ? { requires: requirements.map((all) => ({ all })) } : {}) });
    // Ash owns Rage, so a Condition with no owner reads it.
    const owner = (images: GalleryImage[], over: Partial<Entity> = {}): Entity =>
      ({ ...resident, id: 'ash', name: 'Ash', stats: [rage], images, ...over });
    const crowd = (entities: Entity[], over: Partial<RuleWorld> = {}) =>
      gates([tamed], { stats: [rage], entities: [resident, ...entities], ...over });
    const pictured = (images: GalleryImage[], over: Partial<RuleWorld> = {}) => crowd([owner(images)], over);

    describe('missing target', () => {
      const rule = 'image-rule-missing-target';

      it.each([
        ['a trait', { kind: 'trait', id: 'gone', name: 'Vowed' } as Condition, '“Ash has Vowed”, which this world no longer has'],
        ['a group', { kind: 'group', id: 'gone', name: 'Class' } as Condition, '“Ash has a trait in Class”, which this world no longer has'],
        ['a stat', atLeast('gone', 80, { name: 'Fury' }), "“Ash's Fury is at least 80”, which names a stat its owner doesn’t have"],
      ])('fires for %s, naming the entity and the image', (_, condition, tail) => {
        const found = only(pictured([image(), image([condition])]), rule);
        expect(found.map((f) => [f.severity, f.message])).toEqual([['error', `“Ash”, image 2 requires ${tail}`]]);
        expect(ids(found)).toEqual([['ash']]);
      });

      it('stays silent once the target exists', () => {
        const w = pictured([image(), image([hasTamed], [atLeast('rage', 80)], [{ kind: 'group', id: 'g', name: 'Class' }])], {
          traitGroups: [{ id: 'g', name: 'Class', parentId: null }],
          traits: [tamed, { id: 'classed', name: 'Classed', modifiers: [], groupId: 'g' }],
        });
        expect(only(w, rule)).toEqual([]);
      });

      it('covers a slot that links a Layered Image, and counts it in the numbers after it', () => {
        const gone: Condition = { kind: 'trait', id: 'gone', name: 'Vowed' };
        const rig = { id: 'rig', name: 'Wick Rig', kind: 'layered' as const, layers: [{ id: 'l', name: 'Body', variants: [{ mediaId: 'body' }] }] };
        const w = crowd([{ ...owner([]), images: [{ mediaId: 'rig', requires: [{ all: [gone] }] }, { mediaId: 'deleted', requires: [{ all: [gone] }] }, image([gone])] }], {
          worldOverview: { ...base().worldOverview, mediaList: { rig, body: { id: 'body', name: 'body', kind: 'image', data: 'data:image/webp;base64,BBBB' } } },
        });
        expect(only(w, rule).map((f) => f.message)).toEqual([expect.stringContaining('“Ash”, image 1 requires'), expect.stringContaining('“Ash”, image 2 requires')]);
      });

      it('opens each finding on its own tab when a location and an entity share the row', () => {
        const rows = [image([{ kind: 'trait', id: 'gone', name: 'Vowed' }])];
        const w = pictured(rows, { locations: [{ ...base().locations[0], images: rows }] });
        expect(only(w, rule).flatMap((f) => f.items.map((i) => [i.id, i.section]))).toEqual([['ash', 'entities'], ['harbor', 'locations']]);
      });

      it('names the Requirement that can no longer hold when it has other Conditions', () => {
        const found = only(pictured([image([hasTamed, { kind: 'trait', id: 'gone', name: 'Vowed' }])]), rule);
        expect(found.map((f) => f.message)).toEqual(['“Ash”, image 1 requires “Ash has Vowed”, which this world no longer has, so “Tamed is active and Ash has Vowed” never holds']);
      });

      it('reads a stat on the owner the Condition names', () => {
        const onBree = atLeast('rage', 80, { owner: { kind: 'entity', id: 'bree' } });
        const named = (stats: Stat[], world: Stat[] = []) =>
          crowd([owner([image([onBree])]), { ...resident, id: 'bree', name: 'Bree', stats }], { stats: world });
        expect(only(named([]), rule)).toHaveLength(1);
        expect(only(named([rage]), rule)).toEqual([]);
        // Q10: a global Rage Bree does not own reads global scope.
        expect(only(named([], [rage]), rule)).toEqual([]);
      });

      it('leaves a stat that is switched off to the stats rules', () => {
        const off = stat({ id: 'rage', name: 'Rage', ...OFF });
        // No global Rage, which Q10 would read in place of the entity's.
        const w = (stats: Stat[]) => crowd([owner([image([atLeast('rage', 80)])], { stats })], { stats: [] });
        expect(only(w([off]), rule)).toEqual([]);
        // The same Condition on an entity with no such stat at all still reports.
        expect(only(w([]), rule)).toHaveLength(1);
      });

      it('reads the entity’s own stat for a Condition with no owner, else a global one (Q10)', () => {
        const w = (own: Stat[], world: Stat[] = []) => gates([], { stats: world, entities: [resident, owner([image([atLeast('rage', 80)])], { stats: own })] });
        expect(only(w([]), rule)).toHaveLength(1);
        expect(only(w([rage]), rule)).toEqual([]);
        expect(only(w([], [rage]), rule)).toEqual([]);
      });

      it('judges a rule on slot 0 like any other', () => {
        const found = only(pictured([image([{ kind: 'trait', id: 'gone', name: 'Vowed' }]), image()]), rule);
        expect(found.map((f) => f.message)).toEqual(['“Ash”, image 1 requires “Ash has Vowed”, which this world no longer has']);
      });

      it('resolves a trait the entity owns, beside the stand-ins for its images', () => {
        const bold = trait({ id: 'bold', name: 'Bold' });
        const w = (target: string) => crowd([owner([image([{ kind: 'trait', id: target, name: 'Bold' }])], { traits: [bold] })]);
        expect(only(w('bold'), rule)).toEqual([]);
        expect(ids(only(w('gone'), rule))).toEqual([['ash']]);
      });

      it('reads the player’s stats for a you owner, and leaves one switched off to the stats rules', () => {
        const you = atLeast('rage', 80, { owner: { kind: 'you' } });
        const w = (stats: Stat[]) => crowd([owner([image([you])], { stats: [] })], { stats });
        expect(only(w([rage]), rule)).toEqual([]);
        expect(ids(only(w([]), rule))).toEqual([['ash']]);
        expect(only(w([stat({ id: 'rage', name: 'Rage', ...OFF })]), rule)).toEqual([]);
      });

      it('raises nothing for a gallery with no rules', () => {
        expect(only(pictured([image(), image()]), rule)).toEqual([]);
      });
    });

    describe('every image hideable', () => {
      const rule = 'entity-images-all-hideable';
      const message = '“Ash” can end up with no image. Every image has a Visibility Rule, and the rules cover neither a Condition and its opposite nor every pick of a required one-pick group.';

      it('fires when every image carries a rule', () => {
        const found = only(pictured([image([hasTamed]), image([atLeast('rage', 80)])]), rule);
        expect(found.map((f) => [f.severity, f.message])).toEqual([['warning', message]]);
        expect(ids(found)).toEqual([['ash']]);
      });

      it('fires for a lone image with a rule', () => {
        expect(only(pictured([image([hasTamed])]), rule)).toHaveLength(1);
      });

      it('stays silent when one image has no rule, an empty rule included', () => {
        expect(only(pictured([image([hasTamed]), image()]), rule)).toEqual([]);
        expect(only(pictured([image([hasTamed]), { data: 'data:image/webp;base64,AAAA', requires: [] }]), rule)).toEqual([]);
      });

      it('stays silent when a Requirement has no Conditions, since an empty Requirement always holds', () => {
        const always: GalleryImage = { data: 'data:image/webp;base64,AAAA', requires: [{ all: [] }] };
        expect(only(pictured([image([hasTamed]), always]), rule)).toEqual([]);
        expect(only(pictured([{ ...always, requires: [{ all: [hasTamed] }, { all: [] }] }]), rule)).toEqual([]);
      });

      it('stays silent for an entity with no images', () => {
        expect(only(pictured([]), rule)).toEqual([]);
        expect(only(gates([]), rule)).toEqual([]);
      });

      it.each([
        ['a trait', hasTamed],
        ['a stat', atLeast('rage', 80)],
        ['a stat as a percent', atLeast('rage', 50, { unit: 'percent' })],
      ])('stays silent when two images form X and not X on %s', (_, x) => {
        const not = { ...x, not: true } as Condition;
        expect(only(pictured([image([x]), image([not])]), rule)).toEqual([]);
        expect(only(pictured([image([not]), image([hasTamed]), image([x])]), rule)).toEqual([]);
      });

      it.each([
        ['> and <=', '>', '<='],
        ['< and >=', '<', '>='],
        ['= and ≠', '=', '≠'],
      ] as const)('stays silent when two images split a stat’s number line with %s', (_, a, b) => {
        const low = atLeast('rage', 80, { operator: a });
        const high = atLeast('rage', 80, { operator: b });
        expect(only(pictured([image([low]), image([high])]), rule)).toEqual([]);
        // A Not folds into the operator: "not > 80" is "<= 80", so it pairs with "> 80", not with "<= 80".
        const notLow = { ...low, not: true } as Condition;
        expect(only(pictured([image([notLow]), image([low])]), rule)).toEqual([]);
        expect(ids(only(pictured([image([notLow]), image([high])]), rule))).toEqual([['ash']]);
      });

      it('fires when a stat pair differs in value, unit or owner, or does not split the line', () => {
        const over = atLeast('rage', 80, { operator: '>' });
        const pair = (second: Partial<StatCondition>) => ids(only(pictured([image([over]), image([{ ...over, operator: '<=' as const, ...second }])]), rule));
        expect(pair({ value: 50 })).toEqual([['ash']]);
        expect(pair({ unit: 'percent' })).toEqual([['ash']]);
        expect(pair({ owner: { kind: 'you' } })).toEqual([['ash']]);
        expect(pair({ operator: '<' })).toEqual([['ash']]);
        expect(pair({ operator: '>=' })).toEqual([['ash']]);
      });

      it('fires when the opposing pair is not the same single Condition', () => {
        const x = atLeast('rage', 80);
        const near = (over: Partial<StatCondition>) => ids(only(pictured([image([x]), image([{ ...x, ...over, not: true }])]), rule));
        expect(near({ value: 50 })).toEqual([['ash']]);
        expect(near({ operator: '>' })).toEqual([['ash']]);
        expect(near({ unit: 'percent' })).toEqual([['ash']]);
        expect(near({ owner: { kind: 'you' } })).toEqual([['ash']]);
        // Two plain Conditions, or a Not that sits in a Requirement with another Condition, cover nothing.
        expect(ids(only(pictured([image([x]), image([x])]), rule))).toEqual([['ash']]);
        expect(ids(only(pictured([image([hasTamed, x]), image([{ ...hasTamed, not: true }])]), rule))).toEqual([['ash']]);
        expect(ids(only(pictured([image([hasTamed], [x]), image([{ ...hasTamed, not: true }])]), rule))).toEqual([['ash']]);
      });

      it('fires when the pair names a target that is gone, since neither image can show', () => {
        const gone: Condition = { kind: 'trait', id: 'gone', name: 'Vowed' };
        expect(ids(only(pictured([image([gone]), image([{ ...gone, not: true }])]), rule))).toEqual([['ash']]);
      });

      describe('required one-pick groups', () => {
        const one = { minPicks: 1, maxPicks: 1 };
        const kind = (id: string, groupId: string) => trait({ id, name: id, groupId });
        const has = (id: string): Extract<Condition, { kind: 'trait' }> => ({ kind: 'trait', id, name: id });
        const typeTraits = ['reptile', 'insect', 'giant'].map((id) => kind(id, 'type'));
        const lookTraits = ['masc', 'fem'].map((id) => kind(id, 'look'));
        const typed = (images: GalleryImage[], type: Partial<TraitGroup> = one, look: Partial<TraitGroup> = one) => crowd([owner(images, {
          traits: [...typeTraits, ...lookTraits],
          traitGroups: [{ id: 'type', name: 'Type', parentId: null, ...type }, { id: 'look', name: 'Look', parentId: null, ...look }],
        })]);
        const perType = [image([has('reptile')]), image([has('insect')]), image([has('giant')])];
        const product = [image([has('reptile')]), image([has('insect')]), image([has('giant'), has('masc')]), image([has('giant'), has('fem')])];

        it('stays silent when the images name every pick of one group', () => {
          expect(only(typed(perType), rule)).toEqual([]);
        });

        it('stays silent when Requirements combine two groups and cover every pair', () => {
          expect(only(typed(product), rule)).toEqual([]);
          // One image may name two picks in two Requirements.
          expect(only(typed([image([has('reptile')], [has('insect')]), image([has('giant')])]), rule)).toEqual([]);
        });

        it('reads a global group the entity does not own', () => {
          const w = gates([...typeTraits, tamed], {
            stats: [rage], traitGroups: [{ id: 'type', name: 'Type', parentId: null, ...one }], entities: [resident, owner(perType)],
          });
          expect(only(w, rule)).toEqual([]);
        });

        it('fires when a pick or a pair has no image', () => {
          expect(ids(only(typed(perType.slice(0, 2)), rule))).toEqual([['ash']]);
          expect(ids(only(typed(product.slice(0, 3)), rule))).toEqual([['ash']]);
        });

        it.each([
          ['optional', { minPicks: 0 }],
          ['with no minimum', { minPicks: undefined }],
          ['multi-pick', { maxPicks: 2 }],
          ['without a maximum', { maxPicks: undefined }],
        ])('fires when the group is %s', (_, over) => {
          expect(ids(only(typed(perType, { ...one, ...over }), rule))).toEqual([['ash']]);
          expect(ids(only(typed(product, one, { ...one, ...over }), rule))).toEqual([['ash']]);
        });

        it('fires when a Condition is a Not, names another owner, or is not a pick', () => {
          const swap = (condition: Condition) => typed([...perType.slice(0, 2), image([condition])]);
          expect(ids(only(swap({ ...has('giant'), not: true }), rule))).toEqual([['ash']]);
          expect(ids(only(swap({ ...has('giant'), owner: { kind: 'you' as const } }), rule))).toEqual([['ash']]);
          expect(ids(only(swap({ kind: 'group', id: 'type', name: 'Type' }), rule))).toEqual([['ash']]);
        });

        it('ignores a Requirement with another Condition, which only adds showings', () => {
          expect(only(typed([...perType, image([hasTamed])]), rule)).toEqual([]);
          expect(only(typed([...perType.slice(0, 2), image([has('giant'), hasTamed])]), rule)).toHaveLength(1);
        });
      });

      it('judges each entity apart', () => {
        const bree: Entity = { ...owner([image([hasTamed])]), id: 'bree', name: 'Bree' };
        const found = only(crowd([owner([image([hasTamed]), image()]), bree]), rule);
        expect(ids(found)).toEqual([['bree']]);
      });
    });

    describe('percent on a zero-span stat', () => {
      const rule = 'image-rule-percent-zero-span';
      const flat = stat({ id: 'rage', name: 'Rage', min: 10, max: 10, starting: 10 });
      const percent = atLeast('rage', 50, { unit: 'percent' });
      const flatAsh = (images: GalleryImage[]) => crowd([owner(images, { stats: [flat] })]);

      it('fires for a percent Condition on a stat whose min equals its max, naming the image', () => {
        const found = only(flatAsh([image(), image([percent])]), rule);
        expect(ids(found)).toEqual([['ash']]);
        expect(found[0].severity).toBe('warning');
        expect(found[0].message).toBe(
          '“Ash”, image 2 requires “Ash\'s Rage is at least 50%”, but “Rage” has the same min and max, so it always reads 0%. Use a raw number or widen its range.',
        );
      });

      it('stays silent on a raw Condition, on a stat with a range, or on a stat the owner lacks', () => {
        expect(only(flatAsh([image([atLeast('rage', 50)])]), rule)).toEqual([]);
        expect(only(pictured([image([percent])]), rule)).toEqual([]);
        expect(only(flatAsh([image([{ ...percent, id: 'gone', name: 'Gone' }])]), rule)).toEqual([]);
      });

      it('reads the range of the owner the Condition names', () => {
        const onYou = { ...percent, owner: { kind: 'you' } } as StatCondition;
        // Ash\'s Rage is flat; the player's Rage has a range.
        expect(only(flatAsh([image([onYou])]), rule)).toEqual([]);
        expect(only(flatAsh([image([percent])]), rule)).toHaveLength(1);
      });
    });
  });

  describe('gated defaults', () => {
    const rule = 'trait-default-gated';
    const def = { isDefault: true };

    it('flags a default whose Condition no default meets, and says what it requires', () => {
      const w = gates([gated('a', needs('b'), def), trait({ id: 'b', name: 'B' })]);
      const found = only(w, rule);
      expect(ids(found)).toEqual([['a']]);
      expect(found[0].severity).toBe('warning');
      expect(found[0].message).toBe('“A” is a default but starts unselected, because no starting default or persona choice meets “B is active”');
      expect(only(gates([gated('a', needs('b'), def), trait({ id: 'b', name: 'B', ...def })]), rule)).toEqual([]);
    });

    it('reads a time Condition at the opening hour, which is morning', () => {
      const at = (...dayparts: Daypart[]) => only(gates([gated('a', [{ kind: 'time', dayparts }], def)]), rule);
      expect(at('morning')).toEqual([]);
      expect(at('evening', 'night').map((f) => f.message))
        .toEqual(['“A” is a default but starts unselected, because no starting default or persona choice meets “it is evening or night”']);
    });

    it('flags each default down a chain that has no open root', () => {
      const w = gates([gated('a', needs('b'), def), gated('b', needs('c'), def), trait({ id: 'c', name: 'C' })]);
      expect(ids(only(w, rule))).toEqual([['a'], ['b']]);
    });

    it('passes a default that some persona choice opens', () => {
      const w = (entities: Entity[]) => gates([gated('a', needs('b', { kind: 'playingAs', id: 'ash' }), def), trait({ id: 'b', name: 'B' })], { entities });
      expect(runRules(w([resident, ash]))).toEqual([]);
      const found = only(w([resident, { ...ash, persona: false }]), rule);
      expect(ids(found)).toEqual([['a']]);
      expect(found[0].message).toBe('“A” is a default but starts unselected, because no starting default or persona choice meets “B is active” or “the player is Ash”');
    });

    it('flags the later of two defaults that exclude each other, and reads its Requirements (Q16)', () => {
      const w = gates([rowed('a', [{ all: [not(ref('b'))] }], def), rowed('b', [{ all: [not(ref('a'))] }, { all: [ref('c'), ref('d')] }], def),
        trait({ id: 'c', name: 'C' }), trait({ id: 'd', name: 'D' })]);
      const found = only(w, rule);
      expect(ids(found)).toEqual([['b']]);
      expect(found[0].message).toBe('“B” is a default but starts unselected, because no starting default or persona choice meets “A is not active”, or “C is active” and “D is active”');
    });

    it('flags a default that an earlier default excludes one way', () => {
      const w = gates([trait({ id: 'a', name: 'A', ...def }), rowed('b', [{ all: [not(ref('a'))] }], def)]);
      expect(only(w, rule).map((f) => f.message)).toEqual(['“B” is a default but starts unselected, because no starting default or persona choice meets “A is not active”']);
    });

    it('leaves a default in a never-unlockable set to the error rule', () => {
      const w = gates([gated('a', needs('b'), def), gated('b', needs('a'), def)]);
      expect(runRules(w).map((f) => f.ruleId)).toEqual(['trait-requirement-never-unlockable']);
    });

    it('leaves a default behind a deleted target to the unresolved rule', () => {
      const w = gates([gated('a', needs('gone'), def)]);
      expect(runRules(w).map((f) => f.ruleId)).toEqual(['trait-requirement-unresolved']);
    });

    it('opens a default whose prerequisite is only stuck behind a deleted target', () => {
      // Fixing the dead target opens the prerequisite, and it is a default, so the dependent starts selected.
      const w = gates([gated('t', needs('gone'), def), gated('u', needs('t'), def)]);
      expect(only(w, rule)).toEqual([]);
    });

    describe('reads what a new game starts with (Setup Gates Q1)', () => {
      const key = { items: [{ ...blankItem('key'), name: 'Key' }] };
      const holding = { ...key, placements: [{ id: 'p-key', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'key' } }] } as Partial<RuleWorld>;
      const owns: Condition = { kind: 'item', id: 'key', status: 'owned' };
      const overview = (over: Partial<WorldOverview>) => ({ worldOverview: { ...base().worldOverview, ...over } });
      const flagged = (requires: Condition, over: Partial<RuleWorld>) => ids(only(gates([gated('a', [requires], def)], over), rule));

      it.each([
        ['a starting item', owns, holding, key],
        ['the Default Time', { kind: 'time', dayparts: ['night'] } as Condition, overview({ defaultTime: 'night' }), {}],
        ['the Default Weather', { kind: 'weather', kinds: ['rain'] } as Condition,
          overview({ weather: { allowed: ['clear', 'rain'], defaultWeather: 'rain' } }), {}],
      ])('passes a default that %s opens, and flags one that it closes', (_name, requires, withIt, without) => {
        expect(flagged(requires, withIt)).toEqual([]);
        expect(flagged(requires, without)).toEqual([['a']]);
        expect(flagged(not(requires), without)).toEqual([]);
        expect(flagged(not(requires), withIt)).toEqual([['a']]);
      });

      it('counts a group as met when its only default needs the Default Time', () => {
        const short = (over: Partial<RuleWorld>) => only(gates([gated('a', [{ kind: 'time', dayparts: ['night'] }], { ...def, groupId: 'g1' })],
          { traitGroups: [{ id: 'g1', name: 'Origin', parentId: null, minPicks: 1 }], ...over }), 'trait-group-defaults-below-min');
        expect(short(overview({ defaultTime: 'night' }))).toEqual([]);
        expect(short({})).toHaveLength(1);
      });

      it('flags an Opening-gated default, whatever Opening the Test Bench picked', () => {
        const pick = { ownerId: null, openingId: 'o1' };
        const w = gates([gated('a', [{ kind: 'opening', openings: [pick] }], def)],
          overview({ openings: [{ id: 'o1', text: 'Ambush!', kind: 'action' }] }));
        expect(ids(only({ ...w, benchOpening: pick } as RuleWorld, rule))).toEqual([['a']]);
      });
    });

    describe('stat Conditions read the stats a new game starts with (Q26, Q36)', () => {
      const luck = stat({ id: 'luck', name: 'Luck', min: 0, max: 10, starting: 0 });
      const needsLuck = (value: number): Condition =>
        ({ kind: 'stat', id: 'luck', operator: '>=', value, unit: 'raw' });
      const blessed = trait({ id: 'blessed', name: 'Blessed', ...def, modifiers: [{ id: 'r0', kind: 'stat', statId: 'luck', facet: 'value', amount: 3 }] });

      it('passes a default that another default’s stat row opens', () => {
        const w = gates([blessed, gated('lucky', [needsLuck(3)], def)], { stats: [luck] });
        expect(only(w, rule)).toEqual([]);
      });

      it('still flags a default whose gate fails with every pick’s rows', () => {
        const w = gates([blessed, gated('lucky', [needsLuck(4)], def)], { stats: [luck] });
        expect(ids(only(w, rule))).toEqual([['lucky']]);
      });
    });

    describe('per owner', () => {
      // Blueprints: Races (Human, Elf) and one default-on ability per race, gated on it.
      const blueprinted = [
        trait({ id: 'human', name: 'Human', groupId: 'races' }),
        trait({ id: 'elf', name: 'Elf', groupId: 'races' }),
        gated('stubborn', needs('human'), { ...def, groupId: 'abilities' }),
        gated('keen', needs('elf'), { ...def, groupId: 'abilities' }),
      ];
      const traitGroups = [
        { id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' as const },
        { id: 'races', name: 'Races', parentId: 'blueprints', maxPicks: 1 },
        { id: 'abilities', name: 'Racial Abilities', parentId: 'blueprints' },
      ];
      const links = (race: string): TraitLink[] => [
        {
          id: `l-races-${race}`, originalId: 'races', kind: 'group', originalName: 'Races', groupId: null,
          overrides: { [race]: { isDefault: { value: true, blueprint: false } } },
        },
        { id: `l-abilities-${race}`, originalId: 'abilities', kind: 'group', originalName: 'Racial Abilities', groupId: null },
      ];
      const persona = (id: string, race: string): Entity => ({ ...resident, id, name: id, persona: true, traitLinks: links(race) });
      const albus = (race: string) => persona('albus', race);
      const sylvie = (race: string) => persona('sylvie', race);
      const linked = (entities: Entity[], over: Partial<RuleWorld> = {}) =>
        gates(blueprinted, { traitGroups, entities: [resident, ...entities], ...over });

      it('passes a default one owner keeps, though another owner turns it off under its own race', () => {
        expect(only(linked([albus('human'), sylvie('elf')]), rule)).toEqual([]);
      });

      it('flags a default no owner keeps, and names what it requires', () => {
        const found = only(linked([albus('human'), sylvie('human')]), rule);
        expect(ids(found)).toEqual([['keen']]);
        expect(found[0].message).toBe('“KEEN” is a default but starts unselected, because no starting default or persona choice meets “Elf is active”');
      });

      it('counts a default the Custom Persona entity keeps under None', () => {
        const newcomer: Entity = { ...resident, id: 'cp', name: 'Newcomer', customPersona: true, traitLinks: links('elf') };
        expect(only(linked([albus('human'), newcomer]), rule)).toEqual([]);
      });
    });
  });
});

describe('trait link rules', () => {
  const needs = (id: string): Requirement[] => [{ all: [{ kind: 'trait', id }] }];
  const link = (id: string, originalId: string, kind: TraitLink['kind'], extra: Partial<TraitLink> = {}): TraitLink =>
    ({ id, originalId, kind, originalName: originalId, groupId: null, ...extra });
  // Root: Faithful. Blueprints: Smite (requires Faithful), and Classes holding Paladin and Wizard.
  const faithful = trait({ id: 'faithful', name: 'Faithful' });
  const blueprinted = [
    trait({ id: 'smite', name: 'Smite', groupId: 'blueprints', requires: needs('faithful') }),
    trait({ id: 'paladin', name: 'Paladin', groupId: 'classes' }),
    trait({ id: 'wizard', name: 'Wizard', groupId: 'classes' }),
  ];
  const traitGroups = [
    { id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' as const },
    { id: 'classes', name: 'Classes', parentId: 'blueprints' },
  ];
  const albus = (over: Partial<Entity> = {}): Entity => ({ ...resident, id: 'albus', name: 'Albus', ...over });
  /** The Custom Persona entity: the player's own under None. */
  const newcomer = (over: Partial<Entity> = {}): Entity => ({ ...resident, id: 'cp', name: 'Newcomer', customPersona: true, ...over });
  const linked = (entities: Entity[], over: Partial<RuleWorld> = {}) =>
    base({ traits: [faithful, ...blueprinted], traitGroups, entities: [resident, ...entities], ...over });
  const opened = (found: ReturnType<typeof runRules>) => found.map((f) => f.items.map((i) => i.id));
  /** Faithful in Blueprints: an entity's item, which only its linker can hold, so Q10's global read can't open it. */
  const blueprintFaithful = { traits: [{ ...faithful, groupId: 'blueprints' }, ...blueprinted] };

  describe('never-unlockable per owner', () => {
    const rule = 'trait-requirement-never-unlockable';

    it('names the owner and the Condition it can never meet, and opens the link', () => {
      const found = only(linked([albus({ traitLinks: [link('l-smite', 'smite', 'trait')] })], blueprintFaithful), rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus” links “Smite” but can never meet “Albus has Faithful”, so it never unlocks']);
      expect(opened(found)).toEqual([['l-smite']]);
      expect(found[0].items[0].section).toBe('traits');
    });

    // Q10: a Condition naming a global item reads global scope from any trait.
    it('reads a root Condition from global scope, so an entity that lacks it is not stuck', () => {
      expect(only(linked([albus({ traitLinks: [link('l-smite', 'smite', 'trait')] })]), rule)).toEqual([]);
    });

    it('passes once the owner links what the trait requires', () => {
      const w = linked([albus({ traitLinks: [link('l-smite', 'smite', 'trait'), link('l-faithful', 'faithful', 'trait')] })]);
      expect(only(w, rule)).toEqual([]);
    });

    it('opens the link that brings a stuck trait inside a linked group', () => {
      const w = linked([albus({ traitLinks: [link('l-classes', 'classes', 'group')] })], {
        traits: [{ ...faithful, groupId: 'blueprints' }, ...blueprinted.map((t) => (t.id === 'paladin' ? { ...t, requires: needs('faithful') } : t))],
      });
      const found = only(w, rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus” links “Paladin” but can never meet “Albus has Faithful”, so it never unlocks']);
      expect(opened(found)).toEqual([['l-classes']]);
    });

    it('leaves an owned trait behind a deleted target to the unresolved rule', () => {
      const vow = trait({ id: 'vow', name: 'Vow', requires: [{ all: [{ kind: 'trait', id: 'gone', name: 'Tamed' }] }] });
      const found = runRules(linked([albus({ traits: [vow] })])).filter((f) => f.section === 'traits');
      expect(found.map((f) => [f.ruleId, f.message])).toEqual([['trait-requirement-unresolved', '“Vow” requires “Albus has Tamed”, which this world no longer has']]);
      expect(opened(found)).toEqual([['vow']]);
    });

    it('names an owned trait with its own Requirement', () => {
      const vow = trait({ id: 'vow', name: 'Vow', requires: needs('faithful') });
      const found = only(linked([albus({ traits: [vow] })], blueprintFaithful), rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus” has “Vow” but can never meet “Albus has Faithful”, so it never unlocks']);
      expect(opened(found)).toEqual([['vow']]);
    });

    // Q6: a Persona's traits stay its own, so the root never meets its Blueprints Condition.
    it('checks a Persona as if picked, and the root never meets its Blueprints Condition', () => {
      const smite = { traitLinks: [link('l-smite', 'smite', 'trait')] };
      expect(opened(only(linked([albus({ ...smite, persona: true })], blueprintFaithful), rule))).toEqual([['l-smite']]);
      expect(only(linked([albus({ ...smite, persona: true, traitLinks: [...smite.traitLinks, link('l-faithful', 'faithful', 'trait')] })], blueprintFaithful), rule)).toEqual([]);
    });

    it('checks a persona-only entity, which is only present when picked', () => {
      const smite = trait({ id: 'smite', name: 'Smite', groupId: 'blueprints', requires: needs('oath') });
      const w = linked([albus({ persona: true, personaOnly: true, traitLinks: [link('l-smite', 'smite', 'trait')] })], {
        traits: [faithful, smite, trait({ id: 'oath', name: 'Oath', groupId: 'blueprints' })],
      });
      const found = only(w, rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus” links “Smite” but can never meet “Albus has Oath”, so it never unlocks']);
      expect(opened(found)).toEqual([['l-smite']]);
    });

    it('reads a root Condition on the Custom Persona entity from global scope (Q10)', () => {
      expect(only(linked([newcomer({ traitLinks: [link('cp-smite', 'smite', 'trait')] })]), rule)).toEqual([]);
    });

    it('names the Custom Persona entity once the root no longer offers what its link requires', () => {
      // Faithful moves into Blueprints, so the root no longer offers it.
      const cp = newcomer({ traitLinks: [link('cp-smite', 'smite', 'trait')] });
      const found = only(linked([cp], { traits: [{ ...faithful, groupId: 'blueprints' }, ...blueprinted] }), rule);
      expect(found.map((f) => f.message)).toEqual(['“Newcomer” links “Smite” but can never meet “Newcomer has Faithful”, so it never unlocks']);
      expect(opened(found)).toEqual([['cp-smite']]);
    });

    it('names each owner when a set spans two', () => {
      const oath = trait({ id: 'oath', name: 'Oath', requires: [{ all: [{ kind: 'trait', id: 'smite', owner: { kind: 'entity', id: 'albus' } }] }] });
      const found = only(linked([albus({ traitLinks: [link('l-smite', 'smite', 'trait')] }), albus({ id: 'bree', name: 'Bree', traits: [oath] })], {
        traits: [faithful, ...blueprinted.map((t) => (t.id === 'smite' ? { ...t, requires: [{ all: [{ kind: 'trait' as const, id: 'oath', owner: { kind: 'entity' as const, id: 'bree' } }] }] } : t))],
      }), rule);
      expect(found.map((f) => f.message)).toEqual(['“Smite” on “Albus” and “Oath” on “Bree” can never unlock, because no pick or persona meets their requirements']);
      expect(opened(found)).toEqual([['l-smite', 'oath']]);
      // Two entities that share a name are still two owners.
      const twin = only(linked([albus({ traitLinks: [link('l-smite', 'smite', 'trait')] }), albus({ id: 'bree', traits: [oath] })], {
        traits: [faithful, ...blueprinted.map((t) => (t.id === 'smite' ? { ...t, requires: [{ all: [{ kind: 'trait' as const, id: 'oath', owner: { kind: 'entity' as const, id: 'bree' } }] }] } : t))],
      }), rule);
      expect(twin.map((f) => f.message)).toEqual(['“Smite” on “Albus” and “Oath” on “Albus” can never unlock, because no pick or persona meets their requirements']);
    });
  });

  describe('Requirements and Not per owner', () => {
    const notTrait = (id: string): Condition => ({ kind: 'trait', id, not: true });
    /** A link to Smite that overrides its Requirements. */
    const smiteRequirements = (value: Requirement[], extra: Partial<TraitLink> = {}) =>
      link('l-smite', 'smite', 'trait', { overrides: { smite: { requires: { value, blueprint: needs('faithful') } } }, ...extra });
    const run = (ruleId: string, entity: Entity, over: Partial<RuleWorld> = {}) => only(linked([entity], over), ruleId);

    it('flags a loop through a Not that a linked trait closes, and opens the link', () => {
      const oath = trait({ id: 'oath', name: 'Oath', requires: needs('smite') });
      const found = run('trait-requirement-unstable', albus({ traits: [oath], traitLinks: [smiteRequirements([{ all: [notTrait('oath')] }])] }));
      expect(found.map((f) => f.message)).toEqual(['“Oath” on “Albus” and “Smite” on “Albus” can never settle, because their requirements loop through a Not']);
      expect(opened(found)).toEqual([['oath', 'l-smite']]);
      // The original's own Requirements hold no loop, so the world raises nothing.
      expect(only(linked([]), 'trait-requirement-unstable')).toEqual([]);
    });

    it('flags a dead Requirement a link override holds, and opens the link', () => {
      const found = run('trait-requirement-row-never-holds', albus({ traitLinks: [smiteRequirements([{ all: [{ kind: 'trait', id: 'faithful' }, notTrait('faithful')] }])] }));
      expect(found.map((f) => f.message)).toEqual(['“Albus” links “Smite” with a requirement that can never be met: “Faithful is active and Faithful is not active”']);
      expect(opened(found)).toEqual([['l-smite']]);
    });

    it('reports a dead Requirement of the original once, not again on each link', () => {
      const dead = [{ all: [{ kind: 'trait' as const, id: 'faithful' }, notTrait('faithful')] }];
      const w = linked([albus({ traitLinks: [link('l-smite', 'smite', 'trait')] })], {
        traits: [faithful, ...blueprinted.map((t) => (t.id === 'smite' ? { ...t, requires: dead } : t))],
      });
      expect(opened(only(w, 'trait-requirement-row-never-holds'))).toEqual([['smite']]);
    });

    it('reports a dead Condition a link override adds on the link, naming the owner', () => {
      const tamed = { kind: 'trait' as const, id: 'gone', name: 'Tamed' };
      const found = runRules(linked([albus({ traitLinks: [smiteRequirements([{ all: [tamed] }])] })])).filter((f) => f.section === 'traits');
      expect(found.map((f) => [f.ruleId, f.message])).toEqual([['trait-requirement-unresolved', '“Smite” on “Albus” requires “Albus has Tamed”, which this world no longer has']]);
      expect(opened(found)).toEqual([['l-smite']]);
    });

    it('reports a dead Condition of the original once, on the original', () => {
      const tamed = { kind: 'trait' as const, id: 'gone', name: 'Tamed' };
      const w = linked([albus({ traitLinks: [link('l-smite', 'smite', 'trait')] }), albus({ id: 'bree', name: 'Bree', traitLinks: [link('b-smite', 'smite', 'trait')] })], {
        traits: [faithful, ...blueprinted.map((t) => (t.id === 'smite' ? { ...t, requires: [{ all: [{ kind: 'trait' as const, id: 'faithful' }, tamed] }] } : t))],
      });
      const found = runRules(w).filter((f) => f.section === 'traits');
      expect(found.map((f) => [f.ruleId, f.message])).toEqual([
        ['trait-requirement-unresolved', '“Smite” requires “Tamed is active”, which this world no longer has, so “Faithful is active and Tamed is active” never holds'],
      ]);
      expect(opened(found)).toEqual([['smite']]);
    });

    it('reports a dead Condition or Requirement an override copies from its original once, on the original', () => {
      const tamed = { kind: 'trait' as const, id: 'gone', name: 'Tamed' };
      const requirements = [{ all: [tamed] }, { all: [{ kind: 'trait' as const, id: 'faithful' }, notTrait('faithful')] }];
      const w = linked([albus({ traitLinks: [smiteRequirements([...requirements, { all: [{ kind: 'trait', id: 'paladin' }] }])] })], {
        traits: [faithful, ...blueprinted.map((t) => (t.id === 'smite' ? { ...t, requires: requirements } : t))],
      });
      const found = runRules(w).filter((f) => f.section === 'traits');
      expect(found.map((f) => [f.ruleId, f.items.map((i) => i.id)])).toEqual([
        ['trait-requirement-unresolved', ['smite']],
        // The alternative the override adds: Albus holds no Paladin.
        ['trait-requirement-unresolved', ['l-smite']],
        ['trait-requirement-row-never-holds', ['smite']],
      ]);
    });

    it('flags a Requirement an unchanged link brings that only its owner’s tree closes', () => {
      // Albus places Paladin in his own Order group, so "Paladin and not any Order" can't hold on him.
      const smite = blueprinted.map((t) => (t.id === 'smite'
        ? { ...t, requires: [{ all: [{ kind: 'trait' as const, id: 'paladin' }, { kind: 'group' as const, id: 'order', not: true as const }] }] } : t));
      const w = linked([albus({
        traitGroups: [{ id: 'order', name: 'Order', parentId: null }],
        traitLinks: [link('l-paladin', 'paladin', 'trait', { groupId: 'order' }), link('l-smite', 'smite', 'trait')],
      })], { traits: [faithful, ...smite] });
      const found = only(w, 'trait-requirement-row-never-holds');
      expect(found.map((f) => f.message)).toEqual(['“Albus” links “Smite” with a requirement that can never be met: “Albus has Paladin and Albus has no trait in Order”']);
      expect(opened(found)).toEqual([['l-smite']]);
    });

    it('reads a link override’s Requirements when its owner can never meet them', () => {
      const found = run('trait-requirement-never-unlockable', albus({
        traitLinks: [smiteRequirements([{ all: [{ kind: 'trait', id: 'faithful' }, { kind: 'trait', id: 'wizard' }] }, { all: [{ kind: 'trait', id: 'paladin' }] }])],
      }));
      expect(found.map((f) => f.message)).toEqual(['“Albus” links “Smite” but can never meet “Faithful is active” and “Albus has Wizard”, or “Albus has Paladin”, so it never unlocks']);
      expect(opened(found)).toEqual([['l-smite']]);
    });

    it('counts a link override’s Not as holding on its owner (Q15)', () => {
      expect(run('trait-requirement-never-unlockable', albus({ traitLinks: [smiteRequirements([{ all: [notTrait('faithful')] }])] }))).toEqual([]);
    });

    it('flags a linked default that an earlier linked default excludes on its owner (Q16)', () => {
      const isDefault = { isDefault: { value: true, blueprint: false } };
      const smite = blueprinted.map((t) => (t.id === 'smite' ? { ...t, requires: [{ all: [notTrait('faithful')] }] } : t));
      const w = linked([albus({
        traitLinks: [
          link('l-faithful', 'faithful', 'trait', { order: 0, overrides: { faithful: isDefault } }),
          link('l-smite', 'smite', 'trait', { order: 1, overrides: { smite: isDefault } }),
        ],
      })], { traits: [faithful, ...smite] });
      const found = only(w, 'trait-default-gated');
      expect(found.map((f) => f.message)).toEqual(['“Smite” is a default but starts unselected, because no starting default or persona choice meets “Faithful is not active”']);
    });

    describe('default-gated reads the link’s Requirements', () => {
      const rule = 'trait-default-gated';
      const wizard: Requirement[] = [{ all: [{ kind: 'trait', id: 'wizard' }] }];
      // Faithful and Smite are defaults; Wizard is not.
      const defaults = (smiteRequires: Requirement[]) => [
        { ...faithful, isDefault: true },
        ...blueprinted.map((t) => (t.id === 'smite' ? { ...t, isDefault: true, requires: smiteRequires } : t)),
      ];
      const owning = (id: string, name: string, smite: TraitLink) =>
        albus({ id, name, traitLinks: [link(`${id}-faithful`, 'faithful', 'trait'), link(`${id}-wizard`, 'wizard', 'trait'), smite] });
      const overrideTo = (id: string, value: Requirement[]) =>
        link(id, 'smite', 'trait', { overrides: { smite: { requires: { value, blueprint: needs('faithful') } } } });

      it('quotes the link’s Requirements, names the entity and opens the link when the override can’t be met', () => {
        const w = linked([owning('albus', 'Albus', overrideTo('l-smite', wizard))], { traits: defaults(needs('faithful')) });
        const found = only(w, rule);
        expect(found.map((f) => f.message)).toEqual(['“Smite” on “Albus” is a default but starts unselected, because no starting default or persona choice meets “Albus has Wizard”']);
        expect(opened(found)).toEqual([['l-smite']]);
      });

      it('reads the original’s Requirements and opens the original for a link with no override', () => {
        const w = linked([owning('albus', 'Albus', link('l-smite', 'smite', 'trait'))], { traits: defaults(wizard) });
        const found = only(w, rule);
        expect(found.map((f) => f.message)).toEqual(['“Smite” is a default but starts unselected, because no starting default or persona choice meets “Wizard is active”']);
        expect(opened(found)).toEqual([['smite']]);
      });

      it('leaves a link override its owner can never meet to the never-unlockable rule', () => {
        const oath = [{ all: [{ kind: 'trait' as const, id: 'oath' }] }];
        const w = linked([owning('albus', 'Albus', overrideTo('l-smite', oath))], {
          traits: [...defaults(needs('faithful')), trait({ id: 'oath', name: 'Oath', groupId: 'blueprints' })],
        });
        expect(only(w, rule)).toEqual([]);
        expect(only(w, 'trait-requirement-never-unlockable').map((f) => f.message)).toEqual(['“Albus” links “Smite” but can never meet “Albus has Oath”, so it never unlocks']);
      });

      it('leaves the original quiet when only an override owner keeps the default', () => {
        // The original needs Wizard, which no default meets; Albus's override needs Faithful, a default.
        const w = linked([owning('albus', 'Albus', overrideTo('l-smite', needs('faithful')))], { traits: defaults(wizard) });
        expect(only(w, rule)).toEqual([]);
      });

      it('names only the link when the original’s own Requirements keep the default', () => {
        const w = linked(
          [owning('albus', 'Albus', overrideTo('l-smite', wizard)), owning('bree', 'Bree', link('b-smite', 'smite', 'trait'))],
          { traits: defaults(needs('faithful')) },
        );
        const found = only(w, rule);
        expect(found.map((f) => f.message)).toEqual(['“Smite” on “Albus” is a default but starts unselected, because no starting default or persona choice meets “Albus has Wizard”']);
        expect(opened(found)).toEqual([['l-smite']]);
      });
    });
  });

  describe('pick counts per owner', () => {
    const classes = (over: Partial<TraitGroup>) => traitGroups.map((g) => (g.id === 'classes' ? { ...g, ...over } : g));
    const withClasses = (over: Partial<TraitGroup>, entities: Entity[], traits = [faithful, ...blueprinted]) =>
      linked(entities, { traitGroups: classes(over), traits });
    const owning = (id: string, name: string) => albus({ id, name, traitLinks: [link(`l-${id}`, 'classes', 'group')] });

    it('flags an unreachable minimum on each owner that links the group, and opens the link', () => {
      const w = withClasses({ minPicks: 3 }, [owning('albus', 'Albus'), owning('bree', 'Bree')]);
      const found = only(w, 'trait-group-min-unreachable');
      expect(found.map((f) => f.message)).toEqual([
        '“Classes” on “Albus” needs at least 3 picks but only 2 of its traits can ever unlock',
        '“Classes” on “Bree” needs at least 3 picks but only 2 of its traits can ever unlock',
      ]);
      expect(opened(found)).toEqual([['l-albus'], ['l-bree']]);
      expect(only(withClasses({ minPicks: 2 }, [owning('albus', 'Albus')]), 'trait-group-min-unreachable')).toEqual([]);
    });

    it('checks the defaults of a linked group on the owner that holds it', () => {
      const defaulted = [faithful, ...blueprinted.map((t) => (t.id === 'paladin' ? { ...t, isDefault: true } : t))];
      const w = withClasses({ minPicks: 1 }, [owning('albus', 'Albus'), albus({ id: 'bree', name: 'Bree' })], defaulted);
      // Both owners' entities hold the same default, so the group is met wherever it is linked.
      expect(only(w, 'trait-group-defaults-below-min')).toEqual([]);
      const short = only(withClasses({ minPicks: 1 }, [owning('albus', 'Albus')]), 'trait-group-defaults-below-min');
      expect(short.map((f) => f.message)).toEqual([
        '“Classes” on “Albus” needs at least 1 pick but a new game starts with 0, so the defaults don’t meet the minimum',
      ]);
      expect(opened(short)).toEqual([['l-albus']]);
    });

    it('flags Automatic traits past the max on each owner that links the group, and opens the link', () => {
      const fixed = [faithful, ...blueprinted.map((t) => (t.groupId === 'classes' ? { ...t, mode: 'alwaysOn' as const } : t))];
      const found = only(withClasses({ maxPicks: 1 }, [owning('albus', 'Albus')], fixed), 'trait-group-always-on-over-max');
      expect(found.map((f) => f.message)).toEqual([
        '“Classes” on “Albus” allows at most 1 pick but Paladin and Wizard are Automatic and can be active together',
      ]);
      expect(found[0].severity).toBe('warning');
      expect(opened(found)).toEqual([['l-albus', 'l-albus', 'l-albus']]);
      expect(only(withClasses({ maxPicks: 2 }, [owning('albus', 'Albus')], fixed), 'trait-group-always-on-over-max')).toEqual([]);
    });

    it('checks a minimum above the maximum and defaults over the maximum on the linked group', () => {
      const defaulted = [faithful, ...blueprinted.map((t) => (t.groupId === 'classes' ? { ...t, isDefault: true } : t))];
      const w = withClasses({ minPicks: 2, maxPicks: 1 }, [owning('albus', 'Albus')], defaulted);
      expect(only(w, 'trait-group-min-above-max').map((f) => f.message))
        .toEqual(['“Classes” on “Albus” needs at least 2 picks but allows at most 1']);
      const over = only(w, 'trait-group-defaults-over-max');
      expect(over.map((f) => f.message)).toEqual([
        '“Classes” on “Albus” allows one active trait but marks Paladin and Wizard as defaults, so only one can apply',
      ]);
      expect(opened(over)).toEqual([['l-albus', 'l-albus', 'l-albus']]);
    });

    it('reports a short minimum only when every persona choice falls short', () => {
      // Playing Ash drops the trait that names Ash, so the group is short then and met under None.
      const ash = albus({ id: 'ash', name: 'Ash', persona: true, traits: [trait({ id: 'paladin-own', name: 'Oathbound' })] });
      const w = linked([ash], {
        traitGroups: [{ id: 'g', name: 'Vows', parentId: null, minPicks: 2 }],
        traits: [
          trait({ id: 'v1', name: 'Vow 1', groupId: 'g' }),
          trait({ id: 'v2', name: 'Vow 2', groupId: 'g', requires: [{ all: [{ kind: 'trait', id: 'paladin-own', owner: { kind: 'entity', id: 'ash' } }] }] }),
        ],
      });
      expect(only(w, 'trait-group-min-unreachable')).toEqual([]);
    });

    it('names an entity-owned group with its owner', () => {
      const own = albus({
        traitGroups: [{ id: 'oaths', name: 'Oaths', parentId: null, minPicks: 2 }],
        traits: [trait({ id: 'o1', name: 'Oath 1', groupId: 'oaths', isDefault: true })],
      });
      const found = only(linked([own]), 'trait-group-min-unreachable');
      expect(found.map((f) => f.message)).toEqual(['“Oaths” on “Albus” needs at least 2 picks but only 1 of its traits can ever unlock']);
      expect(opened(found)).toEqual([['oaths']]);
    });
  });

  describe('redundant links', () => {
    const rule = 'trait-link-redundant';

    it('reports a link whose original another link’s group already brings, whatever the order', () => {
      for (const order of [[0, 1], [1, 0]]) {
        const w = linked([albus({ traitLinks: [
          link('l-classes', 'classes', 'group', { order: order[0] }), link('l-paladin', 'paladin', 'trait', { order: order[1] }),
        ] })]);
        const found = only(w, rule);
        expect(found.map((f) => f.message)).toEqual(['“Albus” links “Paladin”, which its link to “Classes” already brings']);
        expect(opened(found)).toEqual([['l-paladin']]);
        expect(found[0].severity).toBe('warning');
      }
    });

    it('reports the later of two links to the same original in tree order, which the resolver skips', () => {
      const found = only(linked([albus({ traitLinks: [link('l-1', 'smite', 'trait', { order: 1 }), link('l-2', 'smite', 'trait', { order: 0 })] })]), rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus” links “Smite” twice']);
      expect(opened(found)).toEqual([['l-1']]);
    });

    it('leaves a link to a missing original alone', () => {
      expect(only(linked([albus({ traitLinks: [link('l-1', 'gone', 'trait'), link('l-2', 'gone', 'trait')] })]), rule)).toEqual([]);
    });
  });

});

describe('blueprint and copy rules', () => {
  const tabard = phValueId('a tabard');
  const placeholderGroups = [{ id: 'bp', name: 'Blueprints', parentId: null, order: 0, system: 'blueprints' as const }];
  const traitGroups = [{ id: 'tbp', name: 'Blueprints', parentId: null, system: 'blueprints' as const }];
  const garb: Placeholder = { id: 'garb', name: 'Class Garb', values: phValues(['a tabard', 'blue robes']), groupId: 'bp' };
  // Trim's value reaches Class Garb, so an owner of Trim needs a copy of both.
  const trim: Placeholder = { id: 'trim', name: 'Trim', values: [{ id: 'v-trim', text: 'hem of {{ph:garb:world:pl2}}' }], groupId: 'bp' };
  const tabardPin: PlaceholderPin = { placeholderId: 'garb', value: 'a tabard', valueId: tabard };
  // Paladin and Tailor place what they use, so the unused rules stay quiet.
  const paladin = trait({ id: 'paladin', name: 'Paladin', groupId: 'tbp', aiDescription: 'Wears {{ph:garb:world:pl1}}.', placeholderPins: [tabardPin] });
  const tailor = trait({ id: 'tailor', name: 'Tailor', groupId: 'tbp', aiDescription: 'Sews a {{ph:trim:world:pl3}}.' });
  const linkTo = (original: Trait): TraitLink =>
    ({ id: `l-${original.id}`, originalId: original.id, kind: 'trait', originalName: original.name, groupId: null });
  const copyOf = (blueprintId: string, extra: Partial<Placeholder> = {}): Placeholder =>
    ({ id: `c-${blueprintId}`, name: blueprintId, values: [], blueprintId, ...extra });
  const removesTabard = { valueOverrides: { [tabard]: { removed: true as const } } };
  const rewordsTabard = { valueOverrides: { [tabard]: { text: { value: 'a gilded tabard', blueprint: 'a tabard' } } } };
  const albus = (over: Partial<Entity> = {}): Entity =>
    ({ ...resident, id: 'albus', name: 'Albus', traitLinks: [linkTo(paladin)], placeholders: [copyOf('garb')], ...over });
  const blueprinted = (entities: Entity[], over: Partial<RuleWorld> = {}) => base({
    placeholders: [garb, trim], placeholderGroups, traits: [paladin, tailor], traitGroups, entities: [resident, ...entities], ...over,
  });
  const opened = (found: ReturnType<typeof runRules>) => found.map((f) => f.items.map((i) => [i.id, i.section]));
  /** The row the Placeholders tab selects for an item id. */
  const rowOf = (w: RuleWorld, id: string) => placeholderSelection(allPlaceholders(w), id)?.row.placeholder;

  it('raises nothing for an owner that holds the copy its link needs', () => {
    expect(runRules(blueprinted([albus()])).map((f) => f.ruleId)).toEqual([]);
  });

  describe('a pin naming a value the copy removed', () => {
    const rule = 'copy-pin-removed-value';

    it('warns when a linked trait’s blueprint pin names a value the owner’s copy removed, and opens the copy', () => {
      const w = blueprinted([albus({ placeholders: [copyOf('garb', removesTabard)] })]);
      const found = only(w, rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus.Class Garb” removes “a tabard”, the value “Trait: Paladin” pins, so the pin is ignored']);
      expect(found[0].severity).toBe('warning');
      expect(opened(found)).toEqual([[['c-garb', 'placeholders'], ['l-paladin', 'traits']]]);
      expect(rowOf(w, found[0].items[0].id)?.id).toBe('c-garb');
    });

    it('stays quiet when the copy rewords the pinned value or removes another one', () => {
      expect(only(blueprinted([albus({ placeholders: [copyOf('garb', rewordsTabard)] })]), rule)).toEqual([]);
      const removesRobes = { valueOverrides: { [phValueId('blue robes')]: { removed: true as const } } };
      expect(only(blueprinted([albus({ placeholders: [copyOf('garb', removesRobes)] })]), rule)).toEqual([]);
    });

    it('reads the root trait through each entity that can play it, and never through the cast', () => {
      const root = { ...paladin, groupId: null };
      const removed = copyOf('garb', removesTabard);
      const w = blueprinted([
        { ...resident, id: 'wanderer', name: 'Wanderer', persona: true, placeholders: [removed] },
        { ...resident, id: 'cp', name: 'Newcomer', customPersona: true, placeholders: [{ ...removed, id: 'c-cp' }] },
        { ...resident, id: 'cast', name: 'Hesk', placeholders: [{ ...removed, id: 'c-cast' }] },
      ], { traits: [root, tailor] });
      expect(opened(only(w, rule))).toEqual([
        [['c-garb', 'placeholders'], ['paladin', 'traits']],
        [['c-cp', 'placeholders'], ['paladin', 'traits']],
      ]);
    });

    it('warns for a pin aimed straight at the copy, and leaves it out of the unknown-value rule', () => {
      const own = trait({ id: 'own', name: 'Oath', placeholderPins: [{ placeholderId: 'c-garb', value: 'a tabard', valueId: tabard }] });
      const w = blueprinted([albus({ traitLinks: [], traits: [own], placeholders: [copyOf('garb', removesTabard)] })]);
      expect(opened(only(w, rule))).toEqual([[['c-garb', 'placeholders'], ['own', 'traits']]]);
      expect(only(w, 'placeholder-pin-unknown-value')).toEqual([]);
    });

    it('reads a pin at a copy through its blueprint, so a live blueprint value is no unknown value', () => {
      const own = trait({ id: 'own', name: 'Oath', placeholderPins: [{ placeholderId: 'c-garb', value: 'a tabard', valueId: tabard }] });
      const w = blueprinted([albus({ traitLinks: [], traits: [own] })]);
      expect(only(w, 'placeholder-pin-unknown-value')).toEqual([]);
      const gone = blueprinted([albus({ traitLinks: [], traits: [{ ...own, placeholderPins: [{ placeholderId: 'c-garb', value: 'a cape', valueId: 'v:cape' }] }] })]);
      const found = only(gone, 'placeholder-pin-unknown-value');
      expect(found.map((f) => f.message)).toEqual(['“Trait: Albus\'s Oath” pins “Albus.Class Garb” to a value it no longer has, so “a cape” applies as written']);
      expect(opened(found)).toEqual([[['own', 'traits'], ['c-garb', 'placeholders']]]);
    });

    it('warns once for each removed value one trait pins', () => {
      const removesBoth = { valueOverrides: { [tabard]: { removed: true as const }, [phValueId('blue robes')]: { removed: true as const } } };
      const both = { ...paladin, placeholderPins: [tabardPin, { placeholderId: 'garb', value: 'blue robes', valueId: phValueId('blue robes') }] };
      const found = only(blueprinted([albus({ placeholders: [copyOf('garb', removesBoth)] })], { traits: [both, tailor] }), rule);
      expect(found.map((f) => f.message)).toEqual([
        '“Albus.Class Garb” removes “a tabard”, the value “Trait: Paladin” pins, so the pin is ignored',
        '“Albus.Class Garb” removes “blue robes”, the value “Trait: Paladin” pins, so the pin is ignored',
      ]);
    });
  });

  describe('a blueprint chip or pin where it doesn’t belong', () => {
    const rule = 'blueprint-refused-field';
    const chip = 'with {{ph:garb:world:pl9}}';

    it('warns for a blueprint chip in an entity, a location, an owned trait and a world value, each opening its row', () => {
      const w = blueprinted([albus({
        aiDescription: `Walks ${chip}.`,
        traits: [trait({ id: 'own', name: 'Oath', playerDescription: chip })],
      })], {
        locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, playerDescription: chip }],
        placeholders: [garb, trim, { id: 'mood', name: 'Mood', values: [{ id: 'v-m', text: chip }] }],
      });
      const found = only(w, rule);
      expect(found.map((f) => f.message)).toEqual([
        '“Albus” holds a chip of the blueprint “Class Garb”, but only world traits, blueprint values and copy values take blueprint chips',
        '“Harbor Steps” holds a chip of the blueprint “Class Garb”, but only world traits, blueprint values and copy values take blueprint chips',
        '“Albus\'s Oath” holds a chip of the blueprint “Class Garb”, but only world traits, blueprint values and copy values take blueprint chips',
        '“Mood” holds a chip of the blueprint “Class Garb”, but only world traits, blueprint values and copy values take blueprint chips',
      ]);
      expect(found[0].severity).toBe('warning');
      expect(opened(found)).toEqual([
        [['albus', 'entities']], [['harbor', 'locations']], [['own', 'traits']], [['mood', undefined]],
      ]);
    });

    it('leaves a blueprint chip in a world trait, a blueprint value and a copy value, and a copy chip in its owner’s text', () => {
      const w = blueprinted([albus({
        aiDescription: 'Wears {{ph:c-garb:world:pl8}}.',
        traitLinks: [linkTo(paladin), linkTo(tailor)],
        placeholders: [copyOf('garb'), copyOf('trim', { values: [{ id: 'mine', text: chip }] })],
      })]);
      expect(only(w, rule)).toEqual([]);
    });

    it('warns for a blueprint pin on a location, a stat band, a world value or an owned trait, and not on a world trait, a link or a blueprint value', () => {
      const override = { paladin: { placeholderPins: { value: [tabardPin], blueprint: [] } } };
      const w = blueprinted([albus({
        traitLinks: [{ ...linkTo(paladin), overrides: override }],
        traits: [trait({ id: 'own', name: 'Oath', placeholderPins: [tabardPin] })],
      })], {
        locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, placeholderPins: [tabardPin] }],
        stats: [stat({ id: 's1', name: 'Hunger', descriptors: [{ id: 'd1', threshold: 20, description: 'Starving', placeholderPins: [tabardPin] }] })],
        placeholders: [
          garb, { ...trim, values: [{ ...trim.values[0], pins: [tabardPin] }] },
          { id: 'mood', name: 'Mood', values: [{ id: 'v-m', text: 'grim', pins: [tabardPin] }] },
        ],
      });
      const found = only(w, rule);
      const tail = 'pins the blueprint “Class Garb”, but only world traits, blueprint values and copy values pin blueprints';
      expect(found.map((f) => f.message)).toEqual([
        `“Hunger ≤ 20” ${tail}`, `“Location: Harbor Steps” ${tail}`, `“Trait: Albus's Oath” ${tail}`, `“Mood = grim” ${tail}`,
      ]);
      expect(opened(found)).toEqual([[['s1', 'stats']], [['harbor', 'locations']], [['own', 'traits']], [['mood', 'placeholders']]]);
    });
  });

  describe('an edited copy nothing uses', () => {
    const rule = 'copy-edited-unused';

    it('notes an edited copy with no trait or chip that uses it, and opens the copy', () => {
      const w = blueprinted([albus({ traitLinks: [], placeholders: [copyOf('garb', rewordsTabard)] })]);
      const found = only(w, rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus.Class Garb” is edited, but no trait or chip uses it']);
      expect(found[0].severity).toBe('info');
      expect(opened(found)).toEqual([[['c-garb', 'placeholders']]]);
      expect(rowOf(w, found[0].items[0].id)?.id).toBe('c-garb');
    });

    it('stays quiet while a trait or a chip in the owner’s text uses it, and for an untouched copy', () => {
      const edited = [copyOf('garb', rewordsTabard)];
      expect(only(blueprinted([albus({ placeholders: edited })]), rule)).toEqual([]);
      expect(only(blueprinted([albus({ traitLinks: [], placeholders: edited, aiDescription: 'In {{ph:c-garb:world:pl8}}.' })]), rule)).toEqual([]);
      expect(only(blueprinted([albus({ traitLinks: [] })]), rule)).toEqual([]);
    });
  });

  describe('an owner without a copy it needs', () => {
    const rule = 'copy-missing';

    it('warns for an owner whose linked trait pins a blueprint it holds no copy of, and opens the owner and the link', () => {
      const found = only(blueprinted([albus({ placeholders: [] })]), rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus” needs a copy of “Class Garb” for “Paladin” but has none, so it reads the blueprint']);
      expect(found[0].severity).toBe('warning');
      expect(opened(found)).toEqual([[['albus', 'entities'], ['l-paladin', 'traits']]]);
    });

    it('names the copy whose values reach a blueprint the owner lacks', () => {
      const found = only(blueprinted([albus({ traitLinks: [linkTo(tailor)], placeholders: [copyOf('trim')] })]), rule);
      expect(found.map((f) => f.message)).toEqual(['“Albus” needs a copy of “Class Garb” for “Albus.Trim” but has none, so it reads the blueprint']);
      expect(opened(found)).toEqual([[['albus', 'entities'], ['c-trim', 'placeholders']]]);
    });

    it('stays quiet once the reconcile has run', () => {
      const w = blueprinted([albus({ traitLinks: [linkTo(paladin), linkTo(tailor)], placeholders: [] })]);
      expect(only(w, rule)).toHaveLength(2);
      const entities = syncBlueprintCopies({ ...ownerWorldOf(w), placeholders: w.placeholders ?? [], placeholderGroups: w.placeholderGroups ?? [] });
      expect(only({ ...w, entities }, rule)).toEqual([]);
    });
  });
});

describe('placeholder pin rules', () => {
  const hue: Placeholder = { id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) };
  // Hue is placed, so the unplaced rules stay quiet and the pin rules are the only ones speaking about it.
  const placed = world([{ id: 'e1', name: 'Maren', aiDescription: 'Fond of {{ph:p1:world:pl1}}.' }]);
  /** The same pin on all four sources. */
  const everywhere = (pin: PlaceholderPin): RuleWorld => ({
    ...placed,
    placeholders: [hue, { id: 'p2', name: 'Region', values: [{ id: 'v-n', text: 'Northern', pins: [pin] }] }],
    traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [pin] })],
    locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, placeholderPins: [pin] }],
    stats: [stat({ id: 's1', name: 'Hunger', descriptors: [{ id: 'd1', threshold: 20, description: 'Starving', placeholderPins: [pin] }] })],
  });

  it('flags a pin whose value id names a value the placeholder no longer has, from any source', () => {
    const found = only(everywhere({ placeholderId: 'p1', value: 'crimson', valueId: 'v:crimson' }), 'placeholder-pin-unknown-value');
    expect(found.map((f) => f.message)).toEqual([
      '“Hunger ≤ 20” pins “Hue” to a value it no longer has, so “crimson” applies as written',
      '“Location: Harbor Steps” pins “Hue” to a value it no longer has, so “crimson” applies as written',
      '“Trait: Dyed” pins “Hue” to a value it no longer has, so “crimson” applies as written',
      '“Region = Northern” pins “Hue” to a value it no longer has, so “crimson” applies as written',
    ]);
    expect(found[0].severity).toBe('warning');
    // The source first, so Open lands on the row to fix; the placeholder beside it, since the value went there.
    expect(found[0].items.map((i) => i.id)).toEqual(['s1', 'p1']);
  });

  it('says what a dead id with no text behind it does: nothing', () => {
    const [found] = only(everywhere({ placeholderId: 'p1', value: '', valueId: 'v:crimson' }), 'placeholder-pin-unknown-value');
    expect(found.message).toBe('“Hunger ≤ 20” pins “Hue” to a value it no longer has, so the pin is ignored');
  });

  it('quiets for a live value id whatever the stored text says, and for a plain off-list text', () => {
    // A live id is what the pin follows; its text is a stale spelling play never reads.
    expect(only(everywhere({ placeholderId: 'p1', value: 'red', valueId: 'v:blue' }), 'placeholder-pin-unknown-value')).toEqual([]);
    expect(only(everywhere({ placeholderId: 'p1', value: 'crimson' }), 'placeholder-pin-unknown-value')).toEqual([]);
  });

  it('leaves a pin to a deleted placeholder to the broken-pin rule', () => {
    const w = everywhere({ placeholderId: 'gone', value: 'red', valueId: 'v:red' });
    expect(only(w, 'placeholder-pin-unknown-value')).toEqual([]);
    expect(only(w, 'placeholder-pin-broken')).toHaveLength(4);
  });

  describe('conflicts across sources', () => {
    const pinTo = (value: string): PlaceholderPin => ({ placeholderId: 'p1', value });
    const origin = { id: 'g1', name: 'Origin', parentId: null, maxPicks: 1 };
    const contest = (over: Partial<RuleWorld>): RuleWorld => ({ ...placed, placeholders: [hue], ...over });

    it('names every source that can pin the placeholder at once, and the one precedence picks', () => {
      const found = only(contest({
        traits: [trait({ id: 't1', name: 'Sworn', placeholderPins: [pinTo('red')] })],
        locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, placeholderPins: [pinTo('blue')] }],
      }), 'placeholder-pin-conflict');
      expect(found).toHaveLength(1);
      expect(found[0].severity).toBe('info');
      expect(found[0].message).toBe(
        '“Hue” is pinned by “Location: Harbor Steps” and “Trait: Sworn”, and “Location: Harbor Steps” wins whenever it applies',
      );
      expect(found[0].items).toEqual([
        { id: 'p1', name: 'Hue' },
        { id: 'harbor', name: 'Harbor Steps', section: 'locations' },
        { id: 't1', name: 'Sworn', section: 'traits' },
      ]);
    });

    it('picks the later trait among two that can both be on', () => {
      const [found] = only(contest({
        traits: [
          trait({ id: 't1', name: 'Sworn', placeholderPins: [pinTo('red')] }),
          trait({ id: 't2', name: 'Woven', placeholderPins: [pinTo('blue')] }),
        ],
      }), 'placeholder-pin-conflict');
      expect(found.message).toContain('“Trait: Woven” wins whenever it applies');
    });

    it('reads a cast entity’s owned trait as a rival that a global trait beats (Q18)', () => {
      const [found] = only(contest({
        traits: [trait({ id: 't1', name: 'Sworn', placeholderPins: [pinTo('red')] })],
        entities: [{ id: 'ash', name: 'Ash', traits: [trait({ id: 'o1', name: 'Tamed', placeholderPins: [pinTo('blue')] })] }],
      }), 'placeholder-pin-conflict');
      expect(found.message).toBe('“Hue” is pinned by “Trait: Ash\'s Tamed” and “Trait: Sworn”, and “Trait: Sworn” wins whenever it applies');
      expect(found.items).toContainEqual({ id: 'o1', name: 'Tamed', section: 'traits' });
    });

    it('stays quiet for two persona-only Personas, which never share a playthrough, and pits a Persona against the cast', () => {
      // A persona-only Persona is in play only while played. A cast entity's link rivals a Persona's (Q17).
      const paladin = trait({ id: 'paladin', name: 'Paladin', groupId: 'blueprints' });
      const link = (id: string, value: string): TraitLink => ({
        id, originalId: 'paladin', kind: 'trait', originalName: 'Paladin', groupId: null,
        overrides: { paladin: { placeholderPins: { value: [pinTo(value)], blueprint: [] } } },
      });
      const persona = (id: string, value: string, over: Partial<Entity> = {}): Entity =>
        ({ id, name: id, persona: true, traitLinks: [link(`l-${id}`, value)], ...over });
      const two = contest({
        traitGroups: [{ id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' }],
        traits: [paladin],
        entities: [persona('Albus', 'red', { personaOnly: true }), persona('Sylvie', 'blue', { personaOnly: true })],
      });
      expect(only(two, 'placeholder-pin-conflict')).toEqual([]);
      const [found] = only({ ...two, entities: [persona('Albus', 'red'), persona('Ash', 'blue', { persona: false })] }, 'placeholder-pin-conflict');
      expect(found.message).toBe('“Hue” is pinned by “Trait: Albus\'s Paladin” and “Trait: Ash\'s Paladin”, and “Trait: Ash\'s Paladin” wins whenever it applies');
    });

    it('warns when two characters can pin one placeholder to different values, and names the winner (Q21)', () => {
      const trust = (id: string, value: string) => stat({ id, name: 'Trust', descriptors: [
        { id: `${id}-low`, threshold: 50, description: 'Wary', placeholderPins: [pinTo(value)] },
      ] });
      const two = contest({
        entities: [{ id: 'ash', name: 'Ash', stats: [trust('s-trust', 'red')] }, { id: 'bo', name: 'Bo', stats: [trust('s-trust', 'blue')] }],
      });
      const found = only(two, 'placeholder-pin-entity-tie');
      expect(found).toHaveLength(1);
      expect(found[0].severity).toBe('warning');
      expect(found[0].message).toBe(
        '“Hue” is pinned to different values by “Ash\'s Trust ≤ 50” and “Bo\'s Trust ≤ 50”. “Bo\'s Trust ≤ 50” wins when they apply at once',
      );
      expect(found[0].items).toEqual([
        { id: 'p1', name: 'Hue' },
        { id: 'ash', name: "Ash's Trust ≤ 50", section: 'entities' },
        { id: 'bo', name: "Bo's Trust ≤ 50", section: 'entities' },
      ]);
      // A Persona in the cast wins only while played, which the warning says.
      const [asPersona] = only(contest({
        entities: [{ id: 'ash', name: 'Ash', persona: true, stats: [trust('s-trust', 'red')] }, { id: 'bo', name: 'Bo', stats: [trust('s-trust', 'blue')] }],
      }), 'placeholder-pin-entity-tie');
      expect(asPersona.message).toMatch(/“Bo's Trust ≤ 50” wins when they apply at once, unless the player plays “Ash”$/);
      // A global band against one entity is precedence, not a tie between entities.
      expect(only(contest({
        stats: [trust('s-hunger', 'red')], entities: [{ id: 'bo', name: 'Bo', stats: [trust('s-trust', 'blue')] }],
      }), 'placeholder-pin-entity-tie')).toEqual([]);
    });

    it('stays quiet for pins that can never be in force together: exclusive siblings, bands of one stat', () => {
      const siblings = contest({
        traitGroups: [origin],
        traits: [
          trait({ id: 't1', name: 'Sworn', groupId: 'g1', placeholderPins: [pinTo('red')] }),
          trait({ id: 't2', name: 'Woven', groupId: 'g1', placeholderPins: [pinTo('blue')] }),
        ],
      });
      expect(only(siblings, 'placeholder-pin-conflict')).toEqual([]);
      const bands = contest({
        stats: [stat({ id: 's1', name: 'Hunger', descriptors: [
          { id: 'd1', threshold: 20, description: 'Starving', placeholderPins: [pinTo('red')] },
          { id: 'd2', threshold: 60, description: 'Peckish', placeholderPins: [pinTo('blue')] },
        ] })],
      });
      expect(only(bands, 'placeholder-pin-conflict')).toEqual([]);
    });

    it('stays quiet when every competing pin forces the same value', () => {
      expect(only(contest({
        traits: [trait({ id: 't1', name: 'Sworn', placeholderPins: [pinTo('red')] })],
        locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, placeholderPins: [pinTo('red')] }],
      }), 'placeholder-pin-conflict')).toEqual([]);
    });

    it('names both siblings as winners when either would beat the only rival', () => {
      const [found] = only(contest({
        traitGroups: [origin],
        traits: [
          trait({ id: 't1', name: 'Sworn', groupId: 'g1', placeholderPins: [pinTo('red')] }),
          trait({ id: 't2', name: 'Woven', groupId: 'g1', placeholderPins: [pinTo('blue')] }),
        ],
        placeholders: [hue, { id: 'p2', name: 'Region', values: [{ id: 'v-n', text: 'Northern', pins: [pinTo('blue')] }] }],
      }), 'placeholder-pin-conflict');
      expect(found.message).toBe(
        '“Hue” is pinned by “Trait: Sworn”, “Trait: Woven”, and “Region = Northern”, and “Trait: Sworn” or “Trait: Woven” wins, whichever applies',
      );
    });
  });

  describe('value pins that never settle', () => {
    /** A placeholder whose values each pin something: `[text, pins]` per value. */
    const pinner = (id: string, name: string, values: Array<[string, PlaceholderPin[]]>): Placeholder => ({
      id, name, values: values.map(([text, pins]) => ({ id: `v:${text}`, text, ...(pins.length ? { pins } : {}) })),
    });
    const at = (placeholderId: string, value: string): PlaceholderPin => ({ placeholderId, value });
    const looping = (): RuleWorld => ({
      ...world([{ id: 'e1', name: 'Maren', aiDescription: 'Of {{ph:a:world:pl1}} and {{ph:b:world:pl2}}.' }]),
      placeholders: [
        // a1 → b2 → a2 → b1 → a1: every step flips the other, so no state holds.
        pinner('a', 'Alpha', [['a1', [at('b', 'b2')]], ['a2', [at('b', 'b1')]]]),
        pinner('b', 'Beta', [['b1', [at('a', 'a1')]], ['b2', [at('a', 'a2')]]]),
      ],
    });

    it('reports the loop once, with the rolls that start it and the states it flips between', () => {
      const found = only(looping(), 'placeholder-pin-cycle');
      expect(found).toHaveLength(1);
      expect(found[0].severity).toBe('error');
      expect(found[0].message).toBe(
        '“Alpha” and “Beta” pin each other in a loop: rolled Alpha = a1, Beta = b1, they resolve to Alpha = a2, Beta = b2, then Alpha = a1, Beta = b1, and repeat',
      );
      expect(found[0].items.map((i) => i.id)).toEqual(['a', 'b']);
    });

    it('stays quiet for a chain that settles and for two values that merely exclude each other', () => {
      const settles = { ...looping(), placeholders: [
        pinner('a', 'Alpha', [['a1', [at('b', 'b2')]], ['a2', []]]),
        pinner('b', 'Beta', [['b1', []], ['b2', [at('a', 'a1')]]]),
      ] };
      expect(only(settles, 'placeholder-pin-cycle')).toEqual([]);
      const excludes = { ...looping(), placeholders: [
        pinner('a', 'Alpha', [['a1', [at('b', 'b2')]], ['a2', []]]),
        pinner('b', 'Beta', [['b1', [at('a', 'a2')]], ['b2', []]]),
      ] };
      expect(only(excludes, 'placeholder-pin-cycle')).toEqual([]);
    });

    it('finds a loop that only some rolls start', () => {
      // a0 with b0 pins nothing and settles at once; a0 with b1 is pulled into the a1 ↔ b2, a2 ↔ b1 loop.
      const partial = { ...looping(), placeholders: [
        pinner('a', 'Alpha', [['a0', []], ['a1', [at('b', 'b2')]], ['a2', [at('b', 'b1')]]]),
        pinner('b', 'Beta', [['b0', []], ['b1', [at('a', 'a1')]], ['b2', [at('a', 'a2')]]]),
      ] };
      const found = only(partial, 'placeholder-pin-cycle');
      expect(found).toHaveLength(1);
      expect(found[0].message).toContain('rolled Alpha = a0, Beta = b1');
    });
  });

  describe('a value pinning its own placeholder', () => {
    /** Region's `Northern` pins whatever `pins` says; Region is placed, so no unplaced rule speaks about it. */
    const region = (pins: PlaceholderPin[]): RuleWorld => ({
      ...world([{ id: 'e1', name: 'Maren', aiDescription: 'Of {{ph:p1:world:pl1}} and {{ph:p2:world:pl2}}.' }]),
      placeholders: [hue, { id: 'p2', name: 'Region', values: [{ id: 'v-n', text: 'Northern', pins }] }],
    });

    it('names the value and the placeholder it belongs to', () => {
      const found = only(region([{ placeholderId: 'p2', value: 'Northern' }]), 'placeholder-pin-self');
      expect(found).toHaveLength(1);
      expect(found[0].severity).toBe('error');
      expect(found[0].message).toBe(
        '“Region = Northern” pins “Region”, the placeholder that value belongs to. A value can’t pin its own placeholder, so the pin is ignored.',
      );
      expect(found[0].items.map((i) => i.id)).toEqual(['p2']);
    });

    it('stays quiet for a value pinning another placeholder, and for a two-step loop the cycle rule owns', () => {
      expect(only(region([{ placeholderId: 'p1', value: 'red' }]), 'placeholder-pin-self')).toEqual([]);
      const twoStep: RuleWorld = {
        ...region([{ placeholderId: 'p1', value: 'red' }]),
        placeholders: [
          { id: 'p1', name: 'Hue', values: [{ id: 'v-r', text: 'red', pins: [{ placeholderId: 'p2', value: 'Northern' }] }] },
          { id: 'p2', name: 'Region', values: [{ id: 'v-n', text: 'Northern', pins: [{ placeholderId: 'p1', value: 'red' }] }] },
        ],
      };
      expect(only(twoStep, 'placeholder-pin-self')).toEqual([]);
    });

    it('fixes by removing the self-pin and leaving every other pin on the value', () => {
      const w = region([{ placeholderId: 'p2', value: 'Northern' }, { placeholderId: 'p1', value: 'red' }]);
      const fixed = applyRuleFix(w, 'placeholder-pin-self');
      expect(fixed.placeholders?.[1].values[0].pins).toEqual([{ placeholderId: 'p1', value: 'red' }]);
      expect(only(fixed, 'placeholder-pin-self')).toEqual([]);
      // A value left with no pin at all stores none.
      const bare = applyRuleFix(region([{ placeholderId: 'p2', value: 'Northern' }]), 'placeholder-pin-self');
      expect(bare.placeholders?.[1].values[0]).not.toHaveProperty('pins');
      // Hue carried no self-pin, so its record is the one the author wrote.
      expect(bare.placeholders?.[0]).toBe(w.placeholders?.[0]);
    });
  });

  it('re-links a dead id to the value spelled the same, else drops the id and keeps the text, on every source', () => {
    const relink = { placeholderId: 'p1', value: 'red', valueId: 'v:gone' };
    const orphan = { placeholderId: 'p1', value: 'crimson', valueId: 'v:gone-too' };
    const w: RuleWorld = {
      ...everywhere(relink),
      traits: [trait({ id: 't1', name: 'Dyed', placeholderPins: [relink, orphan] })],
    };
    const fixed = applyRuleFix(w, 'placeholder-pin-unknown-value');
    expect(fixed.traits[0].placeholderPins).toEqual([
      { placeholderId: 'p1', value: 'red', valueId: 'v:red' }, { placeholderId: 'p1', value: 'crimson' },
    ]);
    expect(fixed.locations[0].placeholderPins).toEqual([{ placeholderId: 'p1', value: 'red', valueId: 'v:red' }]);
    expect(fixed.stats[0].descriptors[0].placeholderPins).toEqual([{ placeholderId: 'p1', value: 'red', valueId: 'v:red' }]);
    expect(fixed.placeholders?.[1].values[0].pins).toEqual([{ placeholderId: 'p1', value: 'red', valueId: 'v:red' }]);
    // Hue itself carried no dead pin, so its record is the one the author wrote.
    expect(fixed.placeholders?.[0]).toBe(w.placeholders?.[0]);
    expect(only(fixed, 'placeholder-pin-unknown-value')).toEqual([]);
  });
});

describe('placeholder pool rules', () => {
  // No rule counts Unique chips against the pool size: Unique mode is independent rolls per placement,
  // not sampling without replacement, so repeats are normal at any chip count — never a defect.
  // Weights key by value id, so a fixture writes them against the ids `phValues` minted; a key naming no
  // value is what a deleted value leaves behind.
  const weighted = (weights: Record<string, number>) => ({
    ...world([{ id: 'e1', name: 'Maren', aiDescription: 'Fond of {{ph:p1:world:pl1}}.' }]),
    placeholders: [{
      id: 'p1',
      name: 'Vice',
      values: phValues(['ale', 'dice']),
      weights: Object.fromEntries(Object.entries(weights).map(([text, w]) => [phValueId(text), w])),
    }],
  });

  it('flags a weight left behind by a value the pool no longer has', () => {
    const found = only(weighted({ ale: 2, grog: 3 }), 'placeholder-weight-unknown-value');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    // A dead key is a value id, so the finding counts them rather than naming one.
    expect(found[0].message).toBe('“Vice” weights a value it doesn’t have, so that weight is ignored');
    expect(runRules(weighted({ ale: 2, dice: 1 }))).toEqual([]);
  });

  it('counts the dead weights when there is more than one', () => {
    const found = only(weighted({ grog: 3, mead: 1 }), 'placeholder-weight-unknown-value');
    expect(found[0].message).toBe('“Vice” weights 2 values it doesn’t have, so those weights are ignored');
  });

  it('drops only the dead weights as its fix, keeping the live ones', () => {
    const fixed = applyRuleFix(weighted({ ale: 2, grog: 3 }), 'placeholder-weight-unknown-value');
    expect(fixed.placeholders?.[0].weights).toEqual({ [phValueId('ale')]: 2 });
  });

  it('removes an emptied weight map entirely — absent already means a uniform draw', () => {
    const fixed = applyRuleFix(weighted({ grog: 3 }), 'placeholder-weight-unknown-value');
    expect(fixed.placeholders?.[0] && 'weights' in fixed.placeholders[0]).toBe(false);
  });

  it('flags a Wildcard whose weights bench every value but one, so it never varies', () => {
    const found = only(weighted({ dice: 0 }), 'wildcard-single-value');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].message).toContain('“ale”');
  });

  it('reads an all-benched pool as the uniform fallback it actually is, not as a single value', () => {
    // Zeroing everything still draws uniformly (weightedPick), so the Wildcard varies after all.
    expect(only(weighted({ ale: 0, dice: 0 }), 'wildcard-single-value')).toEqual([]);
    expect(runRules(weighted({ ale: 2, dice: 1 }))).toEqual([]);
  });
});

describe('structured placeholder rules', () => {
  const chip = (id: string, path?: string) => `{{ph:${id}:world:pl-${id}${path ? `:${path}` : ''}}}`;

  // The parts a variant is built from. Two of each name, one per variant, so a slot path has something real
  // to route to and the duplicate-name rule has two genuine candidates to confuse.
  const parts: Placeholder[] = [
    { id: 'hair-fen', name: 'Hair', values: phValues(['flaxen']) },
    { id: 'eyes-fen', name: 'Eyes', values: phValues(['gray']) },
    { id: 'hair-coast', name: 'Hair', values: phValues(['black']) },
    { id: 'eyes-coast', name: 'Eyes', values: phValues(['dark']) },
  ];

  /** The prototype's rolled character: Molly draws one of two variants, each a record joining its own parts.
   *  `coast` is the variant a test reaches into to author the one defect it is about. */
  const character = (coast: string[] = [chip('hair-coast'), chip('eyes-coast')]): Placeholder[] => [
    ...parts,
    { id: 'fen', name: 'Fen-born', values: phValues([chip('hair-fen'), chip('eyes-fen')]), roll: false },
    { id: 'coast', name: 'Coast-born', values: phValues(coast), roll: false },
    { id: 'molly', name: 'Molly', values: phValues([chip('fen'), chip('coast')]) },
  ];

  /** A world placing `text` on a described resident — the placement that makes a path a *placed* path. */
  const placing = (text: string, placeholders: Placeholder[]): RuleWorld => ({
    ...world([{ id: 'e1', name: 'Maren', aiDescription: text }]),
    placeholders,
  });

  const hairPath = `Her hair is ${chip('molly', 'sHair')}.`;
  const eyesPath = `Her eyes are ${chip('molly', 'sEyes')}.`;

  const STRUCTURED_RULES = [
    'placeholder-slot-miss', 'placeholder-dangling-reference', 'placeholder-reference-cycle',
    'placeholder-empty-record', 'placeholder-duplicate-slot',
  ];

  it('flags a slot the rolled variant cannot carry, even while the other variant can', () => {
    // Coast-born lost its Eyes. One roll in two still reads correctly, which is exactly why a rule has to
    // sweep the variants rather than resolve the world once and look at the result.
    const found = only(placing(eyesPath, character([chip('hair-coast')])), 'placeholder-slot-miss');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].section).toBe('placeholders');
    expect(found[0].items.map((i) => i.id)).toEqual(['coast']);
    expect(found[0].message).toContain('Coast-born');
    expect(found[0].message).toContain('Eyes');
    expect(only(placing(eyesPath, character()), 'placeholder-slot-miss')).toEqual([]);
  });

  it('says nothing about a slot no text places', () => {
    // The gap is real, but nothing asks for it — the rule is about placed paths, not about tidiness.
    expect(only(placing('Plainly dressed.', character([chip('hair-coast')])), 'placeholder-slot-miss')).toEqual([]);
  });

  it('flags a chip inside a value whose placeholder is gone, which no chip rule can see', () => {
    const orphaned = placing(hairPath, character([chip('hair-coast'), chip('gone')]));
    const found = only(orphaned, 'placeholder-dangling-reference');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].items.map((i) => i.id)).toEqual(['coast']);
    // The shipped chip rule reads the root id of a chip in *world text*, so this reference is invisible to it.
    expect(only(orphaned, 'chip-unknown-placeholder')).toEqual([]);
    expect(only(placing(hairPath, character()), 'placeholder-dangling-reference')).toEqual([]);
  });

  it('flags a drill path picking a placeholder that is gone, and leaves the slot rule out of it', () => {
    const drilled = placing(`Her hair is ${chip('molly', 'vgone>sHair')}.`, character());
    const found = only(drilled, 'placeholder-dangling-reference');
    expect(found).toHaveLength(1);
    expect(found[0].items.map((i) => i.id)).toEqual(['e1']);
    // The walk reports the same step as a miss; an explicit pick at nothing is a dead reference, not a
    // variant coming up short, so only one of the two rules speaks.
    expect(only(drilled, 'placeholder-slot-miss')).toEqual([]);
  });

  it('flags two placeholders referencing each other, once for the whole loop', () => {
    const found = only(placing(`A ${chip('a')} thing.`, [
      { id: 'a', name: 'Alpha', values: phValues([chip('b')]) },
      { id: 'b', name: 'Beta', values: phValues([chip('a')]) },
    ]), 'placeholder-reference-cycle');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('error');
    expect(found[0].items.map((i) => i.id).sort()).toEqual(['a', 'b']);
    expect(found[0].message).toContain('Alpha');
    expect(found[0].message).toContain('Beta');
  });

  it('flags a placeholder whose own value points back at it', () => {
    const found = only(placing(`A ${chip('a')} thing.`,
      [{ id: 'a', name: 'Alpha', values: phValues([chip('a')]) }]), 'placeholder-reference-cycle');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('references itself');
  });

  it('leaves a deep chain that never closes alone', () => {
    expect(only(placing(`A ${chip('a')} thing.`, [
      { id: 'a', name: 'Alpha', values: phValues([chip('b')]) },
      { id: 'b', name: 'Beta', values: phValues([chip('c')]) },
      { id: 'c', name: 'Gamma', values: phValues(['salt-worn']) },
    ]), 'placeholder-reference-cycle')).toEqual([]);
  });

  it('flags a record whose whole placement joins to nothing', () => {
    const kit = (coat: string[]) => placing(`She wears ${chip('kit')}.`, [
      { id: 'coat', name: 'Coat', values: phValues(coat) },
      { id: 'kit', name: 'Kit', values: phValues([chip('coat')]), roll: false },
    ]);
    const found = only(kit([]), 'placeholder-empty-record');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['kit']);
    // The part gets the value it was always meant to have, and the join has something to say again.
    expect(only(kit(['a salt-stiff coat']), 'placeholder-empty-record')).toEqual([]);
  });

  it('flags a record of blank values, chips or no chips', () => {
    const found = only(placing(`She wears ${chip('kit')}.`,
      [{ id: 'kit', name: 'Kit', values: phValues(['', '']), roll: false }]), 'placeholder-empty-record');
    expect(found).toHaveLength(1);
    expect(found[0].items.map((i) => i.id)).toEqual(['kit']);
  });

  it('names the kind it actually found, since one value is a Variable however it is declared', () => {
    // One value: a Variable, whatever `roll` says — calling it an Object would be the wrong word for it.
    const one = only(placing(`She wears ${chip('kit')}.`,
      [{ id: 'kit', name: 'Kit', values: phValues(['']), roll: false }]), 'placeholder-empty-record');
    expect(one[0].message).toContain('is a Variable');
    const many = only(placing(`She wears ${chip('kit')}.`,
      [{ id: 'kit', name: 'Kit', values: phValues(['', '']), roll: false }]), 'placeholder-empty-record');
    expect(many[0].message).toContain('is an Object');
  });

  it('leaves a choice alone — one blank option is a pool the author owns, not a broken join', () => {
    expect(only(placing(`She wears ${chip('kit')}.`,
      [{ id: 'kit', name: 'Kit', values: phValues(['', 'a salt-stiff coat']) }]), 'placeholder-empty-record')).toEqual([]);
  });

  it('leaves a loop’s emptiness to the cycle rule rather than saying it twice', () => {
    const cyclic = placing(`A ${chip('a')} thing.`, [
      { id: 'a', name: 'Alpha', values: phValues([chip('b')]), roll: false },
      { id: 'b', name: 'Beta', values: phValues([chip('a')]), roll: false },
    ]);
    expect(only(cyclic, 'placeholder-reference-cycle')).toHaveLength(1);
    expect(only(cyclic, 'placeholder-empty-record')).toEqual([]);
  });

  it('flags two parts under one name, which a path can only ever reach the first of', () => {
    const twinned = placing(hairPath, character([chip('hair-coast'), chip('hair-fen')]));
    const found = only(twinned, 'placeholder-duplicate-slot');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['coast']);
    expect(found[0].message).toContain('Hair');
    expect(only(placing(hairPath, character()), 'placeholder-duplicate-slot')).toEqual([]);
  });

  it('reads a part reached only through another placeholder’s value as used', () => {
    // `placeholder-unused` deletes what it flags, so a structural child read as unused is a Fix button that
    // guts the character it belongs to.
    expect(only(placing(hairPath, character()), 'placeholder-unused')).toEqual([]);
  });

  it('says nothing at all about a structured world that resolves', () => {
    const clean = placing(`${hairPath} ${eyesPath}`, character());
    for (const ruleId of STRUCTURED_RULES) expect([ruleId, only(clean, ruleId)]).toEqual([ruleId, []]);
  });

  it('says nothing at all about a flat world, which is every world shipped before this', () => {
    const flat = placing(`Fond of ${chip('vice')}.`, [{ id: 'vice', name: 'Vice', values: phValues(['ale', 'dice']) }]);
    for (const ruleId of STRUCTURED_RULES) expect([ruleId, only(flat, ruleId)]).toEqual([ruleId, []]);
  });
});

/**
 * The conditions ownership and sharing create. Each is diagnosable only from world data — no gesture in the
 * app reaches any of them, since the store releases a stale owner on every write and prunes an override map
 * with the row it belonged to. A hand-edited file is what gets here.
 */
describe('placeholder ownership rules', () => {
  const chip = (id: string) => `{{ph:${id}:world:pl-${id}}}`;

  /** Molly holding one nested row. `ownerId` decides whether that row belongs to her or is a shared row
   *  pointing at a top-level original; `holds` drops the value the ownership was ever written against.
   *  Both placeholders are placed in world text, so no fixture leans on the unused rule for its silence. */
  const nested = ({ ownerId, holds = true }: { ownerId?: string; holds?: boolean } = {}): RuleWorld => ({
    ...world([{ id: 'e1', name: 'Maren', aiDescription: `She is ${chip('molly')}, and ${chip('north')}.` }]),
    placeholders: [
      {
        id: 'molly', name: 'Molly', roll: false,
        values: holds ? [{ id: 'v-north', text: chip('north') }] : phValues(['plainly dressed']),
      },
      { id: 'north', name: 'Northern', values: phValues(['pale', 'ash-blonde']), ...(ownerId ? { ownerId } : {}) },
    ],
  });

  it('says nothing about a world whose ownership and sharing both hold together', () => {
    // Owned, and shared: the two shapes the tree draws, each with nothing wrong with it.
    expect(runRules(nested({ ownerId: 'molly' }))).toEqual([]);
    expect(runRules(nested())).toEqual([]);
  });

  it('flags an owned placeholder whose owner does not exist', () => {
    const found = only(nested({ ownerId: 'gone' }), 'placeholder-owner-orphan');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].section).toBe('placeholders');
    expect(found[0].items.map((i) => i.id)).toEqual(['north']);
    expect(found[0].message).toBe(
      '“Northern” belongs to a placeholder that doesn’t exist, so it shows at the top level');
  });

  it('flags an owned placeholder its owner no longer holds, naming both sides', () => {
    const found = only(nested({ ownerId: 'molly', holds: false }), 'placeholder-owner-dropped');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].items.map((i) => i.id)).toEqual(['north']);
    expect(found[0].message).toBe(
      '“Northern” belongs to “Molly”, which doesn’t hold it, so it shows at the top level');
  });

  it('keeps the two conditions apart — each fires on its own and stays out of the other', () => {
    expect(only(nested({ ownerId: 'gone' }), 'placeholder-owner-dropped')).toEqual([]);
    expect(only(nested({ ownerId: 'molly', holds: false }), 'placeholder-owner-orphan')).toEqual([]);
  });

  it('drops the dead owner reference as its fix, leaving the placeholder otherwise alone', () => {
    for (const [ruleId, before] of [
      ['placeholder-owner-orphan', nested({ ownerId: 'gone' })],
      ['placeholder-owner-dropped', nested({ ownerId: 'molly', holds: false })],
    ] as const) {
      const north = applyRuleFix(before, ruleId).placeholders?.find((p) => p.id === 'north');
      expect([ruleId, north && 'ownerId' in north]).toEqual([ruleId, false]);
      expect([ruleId, north?.values]).toEqual([ruleId, phValues(['pale', 'ash-blonde'])]);
    }
  });

  /** One broken world drawn twice: with its nested rows shared, which is how every world shipped before
   *  ownership reads, and with them owned. Ownership is organizational and the resolver never reads it, so
   *  the structural rules have to say the same thing about both. */
  const broken = (owned: boolean): RuleWorld => {
    const owns = (ownerId: string) => (owned ? { ownerId } : {});
    return {
      ...world([{
        id: 'e1', name: 'Maren',
        aiDescription: `Her hair is {{ph:molly:world:pl-a:sHair}}, and ${chip('loop')}.`,
      }]),
      placeholders: [
        {
          id: 'molly', name: 'Molly',
          values: [{ id: 'v-north', text: chip('north') }, { id: 'v-south', text: chip('south') }],
        },
        { id: 'north', name: 'Northern', roll: false, values: [{ id: 'v-hair', text: chip('hair') }], ...owns('molly') },
        { id: 'south', name: 'Southern', roll: false, values: [{ id: 'v-gone', text: chip('gone') }], ...owns('molly') },
        { id: 'hair', name: 'Hair', values: phValues(['flaxen']), ...owns('north') },
        { id: 'loop', name: 'Loop', values: [{ id: 'v-loop', text: chip('loop') }] },
      ],
    };
  };

  it('reads the slot-miss, dangling and cycle rules the same whether a row is owned or shared', () => {
    const shape = (w: RuleWorld) =>
      runRules(w).map((f) => `${f.ruleId}|${f.items.map((i) => i.id).join(',')}`).sort();
    expect(shape(broken(true))).toEqual(shape(broken(false)));
    // All three fire, so the agreement above is about findings rather than about two silent worlds.
    expect(shape(broken(true))).toEqual([
      'placeholder-dangling-reference|south', 'placeholder-reference-cycle|loop', 'placeholder-slot-miss|south',
    ]);
  });

  it('gains the owner in the name once the row is owned, and nothing else', () => {
    expect(only(broken(false), 'placeholder-slot-miss')[0].message).toContain('“Southern” has no “Hair”');
    expect(only(broken(true), 'placeholder-slot-miss')[0].message).toContain('“Molly › Southern” has no “Hair”');
  });

  it('leaves the other rule’s finding standing — a fix repairs only what its row named', () => {
    // Two stale references at once, one of each kind. The store's own release helper would clear both;
    // a Fix button that quietly repaired a row the author never saw would be lying about its scope.
    const both: RuleWorld = {
      ...nested({ ownerId: 'gone' }),
      placeholders: [
        { id: 'molly', name: 'Molly', roll: false, values: phValues(['plainly dressed']) },
        { id: 'north', name: 'Northern', values: phValues(['pale']), ownerId: 'gone' },
        { id: 'south', name: 'Southern', values: phValues(['dark']), ownerId: 'molly' },
      ],
    };
    const fixed = applyRuleFix(both, 'placeholder-owner-orphan');
    expect(fixed.placeholders?.find((p) => p.id === 'north')?.ownerId).toBeUndefined();
    expect(fixed.placeholders?.find((p) => p.id === 'south')?.ownerId).toBe('molly');
  });
});

describe('shared row weight rules', () => {
  const chip = (id: string) => `{{ph:${id}:world:pl-${id}}}`;

  /** Molly sharing a top-level Eye Color, with her own weights laid over its pool. The chip value's id is
   *  the override key, exactly as the panel writes it. */
  const shared = (over: Record<string, number>, key = 'v-eyes'): RuleWorld => ({
    ...world([{ id: 'e1', name: 'Maren', aiDescription: `Her eyes are ${chip('molly')}.` }]),
    placeholders: [
      { id: 'eyes', name: 'Eye Color', values: phValues(['blue', 'green', 'hazel']) },
      {
        id: 'molly', name: 'Molly', roll: false, values: [{ id: 'v-eyes', text: chip('eyes') }],
        sharedWeights: { [key]: over },
      },
    ],
  });

  /** One level deeper: Molly shares Eye Color, which holds a Shade of its own. The key walks both. */
  const deeper = (over: Record<string, number>, key = 'v-eyes/shade'): RuleWorld => ({
    ...world([{ id: 'e1', name: 'Maren', aiDescription: `Her eyes are ${chip('molly')}.` }]),
    placeholders: [
      { id: 'shade', name: 'Shade', values: phValues(['pale', 'deep']) },
      {
        id: 'eyes', name: 'Eye Color', roll: false,
        values: [{ id: 'v-shade', text: chip('shade') }, ...phValues(['blue'])],
      },
      {
        id: 'molly', name: 'Molly', roll: false, values: [{ id: 'v-eyes', text: chip('eyes') }],
        sharedWeights: { [key]: over },
      },
    ],
  });

  it('says nothing about an override that benches a value its original really carries', () => {
    expect(runRules(shared({ [phValueId('blue')]: 0 }))).toEqual([]);
    expect(runRules(deeper({ [phValueId('pale')]: 0 }))).toEqual([]);
  });

  it('flags a shared row weighting a value its original no longer carries', () => {
    const found = only(shared({ [phValueId('blue')]: 0, [phValueId('grog')]: 3 }),
      'placeholder-shared-weight-unknown-value');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].section).toBe('placeholders');
    // The override lives on the placeholder, so that is where Open lands and what the repair edits.
    expect(found[0].items.map((i) => i.id)).toEqual(['molly']);
    expect(found[0].message).toBe(
      '“Molly” weights a value “Eye Color” doesn’t have, so that weight is ignored');
  });

  it('counts the dead weights when there is more than one', () => {
    const found = only(shared({ [phValueId('grog')]: 3, [phValueId('mead')]: 1 }),
      'placeholder-shared-weight-unknown-value');
    expect(found[0].message).toBe(
      '“Molly” weights 2 values “Eye Color” doesn’t have, so those weights are ignored');
  });

  it('names the original the key actually walks to, not the row it started from', () => {
    const found = only(deeper({ [phValueId('grog')]: 0 }), 'placeholder-shared-weight-unknown-value');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('“Shade”');
    expect(found[0].message).not.toContain('“Eye Color”');
  });

  it('says nothing where the key’s own route is gone — a broken chip is the dangling rule’s finding', () => {
    // Stated boundary: the override survives its row being cut only in a hand-edited file, and what it
    // points through is already reported in the terms the author can act on.
    expect(only(shared({ [phValueId('grog')]: 3 }, 'v-missing'),
      'placeholder-shared-weight-unknown-value')).toEqual([]);
    expect(only(deeper({ [phValueId('grog')]: 3 }, 'v-eyes/gone'),
      'placeholder-shared-weight-unknown-value')).toEqual([]);
  });

  it('says nothing where the key walks into a placeholder the level above never held', () => {
    // Shade is real and Eye Color is real, but Eye Color does not nest Shade, so no row ever opened this
    // key. Following it anyway would weigh a pool this placeholder does not reach and report a defect in it.
    const unheld: RuleWorld = {
      ...world([{ id: 'e1', name: 'Maren', aiDescription: `Her eyes are ${chip('molly')}, ${chip('shade')}.` }]),
      placeholders: [
        { id: 'shade', name: 'Shade', values: phValues(['pale', 'deep']) },
        { id: 'eyes', name: 'Eye Color', values: phValues(['blue', 'green']) },
        {
          id: 'molly', name: 'Molly', roll: false, values: [{ id: 'v-eyes', text: chip('eyes') }],
          sharedWeights: { 'v-eyes/shade': { [phValueId('grog')]: 3 } },
        },
      ],
    };
    expect(only(unheld, 'placeholder-shared-weight-unknown-value')).toEqual([]);
  });

  it('leaves the original’s own weight map to the rule that already covers it', () => {
    const w = shared({ [phValueId('blue')]: 0 });
    const eyes = w.placeholders?.[0] as Placeholder;
    const world2: RuleWorld = {
      ...w,
      placeholders: [{ ...eyes, weights: { [phValueId('grog')]: 2 } }, ...(w.placeholders ?? []).slice(1)],
    };
    expect(only(world2, 'placeholder-weight-unknown-value')).toHaveLength(1);
    expect(only(world2, 'placeholder-shared-weight-unknown-value')).toEqual([]);
  });

  it('drops only the dead weights as its fix, keeping the bench the author meant', () => {
    const fixed = applyRuleFix(shared({ [phValueId('blue')]: 0, [phValueId('grog')]: 3 }),
      'placeholder-shared-weight-unknown-value');
    expect(fixed.placeholders?.[1].sharedWeights).toEqual({ 'v-eyes': { [phValueId('blue')]: 0 } });
  });

  it('removes an emptied override map entirely — absent already means the original’s own odds', () => {
    const fixed = applyRuleFix(shared({ [phValueId('grog')]: 3 }), 'placeholder-shared-weight-unknown-value');
    const molly = fixed.placeholders?.[1];
    expect(molly && 'sharedWeights' in molly).toBe(false);
  });
});

/**
 * A placeholder reads by its bare name at the top level and qualified with `›` under an owner, so a world
 * carrying three rows named `Hair` says which Hair a finding is about. Every rule naming a placeholder goes
 * through one helper, so a new rule cannot opt out of it.
 */
describe('placeholder names in findings', () => {
  const chip = (id: string) => `{{ph:${id}:world:pl-${id}}}`;

  const twins = (): RuleWorld => ({
    ...world([{ id: 'e1', name: 'Maren', aiDescription: `She is ${chip('molly')}.` }]),
    placeholders: [
      { id: 'molly', name: 'Molly', roll: false, values: [{ id: 'v-hair', text: chip('hair') }] },
      {
        id: 'hair', name: 'Hair', ownerId: 'molly', values: phValues(['flaxen', 'peat-brown']),
        weights: { [phValueId('gone')]: 2 },
      },
    ],
  });

  it('qualifies an owned placeholder by its owner', () => {
    const found = only(twins(), 'placeholder-weight-unknown-value');
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('“Molly › Hair”');
    // The item keeps the placeholder's own id, so Open still lands on the row rather than on its owner.
    expect(found[0].items.map((i) => i.id)).toEqual(['hair']);
  });

  it('leaves a top-level placeholder bare, since nothing above it needs saying', () => {
    const flat = twins();
    const found = only({ ...flat, placeholders: (flat.placeholders ?? []).map((p) => {
      const { ownerId: _owned, ...rest } = p;
      return rest;
    }) }, 'placeholder-weight-unknown-value');
    expect(found[0].message).toContain('“Hair”');
    expect(found[0].message).not.toContain('›');
  });
});

describe('dictionary visibility rules', () => {
  const twoEntries = (first: Partial<DictionaryEntry>, second: Partial<DictionaryEntry>) => base({
    dictionaries: [book([
      entry({ id: 'd1', name: 'Cat Lore', key: ['cat'], ...first }),
      entry({ id: 'd2', name: 'Storm Lore', key: ['catastrophe'], ...second }),
    ])],
  });

  it('flags a keyword that is a substring of another entry’s keyword while whole-word matching is off', () => {
    const found = only(twoEntries({}, {}), 'dictionary-keyword-substring');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].message).toContain('“cat”');
    expect(found[0].message).toContain('“catastrophe”');
    expect(found[0].items.map((i) => i.id)).toEqual(['d1', 'd2']);
  });

  it('quiets once whole-word matching bounds the shorter keyword', () => {
    expect(runRules(twoEntries({ matchWholeWords: true }, {}))).toEqual([]);
  });

  it('respects the entry’s own case flag, and leaves regex entries to their own semantics', () => {
    expect(only(twoEntries({ key: ['Cat'], caseSensitive: true }, {}), 'dictionary-keyword-substring')).toEqual([]);
    expect(only(twoEntries({ key: ['Cat'] }, {}), 'dictionary-keyword-substring')).toHaveLength(1);
    expect(only(twoEntries({ useRegex: true }, {}), 'dictionary-keyword-substring')).toEqual([]);
  });

  it('does not read two entries sharing one keyword as a substring of each other', () => {
    expect(only(twoEntries({}, { key: ['cat'] }), 'dictionary-keyword-substring')).toEqual([]);
  });

  it('flags a disabled entry, and a disabled book as one row rather than one per entry', () => {
    const muted = only(base({
      dictionaries: [book([entry({ id: 'd1', name: 'Herbs', key: ['herb'], enabled: false })])],
    }), 'dictionary-disabled');
    expect(muted).toHaveLength(1);
    expect(muted[0].severity).toBe('info');
    expect(muted[0].message).toContain('“Herbs” is disabled');

    const mutedBook = only(base({
      dictionaries: [{
        ...book([
          entry({ id: 'd1', name: 'Herbs', key: ['herb'], enabled: false }),
          entry({ id: 'd2', name: 'Tides', key: ['tide'] }),
        ]),
        enabled: false,
      }],
    }), 'dictionary-disabled');
    expect(mutedBook).toHaveLength(1);
    expect(mutedBook[0].message).toContain('The book “Book” is disabled');
    expect(runRules(base({
      dictionaries: [book([entry({ id: 'd1', name: 'Herbs', key: ['herb'] })])],
    }))).toEqual([]);
  });

  const bulletin = (): Dictionary => ({
    id: 'b2', name: 'Ashburn Bulletin', entries: [
      entry({ id: 'n1', name: 'Wanted Notice', key: ['notice'], enabled: false }),
      entry({ id: 'n2', name: 'Curfew', key: ['curfew'], enabled: false }),
    ],
  });
  const herbs = () => book([entry({ id: 'd1', name: 'Herbs', key: ['herb'], enabled: false })]);
  const scriptTool = (code: string): Tool => ({
    id: 't1', name: 'mark_overrun', description: 'Marks a block overrun.', params: [],
    handler: { kind: 'script', code }, emptyResult: '', offeredTo: ['narration'],
  });
  const flaggedIds = (w: RuleWorld) => only(w, 'dictionary-disabled').flatMap((f) => f.items.map((i) => i.id));

  it('leaves a disabled entry alone when a script switches it on by name, and still flags the untouched ones', () => {
    const inline = 'if (stats.Suspicion.value >= 75) dictionaries["Ashburn Bulletin"].entries["Wanted Notice"].enabled = true;';
    const w = base({ dictionaries: [bulletin(), herbs()], scripts: [{ id: 'w1', timing: 'after', code: inline }] });
    expect(flaggedIds(w)).toEqual(['n2', 'd1']);
    expect(only(w, 'dictionary-disabled')[0].message).toContain('no script turns it on');

    const onStat = base({
      dictionaries: [herbs()],
      stats: [stat({ id: 's1', name: 'Suspicion', scripts: boxScripts({ after: 'dictionaries.Book.entries.Herbs.enabled = self.value > 5;' }) })],
    });
    expect(flaggedIds(onStat)).toEqual([]);
  });

  it('leaves every disabled entry of a book alone when a Tool switches one on by a computed name', () => {
    const computed = 'const reportName = String(args.block);\ndictionaries["Ashburn Bulletin"].entries[reportName].enabled = true;';
    const w = base({ dictionaries: [bulletin(), herbs()], tools: [scriptTool(computed)] });
    expect(flaggedIds(w)).toEqual(['d1']);
  });

  it('leaves every book’s entry of that name alone when the book is not named in the write', () => {
    const aliased = 'const lore = dictionaries.Book;\nlore.entries.Herbs.enabled = true;';
    expect(flaggedIds(base({ dictionaries: [herbs()], tools: [scriptTool(aliased)] }))).toEqual([]);
  });

  it('leaves a disabled entry alone when an item script switches it on', () => {
    const relic: Item = {
      id: 'i1', name: 'Relic', modifiers: [], equipRequires: [],
      scripts: [{ id: 'is1', timing: 'gained', code: 'dictionaries.Book.entries.Herbs.enabled = true;' }],
    };
    expect(flaggedIds(base({ dictionaries: [herbs()], items: [relic] }))).toEqual([]);
  });

  it('still flags an entry a script only reads or compares', () => {
    const reads = [
      'if (dictionaries.Book.entries.Herbs.enabled === false) stats.Fear.value += 1;',
      'return dictionaries.Book.entries.Herbs.enabled ? 1 : 0;',
      'dictionaries.Book.entries.Tides.enabled = true;',
    ];
    const w = base({ dictionaries: [herbs()], scripts: reads.map((code, i) => ({ id: `w${i}`, timing: 'after', code })) });
    expect(flaggedIds(w)).toEqual(['d1']);
  });
});

describe('world-level rules', () => {
  const overview = (over: Partial<WorldOverview>) => base({
    worldOverview: {
      name: 'Sedge Landing', description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.', ...over,
    } as WorldOverview,
  });

  it('flags an empty system prompt as the one world-level warning', () => {
    const found = only(overview({ systemPrompt: '  ' }), 'world-empty-system-prompt');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('warning');
    expect(found[0].section).toBe('overview');
    expect(runRules(overview({}))).toEqual([]);
  });

  it('flags a world with no readme, counting an introduction readme as one', () => {
    const found = only(overview({ readme: '' }), 'world-no-readme');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(only(overview({ readme: '', introReadme: 'Welcome to the fen.' }), 'world-no-readme')).toEqual([]);
  });

  it('flags an embedded image over its byte budget and points at Optimize Images', () => {
    // Sized off the live budget, so a cap change cannot quietly turn this fixture small.
    const big = `data:image/png;base64,${'A'.repeat(Math.ceil((IMAGE_CAPS.thumbnail.maxBytes * 4) / 3) + 8)}`;
    const found = only(overview({ thumbnail: big }), 'world-oversized-images');
    expect(found).toHaveLength(1);
    expect(found[0].severity).toBe('info');
    expect(found[0].message).toContain('Optimize Images');
    // Scoped to this rule: a small PNG is within budget, and that it could still be a smaller WebP is the
    // conversion rule's business, not this one's.
    expect(only(overview({ thumbnail: `data:image/png;base64,${'A'.repeat(1_000)}` }), 'world-oversized-images'))
      .toEqual([]);
  });

  it('budgets an entity portrait against the entity cap, opening on the entity', () => {
    const big = `data:image/webp;base64,${'A'.repeat(900_000)}`;
    const found = only(world([{ id: 'e1', name: 'Maren', images: [{ data: big }] }]), 'world-oversized-images');
    expect(found).toHaveLength(1);
    expect(found[0].items[0]).toMatchObject({ id: 'e1', section: 'entities' });
    expect(runRules(world([{ id: 'e1', name: 'Maren', images: [{ data: `data:image/webp;base64,${'A'.repeat(1_000)}` }] }]))).toEqual([]);
  });

  it('budgets an item image against the entity cap, opening on the item', () => {
    const big = `data:image/webp;base64,${'A'.repeat(Math.ceil((IMAGE_CAPS.entity.maxBytes * 4) / 3) + 8)}`;
    const found = only(base({ items: [{ ...blankItem('lantern', 'Tin Lantern'), images: [{ data: big }] }] }), 'world-oversized-images');
    expect(found).toHaveLength(1);
    expect(found[0].items[0]).toMatchObject({ id: 'lantern', name: 'Tin Lantern', section: 'items' });
  });

  it('leaves a linked image alone — it contributes no bytes to the world', () => {
    expect(only(
      world([{ id: 'e1', name: 'Maren', images: [{ data: 'https://example.com/a-very-large-portrait.png' }] }]),
      'world-oversized-images',
    )).toEqual([]);
  });
});

describe('the lossless-WebP conversion rule', () => {
  const image = (mime: string) => `data:${mime};base64,${'A'.repeat(80)}`;
  // One world holding every format an author can paste in: two a lossless WebP genuinely shrinks, three it
  // cannot, and a link whose bytes aren't the world's at all.
  const mixed = (): RuleWorld => ({
    ...base({
      worldOverview: {
        name: 'Sedge Landing', description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.',
        thumbnail: image('image/jpeg'),
      } as WorldOverview,
      locations: [
        { id: 'harbor', name: 'Harbor Steps', isStarting: true, images: [{ data: image('image/gif') }] },
        { id: 'quay', name: 'The Quay', images: [{ data: image('image/svg+xml') }] },
      ],
      entities: [
        { ...resident, images: [{ data: image('image/png') }] },
        { ...resident, id: 'e2', name: 'Maren', images: [{ data: 'https://example.com/portrait.png' }] },
        { ...resident, id: 'e3', name: 'Tallow', images: [{ data: image('image/webp') }] },
      ],
    }),
  });

  it('flags exactly the images a lossless WebP would shrink, naming each owner as a way in', () => {
    const found = only(mixed(), 'image-not-webp');
    // The PNG portrait and the GIF background — and nothing else in a world holding five other images.
    expect(found).toHaveLength(2);
    expect(found.map((f) => f.items[0]).map(({ id, section }) => ({ id, section })))
      .toEqual([{ id: 'resident', section: 'entities' }, { id: 'harbor', section: 'locations' }]);
    expect(found.every((f) => f.severity === 'info')).toBe(true);
  });

  it('names the format the author would recognize', () => {
    const [png, gif] = only(mixed(), 'image-not-webp');
    expect(png.message).toContain('PNG');
    expect(gif.message).toContain('GIF');
    expect(png.message).toContain('Lossless WebP');
  });

  it('says nothing about a world whose every image is already WebP', () => {
    expect(only(world([{ id: 'e1', name: 'Maren', images: [{ data: image('image/webp') }] }]), 'image-not-webp')).toEqual([]);
  });

  // Real magic numbers under a lying label — the bundled-world case where a JPEG marked image/png was
  // flagged forever because the encoder's grow-guard kept it on every run.
  const withBytes = (label: string, bytes: number[]) =>
    `data:${label};base64,${Buffer.from(bytes).toString('base64')}`;
  const JPEG_BYTES = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01];
  const BMP_BYTES = [0x42, 0x4d, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];

  it('ignores an image whose PNG label hides JPEG bytes — the shrink it promises cannot happen', () => {
    expect(only(
      world([{ id: 'e1', name: 'Maren', images: [{ data: withBytes('image/png', JPEG_BYTES) }] }]),
      'image-not-webp',
    )).toEqual([]);
  });

  it('names the format the bytes are, not the one the label claims', () => {
    const [found] = only(
      world([{ id: 'e1', name: 'Maren', images: [{ data: withBytes('image/png', BMP_BYTES) }] }]),
      'image-not-webp',
    );
    expect(found.message).toContain('BMP');
    expect(found.message).not.toContain('PNG');
  });

  it('flags a BMP thumbnail on the world itself', () => {
    const found = only(base({
      worldOverview: {
        name: 'Sedge Landing', description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.',
        thumbnail: image('image/bmp'),
      } as WorldOverview,
    }), 'image-not-webp');
    expect(found).toHaveLength(1);
    expect(found[0].items[0]).toMatchObject({ id: 'overview', name: 'Sedge Landing' });
    expect(found[0].message).toContain('BMP');
  });

  it('collapses a world full of PNGs into one row carrying a Fix', () => {
    const many = world([1, 2, 3].map((n) => ({ id: `e${n}`, name: `Face ${n}`, images: [{ data: image('image/png') }] })));
    const [group] = groupFindings(only(many, 'image-not-webp'));
    expect(group.headline).toBe('3 embedded images would be smaller as lossless WebP');
    expect(group.items).toHaveLength(3);
    // The repair is async and lives in the Bench, but the row offers it exactly like any other.
    expect(group.fixable).toBe(true);
    expect(isRuleFixable('image-not-webp')).toBe(true);
  });
});

describe('the mislabeled-image rule', () => {
  const withBytes = (label: string, bytes: number[]) =>
    `data:${label};base64,${Buffer.from(bytes).toString('base64')}`;
  const JPEG_BYTES = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01];
  const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d];

  // Every slot kind mislabeled at once: a JPEG-bytes thumbnail marked PNG, a PNG-bytes portrait marked
  // JPEG, and a JPEG-bytes background marked GIF.
  const lying = (): RuleWorld => base({
    worldOverview: {
      name: 'Sedge Landing', description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.',
      thumbnail: withBytes('image/png', JPEG_BYTES),
    } as WorldOverview,
    entities: [{ id: 'e1', name: 'Maren', images: [{ data: withBytes('image/jpeg', PNG_BYTES), requires: MAREN_RULE }] } as Entity],
    locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, images: [{ data: withBytes('image/gif', JPEG_BYTES) }] }],
  });
  const MAREN_RULE = [{ all: [{ kind: 'stat' as const, id: 'hp', operator: '<' as const, value: 20, unit: 'percent' as const }] }];

  it('flags each lying label, naming what it claims and what the bytes are', () => {
    const found = only(lying(), 'image-mislabeled');
    expect(found).toHaveLength(3);
    const thumbRow = found.find((f) => f.items[0].id === 'overview');
    expect(thumbRow?.message).toContain('labeled PNG');
    expect(thumbRow?.message).toContain('bytes are JPEG');
  });

  it('says nothing for honest labels or bytes it cannot recognize', () => {
    const honest = world([{ id: 'e1', name: 'Maren', images: [{ data: withBytes('image/png', PNG_BYTES) }] }]);
    expect(only(honest, 'image-mislabeled')).toEqual([]);
    // The opaque payloads every other fixture uses — no signature, so no verdict to disagree with.
    const opaque = world([{ id: 'e1', name: 'Maren', images: [{ data: `data:image/png;base64,${'A'.repeat(80)}` }] }]);
    expect(only(opaque, 'image-mislabeled')).toEqual([]);
  });

  it('Fix relabels an item image and clears its row', () => {
    const items = [{ ...blankItem('lantern', 'Tin Lantern'), images: [{ data: withBytes('image/png', JPEG_BYTES), requires: MAREN_RULE }] }];
    const flagged = base({ items });
    expect(only(flagged, 'image-mislabeled')[0].items[0]).toMatchObject({ id: 'lantern', section: 'items' });

    const fixed = applyRuleFix(flagged, 'image-mislabeled');
    expect(entityImages(fixed.items?.[0])[0]?.data.startsWith('data:image/jpeg;')).toBe(true);
    expect(fixed.items?.[0].images?.[0].requires).toEqual(MAREN_RULE);
    expect(only(fixed, 'image-mislabeled')).toEqual([]);
  });

  it('Fix relabels the thumbnail, a gallery image and a background in one pass', () => {
    const fixed = applyRuleFix(lying(), 'image-mislabeled');
    expect(coverData(fixed.worldOverview)?.startsWith('data:image/jpeg;')).toBe(true);
    expect(entityImages(fixed.entities?.[0])[0]?.data.startsWith('data:image/png;')).toBe(true);
    expect(fixed.entities?.[0].images?.[0].requires).toEqual(MAREN_RULE);
    expect(entityImages(fixed.locations?.[0])[0]?.data.startsWith('data:image/jpeg;')).toBe(true);
    expect(only(fixed, 'image-mislabeled')).toEqual([]);
  });

  it('Fix is idempotent and leaves an honest world by reference', () => {
    const once = applyRuleFix(lying(), 'image-mislabeled');
    expect(applyRuleFix(once, 'image-mislabeled')).toBe(once);
  });

  it('collapses into one row carrying an ordinary pure Fix', () => {
    const [group] = groupFindings(only(lying(), 'image-mislabeled'));
    expect(group.headline).toBe('3 embedded images are labeled as a format their bytes are not');
    expect(group.fixable).toBe(true);
    expect(isRuleFixable('image-mislabeled')).toBe(true);
  });
});

/**
 * A world as hand-edited or third-party JSON delivers one: the arrays the types call required are simply
 * absent. The cast is the fixture — this is exactly the shape TypeScript cannot stop from reaching the rules,
 * and the pass runs inside the editor's render, so one throw here is a blank editor rather than a row.
 */
const STRIPPED = {
  worldOverview: { name: 'Sedge Landing' },
  // No descriptors, and a chip in the description — the chip rule reads both fields on every stat.
  stats: [{
    id: 's1', name: 'Vigor', type: 'number', min: 0, max: 100, starting: 40, regen: 0,
    description: 'Craving for {{ph:p1:world:pl1}}.',
  }],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }],
  entities: [{ id: 'e1', name: 'Maren', locations: ['harbor'] }],
  // No modifiers, and a pin at a placeholder that carries no values.
  traits: [{ id: 't1', name: 'Hardy', placeholderPins: [{ placeholderId: 'p1', value: 'red' }] }],
  dictionaries: [{ id: 'b1', name: 'Book' }],
  statUpdates: [{ id: 'u1', name: 'Hourly' }],
  placeholders: [{ id: 'p1', name: 'Hue' }],
} as unknown as RuleWorld;

describe('a world whose “required” arrays are absent', () => {
  it('diagnoses it rather than throwing on it', () => {
    const ids = new Set(runRules(STRIPPED).map((f) => f.ruleId));
    // The descriptors the stat never carried are not a finding.
    expect(ids).not.toContain('stat-start-no-descriptor');
  });

  it('reads a stat with no descriptors exactly as a stat with an empty band list', () => {
    const withBands = {
      ...STRIPPED, stats: [{ ...STRIPPED.stats[0], descriptors: [] }],
    } as RuleWorld;
    expect(runRules(STRIPPED)).toEqual(runRules(withBands));
  });

  it('leaves a pin at a values-less placeholder alone, since the placeholder is the part that must exist', () => {
    expect(only(STRIPPED, 'placeholder-pin-broken')).toEqual([]);
  });

  it('diagnoses a stat that lost its id instead of tripping over the missing lookup', () => {
    const idless = {
      ...base(),
      stats: [{ name: 'Vigor', type: 'number', min: 0, max: 100, regen: 0, descriptors: [], scripts: boxScripts({ after: 'return 50;' }) }],
      traits: [{ name: 'Hardy', modifiers: [{ id: 'r0', kind: 'stat', facet: 'value', amount: 5 }] }],
    } as unknown as RuleWorld;
    expect(only(idless, 'script-overrides-trait')).toHaveLength(1);
  });

  it('resolves a chip in a name against a placeholder that lost its values', () => {
    // Names route through describePlaceholders inside the pass, so a valueless def must read as empty
    // there too — this is the one path STRIPPED's stat-description chip never exercises.
    const chipNamed = {
      ...base(),
      // The articled alias raises a finding that has to *name* the entity, forcing the chip resolve.
      entities: [{ id: 'e1', name: '{{ph:p1:world:pl1}}', aliases: ['the visitor'], locations: ['harbor'] }],
      placeholders: [{ id: 'p1', name: 'Hue' }],
    } as unknown as RuleWorld;
    const found = only(chipNamed, 'alias-leading-article');
    // The chip has no values, and the entity still reads by its chip's name rather than taking the pass down.
    expect(found).toHaveLength(1);
    expect(found[0].items[0].name).toBe('Hue');
  });

  it('diagnoses a world carrying no collections at all', () => {
    const findings = runRules({} as RuleWorld);
    // A world with no locations has no starting one — the pass still has something true to say about it.
    expect(findings.map((f) => f.ruleId)).toEqual([
      'no-starting-location', 'world-empty-system-prompt', 'world-no-readme',
    ]);
    expect(findings[0].items[0].name).toBe('This World');
  });

  it('offers every quick fix on one, and a fix with nothing to repair never backfills an absent slice', () => {
    // `toBe`, not just not-throwing: a fix that returns `{ ...world, entities: [] }` for a world that never
    // had entities would write that array into the author's world through the editor's write-back.
    const bare = {} as RuleWorld;
    for (const rule of RULES) {
      expect(applyRuleFix(bare, rule.id)).toBe(bare);
    }
    // STRIPPED raises real findings, but none of them fixable with the slices it has — same world back.
    for (const rule of RULES) {
      expect(applyRuleFix(STRIPPED, rule.id)).toBe(STRIPPED);
    }
  });
});

/**
 * One fixture per fixable rule, each raising that rule and nothing the fix can't reach. The round-trip and
 * idempotence checks below run over this table, so a fix added without a fixture fails the registry test.
 */
const FIX_FIXTURES: Record<string, RuleWorld> = {
  'alias-leading-article': world([{ id: 'e1', name: 'Maren', aliases: ['the visitor', 'An Old Hand'] }]),
  'alias-self-duplicate': world([{ id: 'e1', name: 'Harbor Cats', aliases: ['Harbor Cat', 'strays'] }]),
  // The Centaur Breeder shape: the legacy flag is the world's only surviving record of where play starts.
  'legacy-start-location': base({ locations: [{ id: 'pasture', name: 'Pasture', isStartLocation: true } as GameLocation] }),
  'entity-location-orphan': base({ entities: [{ id: 'e1', name: 'Maren', locations: ['harbor', 'gone'] }] }),
  'placeholder-unused': base({ placeholders: [{ id: 'p1', name: 'Hue', values: phValues(['red', 'blue']) }] }),
  // A percentage stat whose range was authored before the editor pinned it, with a start the pinning moves.
  'stat-percentage-bounds': base({ stats: [stat({ id: 's1', name: 'Fertility', type: 'percentage', min: 0, max: 200, starting: 150 })] }),
  // The floor-misreading shape: "from 70, Steady" leaves 70–100 silent; the fix stretches Steady to Max.
  'stat-descriptor-coverage-gap': base({ stats: [stat({ id: 's1', name: 'Vigor', starting: 40, descriptors: [
    { id: 'd1', threshold: 35, description: 'Winded' }, { id: 'd2', threshold: 70, description: 'Steady' },
  ] })] }),
  'location-parent-orphan': base({
    locations: [
      { id: 'harbor', name: 'Harbor Steps', isStarting: true },
      { id: 'loft', name: 'The Loft', parentId: 'gone' },
    ],
    entities: [resident, { ...resident, id: 'e-loft', name: 'Tallow', locations: ['loft'] }],
  }),
  'placeholder-weight-unknown-value': {
    ...world([{ id: 'e1', name: 'Maren', aiDescription: 'Fond of {{ph:p1:world:pl1}}.' }]),
    placeholders: [{ id: 'p1', name: 'Vice', values: phValues(['ale', 'dice']), weights: { [phValueId('ale')]: 2, [phValueId('grog')]: 3 } }],
  },
  // A value holding its own placeholder beside one it may legitimately hold: only the first goes.
  'placeholder-pin-self': {
    ...world([{ id: 'e1', name: 'Maren', aiDescription: 'Fond of {{ph:p1:world:pl1}} and {{ph:p2:world:pl2}}.' }]),
    placeholders: [
      { id: 'p1', name: 'Vice', values: phValues(['ale', 'dice']) },
      { id: 'p2', name: 'Region', values: [{ id: 'v-n', text: 'Northern', pins: [
        { placeholderId: 'p2', value: 'Northern' }, { placeholderId: 'p1', value: 'ale' },
      ] }] },
    ],
  },
  // One pin still spelled like a live value, one whose value is gone for good — the fix re-links the first
  // and lets the second stand as the free text play already applies.
  'placeholder-pin-unknown-value': {
    ...world([{ id: 'e1', name: 'Maren', aiDescription: 'Fond of {{ph:p1:world:pl1}}.' }]),
    placeholders: [{ id: 'p1', name: 'Vice', values: phValues(['ale', 'dice']) }],
    traits: [trait({ id: 't1', name: 'Sot', placeholderPins: [
      { placeholderId: 'p1', value: 'ale', valueId: 'v:gone' }, { placeholderId: 'p1', value: 'grog', valueId: 'v:grog' },
    ] })],
  },
  // A shared row Molly benches a colour on, plus one the pool lost — the live bench has to survive the repair.
  'placeholder-shared-weight-unknown-value': {
    ...world([{ id: 'e1', name: 'Maren', aiDescription: 'Her eyes are {{ph:molly:world:pl1}}.' }]),
    placeholders: [
      { id: 'eyes', name: 'Eye Color', values: phValues(['blue', 'green', 'hazel']) },
      {
        id: 'molly', name: 'Molly', roll: false, values: [{ id: 'v-eyes', text: '{{ph:eyes:world:pl2}}' }],
        sharedWeights: { 'v-eyes': { [phValueId('blue')]: 0, [phValueId('grog')]: 3 } },
      },
    ],
  },
  // An owner reference naming nothing at all, and one naming an owner that dropped the value it was written
  // against. Only a hand-edited file reaches either; both repair to the top level the tree already draws.
  'placeholder-owner-orphan': {
    ...world([{ id: 'e1', name: 'Maren', aiDescription: 'She is {{ph:north:world:pl1}}.' }]),
    placeholders: [{ id: 'north', name: 'Northern', values: phValues(['pale']), ownerId: 'gone' }],
  },
  'placeholder-owner-dropped': {
    ...world([{ id: 'e1', name: 'Maren', aiDescription: 'She is {{ph:molly:world:pl1}}, and {{ph:north:world:pl2}}.' }]),
    placeholders: [
      { id: 'molly', name: 'Molly', roll: false, values: phValues(['plainly dressed']) },
      { id: 'north', name: 'Northern', values: phValues(['pale']), ownerId: 'molly' },
    ],
  },
  // JPEG magic numbers under a PNG label — the fix rewrites the label to what the bytes say.
  'image-mislabeled': world([{ id: 'e1', name: 'Maren', images: [{ data: 'data:image/png;base64,/9j/4AAQSkZJRgAB' }] }]),
};

describe('quick fixes', () => {
  for (const [ruleId, before] of Object.entries(FIX_FIXTURES)) {
    it(`${ruleId}: repairs its own finding and raises nothing new`, () => {
      expect(only(before, ruleId).length).toBeGreaterThan(0);
      const after = applyRuleFix(before, ruleId);
      expect(only(after, ruleId)).toEqual([]);
      // Whatever else the fixture had wrong, the fix must not have added to it.
      const raised = new Set(runRules(before).map((f) => f.ruleId));
      expect(runRules(after).filter((f) => !raised.has(f.ruleId))).toEqual([]);
    });

    it(`${ruleId}: fixing twice equals fixing once`, () => {
      const once = applyRuleFix(before, ruleId);
      const twice = applyRuleFix(once, ruleId);
      expect(twice).toEqual(once);
      // Nothing left to repair means nothing rebuilt, so the second pass hands the world straight back.
      expect(twice).toBe(once);
    });
  }

  it('strips the article and leaves the rest of the alias list alone', () => {
    const fixed = applyRuleFix(FIX_FIXTURES['alias-leading-article'], 'alias-leading-article');
    expect(fixed.entities[0].aliases).toEqual(['visitor', 'Old Hand']);
  });

  it('collapses a strip that lands on an alias the entity already carries, in either order', () => {
    const stripTo = (aliases: string[]) =>
      applyRuleFix(world([{ id: 'e1', name: 'Maren', aliases }]), 'alias-leading-article').entities[0].aliases;
    expect(stripTo(['the visitor', 'visitor'])).toEqual(['visitor']);
    expect(stripTo(['visitor', 'the visitor'])).toEqual(['visitor']);
    expect(stripTo(['the visitor', 'a visitor'])).toEqual(['visitor']);
  });

  it('leaves an entity the finding never named untouched, duplicate aliases and all', () => {
    // The row is about articled aliases; tidying anything else would edit items the author was never shown.
    const before = world([
      { id: 'e1', name: 'Maren', aliases: ['the visitor'] },
      { id: 'e2', name: 'Old Tobb', aliases: ['Tobb', 'Tobb'] },
    ]);
    const fixed = applyRuleFix(before, 'alias-leading-article');
    expect(fixed.entities[0].aliases).toEqual(['visitor']);
    expect(fixed.entities[1]).toBe(before.entities[1]);
  });

  it('leaves an article that arrives from a chip’s value — there is nothing in the text to strip', () => {
    const chipped = {
      ...world([{ id: 'e1', name: 'Maren', aliases: ['{{ph:p1:world:pl1}} visitor'] }]),
      placeholders: [{ id: 'p1', name: 'Article', values: phValues(['the']) }],
    };
    expect(only(chipped, 'alias-leading-article')).toHaveLength(1);
    expect(applyRuleFix(chipped, 'alias-leading-article').entities[0].aliases).toEqual(['{{ph:p1:world:pl1}} visitor']);
  });

  it('pins a percentage stat to 0–100 and brings its start along, exactly as retyping the type would', () => {
    const after = applyRuleFix(FIX_FIXTURES['stat-percentage-bounds'], 'stat-percentage-bounds');
    expect(after.stats[0]).toMatchObject({ min: 0, max: 100, starting: 100 });
  });

  it('drops the alias that repeats the entity name and keeps the rest', () => {
    const fixed = applyRuleFix(FIX_FIXTURES['alias-self-duplicate'], 'alias-self-duplicate');
    expect(fixed.entities[0].aliases).toEqual(['strays']);
  });

  it('carries a truthy legacy start flag onto isStarting rather than deleting the world’s only start intent', () => {
    const fixed = applyRuleFix(FIX_FIXTURES['legacy-start-location'], 'legacy-start-location');
    expect(fixed.locations[0]).toEqual({ id: 'pasture', name: 'Pasture', isStarting: true });
    expect('isStartLocation' in fixed.locations[0]).toBe(false);
  });

  it('just deletes the legacy flag when a real starting location already claims the world', () => {
    const fixed = applyRuleFix(base({
      locations: [
        { id: 'harbor', name: 'Harbor Steps', isStarting: true },
        { id: 'pasture', name: 'Pasture', isStartLocation: true } as GameLocation,
      ],
    }), 'legacy-start-location');
    expect(fixed.locations[1]).toEqual({ id: 'pasture', name: 'Pasture' });
    expect(fixed.locations.filter((l) => l.isStarting)).toHaveLength(1);
  });

  it('deletes a false-valued legacy flag without promoting anything', () => {
    const fixed = applyRuleFix(base({
      locations: [{ id: 'pasture', name: 'Pasture', isStartLocation: false } as GameLocation],
    }), 'legacy-start-location');
    expect(fixed.locations[0]).toEqual({ id: 'pasture', name: 'Pasture' });
  });

  it('drops only the dead placements from an entity that still has a live one', () => {
    const fixed = applyRuleFix(FIX_FIXTURES['entity-location-orphan'], 'entity-location-orphan');
    expect(fixed.entities[0].locations).toEqual(['harbor']);
  });

  it('leaves an entity whose only placement is dead — where it belongs instead is the author’s call', () => {
    const stranded = base({ entities: [{ id: 'e1', name: 'Maren', locations: ['gone'] }] });
    const fixed = applyRuleFix(stranded, 'entity-location-orphan');
    expect(fixed.entities[0].locations).toEqual(['gone']);
    // The finding stands rather than being traded for an entity placed nowhere at all.
    expect(only(fixed, 'entity-location-orphan')).toHaveLength(1);
    expect(only(fixed, 'entity-nowhere')).toEqual([]);
  });

  it('deletes every unreferenced placeholder and keeps the referenced ones', () => {
    const fixed = applyRuleFix({
      ...world([{ id: 'e1', name: 'Maren', aiDescription: 'Fond of {{ph:p1:world:pl1}}.' }]),
      placeholders: [
        { id: 'p1', name: 'Vice', values: phValues(['ale']) },
        { id: 'p2', name: 'Hue', values: phValues(['red', 'blue']) },
      ],
    }, 'placeholder-unused');
    expect(fixed.placeholders?.map((p) => p.id)).toEqual(['p1']);
  });

  it('hands back the very same world when the rule has nothing to repair', () => {
    const clean = world([{ id: 'e1', name: 'Maren', aliases: ['Wren'] }]);
    for (const rule of RULES) expect(applyRuleFix(clean, rule.id)).toBe(clean);
  });

  it('leaves every slice it did not touch identical, so only the repair is written back', () => {
    const before = FIX_FIXTURES['alias-leading-article'];
    const after = applyRuleFix(before, 'alias-leading-article');
    expect(after.entities).not.toBe(before.entities);
    expect(after.locations).toBe(before.locations);
    expect(after.placeholders).toBe(before.placeholders);
    expect(after.worldOverview).toBe(before.worldOverview);
  });

  it('offers no fix where the repair is a judgment call', () => {
    // Which location should start, which of two colliding entities should be renamed, where a placeless
    // entity belongs — none of these has one right answer, so those rows offer Open and nothing else.
    for (const id of ['no-starting-location', 'entity-match-collision', 'entity-nowhere', 'script-unknown-stat',
      'stat-starting-out-of-range', 'stat-descriptor-duplicate-threshold', 'stat-trait-delta-clamped']) {
      expect(RULES.find((r) => r.id === id)?.fix).toBeUndefined();
    }
  });

  it('marks a row fixable exactly when its rule carries a fix', () => {
    const groups = groupFindings(runRules({
      ...world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }]),
      locations: [{ id: 'harbor', name: 'Harbor Steps' }],
    }));
    expect(groups.find((g) => g.ruleId === 'alias-leading-article')?.fixable).toBe(true);
    expect(groups.find((g) => g.ruleId === 'no-starting-location')?.fixable).toBe(false);
  });
});

describe('the matching subset Triggers surfaces', () => {
  // The world behind every case here: an articled alias, a self-duplicate, two entities matched by one
  // word, an entry that can never fire — and a structural defect that has no business in a matching tracer.
  const mixed: RuleWorld = {
    ...world([
      { id: 'e1', name: 'Maren', aliases: ['the visitor', 'Maren'] },
      { id: 'e2', name: 'Maren Vosk', aliases: ['Maren'] },
    ]),
    dictionaries: [book([entry({ id: 'd1', name: 'Orphan' })])],
    placeholders: [{ id: 'p1', name: 'Harbor', values: phValues(['Sedge Landing']) }],
  };

  it('carries every matching rule and nothing structural', () => {
    expect(MATCHING_RULES.map((r) => r.id).sort()).toEqual([
      'alias-leading-article', 'alias-lowercase-no-twin', 'alias-self-duplicate',
      'dictionary-entry-inert', 'dictionary-keyword-substring',
      'dictionary-secondary-without-primary', 'entity-match-collision', 'entity-name-in-wildcard-pool',
    ]);
  });

  it('selects those findings out of a pass that already ran, leaving the rest to Issues', () => {
    const all = runRules(mixed);
    const matching = selectMatchingFindings(all);
    expect(new Set(matching.map((f) => f.ruleId))).toEqual(new Set([
      'alias-leading-article', 'alias-self-duplicate', 'entity-match-collision', 'dictionary-entry-inert',
    ]));
    // The unused placeholder is a real finding — it just isn't about matching, so the tracer never shows it.
    expect(all.some((f) => f.ruleId === 'placeholder-unused')).toBe(true);
    expect(matching.some((f) => f.ruleId === 'placeholder-unused')).toBe(false);
  });

  it('is the same finding Issues shows, item for item and word for word', () => {
    const all = runRules(mixed);
    for (const finding of selectMatchingFindings(all)) expect(all).toContain(finding);
  });

  it('reports a rule’s repair from the same registry the Issues row reads', () => {
    expect(isRuleFixable('alias-leading-article')).toBe(true);
    expect(isRuleFixable('entity-match-collision')).toBe(false);
    expect(isRuleFixable('no-such-rule')).toBe(false);
  });
});

/**
 * Every row the Issues list can show, classified by hand: `advanced` where acting on the finding needs a
 * field or tab Simple mode hides, `simple` where the author can fix it in either mode. A new rule is in
 * neither list until its author puts it in one, which is the point — an unclassified rule would default to
 * Simple and leak an Advanced concept to an author who has never seen the field.
 */
const RULE_SCOPE: Record<string, 'simple' | 'advanced'> = {
  // Aliases, chips, scripts and descriptors, the Advanced dictionary options, trait wiring, AI summaries.
  'alias-leading-article': 'advanced',
  'alias-lowercase-no-twin': 'advanced',
  'alias-self-duplicate': 'advanced',
  'ai-summary-hides-description': 'advanced',
  'chip-unknown-placeholder': 'advanced',
  'dictionary-disabled': 'advanced',
  'dictionary-regex-invalid': 'advanced',
  'dictionary-secondary-without-primary': 'advanced',
  'entity-long-description-no-summary': 'advanced',
  'entity-name-in-wildcard-pool': 'advanced',
  'entity-no-code-name': 'advanced',
  'placeholder-dangling-reference': 'advanced',
  'placeholder-duplicate-slot': 'advanced',
  'placeholder-empty-record': 'advanced',
  'placeholder-reference-cycle': 'advanced',
  'placeholder-slot-miss': 'advanced',
  'placeholder-owner-dropped': 'advanced',
  'placeholder-owner-orphan': 'advanced',
  'placeholder-pin-broken': 'advanced',
  'placeholder-pin-conflict': 'advanced',
  'placeholder-pin-entity-tie': 'advanced',
  'placeholder-pin-cycle': 'advanced',
  'placeholder-pin-self': 'advanced',
  'placeholder-pin-unknown-value': 'advanced',
  'copy-pin-removed-value': 'advanced',
  'blueprint-refused-field': 'advanced',
  'copy-edited-unused': 'advanced',
  'copy-missing': 'advanced',
  'placeholder-unused': 'advanced',
  'placeholder-pinned-unused': 'advanced',
  'placeholder-shared-weight-unknown-value': 'advanced',
  'placeholder-weight-unknown-value': 'advanced',
  'stat-ai-lock-frozen': 'advanced',
  'script-execution': 'advanced',
  'script-unknown-name': 'advanced',
  'script-overrides-trait': 'advanced',
  'script-unknown-stat': 'advanced',
  'script-wrong-name': 'advanced',
  'script-doubtful-name': 'advanced',
  'script-unknown-body': 'advanced',
  'script-unknown-media': 'advanced',
  'script-unknown-blueprint-owner-stat': 'advanced',
  'script-before-reads-delta': 'advanced',
  'script-two-writers': 'advanced',
  'stat-descriptor-coverage-gap': 'advanced',
  'stat-descriptor-duplicate-threshold': 'advanced',
  'stat-descriptor-out-of-range': 'advanced',
  'stat-start-no-descriptor': 'advanced',
  'stat-trait-delta-clamped': 'advanced',
  'wildcard-single-value': 'advanced',
  // Names, placement, structure, stat bounds, lore keywords, the world itself.
  'connection-endpoint-orphan': 'simple',
  'trait-stat-no-target': 'simple',
  'dictionary-entry-inert': 'simple',
  'dictionary-keyword-substring': 'simple',
  'entity-location-orphan': 'simple',
  'item-becomes-missing-item': 'simple',
  // Rule-level granularity: a name-vs-name collision is Simple-fixable, and an alias-caused one riding the
  // same rule into Simple is the accepted cost of not classifying per finding.
  'entity-match-collision': 'simple',
  'entity-missing-ai-description': 'simple',
  'entity-missing-both-descriptions': 'simple',
  'entity-missing-player-description': 'simple',
  'entity-nowhere': 'simple',
  'entity-row-unreachable': 'simple',
  'image-mislabeled': 'simple',
  'image-not-webp': 'simple',
  // A Layered Image is built in the Media tab, in both modes.
  'layered-bottom-empty': 'simple',
  'layered-no-layers': 'simple',
  'layered-rule-missing-target': 'simple',
  // Its field is invisible in both modes, and the repair is the row's own one-click fix.
  'legacy-start-location': 'simple',
  // Save Connections sits in the selected copy's menu, which Simple mode shows.
  'link-connection-broken': 'simple',
  'location-no-entities': 'simple',
  'location-parent-orphan': 'simple',
  'no-starting-location': 'simple',
  'stat-percentage-bounds': 'simple',
  'stat-starting-out-of-range': 'simple',
  'stat-update-unknown-stat': 'simple',
  'trait-group-defaults-over-max': 'simple',
  'trait-group-always-on-over-max': 'simple',
  'trait-group-min-above-max': 'simple',
  'trait-group-min-unreachable': 'simple',
  'trait-group-defaults-below-min': 'simple',
  'trait-group-too-small': 'simple',
  'trait-default-gated': 'simple',
  'trait-requirement-never-unlockable': 'simple',
  'trait-requirement-unresolved': 'simple',
  'trait-requirement-unstable': 'simple',
  'trait-requirement-row-never-holds': 'simple',
  'trait-requirement-global-same-owner': 'simple',
  'trait-gate-reads-own-stat': 'simple',
  'requirement-percent-zero-span': 'simple',
  // The same Requirements editor as a trait gate, mounted on the gallery thumbnail.
  'entity-gate-missing-target': 'simple',
  'stat-gate-missing-target': 'advanced',
  'location-gate-missing-target': 'simple',
  'skill-requirement-missing-target': 'simple',
  'equip-requirement-missing-target': 'simple',
  'image-rule-missing-target': 'simple',
  'entity-images-all-hideable': 'simple',
  'image-rule-percent-zero-span': 'simple',
  // A link row's menu removes it in both modes.
  'trait-link-redundant': 'simple',
  'world-empty-system-prompt': 'simple',
  'world-no-readme': 'simple',
  'weather-not-allowed': 'simple',
  'weather-condition-not-allowed': 'simple',
  'world-oversized-images': 'simple',
};

describe('the rule registry', () => {
  it('gives every rule a unique id', () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });

  it('makes every rule decide whether Simple mode can act on it', () => {
    const heads = [...RULES, SCRIPT_EXECUTION, SCRIPT_UNKNOWN_NAME].map((r) => r.id);
    expect(heads.slice().sort()).toEqual(Object.keys(RULE_SCOPE).sort());
  });

  it('folds exactly the rules classified Advanced, execution head included', () => {
    for (const [ruleId, scope] of Object.entries(RULE_SCOPE)) {
      expect([ruleId, isAdvancedRule(ruleId)]).toEqual([ruleId, scope === 'advanced']);
    }
    // An id no rule owns is shown rather than folded — the fold is a decision, never a default.
    expect(isAdvancedRule('no-such-rule')).toBe(false);
  });

  it('round-trips every fix the engine carries', () => {
    // The guard on the table above: a rule that gains a fix without a fixture never gets round-tripped.
    expect(RULES.filter((r) => r.fix).map((r) => r.id).sort()).toEqual(Object.keys(FIX_FIXTURES).sort());
  });

  it('keeps the image conversion out of the pure-fix table on purpose', () => {
    // Its repair decodes and re-encodes every picture, which no pure pass can do — so it carries `asyncFix`
    // and the Bench fulfills it. Said here rather than special-cased in the round-trip above, so the day
    // someone gives it a `fix` this test is what argues with them.
    const rule = RULES.find((r) => r.id === 'image-not-webp');
    expect(rule?.fix).toBeUndefined();
    expect(rule?.asyncFix).toBe(true);
    expect(FIX_FIXTURES['image-not-webp']).toBeUndefined();
  });
});

describe('placeholders an entity carries', () => {
  const eyes = { id: 'p-eyes', name: 'Eyes', values: phValues(['amber']) };
  const molly = (name: string, ph: Placeholder = eyes): Entity => ({ ...resident, id: 'molly', name, placeholders: [ph] });

  it('reads a scoped placeholder, so a chip at it is known and the placeholder counts as used', () => {
    const w = base({ entities: [resident, molly('Molly {{ph:p-eyes:world:pl1}}')] });
    expect(only(w, 'chip-unknown-placeholder')).toEqual([]);
    expect(only(w, 'placeholder-unused')).toEqual([]);
  });

  it('flags an unused scoped placeholder, and the fix removes it from the entity rather than the world', () => {
    const w = base({ entities: [resident, molly('Molly')] });
    expect(only(w, 'placeholder-unused')[0]?.items.map((i) => i.id)).toEqual(['p-eyes']);
    const fixed = applyRuleFix(w, 'placeholder-unused');
    expect(fixed.entities.find((e) => e.id === 'molly')?.placeholders).toBeUndefined();
    expect(fixed.placeholders).toBe(w.placeholders);
    expect(only(fixed, 'placeholder-unused')).toEqual([]);
  });

  it('repairs a dead weight on a scoped placeholder where it lives', () => {
    const w = base({ entities: [resident, molly('Molly {{ph:p-eyes:world:pl1}}', { ...eyes, weights: { 'v:gone': 2 } })] });
    expect(only(w, 'placeholder-weight-unknown-value')).toHaveLength(1);
    const fixed = applyRuleFix(w, 'placeholder-weight-unknown-value');
    expect(fixed.entities.find((e) => e.id === 'molly')?.placeholders?.[0].weights).toBeUndefined();
    expect(fixed.placeholders).toBe(w.placeholders);
  });
});
