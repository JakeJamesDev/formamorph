/**
 * World Doctor on the names that scripts write: the severity for each kind in each script home, the names
 * that exist, dismissal, and the bundled worlds.
 */
import { describe, expect, it } from 'vitest';
import { statBoxLookups, type CodeCardWorld } from '@/lib/codeWorldLookup';
import { allPlaceholders, placeholderOwners } from '@/lib/placeholderHomes';
import { scriptBoxOptions } from '@/lib/scriptBoxOptions';
import { codeDiagnostics } from '@/lib/statCodeAnalysis';
import { effectScriptBoxes, itemScriptBoxes, skillScriptBoxes, statCodeOwners } from '@/lib/statCodeTargets';
import { worldWithCode, type ScriptHomeKind } from '@/test/scriptNameTable';
import type { WorldOverview } from '@/types';
import { findingIdentity } from './findingKeys';
import { groupFindings, runRules, type RuleWorld, type Severity } from './rules';
import { EMPTY_BENCH_STATE, partitionFindings, withDismissed } from './seenState';

const NAME_RULES = new Set([
  'script-wrong-name', 'script-doubtful-name', 'script-unknown-stat', 'script-unknown-blueprint-owner-stat',
  'script-unknown-body', 'script-unknown-media',
]);

/** The shared table's world as World Doctor takes it, with `code` in the script home `home`. */
const world = (code: string, home: ScriptHomeKind = 'world'): RuleWorld => {
  const table = worldWithCode(code, home);
  return {
    ...table,
    scripts: table.worldScripts,
    tools: table.worldTools,
    worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: 'Narrate.', mediaList: {} } as WorldOverview,
    statUpdates: [],
  } as unknown as RuleWorld;
};

/** Name findings, and any rule that threw: a failed name rule must not read as a clean script. */
const nameFindings = (checked: RuleWorld) => runRules(checked).filter((found) => NAME_RULES.has(found.ruleId) || NAME_RULES.has(found.failedRuleId ?? ''));

const HOMES: ScriptHomeKind[] = ['world', 'stat', 'entity', 'trait', 'ownTrait', 'linkTrait', 'tool', 'item', 'effect', 'skill'];

const TYPOS: Array<[string, string, string, Severity]> = [
  ['location', 'return locations.Celar.name;', 'Celar', 'error'],
  ['item', 'return items.Torhc.name;', 'Torhc', 'error'],
  ['Currency', 'return currencies.Glod.name;', 'Glod', 'error'],
  ['Effect', 'return effects.Poisned.name;', 'Poisned', 'error'],
  ['Skill', 'return skills.Trackin.name;', 'Trackin', 'error'],
  ['trait', 'return traits.Bravee.enabled;', 'Bravee', 'error'],
  ['stat', 'return stats.Vigr.value;', 'Vigr', 'error'],
  ['World Option', 'return options.Goer;', 'Goer', 'error'],
  ['placeholder', 'return placeholders.Mod.value;', 'Mod', 'error'],
  ['entity', 'return entities.Mra.name;', 'Mra', 'warning'],
  ['dictionary', 'return dictionaries.Faun.name;', 'Faun', 'warning'],
  ['Body', 'persona.body = "Wolf from"; return 0;', 'Wolf from', 'error'],
  ['Media Entry', 'entities.Mara.image = "Harbr"; return 0;', 'Harbr', 'warning'],
  ['compared Body', 'return persona.body?.name === "Wolf from";', 'Wolf from', 'warning'],
  ['compared location', 'return location.name === "Celar";', 'Celar', 'warning'],
  ['compared stat', 'return Object.values(stats).some((each) => each.name === "Vigr");', 'Vigr', 'warning'],
];

describe.each(HOMES)('a typo in a %s script', (home) => {
  it.each(TYPOS)('gives one %s finding at its severity', (_kind, code, typo, severity) => {
    const found = nameFindings(world(code, home));
    expect(found.map((each) => each.severity)).toEqual([severity]);
    expect(found[0].message).toContain(typo);
  });
});

describe('a typo in an entity name before its stats', () => {
  it.each(['return entities.Mra.stats.Vigor.value;', 'return entities.Mra.name + entities.Mra.stats.Vigor.value;'])(
    'gives the one stat finding: %s', (code) => {
      expect(runRules(world(code)).filter((found) => found.ruleId.startsWith('script-')).map((found) => found.ruleId)).toEqual(['script-unknown-stat']);
    },
  );
});

describe('a typo in an entity name before its stats, beside the same typo as another kind', () => {
  it('keeps the other finding', () => {
    const found = runRules(world('return items.Mra.name + entities.Mra.stats.Vigor.value;')).filter((each) => each.ruleId.startsWith('script-'));
    expect(found.map((each) => each.ruleId).sort()).toEqual(['script-unknown-stat', 'script-wrong-name']);
  });
});

describe('the row a finding opens', () => {
  it.each<[ScriptHomeKind, keyof RuleWorld, string]>([
    ['stat', 'stats', 'stats'], ['trait', 'traits', 'traits'], ['item', 'items', 'items'],
    ['effect', 'effects', 'effects'], ['skill', 'skills', 'skills'],
  ])('is the record that holds the %s script', (home, list, section) => {
    const checked = world('return items.Torhc.name;', home);
    const [found] = nameFindings(checked);
    const holder = (checked[list] as { id: string; scripts?: unknown[] }[]).find((record) => record.scripts?.length);
    expect(found.items.map((item) => item.id)).toEqual([holder?.id]);
    expect(found.items[0].section).toBe(section);
  });
});

describe('a name that exists', () => {
  it.each([
    'return location.name === "Cellar";',
    'return Object.values(entities).some((e) => e.name === "Mara");',
    'for (const e of location.present) { if (e.name === "Mara") return 1; }\nreturn 0;',
    'return locations.Cellar.name + items.Torch.name + entities.Mara.name;',
  ])('gives no finding: %s', (code) => {
    expect(nameFindings(world(code))).toEqual([]);
  });
});

describe('`owner` in a script whose holder only play knows', () => {
  const held: ScriptHomeKind[] = ['item', 'effect', 'skill'];

  it.each(held)('gives no finding for names that an entity can hold: %s', (home) => {
    expect(nameFindings(world('return owner.stats.Trust.value + owner.traits.Scarred.enabled;', home))).toEqual([]);
  });

  it.each(held)('warns about a stat or trait no entity has: %s', (home) => {
    for (const [code, typo] of [['return owner.stats.Trsut.value;', 'Trsut'], ['return owner.traits.Scared.enabled;', 'Scared']]) {
      const found = nameFindings(world(code, home));
      expect(found.map((each) => each.severity)).toEqual(['warning']);
      expect(found[0].message).toContain(typo);
    }
  });

  it('names no single entity for a trait when the holder is unknown', () => {
    const [found] = nameFindings(world('return owner.traits.Scared.enabled;', 'item'));
    expect(found.message).toContain('No owner has a trait named');
  });

  it.each<[ScriptHomeKind, string]>([
    ['ownTrait', 'return owner.stats.Trsut.value;'], ['ownTrait', 'return owner.traits.Scared.enabled;'],
    ['entity', 'return owner.traits.Scared.enabled;'],
  ])('checks the owner’s names in a %s script: %s', (home, code) => {
    expect(nameFindings(world(code, home))).toHaveLength(1);
  });

  it('still calls a world script’s owner an error', () => {
    expect(nameFindings(world('return owner.stats.Trust.value;')).map((each) => each.severity)).toEqual(['error']);
  });
});

describe('a name that two records share', () => {
  const shared = (code: string): RuleWorld => {
    const base = world(code);
    const twice = <T extends { id: string }>(list: T[] | undefined) => [...list ?? [], ...(list ?? []).map((row) => ({ ...row, id: `${row.id}-again` }))];
    return { ...base, entities: twice(base.entities), items: twice(base.items), stats: twice(base.stats), placeholders: twice(base.placeholders) };
  };

  it.each(['return items.Torch.name;', 'return entities.Mara.name;', 'return placeholders.Mood.value;', 'return Object.values(stats)[0].name === "Vigor";'])(
    'is no wrong name: %s', (code) => {
      expect(nameFindings(shared(code))).toEqual([]);
    },
  );

  it('is no wrong name for a child that a placeholder member hides', () => {
    const base = world('return placeholders.Mood.value;');
    const [mood, ...rest] = base.placeholders ?? [];
    const child = { id: 'hidden', name: 'value', values: [{ id: 'hidden-value', text: 'plain' }] };
    const parent = { ...mood, values: [{ id: 'chip', text: '{{ph:hidden:world:p1}}' }] };
    expect(nameFindings({ ...base, placeholders: [parent, child, ...rest] })).toEqual([]);
  });
});

describe('the findings of one script', () => {
  it('counts them in the collapsed row of each rule', () => {
    const groups = groupFindings(runRules(world('return [items.Torhc.name, items.Lantren.name, location.name === "Celar", location.name === "Atic"];')));
    const summaries = groups.filter((group) => NAME_RULES.has(group.ruleId)).map((group) => group.headline);
    expect(summaries.sort()).toEqual(['2 names in scripts may be unknown', '2 unknown names in scripts']);
  });

  it('keys a name that fits an entity or a location as the entity', () => {
    const found = nameFindings(world('instance.moveTo("Mra");', 'item'));
    expect(found.map(findingIdentity)).toEqual([expect.stringContaining('entity:Mra')]);
  });
});

describe('dismissal', () => {
  it('keeps a stat key finding dismissed under the identity it had before this rule set', () => {
    const found = nameFindings(world('return stats.Vigr.value;', 'stat'));
    expect(found.map(findingIdentity)).toEqual(['script-unknown-stat|vigor']);
  });

  it('dismisses one of two names in a script and leaves the other', () => {
    const found = nameFindings(world('return items.Torhc.name + items.Swrd.name;'));
    expect(found).toHaveLength(2);
    const state = withDismissed(EMPTY_BENCH_STATE, [found[0]]);
    const { live, dismissed } = partitionFindings(found, state);
    expect(dismissed.map((each) => each.message)).toEqual([found[0].message]);
    expect(live.map((each) => each.message)).toEqual([found[1].message]);
  });

  it('gives one finding for a name a script writes twice', () => {
    expect(nameFindings(world('return items.Torhc.name + items.Torhc.name;'))).toHaveLength(1);
  });
});

describe('a built-in object method on options', () => {
  it('gives no finding, and a typo still does', () => {
    expect(nameFindings(world('return options.hasOwnProperty("Gore");'))).toEqual([]);
    expect(nameFindings(world('return options.Gorre;'))).toHaveLength(1);
  });
});

describe('the bundled worlds', () => {
  const bundled = import.meta.glob<{ default: RuleWorld }>('../../defaultworlds/*.json', { eager: true });

  it.each(Object.entries(bundled))('give no name finding: %s', (_path, { default: shipped }) => {
    expect(nameFindings(shipped)).toEqual([]);
  });

  it('give no editor mark in the Skill scripts that read their user’s stats', () => {
    // A bundled world's JSON is wider than the card world's type, and the readers take only its lists.
    const drone = bundled['../../defaultworlds/drone.json'].default as unknown as CodeCardWorld;
    const card = { ...drone, placeholders: allPlaceholders(drone as never), placeholderOwners: placeholderOwners(drone as never) };
    const optionsOf = scriptBoxOptions(statCodeOwners(card as never), card, statBoxLookups(card));
    const boxes = [...itemScriptBoxes(card), ...effectScriptBoxes(card), ...skillScriptBoxes(card)];
    expect(boxes.filter((box) => box.code.includes('owner.stats')).length).toBeGreaterThanOrEqual(3);
    expect(boxes.flatMap((box) => codeDiagnostics(box.code, optionsOf.held(box)))).toEqual([]);
  });
});
