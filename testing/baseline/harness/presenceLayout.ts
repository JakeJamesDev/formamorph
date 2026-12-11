// Presence layout probe (ticket 08, Q43): a probe-only renderer that gives every person the narrator reads a
// presence, in two layouts. Ships nothing to players; the shipped chip form is decided after the probe.
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { knownPulledIds } from '@/lib/chipValues/chipValues';
import { selectContext } from '@/lib/contextSelection';
import { relationshipCast, relationshipLines } from '@/lib/entityRelationships';
import {
  entityRosterRuns, knownEntityIds, oneLineSummary, reachableEntityIds, scopedChipOpts, sublocationEntityIds, type RosterOpts,
} from '@/lib/locationContext';
import { movementLabels } from '@/lib/movementTag';
import { textOf } from '@/lib/markedText';
import type { Entity, PersonaRef } from '@/types';
import { splitBlocks } from './narrationAb';

export type Presence = 'inScene' | 'here' | 'nearby' | 'elsewhere' | 'away';
/** Why a person outside the player's place is listed. */
export type Reason = 'known' | 'pulled' | 'mentioned';

/** One listed person as the renderer placed them: what the probe saves beside each request. */
export interface PersonPresence {
  id: string;
  name: string;
  presence: Presence;
  /** The place's name for Nearby and Elsewhere; null otherwise. */
  place: string | null;
  /** The Movement tag, folded into the presence line. */
  tag: string | null;
  /** Why an Elsewhere or Away person is listed; empty for the player's place and Nearby. */
  reasons: Reason[];
}

const ORDER: Presence[] = ['inScene', 'here', 'nearby', 'elsewhere', 'away'];

/** The entities the Names key finds in `text`. */
function namedIn(text: string, entities: readonly Entity[]): string[] {
  if (!text.trim()) return [];
  return selectContext({
    action: text, previous: null, entities, locations: [], lore: [], hereEntityIds: [], currentLocationId: null,
    digests: [], vectors: null, settings: { keys: ['names'] },
  }).flatMap((r) => (r.kind === 'entity' && r.keys.some((k) => k.key === 'names') ? [r.id] : []));
}

/**
 * Everyone the narrator reads, each with a presence: the player's place (In scene, Here), Nearby, and the
 * Elsewhere set (Known Here, relationship pulls, and anyone the action or the last narration names), each placed
 * by its Position, or Away with none.
 */
export function presenceRoster(scene: ChipScene, mention: { action: string; narration: string }): PersonPresence[] {
  const { location, locations, connections, placesOf, presentIds, inSceneIds } = scene;
  const outer = scene.outerScopeEntities ?? scene.entities;
  const played = new Set([scene.persona?.entity.id, ...(scene.playedEntities ?? []).map((e) => e.id)].filter(Boolean));
  const cast = outer.filter((e) => !played.has(e.id) && !e.customPersona);
  const byId = new Map(cast.map((e) => [e.id, e]));
  const personaRef: PersonaRef | undefined = scene.persona?.source === 'world' ? { source: 'world', entityId: scene.persona.entity.id } : undefined;

  const here = presentIds.filter((id) => byId.has(id));
  const inScene = new Set(inSceneIds);
  const nearby = [...new Set([
    ...sublocationEntityIds(location, locations, connections, cast, placesOf),
    ...reachableEntityIds(location, locations, connections, cast, placesOf),
  ])].filter((id) => !here.includes(id));
  const taken = new Set([...here, ...nearby]);
  const reasons = new Map<string, Reason[]>();
  const add = (ids: readonly string[], reason: Reason) => {
    for (const id of ids) {
      if (!byId.has(id) || taken.has(id)) continue;
      reasons.set(id, [...(reasons.get(id) ?? []), reason]);
    }
  };
  add(knownEntityIds(location, locations, cast, [], personaRef), 'known');
  add(knownPulledIds(scene), 'pulled');
  add([...new Set([...namedIn(mention.action, cast), ...namedIn(mention.narration, cast)])], 'mentioned');

  const tags = scene.movement ? movementLabels(scene.movement, here, nearby) : {};
  const placeName = (e: Entity) => {
    const id = placesOf(e)[0];
    return id ? locations.find((l) => l.id === id)?.name ?? null : null;
  };
  const person = (e: Entity, presence: Presence, why: Reason[] = []): PersonPresence => ({
    id: e.id, name: e.name, presence,
    place: presence === 'nearby' || presence === 'elsewhere' ? placeName(e) : null,
    tag: tags[e.id] ?? null, reasons: why,
  });
  const out = [
    ...here.map((id) => person(byId.get(id)!, inScene.has(id) ? 'inScene' : 'here')),
    ...nearby.map((id) => person(byId.get(id)!, 'nearby')),
    // Cast order, so the Elsewhere set reads the same whatever key found each person.
    ...cast.filter((e) => reasons.has(e.id)).map((e) => person(e, placesOf(e).length ? 'elsewhere' : 'away', reasons.get(e.id))),
  ];
  return out.sort((a, b) => ORDER.indexOf(a.presence) - ORDER.indexOf(b.presence));
}

/** Arm A's presence line; `mergeHere` reads In scene and Here as one Here value. */
export function presenceLine(p: PersonPresence, { mergeHere = false }: { mergeHere?: boolean } = {}): string {
  const tag = p.tag ? `, ${p.tag}` : '';
  if (mergeHere && (p.presence === 'inScene' || p.presence === 'here')) return `Here${tag}`;
  switch (p.presence) {
    case 'inScene': return `In scene${tag}`;
    case 'here': return `Here (quiet)${tag}`;
    case 'nearby': return `Nearby (${p.place})${tag}`;
    case 'elsewhere': return `Elsewhere (${p.place})${tag}`;
    case 'away': return 'Away, cannot appear';
  }
}

/** Arm C's place line: the place and the tag, as the group header already gives the presence. */
export function placeLine(p: PersonPresence): string | null {
  const parts = [p.place, p.tag].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

/** The Entities chip's options for the player's place, as today's narration prompt spells them. */
const HERE_OPTS = scopedChipOpts('<ENTITIES|norange.nodescription.markdown>');
const field = (key: string, value: string) => `  - **${key}:** ${value}\n`;

/** Each person's entry at their detail (In scene and Here full, Nearby summary, the rest one line), with `extra` under it. */
function entries(scene: ChipScene, people: readonly PersonPresence[], extra: (p: PersonPresence) => string): string[] {
  const cast = relationshipCast(scene.entities, scene.persona?.entity ?? null, scene.playedEntities);
  // Each relationship prints once over the listed full and summary entries, as over today's chain.
  const lines = relationshipLines(cast, people.filter((p) => p.presence !== 'elsewhere' && p.presence !== 'away').map((p) => p.id), scene.persona?.entity.id);
  const entities = scene.outerScopeEntities ?? scene.entities;
  const roster: RosterOpts = {
    ...HERE_OPTS, ownedTraits: scene.ownedTraits, ownedStats: scene.ownedStats, strangerLabels: scene.strangerLabels,
    relationshipLines: lines, noMovement: true,
  };
  return people.map((p) => {
    const entity = entities.find((e) => e.id === p.id)!;
    let body: string;
    if (p.presence === 'inScene' || p.presence === 'here') body = textOf(entityRosterRuns([p.id], entities, roster));
    else if (p.presence === 'nearby') body = textOf(entityRosterRuns([p.id], entities, { ...roster, preferSummary: true, noStats: true }));
    else {
      const pronouns = entity.pronouns?.trim();
      const summary = oneLineSummary(entity);
      body = `- **${entity.name}**${pronouns ? ` (${pronouns})` : ''}${summary ? `: ${summary}` : ''}\n`;
    }
    return scene.resolve(body + extra(p));
  });
}

export const LAYOUT_A_HEADER = 'Entities';
export const LAYOUT_A_PRE = 'An entity is a character, creature, or object. Each entry\'s presence line says where it is as this turn starts. In scene: at the current location and taking part. Here (quiet): at the current location, not yet taking part. Nearby: at the named place close by; it comes when called, unless its line says it stays there. Elsewhere: at the named place; the player meets it by going there. Away: it cannot appear; people here may speak of it.';

export const LAYOUT_H_PRE = 'An entity is a character, creature, or object. Each entry\'s presence line says where it is as this turn starts. Here: at the current location. Nearby: at the named place close by; it comes when called, unless its line says it stays there. Elsewhere: at the named place; the player meets it by going there. Away: it cannot appear; people here may speak of it.';

/** Arm A: one block, a presence line on each entry; `mergeHere` is arm H. Empty when nobody is listed. */
export function renderLayoutA(scene: ChipScene, people: readonly PersonPresence[], { mergeHere = false }: { mergeHere?: boolean } = {}): string {
  if (!people.length) return '';
  const pre = mergeHere ? LAYOUT_H_PRE : LAYOUT_A_PRE;
  return `\n## ${LAYOUT_A_HEADER}\n${pre}\n\n${entries(scene, people, (p) => field('presence', presenceLine(p, { mergeHere }))).join('')}`;
}

/** Arm C's blocks in order: each presence's header and opening line. */
export const LAYOUT_C_GROUPS: readonly { presence: Presence; header: string; pre: string }[] = [
  { presence: 'inScene', header: 'Entities in the Scene', pre: 'An entity is a character, creature, or object. These entities are at the current location and take part in the scene.' },
  { presence: 'here', header: 'Entities Here, Quiet', pre: 'These entities are at the current location and have not yet taken part.' },
  { presence: 'nearby', header: 'Entities Nearby', pre: 'These entities are close by, each at the place its entry names. Each comes when called, unless its entry says it stays there.' },
  { presence: 'elsewhere', header: 'Entities Elsewhere', pre: 'These entities are at the places their entries name. The player meets one by going there; people here may speak of it.' },
  { presence: 'away', header: 'Entities Away', pre: 'These entities cannot appear this turn. People here may speak of them.' },
];

/** Arm C: one block per presence, the place and tag on each entry; empty groups are left out. */
export function renderLayoutC(scene: ChipScene, people: readonly PersonPresence[]): string {
  const blocks = LAYOUT_C_GROUPS.flatMap(({ presence, header, pre }) => {
    const group = people.filter((p) => p.presence === presence);
    if (!group.length) return [];
    const body = entries(scene, group, (p) => {
      const line = placeLine(p);
      return line ? field('where', line) : '';
    }).join('');
    return [`## ${header}\n${pre}\n\n${body}`];
  });
  // Blocks are separated as the template's chips are: a blank line before each header.
  return blocks.map((b) => `\n${b}`).join('');
}

/** The default narration prompt's four entity roster headers, whose chips both layouts replace. */
const ROSTER_HEADERS = ['Entities in the Current Location', 'Entities in Sublocations', 'Entities in Reachable Locations', 'Entities Known Here'];
export const LAYOUT_SLOT = '<PRESENCE LAYOUT>';

/** The narration template with the first roster chip as the layout slot and the other three taken out; every other byte stays. */
export function layoutTemplate(template: string = defaultSystemPrompt): string {
  return ROSTER_HEADERS.reduce((out, title, i) => {
    const token = new RegExp(`<ENTITIES\\|[^>]*header="${title}">`).exec(out)?.[0];
    if (!token) throw new Error(`The narration template has no roster chip headed ${title}`);
    return out.replace(token, i === 0 ? LAYOUT_SLOT : '');
  }, template);
}

const LORE_TITLES = ['Background Lore', 'Foreground Lore'];

/**
 * The arm's prompt with control's lore blocks: lore activation scans the rendered rosters, so a layout would
 * otherwise change which lore fires and the arms would differ in more than presence.
 */
export function withLoreOf(arm: string, control: string): string {
  const ctl = splitBlocks(control);
  const out = splitBlocks(arm).filter((b) => !LORE_TITLES.includes(b.title));
  for (const lore of ctl.filter((b) => LORE_TITLES.includes(b.title))) {
    // Before the first kept block that follows it in control's order.
    const later = ctl.slice(ctl.indexOf(lore) + 1).map((b) => b.title);
    const at = out.findIndex((b) => b.title && later.includes(b.title));
    out.splice(at < 0 ? out.length : at, 0, lore);
  }
  return out.map((b) => b.text).join('');
}

const ROSTER_TITLES = new Set([...ROSTER_HEADERS, LAYOUT_A_HEADER, ...LAYOUT_C_GROUPS.map((g) => g.header)]);

/** The prompt without its roster blocks, in either layout or today's. */
export const outsideRosters = (system: string) => splitBlocks(system).filter((b) => !ROSTER_TITLES.has(b.title)).map((b) => b.text).join('');

/** Throws unless the arm's prompt equals control's outside the roster blocks. */
export function assertOnlyRostersDiffer(arm: string, control: string): void {
  if (outsideRosters(arm) !== outsideRosters(control)) throw new Error('The arm differs from control outside the roster blocks');
}

/** A rendered layout-template prompt with the slot filled. */
export function fillLayout(rendered: string, layout: string): string {
  if (!rendered.includes(LAYOUT_SLOT)) throw new Error('The rendered prompt has no layout slot');
  return rendered.replace(LAYOUT_SLOT, layout);
}
