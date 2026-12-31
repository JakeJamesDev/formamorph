import { describe, expect, it } from 'vitest';
import { TABLE_WORLD, WORLD_PLACEHOLDERS, WORLD_STATS, worldWithCode, type ScriptHomeKind } from '@/test/scriptNameTable';
import type { CodeCardItem } from './codeCards';
import { statBoxLookup } from './codeWorldLookup';
import { nameEntries } from './scriptNameEntries';
import { statCodeOwners } from './statCodeTargets';

const lines = (item: CodeCardItem, code: string, home: ScriptHomeKind = 'world') => {
  const world = worldWithCode(code, home);
  const owners = statCodeOwners({ ...world, placeholders: WORLD_PLACEHOLDERS });
  return statBoxLookup(owners, { owner: null, timing: 'after', self: WORLD_STATS[0] }, world).uses(item).map((use) => use.line);
};

describe('Find All Uses where only the name module reads the line', () => {
  it('lists an item script’s own placeholder under self', () => {
    expect(lines({ kind: 'placeholder', placeholderId: 'edge' }, 'return self.placeholders.Edge.value;', 'item')).toEqual([1]);
  });

  it.each([
    ['trait', { kind: 'trait', traitId: 'scarred' }, 'e.traits.Scarred.enabled'],
    ['stat', { kind: 'stat', statId: 'trust', entityId: 'mara' }, 'e.stats.Trust.value > 1'],
    ['placeholder', { kind: 'placeholder', placeholderId: 'hair' }, 'e.placeholders.Hair.value'],
  ] as const)('lists a %s on an entity the code does not name', (_, item, read) => {
    expect(lines(item, `return location.present.some((e) => ${read});`)).toEqual([1]);
  });

  it('lists no line for text of an unknown kind', () => {
    expect(lines({ kind: 'trait', traitId: 'brave' }, 'return "Brave" === "Brave";')).toEqual([]);
  });
});

describe('the lookup from a name in text', () => {
  const entries = nameEntries(TABLE_WORLD);

  it.each([
    ['stat', 'Vigor', 'vigor'], ['trait', 'Brave', 'brave'], ['placeholder', 'Mood', 'mood'], ['entity', 'Mara', 'mara'],
    ['dictionary', 'Fauna', 'fauna'], ['dictionaryEntry', 'Wolf', 'wolf'], ['location', 'Cellar', 'cellar'],
    ['worldOption', 'Gore', 'gore'], ['item', 'Torch', 'torch'], ['currency', 'Gold', 'gold'], ['effect', 'Poisoned', 'poisoned'],
    ['skill', 'Tracking', 'tracking'], ['body', 'Wolf form', 'wolf-form'], ['equipSlot', 'Left Hand', 'left'],
  ] as const)('finds a %s', (kind, name, id) => {
    expect(entries([kind], name)).toEqual([{ kind, id }]);
  });

  it('finds an entity’s own stat and trait with the entity', () => {
    expect(entries(['stat', 'trait'], 'Trust')).toEqual([{ kind: 'stat', id: 'trust', entityId: 'mara' }]);
    expect(entries(['trait'], 'Scarred')).toEqual([{ kind: 'trait', id: 'scarred', entityId: 'mara' }]);
  });

  it('finds an Opening, a Media Entry and a Layer', () => {
    const at = nameEntries({
      ...TABLE_WORLD,
      worldOverview: {
        openings: [{ id: 'arrival', name: ' Arrival ' }],
        mediaList: { rig: { id: 'rig', name: 'Rig', kind: 'layered', layers: [{ id: 'hat', name: 'Hat' }] } },
      } as unknown as NonNullable<typeof TABLE_WORLD.worldOverview>,
    });
    expect(at(['opening', 'mediaEntry', 'layer'], 'Arrival')).toEqual([{ kind: 'opening', id: 'arrival' }]);
    expect(at(['mediaEntry'], 'Rig')).toEqual([{ kind: 'mediaEntry', id: 'rig' }]);
    expect(at(['layer'], 'Hat')).toEqual([{ kind: 'layer', id: 'hat' }]);
  });

  it('returns every entry of every kind the place takes', () => {
    const at = nameEntries({ ...TABLE_WORLD, locations: [{ ...TABLE_WORLD.locations![0], id: 'vault-place', name: 'Vault' }], entities: [{ id: 'vault-man', name: 'Vault' }] });
    expect(at(['entity', 'location'], 'Vault')).toEqual([{ kind: 'entity', id: 'vault-man' }, { kind: 'location', id: 'vault-place' }]);
  });
});

/** `lines` over the table world with `extra` laid on it. */
const linesIn = (extra: Partial<typeof TABLE_WORLD>, item: CodeCardItem, code: string, home: ScriptHomeKind = 'world') => {
  const world = { ...worldWithCode(code, home), ...extra };
  const owners = statCodeOwners(world);
  return statBoxLookup(owners, { owner: null, timing: 'after', self: WORLD_STATS[0] }, world).uses(item).map((use) => use.line);
};

const [mara, ann] = TABLE_WORLD.entities;
const devil = (id: string) => ({ id, name: "Devil's", modifiers: [] });
const devils = { entities: [{ ...mara, traits: [devil('mine')] }, { ...ann, traits: [devil('hers')] }] };

describe('Find All Uses agrees with a rename', () => {
  it('lists an escaped key only for the entry the script reads', () => {
    const code = "return entities.Mara.traits['Devil\\'s'].enabled;";
    expect(linesIn(devils, { kind: 'trait', traitId: 'mine' }, code)).toEqual([1]);
    expect(linesIn(devils, { kind: 'trait', traitId: 'hers' }, code)).toEqual([]);
  });

  it.each(['item', 'effect', 'skill'] as const)('lists owner traits and placeholders in an %s script', (home) => {
    expect(lines({ kind: 'trait', traitId: 'scarred' }, 'return owner.traits.Scarred.enabled;', home)).toEqual([1]);
    expect(lines({ kind: 'placeholder', placeholderId: 'hair' }, 'return owner.placeholders.Hair.value;', home)).toEqual([1]);
  });

  it.each([
    ['location', { kind: 'location', locationId: 'den' }, { locations: [{ ...TABLE_WORLD.locations![0], id: 'den', name: "Devil's Den" }] }, "return locations['Devil\\'s Den'].name;"],
    ['dictionary', { kind: 'dictionary', dictionaryId: 'fauna' }, { dictionaries: [{ ...TABLE_WORLD.dictionaries![0], name: "Devil's" }] }, "return dictionaries['Devil\\'s'].name;"],
    ['World Option', { kind: 'worldOption', optionId: 'gore' }, { options: [{ ...TABLE_WORLD.options![0], name: "Devil's" }] }, "return options['Devil\\'s'];"],
    ['Currency', { kind: 'currency', currencyId: 'gold' }, { currencies: [{ ...TABLE_WORLD.currencies[0], name: "Devil's" }] }, "return currencies['Devil\\'s'].name;"],
    ['entity', { kind: 'entity', entityId: 'mara' }, { entities: [{ ...mara, name: "Devil's" }, ann] }, "return entities['Devil\\'s'].name;"],
    ['placeholder', { kind: 'placeholder', placeholderId: 'mood' }, { placeholders: [{ ...WORLD_PLACEHOLDERS[0], name: "Devil's" }] }, "return placeholders['Devil\\'s'].value;"],
  ] as const)('lists a %s key with an escaped quote', (_, item, extra, code) => {
    expect(linesIn(extra as Partial<typeof TABLE_WORLD>, item, code)).toEqual([1]);
  });

  it('lists compared text for a linked stat from the entity that links it', () => {
    const extra = {
      statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      stats: [{ ...WORLD_STATS[0], groupId: 'bp' }],
      entities: [{ ...mara, statLinks: [{ id: 'l', originalId: 'vigor', kind: 'stat', originalName: 'Vigor', groupId: null }] }, ann],
    } as unknown as Partial<typeof TABLE_WORLD>;
    const code = 'return Object.values(entities.Mara.stats)[0].name === "Vigor";';
    expect(linesIn(extra, { kind: 'stat', statId: 'vigor', entityId: 'mara' }, code)).toEqual([1]);
    expect(linesIn(extra, { kind: 'stat', statId: 'vigor', entityId: 'ann' }, code)).toEqual([]);
  });
});

describe('compared text in Find All Uses', () => {
  it.each([
    ['stat', { kind: 'stat', statId: 'vigor' }, { kind: 'stat', statId: 'trust' }, 'Object.values(stats)[0].name === "Vigor"'],
    ['trait', { kind: 'trait', traitId: 'brave' }, { kind: 'trait', traitId: 'scarred' }, 'Object.values(traits)[0].name === "Brave"'],
    ['placeholder', { kind: 'placeholder', placeholderId: 'mood' }, { kind: 'placeholder', placeholderId: 'hair' }, 'Object.values(placeholders)[0].name === "Mood"'],
    ['entity', { kind: 'entity', entityId: 'mara' }, { kind: 'entity', entityId: 'ann' }, 'Object.values(entities)[0].name === "Mara"'],
    ['dictionary', { kind: 'dictionary', dictionaryId: 'fauna' }, { kind: 'dictionary', dictionaryId: 'flora' }, 'Object.values(dictionaries)[0].name === "Fauna"'],
    ['location', { kind: 'location', locationId: 'cellar' }, { kind: 'location', locationId: 'attic' }, 'location.name === "Cellar"'],
  ] as const)('lists a %s by the entry that has the name, and no other', (_, named, other, read) => {
    expect(lines(named, `return ${read};`)).toEqual([1]);
    expect(lines(other, `return ${read};`)).toEqual([]);
  });

  it('lists a Blueprint placeholder when the search starts from its Copy', () => {
    const placeholders = [WORLD_PLACEHOLDERS[0], { ...WORLD_PLACEHOLDERS[0], id: 'copy', blueprintId: 'mood' }];
    const code = 'return Object.values(placeholders)[0].name === "Mood";';
    expect(linesIn({ placeholders }, { kind: 'placeholder', placeholderId: 'copy' }, code)).toEqual([1]);
  });
});

describe('a key the cards cannot read', () => {
  it.each([
    ['world', { kind: 'stat', statId: 'vigor' }, 'return stats[`Vigor`].value;', 'world'],
    ['named entity', { kind: 'stat', statId: 'trust', entityId: 'mara' }, 'return entities.Mara.stats[`Trust`].value;', 'world'],
    ['holder', { kind: 'stat', statId: 'trust', entityId: 'mara' }, 'return owner.stats[`Trust`].value;', 'item'],
  ] as const)('is listed on the %s route', (_, item, code, home) => {
    expect(lines(item, code, home)).toEqual([1]);
  });

  it('lists nothing for a name no stat or trait has', () => {
    expect(lines({ kind: 'stat', statId: 'trust', entityId: 'mara' }, 'return location.present.map((e) => e.stats.Nope);')).toEqual([]);
    expect(lines({ kind: 'trait', traitId: 'calm' }, 'return location.present.map((e) => e.traits.Scarred);')).toEqual([]);
    expect(lines({ kind: 'placeholder', placeholderId: 'edge' }, 'return location.present.map((e) => e.placeholders.Hair);')).toEqual([]);
  });

  it('lists each same-named stat that only play can choose', () => {
    const [vigor] = WORLD_STATS;
    const extra = { entities: [{ ...mara, stats: [{ ...vigor, id: 'one', name: 'Trust' }, { ...vigor, id: 'two', name: 'Trust', enabledWhen: [{ kind: 'trait', id: 'brave' }] }] }, ann] } as unknown as Partial<typeof TABLE_WORLD>;
    const code = 'return location.present.map((e) => e.stats.Trust);';
    expect(linesIn(extra, { kind: 'stat', statId: 'one', entityId: 'mara' }, code)).toEqual([1]);
    expect(linesIn(extra, { kind: 'stat', statId: 'two', entityId: 'mara' }, code)).toEqual([1]);
  });
});

describe('what the lookup counts', () => {
  const overview = (extra: object) => extra as unknown as NonNullable<typeof TABLE_WORLD.worldOverview>;

  it('counts a Blueprint placeholder and its Copy once, and no empty name', () => {
    const at = nameEntries({
      ...TABLE_WORLD,
      placeholders: [WORLD_PLACEHOLDERS[0], { ...WORLD_PLACEHOLDERS[0], id: 'copy', name: 'Old', blueprintId: 'mood' }],
      items: [{ ...TABLE_WORLD.items![0], name: '' }],
    });
    expect(at(['placeholder'], 'Mood')).toEqual([{ kind: 'placeholder', id: 'mood' }]);
    expect(at(['item'], '')).toEqual([]);
  });

  it('reads Openings of entities and locations, a dictionary with no entries, and media with no layers', () => {
    const at = nameEntries({
      ...TABLE_WORLD,
      entities: [{ ...mara, openings: [{ id: 'hers', name: 'Hello' }] }] as unknown as typeof TABLE_WORLD.entities,
      locations: [{ ...TABLE_WORLD.locations![0], openings: [{ id: 'theirs', name: 'Down' }] }] as unknown as NonNullable<typeof TABLE_WORLD.locations>,
      dictionaries: [{ id: 'bare', name: 'Bare' }] as unknown as NonNullable<typeof TABLE_WORLD.dictionaries>,
      worldOverview: overview({ mediaList: { shot: { id: 'shot', name: 'Shot', kind: 'image' } } }),
    });
    expect(at(['opening'], 'Hello')).toEqual([{ kind: 'opening', id: 'hers' }]);
    expect(at(['opening'], 'Down')).toEqual([{ kind: 'opening', id: 'theirs' }]);
    expect(at(['dictionary', 'mediaEntry'], 'Shot')).toEqual([{ kind: 'mediaEntry', id: 'shot' }]);
    expect(at(['dictionary'], 'Bare')).toEqual([{ kind: 'dictionary', id: 'bare' }]);
  });
});

describe('the persona route and the last kinds', () => {
  it('lists a persona stat key the cards cannot read', () => {
    const extra = { entities: [mara, { ...ann, stats: [{ ...WORLD_STATS[0], id: 'grit', name: 'Grit' }] }] } as unknown as Partial<typeof TABLE_WORLD>;
    expect(linesIn(extra, { kind: 'stat', statId: 'grit', entityId: 'ann' }, 'return persona.stats[`Grit`].value;')).toEqual([1]);
    expect(linesIn(extra, { kind: 'stat', statId: 'grit', entityId: 'mara' }, 'return persona.stats[`Grit`].value;')).toEqual([]);
  });

  it('lists no trait for another trait’s name', () => {
    expect(lines({ kind: 'trait', traitId: 'calm' }, 'return Object.values(traits)[0].name === "Brave";')).toEqual([]);
  });
});

describe('an Effect name in text', () => {
  it('is listed for that Effect and no other', () => {
    const code = 'return Object.values(effects)[0].name === "Poisoned";';
    expect(lines({ kind: 'effect', effectId: 'poisoned' }, code)).toEqual([1]);
    expect(lines({ kind: 'effect', effectId: 'other' }, code)).toEqual([]);
  });
});
