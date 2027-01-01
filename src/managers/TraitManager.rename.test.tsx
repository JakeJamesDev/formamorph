import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { phValues } from '@/test/placeholderValues';
import type { Entity, Placeholder, Stat, Trait, TraitGroup } from '@/types';
import { CodeRenameProvider } from '@/components/editor/CodeRenameOffer';
import TraitManager from './TraitManager';
import { boxScripts, codeAt } from '@/test/scriptFixtures';

/**
 * The panel's own wiring to the rename offer: a trait's name field has to hand the offer the name *code*
 * reads, not the text in the field. Whether the offer then rewrites correctly is covered beside the offer.
 */

const chip = encodePlaceholderToken({ id: 'p1', mode: 'world', placementId: 'v-p1' });
const beast: Placeholder = { id: 'p1', name: 'Beast', values: phValues(['Wolf', 'Bear']) };

const store: { trait: Trait; worldTraits: Trait[]; traitGroups: TraitGroup[]; entity?: Entity; stats: Stat[]; rerender: () => void } = {
  trait: { id: 't1', name: `${chip} Fury`, modifiers: [] } as unknown as Trait,
  worldTraits: [],
  traitGroups: [],
  stats: [],
  rerender: () => {},
};

vi.mock('@/contexts/GameDataContext', () => {
  const world = () => ({
    stats: store.stats,
    traits: store.entity ? store.worldTraits : [store.trait],
    traitGroups: store.traitGroups,
    entities: store.entity ? [store.entity] : [],
    locations: [],
    placeholders: [beast],
    updateTrait: (next: Trait) => {
      store.trait = next;
      store.rerender();
    },
    editEntity: (_id: string, edit: (entity: Entity) => Entity) => {
      store.entity = edit(store.entity!);
      store.rerender();
    },
    updateStat: (next: Stat) => {
      store.stats = store.stats.map((entry) => (entry.id === next.id ? next : entry));
      store.rerender();
    },
  });
  // Both readers of the one context, as the real module has.
  return { useGameData: world, useGameDataOptional: world };
});
vi.mock('@/contexts/authoredWorldStore', () => import('@/test/authoredWorldMock'));

// The real name field is a Lexical editor; a plain input over the same value and the same commit handlers
// is what this test drives.
vi.mock('@/components/prompt/PlaceholderField', () => ({
  default: (props: { label: string; value: string }) => <input readOnly aria-label={props.label} value={props.value} />,
  PlaceholderNameField: (props: {
    value: string;
    ariaLabel: string;
    onChange: (next: string) => void;
    onFocus: () => void;
    onBlur: () => void;
  }) => (
    <input
      aria-label={props.ariaLabel}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value)}
      onFocus={props.onFocus}
      onBlur={props.onBlur}
    />
  ),
}));

const Harness = () => {
  const [, setTick] = useState(0);
  store.rerender = () => setTick((n) => n + 1);
  return (
    <CodeRenameProvider>
      <TraitManager trait={store.entity?.traits?.[0] ?? store.trait} owner={store.entity} onOpenTrait={() => {}} tab="details" onTabChange={() => {}} />
      <button type="button">elsewhere</button>
    </CodeRenameProvider>
  );
};

beforeEach(() => {
  store.entity = undefined;
  store.worldTraits = [];
  store.traitGroups = [];
  store.trait = { id: 't1', name: `${chip} Fury`, modifiers: [] } as unknown as Trait;
  store.stats = [
    { id: 's1', name: 'Health', type: 'number', description: '', min: 0, max: 100, value: 0, regen: 0,
      scripts: boxScripts({ after: `return traits['Beast Fury'].enabled ? 2 : 1;` }) } as unknown as Stat,
  ];
});

describe('the trait panel’s rename offer', () => {
  it('asks about the name code reads, and rewrites it, when a chip-bearing name changes', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const field = screen.getByLabelText('Name');
    await user.click(field);
    await user.clear(field);
    await user.paste(`${chip} Rage`);
    await user.click(screen.getByRole('button', { name: 'elsewhere' }));

    expect(screen.getByText(/names the trait “Beast Fury” 1 time\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update Code' }));
    expect(codeAt(store.stats[0])).toBe(`return traits['Beast Rage'].enabled ? 2 : 1;`);
  });

  describe('on a trait an entity owns', () => {
    const trait = (id: string, name: string, groupId?: string) => ({ id, name, groupId, modifiers: [] }) as unknown as Trait;
    const CODE = `return entities.Mara.traits.Scarred.enabled && traits.Scarred?.enabled ? 2 : 1;`;

    beforeEach(() => {
      // The world has a trait of the old name and one of the new name. Neither is in Mara's map.
      store.worldTraits = [trait('w1', 'Scarred'), trait('w2', 'Marked'), trait('bp', 'Bold', 'g-bp')];
      store.traitGroups = [{ id: 'g-bp', name: 'Blueprints', parentId: null, system: 'blueprints' } as unknown as TraitGroup];
      store.entity = {
        id: 'mara', name: 'Mara', traits: [trait('t1', 'Scarred'), trait('t2', 'Calm')],
        traitLinks: [{ id: 'l1', originalId: 'bp', kind: 'trait', originalName: 'Bold', groupId: null }],
      } as unknown as Entity;
      store.stats = [{ ...store.stats[0], scripts: boxScripts({ after: CODE }) }];
    });

    const renameTo = async (name: string) => {
      const user = userEvent.setup();
      render(<Harness />);
      const field = screen.getByLabelText('Name');
      await user.click(field);
      await user.clear(field);
      await user.paste(name);
      await user.click(screen.getByRole('button', { name: 'elsewhere' }));
      return user;
    };

    it('asks, and rewrites that entity’s key only', async () => {
      const user = await renameTo('Marked');
      expect(screen.getByText(/names the trait “Scarred” 1 time\./)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Update Code' }));
      expect(codeAt(store.stats[0])).toBe(CODE.replace('Mara.traits.Scarred', 'Mara.traits.Marked'));
    });

    it.each([['owned', 'Calm'], ['linked', 'Bold']])('asks nothing for the name of another %s trait', async (_, name) => {
      await renameTo(name);
      expect(store.entity!.traits![0].name).toBe(name);
      expect(screen.queryByRole('button', { name: 'Update Code' })).toBeNull();
    });
  });
});
