/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { TABLE_WORLD, WORLD_PLACEHOLDERS, worldWithCode, type ScriptHomeKind } from '@/test/scriptNameTable';
import { codeCard, type CodeCard, type CodeCardItem } from './codeCards';
import { statBoxLookup, statBoxLookups, traitBoxSelf, type CodeCardWorld } from './codeWorldLookup';
import { cardWorldNames, statBoxAnalysisOptions } from './statCodeBoxOptions';
import { scriptSurface, WORLD_SCRIPT_SURFACE } from './statCodeSurface';
import { statCodeOwners } from './statCodeTargets';
import { runTestCode, type StatCodeWorld } from './statCodeTestRun';
import { toolScriptSurface } from './tools/toolScriptSurface';
import type { CodeSurface } from './codeSurface';
import type { Currency, CurrencyBacking, Entity, Item, Stat, StatGroup, WorldOption } from '@/types';

const stat = (id: string, name: string, extra: Partial<Stat> = {}): Stat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 1, regen: 0, descriptors: [], ...extra });
const item = (id: string, name: string): Item => ({ id, name }) as Item;
const currency = (id: string, name: string, backing: CurrencyBacking): Currency => ({ id, name, backing });
const flag = { shownToPlayer: true, midGame: true };
const choice = (id: string, name: string, values: string[], extra: Partial<Extract<WorldOption, { type: 'choice' }>> = {}): WorldOption =>
  ({ id, name, type: 'choice', values: values.map((value) => ({ id: value.toLowerCase(), name: value })), default: values[0]?.toLowerCase() ?? '', ...flag, ...extra });

interface Given {
  options?: WorldOption[];
  currencies?: Currency[];
  stats?: Stat[];
  statGroups?: StatGroup[];
  entities?: Entity[];
  items?: Item[];
  surface?: CodeSurface;
}

function setup(given: Given) {
  const lists = {
    stats: [stat('probe', 'Probe'), ...given.stats ?? []], statGroups: given.statGroups ?? [], traits: [], traitGroups: [],
    entities: given.entities ?? [], entityGroups: [], placeholders: [], placeholderGroups: [], dictionaries: [], locations: [],
    items: given.items ?? [], currencies: given.currencies ?? [], options: given.options ?? [],
  };
  const world = lists as unknown as CodeCardWorld;
  const sandboxWorld = lists as unknown as StatCodeWorld;
  // The lazy lookup the editor's boxes use.
  const lookup = statBoxLookups(world)({ owner: null, timing: 'after', self: traitBoxSelf('', '') });
  const options = statBoxAnalysisOptions(cardWorldNames(world), {
    selfName: '', surface: given.surface ?? scriptSurface(WORLD_SCRIPT_SURFACE, 'after'), lookup,
  });
  return {
    /** The card for the name under the caret `|`. */
    card: (doc: string): CodeCard | null => codeCard(doc.replace('|', ''), doc.indexOf('|'), options),
    async reads(code: string): Promise<unknown> {
      const home = { kind: 'globalStat', stat: lists.stats[0] } as const;
      const report = await runTestCode(code, 'after', home, sandboxWorld);
      expect(report.error).toBeNull();
      return report.value;
    },
  };
}

const rows = (card: CodeCard | null) => card?.rows?.map((row) => `${row.label}: ${row.value}`);
const values = (card: CodeCard | null) => card?.allowedValues?.values.map((value) => value.text);

// Loads the sandbox engine once.
beforeAll(async () => { await setup({}).reads('return 1;'); });

describe('a World Option card', () => {
  it('shows every row of a choice, and the player’s description', () => {
    const tone = choice('t', 'Tone', ['Grim', 'Light'], { default: 'light', shownToPlayer: false, midGame: false, playerDescription: 'How dark.' });
    const card = setup({ options: [tone] }).card('return options.Tone|;');
    expect(card?.signature).toEqual({ kind: 'worldOption', path: 'options.Tone', type: 'string' });
    expect(card?.description).toBe('How dark.');
    expect(rows(card)).toEqual(['Type: Choice', 'Default: Light', 'Shown to Player: No', 'Changeable During Play: No']);
    expect(values(card)).toEqual(['Grim', 'Light']);
    expect(card?.item).toEqual({ kind: 'worldOption', optionId: 't' });
  });

  it('leaves out what a choice holds at its default, and reads a lost default as the first value', () => {
    const card = setup({ options: [choice('t', 'Tone', ['Grim', 'Light'], { default: 'gone' })] }).card('return options.Tone|;');
    expect(card?.description).toBeUndefined();
    expect(rows(card)).toEqual(['Type: Choice', 'Default: Grim']);
  });

  it('cuts a long value list', () => {
    const many = Array.from({ length: 15 }, (_, i) => `V${i}`);
    const card = setup({ options: [choice('t', 'Tone', many)] }).card('return options.Tone|;');
    expect(values(card)).toEqual(many.slice(0, 12));
    expect(card?.allowedValues?.more).toBe(3);
  });

  it('shows neither Default nor Allowed Values for a choice with no values', () => {
    const card = setup({ options: [choice('t', 'Tone', [])] }).card('return options.Tone|;');
    expect(rows(card)).toEqual(['Type: Choice']);
    expect(card?.allowedValues).toBeUndefined();
  });

  it('lists true and false for an on/off Option', () => {
    const card = setup({ options: [{ id: 'g', name: 'Gore', type: 'boolean', default: false, ...flag }] }).card('return options.Gore|;');
    expect(card?.signature.type).toBe('boolean');
    expect(rows(card)).toEqual(['Type: On or Off', 'Default: false']);
    expect(values(card)).toEqual(['true', 'false']);
  });

  it('shows a number’s bounds low first, its Step, and the Default on the step grid', () => {
    const card = setup({ options: [{ id: 'n', name: 'Days', type: 'number', min: 10, max: 0, step: 2, default: 3, ...flag, midGame: false }] })
      .card('return options.Days|;');
    expect(card?.signature.type).toBe('number');
    expect(rows(card)).toEqual(['Type: Number', 'Default: 4', 'Range: 0 – 10', 'Step: 2', 'Changeable During Play: No']);
    expect(card?.allowedValues).toBeUndefined();
  });

  it.each([
    ['on/off', { type: 'boolean', default: true }, ['Type: On or Off', 'Default: true']],
    ['number', { type: 'number', min: 0, max: 8, step: 4, default: 4 }, ['Type: Number', 'Default: 4', 'Range: 0 – 8', 'Step: 4']],
  ])('shows every row of the %s type', (_, typed, own) => {
    const option = { id: 'o', name: 'Days', ...typed, shownToPlayer: false, midGame: false, playerDescription: 'Why.' } as WorldOption;
    const card = setup({ options: [option] }).card('return options.Days|;');
    expect(card?.description).toBe('Why.');
    expect(rows(card)).toEqual([...own, 'Shown to Player: No', 'Changeable During Play: No']);
  });

  it('leaves a step of 1 out', () => {
    const card = setup({ options: [{ id: 'n', name: 'Days', type: 'number', min: 0, max: 5, default: 1, ...flag }] }).card('return options.Days|;');
    expect(rows(card)).toEqual(['Type: Number', 'Default: 1', 'Range: 0 – 5']);
  });

  it('is Writable in a world script and Read-Only in a user Tool script', () => {
    const options = [choice('t', 'Tone', ['Grim'])];
    expect(setup({ options }).card('return options.Tone|;')?.access).toBe('writable');
    expect(setup({ options, surface: toolScriptSurface([]) }).card('return options.Tone|;')?.access).toBe('readOnly');
  });

  it('gives a Preset and an unknown name no card', () => {
    const preset = { id: 'p', name: 'Hard', type: 'preset', values: [], default: '', ...flag } as unknown as WorldOption;
    const world = setup({ options: [preset] });
    expect(world.card('return options.Hard|;')).toBeNull();
    expect(world.card('return options.Typo|;')).toBeNull();
  });

  it('describes the later of two names, which is the one the sandbox reads', async () => {
    const world = setup({ options: [choice('a', 'Tone', ['Grim']), choice('b', 'Tone', ['Light'])] });
    expect(await world.reads('return options.Tone === "Light" ? 2 : 1;')).toBe(2);
    const card = world.card('return options.Tone|;');
    expect(card?.item).toEqual({ kind: 'worldOption', optionId: 'b' });
    expect(rows(card)?.at(-1)).toBe('Same Name: 2 World Options');
    expect(card?.playDecides).toBeUndefined();
  });
});

describe('a Currency card', () => {
  const gold = (backing: CurrencyBacking) => currency('g', 'Gold', backing);
  const card = (given: Given) => setup(given).card('return currencies.Gold|;');

  it('shows a global stat that backs it, and Default on the first Currency', () => {
    const shown = card({ stats: [stat('grit', 'Grit')], currencies: [gold({ kind: 'stat', statId: 'grit' })] });
    expect(shown?.signature).toEqual({ kind: 'currency', path: 'currencies.Gold', type: 'Currency' });
    expect(rows(shown)).toEqual(['Type: Stat', 'Stat: Grit', 'Default: Yes']);
    expect(shown?.item).toEqual({ kind: 'currency', currencyId: 'g' });
    expect(shown?.access).toBeUndefined();
  });

  it('names the entity whose stat backs it, or that the stat is a Blueprint stat', () => {
    const tom: Entity = { id: 'tom', name: 'Tom', persona: true, stats: [stat('grit', 'Grit')] };
    expect(rows(card({ entities: [tom], currencies: [gold({ kind: 'stat', statId: 'grit' })] }))?.[1]).toBe('Stat: Grit (Tom)');
    const linked = card({
      statGroups: [{ id: 'sheet', name: 'Sheet', system: 'blueprints' } as StatGroup],
      stats: [stat('grit', 'Grit', { groupId: 'sheet' })],
      currencies: [gold({ kind: 'stat', statId: 'grit' })],
    });
    expect(rows(linked)?.[1]).toBe('Stat: Grit (Blueprint stat)');
  });

  it('names each item that backs it with its worth, and leaves out a deleted one', () => {
    const shown = card({
      items: [item('c', 'Copper Coin'), item('s', 'Silver Coin')],
      currencies: [
        currency('x', 'Scrip', { kind: 'name' }),
        gold({ kind: 'items', items: [{ itemId: 'c', worth: 1 }, { itemId: 'gone', worth: 5 }, { itemId: 's', worth: 10 }] }),
      ],
    });
    expect(rows(shown)).toEqual(['Type: Items', 'Items: Copper Coin: 1, Silver Coin: 10']);
  });

  it.each([
    ['a deleted stat', { kind: 'stat', statId: 'gone' } as const, 'Type: Stat'],
    ['only deleted items', { kind: 'items', items: [{ itemId: 'gone', worth: 1 }] } as const, 'Type: Items'],
    ['an empty item list', { kind: 'items', items: [] } as const, 'Type: Items'],
    ['a name only', { kind: 'name' } as const, 'Type: Name Only'],
  ])('shows the Type alone for %s', (_, backing, type) => {
    expect(rows(card({ currencies: [gold(backing as CurrencyBacking)] }))).toEqual([type, 'Default: Yes']);
  });

  it('gives an unknown name no card', () => {
    expect(setup({ currencies: [gold({ kind: 'name' })] }).card('return currencies.Typo|;')).toBeNull();
  });

  it('describes the later of two names, which is the one the sandbox reads', async () => {
    const world = setup({ currencies: [gold({ kind: 'name' }), currency('h', 'Gold', { kind: 'items', items: [] })] });
    expect(await world.reads('return currencies.Gold.id === "h" ? 2 : 1;')).toBe(2);
    const shown = world.card('return currencies.Gold|;');
    expect(shown?.item).toEqual({ kind: 'currency', currencyId: 'h' });
    expect(rows(shown)).toEqual(['Type: Items', 'Same Name: 2 currencies']);
  });
});

// A new item kind without a case here fails the typecheck.
const CARD_PATHS: Record<CodeCardItem['kind'], string> = {
  stat: 'stats.Vigor', trait: 'traits.Brave', placeholder: 'placeholders.Mood', entity: 'entities.Mara',
  dictionary: 'dictionaries.Fauna', location: 'locations.Cellar', worldOption: 'options.Gore', currency: 'currencies.Gold', effect: 'effects.Poisoned', item: 'items.Torch', skill: 'skills.Tracking',
  body: 'persona.body.name === "Wolf form"', equipSlot: 'persona.items[0].slot === "Left Hand"',
};

describe('Find All Uses', () => {
  const homes: ScriptHomeKind[] = ['world', 'tool', 'item', 'effect', 'skill', 'stat', 'trait', 'entity'];
  const kinds = [
    ['options.Gore', { kind: 'worldOption', optionId: 'gore' }],
    ['currencies.Gold', { kind: 'currency', currencyId: 'gold' }],
  ] as const;

  it.each(homes.flatMap((home) => kinds.map(([path, item]) => ({ home, path, item }))))('lists $path in a script of the $home home', ({ home, path, item }) => {
    const world = worldWithCode(`return 1;\nreturn ${path};`, home);
    const owners = statCodeOwners({ ...world, placeholders: WORLD_PLACEHOLDERS });
    const lookup = statBoxLookup(owners, { owner: null, timing: 'after', self: traitBoxSelf('', '') }, world);
    expect(lookup.uses(item).map((use) => use.line)).toEqual([2]);
  });
});

describe('a host with no world lists', () => {
  it.each(['options.Tone', 'currencies.Gold'])('shows the signature of %s with nothing to open', (path) => {
    const options = statBoxAnalysisOptions(cardWorldNames(TABLE_WORLD), { selfName: '', surface: toolScriptSurface([]) });
    const code = `return ${path};`;
    const card = codeCard(code, code.length - 2, { ...options, optionNames: ['Tone'] });
    expect(card?.signature.path).toBe(path);
    expect(card?.rows).toBeUndefined();
    expect(card?.item).toBeUndefined();
  });
});

describe('every item kind', () => {
  it.each(Object.entries(CARD_PATHS))('has a card that names its %s', (kind, path) => {
    const owners = statCodeOwners({ ...TABLE_WORLD, placeholders: WORLD_PLACEHOLDERS });
    const lookup = statBoxLookup(owners, { owner: null, timing: 'after', self: traitBoxSelf('', '') }, TABLE_WORLD);
    const options = statBoxAnalysisOptions(cardWorldNames(TABLE_WORLD), { selfName: '', surface: scriptSurface(WORLD_SCRIPT_SURFACE, 'after'), lookup });
    const code = `return ${path};`;
    expect(codeCard(code, code.length - 2, options)?.item?.kind).toBe(kind);
  });
});
