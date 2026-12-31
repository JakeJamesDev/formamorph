import { describe, expect, it } from 'vitest';
import { allRows, readRow, ROW_IDS, TABLE_WORLD, WORLD_PLACEHOLDERS, WORLD_STATS, worldWithCode } from '@/test/scriptNameTable';
import type { CodeCardItem } from './codeCards';
import { statBoxLookup } from './codeWorldLookup';
import type { ScriptNameKind } from './statCodeResolver';
import { statCodeOwners } from './statCodeTargets';

/** The shared table through Find All Uses. */

/** The item a kind's Find All Uses searches for. Null = the kind has no Find All Uses. */
const ITEMS: Record<ScriptNameKind, ((id: string) => CodeCardItem) | null> = {
  stat: (statId) => ({ kind: 'stat', statId, ...(statId === 'trust' && { entityId: 'mara' }) }),
  trait: (traitId) => ({ kind: 'trait', traitId }),
  placeholder: (placeholderId) => ({ kind: 'placeholder', placeholderId }),
  entity: (entityId) => ({ kind: 'entity', entityId }),
  dictionary: (dictionaryId) => ({ kind: 'dictionary', dictionaryId }),
  location: (locationId) => ({ kind: 'location', locationId }),
  worldOption: (optionId) => ({ kind: 'worldOption', optionId }),
  currency: (currencyId) => ({ kind: 'currency', currencyId }),
  effect: (effectId) => ({ kind: 'effect', effectId }),
  dictionaryEntry: null, item: null, skill: null,
  body: null, equipSlot: null, opening: null, mediaEntry: null, layer: null,
};

/** Rows that Find All Uses does not list yet (ticket 07). */
const NOT_YET = new Set(['stat through a variable', 'trait in backticks', 'trait with an escaped quote', 'name in the options map', 'compare the purchase currency']);

describe('Find All Uses', () => {
  it.each(allRows().filter(({ row }) => !row.noUses))('$row.id', ({ kind, row }) => {
    const { code, from } = readRow(row);
    const world = worldWithCode(code, row.home);
    const owners = statCodeOwners({ ...world, placeholders: WORLD_PLACEHOLDERS });
    const lookup = statBoxLookup(owners, { owner: null, timing: 'after', self: WORLD_STATS[0] }, world);
    const lines = lookup.uses(ITEMS[kind]!(ROW_IDS[row.name])).map((use) => use.line);
    // A row that starts to be listed leaves the list above.
    expect(lines).toEqual(NOT_YET.has(row.id) ? [] : [code.slice(0, from).split('\n').length]);
  });

  it('lists nothing while no script names the item', () => {
    const owners = statCodeOwners({ ...TABLE_WORLD, placeholders: WORLD_PLACEHOLDERS });
    const lookup = statBoxLookup(owners, { owner: null, timing: 'after', self: WORLD_STATS[0] }, TABLE_WORLD);
    expect(lookup.uses({ kind: 'trait', traitId: 'brave' })).toEqual([]);
  });
});
