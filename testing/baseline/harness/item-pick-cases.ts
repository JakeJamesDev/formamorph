// The Item Pick probe's cases and requests. The pick request is the app's own (`itemPickRequest` over the app's
// prompts); the full arm is the app's Inventory request for the case's scene. The case file holds private and
// community worlds, so it stays untracked (default `.scratch/inv-split/inventory-gate-cases.json`).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultInventoryPrompt, defaultItemPickUserPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { collectPins } from '@/lib/placeholderPins';
import { resolveEntityText, resolvePlaceholders, type ResolveOptions } from '@/lib/placeholders';
import { inventoryRequest, itemPickRequest } from '@/lib/turnPipeline/turnPasses';
import type { TurnPassRequest } from '@/lib/turnPipeline/turnPlan';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Entity } from '@/types';
import { SENT_PROMPTS } from './sent-prompts';

export interface PickCase {
  id: string;
  world: string;
  want: 'yes' | 'no' | 'either';
  location: string;
  present: string[];
  action: string;
  narration: string;
}

interface CaseFile { worlds: Record<string, string>; slots: Record<string, string[]>; cases: PickCase[] }

/** The case file, its world paths resolved against `root`. */
export function loadCases(file: string, root: string): CaseFile {
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as CaseFile;
  return { ...parsed, worlds: Object.fromEntries(Object.entries(parsed.worlds).map(([key, p]) => [key, path.resolve(root, p)])) };
}

/** The pick request the app sends for a case. */
export const pickRequest = (c: PickCase): TurnPassRequest<ChatMessage> => itemPickRequest(
  { system: SENT_PROMPTS.itemPickPrompt, user: defaultItemPickUserPrompt },
  { ctx: {}, action: c.action, narration: c.narration },
  { quiet: false },
);

const norm = (s: string) => s.normalize('NFKD').replace(/[^a-z0-9]/gi, '').toLowerCase();

/** Today's Inventory request for a case, rebuilt as the app builds it for the case's scene. */
export function fullRequestFor(file: CaseFile) {
  const worlds = new Map<string, ReturnType<typeof migrateWorld>>();
  return (c: PickCase): TurnPassRequest<ChatMessage> => {
    let world = worlds.get(c.world);
    if (!world) { world = migrateWorld(JSON.parse(readFileSync(file.worlds[c.world], 'utf8'))); worlds.set(c.world, world); }
    const w = world;
    const traits = w.traits.filter((t) => t.isDefault);
    const opts: ResolveOptions = {
      placeholders: w.placeholders ?? [], rolls: {}, pick: (v) => v[0]?.text ?? '',
      pins: collectPins({ traits, disabledTraitIds: [], placeholders: w.placeholders ?? [] }),
    };
    const find = <T extends { id: string; name: string }>(name: string, list: T[]): T => {
      const hit = list.find((x) => norm(x.name) === norm(name)) ?? list.find((x) => norm(x.name).includes(norm(name)));
      if (!hit) throw new Error(`No "${name}" in ${c.world}.`);
      return hit;
    };
    const location = find(c.location, w.locations);
    const ids = new Set(c.present.map((n) => find(n, w.entities).id));
    const entities = w.entities.filter((e) => ids.has(e.id) || e.customPersona);
    const scene = authoredChipScene({ ...w, entities }, {
      location, activeTraitIds: traits.map((t) => t.id), resolve: (t: string) => resolvePlaceholders(t, opts),
      resolveEntity: (e: Entity, t: string) => resolveEntityText(e, t, opts),
    });
    return inventoryRequest(
      { system: defaultInventoryPrompt, user: SENT_PROMPTS.inventoryUserPrompt },
      { ctx: chipValues(scene), action: c.action, narration: c.narration },
      { textPass: false, quiet: false, slotNames: file.slots[c.world] },
    );
  };
}
