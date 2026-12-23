// Every scene the capture scripts load still fits its world, so a world format change fails here, not in a capture.
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import captures from '../marketing/trailer/captures.json';
import { TOUR_STEPS, replayTourSteps } from '@/lib/authoringTour/steps';
import { newBlankWorld } from '@/lib/blankWorld';
import { presenceOf } from '@/lib/entityPlaces';
import { migrateWorld } from '@/lib/version';
import type { World } from '@/types';
import { GAME_SCENE, prepareGame, sceneTargets } from './lib/demoGame.mjs';
import { HERO_WORLD, heroScenes, heroTurn } from './lib/heroTurn.mjs';

type Scene = { location: string; entity: string };

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

/** The world `capture.mjs` builds for a shot with `world: "tour"`. */
const tour = async () => (await replayTourSteps(newBlankWorld(), TOUR_STEPS.length)).world;

/** Why the scene's entity cannot be at the scene's location, or null. */
function presenceProblem(source: unknown, scene: Scene): string | null {
  const world = migrateWorld(structuredClone(source) as World);
  const { location, entity } = sceneTargets(world, scene);
  const { places, anywhere } = presenceOf(entity, world);
  return anywhere || places.some(({ place }) => place === location.id)
    ? null : `${scene.entity} cannot be at ${scene.location}`;
}

const trailer = (captures.shots as { kind?: string; world?: string; scene?: string }[])
  .filter((shot) => shot.kind === 'game' || shot.kind === 'clip')
  .map((shot) => ({ world: shot.world ?? captures.demo.world, scene: shot.scene ?? captures.demo.scene }));
const hero = heroScenes(heroTurn());

// Each case is a name, a world (a bundled file path or `tour`) and a scene.
const cases: [string, string, Scene][] = [
  ...[...new Map(trailer.map((c) => [`${c.scene} on ${c.world}`, c]))]
    .map(([name, c]): [string, string, Scene] => [`trailer: ${name}`, c.world, readJson(c.scene)]),
  ['landing game', captures.demo.world, readJson(GAME_SCENE)],
  ['landing hero', HERO_WORLD, hero.scene],
  ['landing hero with the new item', HERO_WORLD, hero.withItem],
];

describe('capture scenes', () => {
  it.each(cases)('%s loads against its world', async (_name, file, scene) => {
    const source = file === 'tour' ? await tour() : readJson(file);
    await prepareGame({ route: async () => {} }, scene, source);
    expect(presenceProblem(source, scene)).toBeNull();
  });

  it('finds a scene at a place its entity cannot be in', () => {
    const world = readJson(HERO_WORLD) as World;
    const elsewhere = world.locations.find((location) => location.name !== hero.scene.location)!.name;
    expect(presenceProblem(world, { ...hero.scene, location: elsewhere })).toBe(`${hero.scene.entity} cannot be at ${elsewhere}`);
  });
});
