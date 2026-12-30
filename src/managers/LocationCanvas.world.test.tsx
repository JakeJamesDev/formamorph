// Must load before the services: their constructors open IndexedDB.
import 'fake-indexeddb/auto';
import { useEffect } from 'react';
import { describe, it, expect } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import type { World } from '@/types';
import LocationCanvas from './LocationCanvas';

/** The canvas connected to the open world, over the real provider. */

const WORLD = {
  id: 'w-canvas', version: '3.0.0',
  worldOverview: { name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [], traits: [], statUpdates: [], entities: [],
  locations: [{ id: 'tavern', name: 'Tavern' }],
} as unknown as World;

type Handle = ReturnType<typeof useGameData>;

const Host = ({ onReady }: { onReady: (ctx: Handle) => void }) => {
  const ctx = useGameData();
  useEffect(() => { ctx.loadWorldData(WORLD); /* once */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  onReady(ctx);
  return ctx.worldLoaded ? <LocationCanvas selectedId={null} onSelect={() => {}} /> : null;
};

describe('the connected location canvas', () => {
  it('draws the world\'s locations and follows a write', async () => {
    let ctx!: Handle;
    render(<GameDataProvider><Host onReady={(c) => { ctx = c; }} /></GameDataProvider>);
    expect(await screen.findByText('Tavern')).toBeInTheDocument();
    act(() => { ctx.setLocations([{ ...ctx.locations[0], name: 'Alehouse' }]); });
    await waitFor(() => expect(screen.getByText('Alehouse')).toBeInTheDocument());
  });
});
