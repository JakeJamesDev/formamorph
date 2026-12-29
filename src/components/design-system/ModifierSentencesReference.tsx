import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { QuietTrashButton } from '@/components/ui/quiet-trash-button';
import { SectionTitle } from '@/components/ui/typography';
import { ItemModifiersField } from '@/managers/ItemModifiersField';
import { ModifierWorldContext, type ModifierWorld } from '@/managers/modifierWorld';
import { SkillResultsField } from '@/managers/SkillResultsField';
import type { Body, Effect, Item, Skill, SkillRow, Stat, StatTerm, Trait } from '@/types';

const WORLD: ModifierWorld = {
  statOwners: [{ id: 'hero', name: 'Hero', stats: [
    { id: 'vigor', name: 'Vigor', min: 0, max: 100, starting: 80 } as Stat, { id: 'focus', name: 'Focus', min: 0, max: 50, starting: 30 } as Stat,
    { id: 'guard', name: 'Guard', min: 0, max: 40, starting: 10 } as Stat,
  ] }],
  traitOwners: [{ id: 'hero', name: 'Hero', traits: [{ id: 'brave', name: 'Brave' } as Trait] }],
  effects: [{ id: 'tonic', name: 'Healing Tonic' } as Effect, { id: 'poison', name: 'Poison' } as Effect],
  bodies: [{ id: 'wolf', name: 'Wolf' } as Body],
  skills: [{ id: 'howl', name: 'Howl' } as Skill],
  label: (name) => name,
  traitLabel: (name) => name,
};

const ITEM: Item = {
  id: 'charm', name: 'Wolf Charm', equipRequires: [],
  modifiers: [
    { id: 'a', kind: 'stat', statId: 'vigor', facet: 'value', amount: 2, when: 'equipped' },
    { id: 'b', kind: 'trait', traitId: 'brave', when: 'equipped' },
    { id: 'f', kind: 'skill', skillId: 'howl', when: 'equipped' },
    { id: 'c', kind: 'stat', statId: 'focus', facet: 'max', amount: 5, when: 'owned' },
    { id: 'd', kind: 'effect', effectId: 'tonic', when: 'used' },
    { id: 'e', kind: 'body', pick: { kind: 'body', id: 'wolf' }, when: 'used', duration: { kind: 'time', hours: 1 } },
  ],
};

const SKILL_ROWS: SkillRow[] = [
  { id: 'a', kind: 'stat', statId: 'vigor', facet: 'value', amount: -5 },
  { id: 'b', on: 'user', kind: 'stat', statId: 'vigor', facet: 'value', amount: 5 },
  { id: 'c', kind: 'effect', effectId: 'poison', duration: { kind: 'time', hours: 1 } },
  { id: 'd', on: 'user', kind: 'removeEffects', pick: { kind: 'effect', effectId: 'poison' } },
];

const term = (id: string, of: StatTerm['of'], statId: string, multiplier: number, part: StatTerm['part'] = 'value'): StatTerm => ({ id, of, statId, part, multiplier });

const AMOUNT_ROWS: SkillRow[] = [
  { id: 'plain', kind: 'stat', statId: 'vigor', facet: 'value', amount: -20 },
  { id: 'one', kind: 'stat', statId: 'vigor', facet: 'value', amount: 20, scale: { direction: 'lower', terms: [term('a', 'user', 'focus', 0.5)] } },
  {
    id: 'several', kind: 'stat', statId: 'vigor', facet: 'value', amount: 20,
    scale: { direction: 'lower', terms: [term('a', 'user', 'focus', 0.5), term('b', 'target', 'guard', -0.25), term('c', 'target', 'vigor', 0.1, 'missing')], atLeast: 1, atMost: 40 },
  },
  { id: 'broken', kind: 'stat', statId: 'vigor', facet: 'value', amount: 20, scale: { direction: 'lower', terms: [term('a', 'user', 'focus', 0.5), term('b', 'target', 'deleted', -0.25)] } },
  { id: 'each', on: 'user', kind: 'stat', statId: 'vigor', facet: 'value', amount: 5, scale: { direction: 'raise', terms: [term('a', 'target', 'vigor', 0.1)] } },
];

const POWER_ROWS: SkillRow[] = [
  { id: 'plain', kind: 'effect', effectId: 'poison' },
  { id: 'one', kind: 'effect', effectId: 'poison', power: 1, scale: { terms: [term('a', 'user', 'focus', 0.02)] } },
  {
    id: 'several', kind: 'effect', effectId: 'poison', power: 1,
    scale: { terms: [term('a', 'user', 'focus', 0.02), term('b', 'target', 'guard', -0.05)], atLeast: 0.5, atMost: 3 },
  },
  { id: 'broken', kind: 'effect', effectId: 'poison', power: 1, scale: { terms: [term('a', 'user', 'deleted', 0.02)] } },
  { id: 'strongest', on: 'user', kind: 'effect', effectId: 'tonic', power: 1, scale: { terms: [term('a', 'target', 'vigor', 0.01)] } },
];

/** A Skill that reaches every enemy, so a row on the user that reads the target's stat says what lands. */
const SCALING = { manyTargets: true };

/** An item's Modifiers and a Skill's results as sentences on a fixed world, in local state: each token opens its own
 *  editor. */
export function ModifierSentencesReference() {
  const [item, setItem] = useState(ITEM);
  const [rows, setRows] = useState<readonly SkillRow[]>(SKILL_ROWS);
  const [amounts, setAmounts] = useState<readonly SkillRow[]>(AMOUNT_ROWS);
  const [powers, setPowers] = useState<readonly SkillRow[]>(POWER_ROWS);
  return (
    <Card role="region" aria-labelledby="modifier-sentences-reference-title" className="min-w-0">
      <CardHeader>
        <CardTitle id="modifier-sentences-reference-title" className="text-heading">Modifier Sentences Reference</CardTitle>
        <CardDescription>Click a token to edit that part, a When to move the row, or Add a modifier to pick a When and a kind. In a Skill, click the lead to switch between target and user. Click a scaled amount or power to edit its stats</CardDescription>
      </CardHeader>
      <CardContent className="max-w-2xl space-y-6">
        <ModifierWorldContext.Provider value={WORLD}>
          <ItemModifiersField item={item} apply={(patch) => setItem((was) => ({ ...was, ...patch }))} />
          <SkillResultsField rows={rows} onChange={setRows} />
          <section aria-label="Scaled Amounts" className="space-y-2">
            <SectionTitle>Scaled Amounts</SectionTitle>
            <SkillResultsField rows={amounts} onChange={setAmounts} scaling={SCALING} />
          </section>
          <section aria-label="Scaled Powers" className="space-y-2">
            <SectionTitle>Scaled Powers</SectionTitle>
            <SkillResultsField rows={powers} onChange={setPowers} scaling={SCALING} />
          </section>
        </ModifierWorldContext.Provider>
      </CardContent>
    </Card>
  );
}

/** The quiet trash button at rest and disabled; hover and focus show its other states. */
export function QuietTrashButtonReference() {
  const [removed, setRemoved] = useState(0);
  return (
    <Card role="region" aria-labelledby="quiet-trash-reference-title" className="min-w-0">
      <CardHeader>
        <CardTitle id="quiet-trash-reference-title" className="text-heading">Quiet Trash Button Reference</CardTitle>
        <CardDescription>Hover to see the destructive icon, or tab to it to see the inset focus ring</CardDescription>
      </CardHeader>
      <CardContent className="flex items-center gap-4">
        <QuietTrashButton label="Remove Stat" onClick={() => setRemoved((n) => n + 1)} />
        <QuietTrashButton label="Remove Trait" disabled />
        <span className="text-helper text-muted-foreground" aria-live="polite">Removed {removed} times</span>
      </CardContent>
    </Card>
  );
}
