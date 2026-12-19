import type { Effect, Entity, Item, Script, Stat, Tool, Trait } from '@/types';
import { runsOnAsyncEngine } from './preludeDiet';
import { preloadSandbox } from './scriptSandbox';
import { hasCode } from './scripts';
import { registerDevHook } from './devRouter';

/** Every place a world keeps Scripts. */
export interface ScriptedWorld {
  scripts?: readonly Script[];
  stats?: readonly Stat[];
  traits?: readonly Trait[];
  items?: readonly Item[];
  effects?: readonly Effect[];
  tools?: readonly Tool[];
  /** Their stat and trait links' Script overrides. */
  entities?: readonly Entity[];
}

/** The code of every filled Script and Script Tool in `world`. */
export function* scriptCodes(world: ScriptedWorld): Generator<string> {
  const homes: readonly { scripts?: readonly Script[] }[] = [
    { scripts: world.scripts }, ...(world.stats ?? []), ...(world.traits ?? []), ...(world.items ?? []), ...(world.effects ?? []),
    ...(world.entities ?? []).flatMap((entity) => entity.stats ?? []),
  ];
  const links = (world.entities ?? []).flatMap((entity) => [...(entity.statLinks ?? []), ...(entity.traitLinks ?? [])]);
  const overridden = links.flatMap((link) => Object.values(link.overrides ?? {}).map((fields) => ({ scripts: fields.scripts?.value })));
  for (const home of [...homes, ...overridden]) {
    for (const script of home.scripts ?? []) if (hasCode(script)) yield script.code;
  }
  for (const tool of world.tools ?? []) {
    if (tool.handler.kind === 'script' && tool.handler.code.trim()) yield tool.handler.code;
  }
}

/** Which engines `world`'s Scripts need: the sync one for any Script, the Asyncify one too when a Script may wait on the player. */
export function enginesFor(world: ScriptedWorld): { sync: boolean; async: boolean } {
  let sync = false;
  for (const code of scriptCodes(world)) {
    sync = true;
    if (runsOnAsyncEngine(code)) return { sync, async: true };
  }
  return { sync, async: false };
}

/** Loads the engines `world` needs ahead of its first turn. */
export function preloadEnginesFor(world: ScriptedWorld): void {
  const engines = enginesFor(world);
  if (!engines.sync) return;
  const loaded = preloadSandbox(engines.async);
  // DEV only: a probe awaits the preload as a player reads the opening; false when no preload started.
  if (import.meta.env.DEV) registerDevHook('scriptEnginesPreloaded', () => loaded.then(() => true));
}
