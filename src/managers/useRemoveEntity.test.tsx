import { describe, it, expect, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { useRemoveEntity } from './useRemoveEntity';
import type { Entity, World } from '@/types';

// The provider initializes IndexedDB storage on mount; these tests exercise only the store.
vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]) },
}));

const newcomer: Entity = {
  id: 'cp', name: 'Newcomer', customPersona: true,
  traitLinks: [{ id: 'l1', originalId: 'paladin', kind: 'trait', originalName: 'Paladin', groupId: null }],
  traits: [{ id: 'scar', name: 'Scar', modifiers: [] }],
  placeholders: [{ id: 'home', name: 'Home', values: [] }],
};
const ash: Entity = { id: 'ash', name: 'Ash', traits: [{ id: 'pack', name: 'Pack', modifiers: [] }] };

const world = (entities: Entity[], over: Partial<World> = {}) => ({
  id: 'w',
  worldOverview: { name: 'w', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [], locations: [], entities, statUpdates: [],
  traits: [{ id: 'paladin', name: 'Paladin', modifiers: [], groupId: 'blueprints' }],
  traitGroups: [{ id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' }],
  ...over,
} as unknown as World);

function Harness({ entities, over }: { entities: Entity[]; over?: Partial<World> }) {
  const { loadWorldData, entities: live } = useGameData();
  const { ask, dialog } = useRemoveEntity();
  useEffect(() => { loadWorldData(world(entities, over)); }, [loadWorldData, entities, over]);
  return (
    <>
      {live.map((e) => <button key={e.id} type="button" onClick={() => ask(e.id)}>Delete {e.name}</button>)}
      {dialog}
    </>
  );
}

const mount = async (entities: Entity[], over?: Partial<World>) => {
  render(<GameDataProvider><Harness entities={entities} over={over} /></GameDataProvider>);
  await act(async () => {});
};

describe('deleting an entity', () => {
  it('asks before deleting the Custom Persona entity, naming what goes with it', async () => {
    const user = userEvent.setup();
    await mount([newcomer, ash]);
    await user.click(screen.getByRole('button', { name: 'Delete Newcomer' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Newcomer?');
    expect(dialog).toHaveTextContent('This also deletes its 1 link, 1 trait, and 1 placeholder.');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Delete Newcomer' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete Newcomer' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.queryByRole('button', { name: 'Delete Newcomer' })).not.toBeInTheDocument();
  });

  it('deletes any other entity at once', async () => {
    const user = userEvent.setup();
    await mount([newcomer, ash]);
    await user.click(screen.getByRole('button', { name: 'Delete Ash' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Ash' })).not.toBeInTheDocument();
  });

  it('names a currency the entity\'s stat backs, with its placeholder written out', async () => {
    const user = userEvent.setup();
    const holder: Entity = { id: 'h', name: 'Holder', stats: [{ id: 'purse', name: 'Purse', type: 'number', description: '', regen: 0, value: 1, min: 0, max: 10, descriptors: [] }] };
    await mount([holder], {
      placeholders: [{ id: 'metal', name: 'Metal', values: [{ id: 'v', text: 'Silver' }] }],
      currencies: [{ id: 'c', name: '{{ph:metal:world:p1}} Coin', backing: { kind: 'stat', statId: 'purse' } }],
    });
    await user.click(screen.getByRole('button', { name: 'Delete Holder' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('{Metal} Coin');
    expect(dialog).not.toHaveTextContent('ph:metal');
  });

  it('deletes an empty Custom Persona entity at once, having nothing to name', async () => {
    const user = userEvent.setup();
    await mount([{ id: 'cp', name: 'Newcomer', customPersona: true }]);
    await user.click(screen.getByRole('button', { name: 'Delete Newcomer' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Newcomer' })).not.toBeInTheDocument();
  });
});
