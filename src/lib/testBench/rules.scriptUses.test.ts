import { describe, expect, it } from 'vitest';
import { phValues } from '@/test/placeholderValues';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { applyRuleFix, groupFindings, runRules, type RuleWorld } from './rules';
import type { Placeholder, Script, Stat, Tool, WorldOverview } from '@/types';

const placeholder = (id: string, name: string): Placeholder => ({ id, name, values: phValues(['a', 'b']) });
const script = (code: string, over: Partial<Script> = {}): Script => ({ id: `s ${code}`, timing: 'after', code, ...over });
const reads = (name: string) => `return placeholders.${name}.value;`;
const stat = (over: Partial<Stat>): Stat => ({
  id: 'stat', name: 'Grit', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], ...over,
});
const tool = (code: string): Tool => ({
  id: 'tool', name: 'Weigh', description: '', params: [], handler: { kind: 'script', code }, emptyResult: '', offeredTo: [],
});
/** An Enabled gate that never holds. */
const OFF: Pick<Stat, 'enabledWhen'> = { enabledWhen: [{ all: [{ kind: 'opening', openings: [] }] }] };

const base = (over: Partial<RuleWorld> = {}): RuleWorld => ({
  worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: 'Narrate.' } as WorldOverview,
  stats: [], locations: [], entities: [], traits: [], statUpdates: [], dictionaries: [],
  placeholders: [placeholder('hue', 'Hue')],
  ...over,
});

const found = (world: RuleWorld, rule: string) => runRules(world).filter((f) => f.ruleId === rule);
const unused = (world: RuleWorld) => found(world, 'placeholder-unused');
const ids = (world: RuleWorld) => allPlaceholders(world).map((p) => p.id);
const fixed = (world: RuleWorld) => ids(applyRuleFix(world, 'placeholder-unused'));

const blueprintStats = {
  statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' as const }],
  stats: [stat({ id: 'original', name: 'Trust', groupId: 'sbp' })],
};

const boxes: Array<[string, Partial<RuleWorld>]> = [
  ['the world', { scripts: [script(reads('Hue'))] }],
  ['a gated-off stat', { stats: [stat({ ...OFF, scripts: [script(reads('Hue'))] })] }],
  ['a trait', { traits: [{ id: 't', name: 'Sworn', modifiers: [], scripts: [script(reads('Hue'))] }] }],
  ['an item', { items: [{ id: 'i', name: 'Lamp', modifiers: [], equipRequires: [], scripts: [script(reads('Hue'), { timing: 'used' })] }] }],
  ['an Effect', { effects: [{ id: 'f', name: 'Chill', description: '', duration: { kind: 'instant' }, modifiers: [], tags: [], scripts: [script(reads('Hue'), { timing: 'eachTurn' })] }] }],
  ['a Skill', { skills: [{ id: 'k', name: 'Dive', description: '', target: 'self', rows: [], scripts: [script(reads('Hue'), { timing: 'used' })] }] }],
  ['a World Tool that no prompt offers', { tools: [tool(reads('Hue'))] }],
  ['a stat Link', {
    ...blueprintStats,
    entities: [{
      id: 'e', name: 'Molly', statLinks: [{
        id: 'l', originalId: 'original', kind: 'stat', originalName: 'Trust', groupId: null,
        overrides: { original: { scripts: { value: [script(reads('Hue'))], blueprint: [] } } },
      }],
    }],
  }],
  ['a trait Link', {
    traits: [{ id: 'howl', name: 'Howl', modifiers: [] }],
    entities: [{
      id: 'e', name: 'Molly', traitLinks: [{
        id: 'l', originalId: 'howl', kind: 'trait', originalName: 'Howl', groupId: null,
        overrides: { howl: { scripts: { value: [script(reads('Hue'))], blueprint: [] } } },
      }],
    }],
  }],
];

describe('World Doctor on a placeholder a script names', () => {
  it.each(boxes)('keeps it where the script sits on %s', (_box, over) => {
    const world = base(over);
    expect(unused(world)).toEqual([]);
    expect(fixed(world)).toEqual(['hue']);
  });

  it('protects every placeholder of the name, whoever owns it', () => {
    const world = base({
      entities: [{ id: 'e', name: 'Molly', placeholders: [placeholder('mollys', 'Hue')] }],
      scripts: [script(reads('Hue'))],
    });
    expect(fixed(world)).toEqual(['hue', 'mollys']);
  });

  it('does not count a name in a comment or in plain text', () => {
    const world = base({ scripts: [script('// placeholders.Hue\nreturn "placeholders.Hue Hue";')] });
    expect(unused(world)).toHaveLength(1);
    expect(fixed(world)).toEqual([]);
  });

  it('raises no pinned-but-unplaced warning', () => {
    const pinned = base({ traits: [{ id: 't', name: 'Sworn', modifiers: [], placeholderPins: [{ placeholderId: 'hue', value: 'a' }] }] });
    expect(found(pinned, 'placeholder-pinned-unused')).toHaveLength(1);
    expect(found({ ...pinned, scripts: [script(reads('Hue'))] }, 'placeholder-pinned-unused')).toEqual([]);
  });
});

/** A stat Link and a trait Link whose originals the world no longer has, each holding its own script. */
const stranded: Array<[string, (code: string) => Partial<RuleWorld>, string]> = [
  ['stat Link', (code) => ({
    entities: [{
      id: 'e', name: 'Molly', statLinks: [{
        id: 'l', originalId: 'gone', kind: 'stat', originalName: 'Trust', groupId: null,
        overrides: { gone: { scripts: { value: [script(code)], blueprint: [] } } },
      }],
    }],
  }), '“Fix” is off because “Molly · After the AI” can read any placeholder'],
  ['trait Link', (code) => ({
    entities: [{
      id: 'e', name: 'Molly', traitLinks: [{
        id: 'l', originalId: 'gone', kind: 'trait', originalName: 'Howl', groupId: null,
        overrides: { gone: { scripts: { value: [script(code)], blueprint: [] } } },
      }],
    }],
  }), '“Fix” is off because “Molly · After the AI” can read any placeholder'],
];

describe('a script on a Link whose original is gone', () => {
  it.each(stranded)('protects a name from a %s', (_kind, over) => {
    const world = base(over(reads('Hue')));
    expect(unused(world)).toEqual([]);
    expect(fixed(world)).toEqual(['hue']);
  });

  it.each(stranded)('withholds Fix from a %s and names the entity', (_kind, over, line) => {
    const world = base(over('return placeholders[self.name];'));
    expect(unused(world)[0].fixOff).toBe(line);
    expect(fixed(world)).toEqual(['hue']);
  });
});

describe('World Doctor where a script can read any placeholder', () => {
  it('names a live Link’s script once', () => {
    const world = base({
      ...blueprintStats,
      entities: [{
        id: 'e', name: 'Molly', statLinks: [{
          id: 'l', originalId: 'original', kind: 'stat', originalName: 'Trust', groupId: null,
          overrides: { original: { scripts: { value: [script('return placeholders[self.name];', { name: 'Sway' })], blueprint: [] } } },
        }],
      }],
    });
    expect(unused(world)[0].fixOff).toBe('“Fix” is off because “Sway” (After the AI) on “Trust” of “Molly” can read any placeholder');
  });

  const open = 'return placeholders[self.name];';
  const two = { placeholders: [placeholder('hue', 'Hue'), placeholder('tint', 'Tint')] };

  it('keeps the findings, offers no Fix and names the scripts that block it', () => {
    const world = base({ ...two, scripts: [script(open, { name: 'Weather' }), script(reads('Hue'), { name: 'Calm' })] });
    const [row] = groupFindings(unused(world));
    expect(row.findings).toHaveLength(1);
    expect(row.fixable).toBe(false);
    expect(row.fixOff).toBe('“Fix” is off because “Weather” (After the AI) on the world can read any placeholder');
    expect(applyRuleFix(world, 'placeholder-unused')).toBe(world);
  });

  it('names a script by its owner, and a Tool once', () => {
    const world = base({
      entities: [{ id: 'e', name: 'Molly', stats: [stat({ scripts: [script(open, { name: 'Sway' })] })] }],
      tools: [tool(open)],
    });
    expect(unused(world)[0].fixOff).toBe(
      '“Fix” is off because “Sway” (After the AI) on “Grit” of “Molly” and “Weigh · Before the AI” can read any placeholder');
  });

  it('names the first three scripts and counts the rest', () => {
    const world = base({ scripts: ['One', 'Two', 'Three', 'Four', 'Five'].map((name) => script(`${open} // ${name}`, { name })) });
    expect(unused(world)[0].fixOff).toContain('“Three” (After the AI) on the world and 2 more can read');
    expect(unused(world)[0].fixOff).not.toContain('Four');
  });

  it('withholds Fix for a script that does not parse', () => {
    const world = base({ scripts: [script('return (1 +;')] });
    expect(groupFindings(unused(world))[0].fixable).toBe(false);
    expect(fixed(world)).toEqual(['hue']);
  });
});

describe('a Fix that writes placeholders back', () => {
  it.each([
    ['the world', {}],
    ['an entity', { entities: [{ id: 'e', name: 'Molly', placeholders: [placeholder('x', 'Own')] }] }],
    ['an item', { items: [{ id: 'i', name: 'Lamp', modifiers: [], equipRequires: [], placeholders: [placeholder('x', 'Own')] }] }],
    ['a dictionary', { dictionaries: [{ id: 'b', name: 'Lore', entries: [], placeholders: [placeholder('x', 'Own')] }] }],
  ] satisfies Array<[string, Partial<RuleWorld>]>)('deletes an unused placeholder from %s', (_list, over) => {
    const after = applyRuleFix(base(over), 'placeholder-unused');
    expect(ids(after)).toEqual([]);
    expect(unused(after)).toEqual([]);
  });

  it('saves an item’s list from the self-pin Fix', () => {
    const own: Placeholder = { id: 'x', name: 'Own', values: [{ id: 'v', text: 'a', pins: [{ placeholderId: 'x', value: 'a' }] }] };
    const world = base({ items: [{ id: 'i', name: 'Lamp', modifiers: [], equipRequires: [], placeholders: [own] }] });
    const after = applyRuleFix(world, 'placeholder-pin-self');
    expect(after.items?.[0].placeholders?.[0].values).toEqual([{ id: 'v', text: 'a' }]);
  });
});
