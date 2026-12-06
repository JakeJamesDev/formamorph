import { describe, it, expect } from 'vitest';
import {
  WORLD_STEPS, dropEntityStartLocation, migrateEntityGlobalTargets, migrateEntityMorphBindings, migrateEntityRequirementRows, migrateEntityRoutine,
  migrateEntityStatFields, migrateEntityStatScripts, migrateEntryKeys, type WorldStepEntityClass,
} from './version';
import { migrateEntityImages } from './entityImages';
import { migrateEntityScriptText } from './scriptTextMigration';
import { migrateEntityTraitRows } from './traitRowMigration';
import { migrateEntityStatToggles } from './statToggleMigration';

type Lone = Extract<WorldStepEntityClass, { kind: 'lone' }>;

/** One record in the old shape each lone counterpart reshapes. */
const OLD_SHAPES = new Map<Lone['counterpart'], Record<string, unknown>>([
  [migrateEntryKeys, { key: 'harbor, dock', secondaryKeys: 'boat' }],
  [migrateEntityImages, { id: 'e', name: 'Mara', image: 'data:portrait' }],
  [migrateEntityRequirementRows, { id: 'e', traits: [{ id: 't', requires: [{ kind: 'trait', id: 'brave' }] }] }],
  [dropEntityStartLocation, { id: 'e', name: 'Mara', persona: true, locations: ['dock'], startingLocationId: 'dock' }],
  [migrateEntityRoutine, { id: 'e', name: 'Mara', locations: ['dock', 'inn'], presence: 'fixed', movement: 'between' }],
  [migrateEntityStatFields, { id: 'e', statLinks: [null, 'trust', { id: 'l', originalId: 'trust' }] }],
  [migrateEntityGlobalTargets, { id: 'e', traits: [{ id: 't', statChanges: [{ statId: 'rage', value: 1, type: 'max', target: 'player' }] }] }],
  [migrateEntityStatScripts, { id: 'e', stats: [{ id: 'grit', name: 'Grit', beforeCode: 'return 1;', code: 'return 2;' }] }],
  [migrateEntityScriptText, { id: 'e', name: 'Mara', stats: [{ id: 's', scripts: [{ id: 'a', timing: 'after', code: 'diary(who, "Hi.");' }] }] }],
  [migrateEntityMorphBindings, { id: 'e', stats: [{ id: 'belly', morphBindings: ['Belly'] }] }],
  [migrateEntityTraitRows, { id: 'e', traits: [{ id: 't', statChanges: [{ statId: 'rage', value: 2, type: 'max' }] }] }],
  [migrateEntityStatToggles, { id: 'e', stats: [{ id: 'rage', enabled: false }] }],
]);

const label = (run: { name: string }) => run.name;

describe('the world migration step table', () => {
  it.each(WORLD_STEPS.filter((s) => s.entity.kind === 'lone').map((s) => [label(s.run), s.entity as Lone]))(
    '%s changes its old shape when its counterpart runs alone',
    (_name, entity) => {
      const old = OLD_SHAPES.get(entity.counterpart);
      expect(old, `an old-shape fixture for ${entity.counterpart.name}`).toBeDefined();
      const before = structuredClone(old!);
      expect(entity.counterpart(structuredClone(old!))).not.toEqual(before);
    },
  );

  it.each(WORLD_STEPS.filter((s) => s.entity.kind === 'worldOnly').map((s) => [label(s.run), s.entity]))(
    '%s carries a reason',
    (_name, entity) => {
      expect(entity.kind === 'worldOnly' && entity.reason.trim()).toBeTruthy();
    },
  );

  it('names the world part of each lone step that does world work too', () => {
    const withWorldPart = WORLD_STEPS.flatMap((s) => (s.entity.kind === 'lone' && s.entity.worldPart?.trim() ? [label(s.run)] : []));
    expect(withWorldPart).toEqual([
      'migrateEntityRoutines', 'migrateStatLists', 'migrateGlobalScope', 'migrateStatScripts',
      'migrateWorldScriptText', 'migrateTraitRows', 'migrateStatToggles',
    ]);
  });
});
