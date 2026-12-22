// Real in-memory storage for saves and the entity library; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { samplePlacement } from '@/lib/entityPlaces';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { useEntityTextResolver } from '@/lib/usePlaceholderResolver';
import { drawNewGameOpening } from '@/lib/newGameOpening';
import { worldFixture } from '@/test/gamePanels';
import type { Entity } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

interface Live {
  gameplay: TestGameplay;
  gameData: ReturnType<typeof useGameData>;
  world: ReturnType<typeof useResolvedWorld>;
  viewEntityText: ReturnType<typeof useEntityTextResolver>;
}

const Expose = ({ expose }: { expose: (l: Live) => void }) => {
  expose({
    gameplay: useTestGameplay(), gameData: useGameData(), world: useResolvedWorld(), viewEntityText: useEntityTextResolver(),
  });
  return null;
};

const mount = () => {
  let live: Live | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider>
          <Expose expose={(l) => { live = l; }} />
        </GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!live) throw new Error('contexts not available (did the render throw?)');
    return live as Live;
  };
};

// The greeting holds the marker as an import before the Persona Name chip stored it.
const greeting = '{{user}} steps off the boat. Vos takes {{user}}’s bag.';
const mira: Entity = { id: 'w-mira', name: 'Mira', persona: true, locations: ['dock'] };
const vos: Entity = {
  id: 'w-vos', name: 'Captain Vos', locations: ['dock'],
  openings: [{ id: 'o-greet', text: greeting, kind: 'narration' }],
};
const wren: Entity = { id: 'l-wren', name: 'Wren', persona: true };

const loadWorld = async (live: () => Live, entities: Entity[] = [mira, vos]) => {
  await act(async () => { live().gameData.loadWorldData(worldFixture({ entities })); });
};

// A source scan: no run can show that the start, the redraw and the cue render an opening in no other way.
describe('play renders every opening through resolveOpening', () => {
  const viewer = readFileSync(join(process.cwd(), 'src/views/GameViewer.tsx'), 'utf8');
  const newGame = readFileSync(join(process.cwd(), 'src/lib/gameActions/newGameActions.ts'), 'utf8');

  it('passes the first draw its persona, added items and owner, and renders no opening any other way', () => {
    expect(newGame).toMatch(
      /text\(drawn, \{ persona: drawnPersona, rolls: openingRolls, libraryAdditions: \[\.\.\.picked, \.\.\.libraryBooks\], owner: drawnOwner \}\)/,
    );
    expect(newGame).toMatch(/resolveOpening\(drawn\.opening\.text, \{ \.\.\.over, extraPins: openingPins \}\)/);
    expect(newGame).toMatch(/resolveOpening\(drawn\.opening\.text, \{\s*owner: openingOwner\(drawn\.ownerId, /);
    expect(newGame).toMatch(/drawing: \(drawn\) => \(\{ text: resolveDrawn\(drawn, at\), /);
    expect(viewer).toMatch(/redrawOpening: newGame\.redraw,/);
    expect(newGame).toMatch(/const cue = \(\) => resolveDrawn\(openingCue\(\), readsNow\(\)\);/);
    expect(viewer).toMatch(/openingCue: newGame\.cue,/);
    for (const source of [viewer, newGame]) {
      expect(source).not.toMatch(/renderBuiltins|resolve(PH|With|For)\([^)]*(opening\.text|openingCue\([^)]*\))/);
    }
  });
});

describe('the Persona Name chip in play', () => {
  it('names the persona on page one at the first draw, before the persona is in state', async () => {
    const live = mount();
    await loadWorld(live);
    const { gameData } = live();
    const { persona, draw } = drawNewGameOpening({
      placesOf: samplePlacement(gameData.entities, { locations: gameData.locations, connections: [] }, 'dock'),
      pick: { ref: { source: 'library', entityId: wren.id }, libraryEntity: wren },
      worldEntities: live().gameData.entities,
      overview: live().gameData.worldOverview,
      startingLocationId: 'dock',
      picked: [],
      random: () => 0,
    });
    expect(live().gameplay.personaRef).toBeUndefined();
    expect(live().world.resolveOpening(draw.opening.text, { persona }))
      .toBe('Wren steps off the boat. Vos takes Wren’s bag.');
  });

  it('names the persona in state when page one is drawn again', async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => { live().gameplay.setPersonaRef({ source: 'world', entityId: mira.id }); });
    expect(live().world.resolveOpening(greeting)).toBe('Mira steps off the boat. Vos takes Mira’s bag.');
  });

  it('keeps "you" on page one with no persona', async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => { live().gameplay.setPersonaRef({ source: 'none' }); });
    expect(live().world.resolveOpening(greeting)).toBe('You steps off the boat. Vos takes your bag.');
  });

  it('names the persona in reference text, and reads "the player" with none', async () => {
    const live = mount();
    await loadWorld(live);
    const lore = '{{user}} owes Vos a debt.';
    expect(live().world.resolvePH(lore)).toBe('The player owes Vos a debt.');
    await act(async () => { live().gameplay.setPersonaRef({ source: 'world', entityId: mira.id }); });
    expect(live().world.resolvePH(lore)).toBe('Mira owes Vos a debt.');
  });
});

describe('the Entity Name chip in play', () => {
  const rank = { id: 'rank', name: 'Rank', values: [{ id: 'v1', text: 'Captain' }] };
  const captain: Entity = {
    ...vos, name: '{{ph:rank:world:p1}} Vos', aiDescription: '{{char}} runs the dock.', playerDescription: 'Ask {{Char}}.',
    placeholders: [rank],
  };
  const miraAsPersona: Entity = { ...mira, aiDescription: '{{char}} has come home.' };

  it("reads the owner's resolved name in the AI's text and the modal's", async () => {
    const live = mount();
    await loadWorld(live, [miraAsPersona, captain]);
    const cast = live().world.entities.find((e) => e.id === captain.id)!;
    expect(live().world.resolveEntityText(cast, cast.aiDescription!)).toBe('Captain Vos runs the dock.');
    expect(live().viewEntityText(cast, cast.playerDescription!)).toBe('Ask Captain Vos.');
  });

  it('reads the new name once the entity is renamed', async () => {
    const live = mount();
    await loadWorld(live, [miraAsPersona, captain]);
    await loadWorld(live, [miraAsPersona, { ...captain, name: 'Harbormaster Vos' }]);
    const cast = live().world.entities.find((e) => e.id === captain.id)!;
    expect(live().world.resolveEntityText(cast, cast.aiDescription!)).toBe('Harbormaster Vos runs the dock.');
  });

  it("reads a persona's own name in the persona's text", async () => {
    const live = mount();
    await loadWorld(live, [miraAsPersona, captain]);
    await act(async () => { live().gameplay.setPersonaRef({ source: 'world', entityId: mira.id }); });
    const { persona } = live().world;
    expect(live().world.resolveEntityText(persona!.entity, persona!.entity.aiDescription!)).toBe('Mira has come home.');
  });

  it('names the owner of an opening row, and nothing for the world row', async () => {
    const live = mount();
    await loadWorld(live, [miraAsPersona, captain]);
    const cast = live().world.entities.find((e) => e.id === captain.id)!;
    expect(live().world.resolveOpening('{{char}} waves to {{user}}.', { owner: cast })).toBe('Captain Vos waves to you.');
    expect(live().world.resolveOpening('[{{char}}]')).toBe('[]');
  });
});

describe('the Entity Name chip in a trait card', () => {
  const oath = { id: 't-oath', name: 'Paladin', aiDescription: '{{char}} keeps the oath.', modifiers: [] };

  it('names a cast owner', async () => {
    const live = mount();
    await loadWorld(live);
    const cast = live().world.entities.find((e) => e.id === vos.id)!;
    expect(live().world.resolveTraitText(oath, oath.aiDescription, cast)).toBe('Captain Vos keeps the oath.');
  });

  it('names the player on the player owner: the persona, or "the player" with none', async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => { live().gameplay.setPersonaRef({ source: 'none' }); });
    expect(live().world.resolveTraitText(oath, oath.aiDescription)).toBe('The player keeps the oath.');
    await act(async () => { live().gameplay.setPersonaRef({ source: 'world', entityId: mira.id }); });
    expect(live().world.resolveTraitText(oath, oath.aiDescription)).toBe('Mira keeps the oath.');
  });
});
