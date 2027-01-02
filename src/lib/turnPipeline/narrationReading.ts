import type { Entity, GameLocation, SceneEntity } from "@/types";
import { idsAt, positionsIn } from "../entityPlaces";
import { castNamesIn, looseNamesIn } from "../castNames";
import { formerRowsIn, type OldNames } from "../oldNames";
import { isNameAmong, matchNames, matchNamesLoose, sameCharacterName, stripQuotedSpeech } from "../entityMatch";
import { extractCharacterCandidates, collectCandidateEvidence, type CandidateExclusions } from "../characterCandidates";
import { buildSceneList, type DirectorCastMember } from "../stagedPlanning";
import { selectReachableVisitors } from "../runtimeCharacters";
import { nearbyPlaces } from "../locationGraph";
import { hiddenNameCheck } from "../entityHides";
import { pullUnique, type PositionBook } from "../positionEngine";
import { withPlayerAt, type PositionWorld } from "../positionPlay";
import type { TurnPassSubject } from "./turnPlan";
import type { MentionReading } from "../coref/mentionReading";
import { readingParticipants } from "../coref/mentionMemory";

export interface NarrationReadingInput {
  narration: string;
  /** All past narration the player has read — the corpus for "has this name been revealed yet?". */
  priorNarration: string;
  entities: Entity[];
  /** Defined entities the planner cast: loose match, since it already vouched they're present. */
  directorCandidates: string[];
  /** Planner-invented names with no entity record: strict match. */
  adHocCandidates: string[];
  exclusions: CandidateExclusions;
  /** The planner's cast, which the live scene list is sourced from. Null when no planner ran (Off/Inline). */
  sceneCast: DirectorCastMember[] | null;
  /** This narration's Mention Reading; its prose links only add participants (Q21). */
  mentionReading?: MentionReading | null;
  /** Whom the player hid when the narration was requested: named or not, they take no part in the turn. */
  hiddenEntityIds?: readonly string[];
  /** Characters the turn renamed, as they read before. The narration can still use those names. */
  former?: readonly Entity[];
  /** The names characters had on earlier turns, which the narration can still use. */
  old?: OldNames;
}

export interface NarrationReading {
  /** The narration with quoted speech removed — what presence is read from. */
  prose: string;
  /** Names the narrator invented this turn, matched against nothing but the page. */
  narratedNames: string[];
  /** Who took part: the entity tab, the choices filter, and stored participation all read this. */
  participants: string[];
  /** The authoritative scene list, ready for `setVisibleEntities`. */
  visibleEntities: SceneEntity[];
}

/**
 * What the narration confirms: who took part, and who is on screen.
 *
 * Presence comes from what the narration shows happening, not from who the dialogue talks about — a character
 * named only inside quotes ("for Professor Serana's review") was mentioned, not present. The planner-confirmation
 * sources read the full text: a cast is an authoritative presence signal, not an inference from the page.
 *
 * The narration-only extractor is the fourth source and is always on: on pure narration the other three are
 * blind to a character the narrator has just invented (the first matches known entities only, the other two
 * are populated by staged planning), so without it discovery required already having been discovered. It costs
 * no request — only the DESCRIPTION that turns a name into a full entity does, and that is what the setting
 * governs.
 */
export function readNarration(input: NarrationReadingInput): NarrationReading {
  const { narration, priorNarration, entities, directorCandidates, adHocCandidates, exclusions, sceneCast, mentionReading, former = [], old } = input;
  const hidden = hiddenNameCheck(input.hiddenEntityIds, entities);
  const leftOut = (name: string) => hidden(name) || !!old?.isDeleted(name);

  const prose = stripQuotedSpeech(narration);
  const inProse = [...formerRowsIn(prose, former), ...old?.rowsIn(prose) ?? []];
  const inNarration = [...formerRowsIn(narration, former), ...old?.rowsIn(narration) ?? []];
  // An old name counts by the match below, and only where this reply has it: earlier turns keep its evidence.
  const narratedNames = extractCharacterCandidates(prose, exclusions, collectCandidateEvidence(priorNarration))
    .filter((name) => !old || old.nameNow(name) === name);
  const participants = [
    ...new Set([
      ...castNamesIn(prose, entities, inProse),
      ...looseNamesIn(narration, directorCandidates, entities, inNarration),
      ...matchNames(narration, adHocCandidates),
      ...narratedNames,
      ...readingParticipants(narration, mentionReading, entities),
    ]),
  ].filter((name) => !leftOut(name));

  // Presence is the planner's cast (so a merely-mentioned character never shows); a name reveals once it has
  // appeared in the narration. With no planner it falls back to the narration parse. Narration-only names join
  // too: buildSceneList resolves against KNOWN entities, so a character being discovered this very turn would
  // otherwise be missing from the panel until the next turn — the describe request lands moments later and the
  // row goes live in place.
  const sceneList = buildSceneList({ cast: sceneCast, entities, former: inNarration, narrationSoFar: narration, priorNarration });
  const sceneNames = new Set(sceneList.map((se) => se.name.toLowerCase()));
  const visibleEntities = [
    ...sceneList,
    ...narratedNames.filter((name) => !sceneNames.has(name.toLowerCase())).map((name) => ({ name, revealed: true })),
  ].filter((row) => !leftOut(row.name));

  return { prose, narratedNames, participants, visibleEntities };
}

export interface EditedNarrationInput {
  narration: string;
  /** Narration of the turns before the edited one. */
  priorNarration: string;
  entities: Entity[];
  exclusions: CandidateExclusions;
  /** The edited page's scene list before the edit; it stands in for the planner cast, which no turn stores. */
  previousScene: SceneEntity[];
  /** The edited turn's `hiddenEntityIds`. */
  hiddenEntityIds?: readonly string[];
  /** The names characters had on earlier turns, which the narration can still use. */
  old?: OldNames;
}

/**
 * Who took part in an edited turn and who is on its scene, read the way a live turn reads its narration. No
 * planner ran for an edit, so only the prose-based sources apply. A previous scene member stays while the
 * prose still names them loosely, by name or alias; a reveal is never taken back.
 */
export function readEditedNarration(input: EditedNarrationInput): { participants: string[]; visibleEntities: SceneEntity[] } {
  const { previousScene, ...reading } = input;
  const { prose, participants, visibleEntities: parsed } = readNarration({
    ...reading,
    directorCandidates: [],
    adHocCandidates: [],
    sceneCast: null,
  });
  const revealedIn = `${input.priorNarration}\n${input.narration}`;
  const isHidden = hiddenNameCheck(input.hiddenEntityIds, input.entities);
  const kept = previousScene
    .filter((se) => !isHidden(se.name) && !input.old?.isDeleted(se.name))
    .filter((se) => matchNamesLoose(prose, se.alias ? [se.name, se.alias] : [se.name]).length > 0)
    .map((se) => ({ ...se, revealed: se.revealed || matchNames(revealedIn, [se.name]).length > 0 }));
  const keptNames = new Set(kept.map((se) => se.name.toLowerCase()));
  return { participants, visibleEntities: [...kept, ...parsed.filter((se) => !keptNames.has(se.name.toLowerCase()))] };
}

export interface VisitorInput {
  /** The narration prose — same corpus presence is read from. */
  prose: string;
  entities: Entity[];
  /** Every entity the turn can resolve against, authored plus discovered. */
  allEntities: Entity[];
  /** Characters the turn renamed, as they read before. */
  former?: readonly Entity[];
  location: GameLocation;
  /** Where each tracked character stands after the turn's moves, and its engine state. */
  book: PositionBook;
  /** The routines and scene the pull reads. Its links set which places are Nearby. */
  world: PositionWorld;
}

/**
 * Bring-them-over: a Unique entity standing one Nearby link away that the narration named joins the current
 * location, when the position engine allows the pull. A Generic entity is never pulled. Returns the book with each
 * pull applied; the same book when nobody comes.
 *
 * Fed by a stricter parse than `participants`: this path physically relocates an authored NPC, so it takes
 * full-name hits only — a loose single-word match must not teleport someone into the scene. Prose-only for the
 * same reason presence is: `partial: false` bounds how loosely a name may match, not whether it was merely
 * spoken about, and a full name inside dialogue still hits.
 */
export function selectVisitorAdditions(input: VisitorInput): PositionBook {
  const { prose, entities, allEntities, former, location, book, world } = input;
  const visitorParticipants = castNamesIn(prose, allEntities, former, { partial: false });
  const presentIds = idsAt(location.id, allEntities, positionsIn(book));
  const { scene } = withPlayerAt(world, location.id);
  const nearby = nearbyPlaces(location.id, scene.locations, scene.connections);
  const visitors = selectReachableVisitors(visitorParticipants, nearby, entities, presentIds, book);
  let next = book;
  for (const entity of visitors) {
    const routine = world.uniques.get(entity.id);
    if (routine) next = pullUnique(next, routine, location.id, scene);
  }
  return next;
}

/**
 * Split this turn's participants between the two post-narration fan-outs. A participant the narration
 * introduced but no entity matches yet is discovered first; its diary needs that generated description, so
 * it is left to the drainer to write post-discovery.
 */
export function splitParticipants(
  participants: string[],
  entities: Entity[],
  suppressed: string[],
): { diary: TurnPassSubject[]; discoverEntity: TurnPassSubject[] } {
  const known = (name: string) => entities.some((e) => sameCharacterName(e.name, name));
  return {
    diary: participants
      .filter(known)
      .map((name) => ({ name, entity: entities.find((e) => sameCharacterName(e.name, name)) })),
    discoverEntity: participants
      .filter((name) => !known(name) && !isNameAmong(name, suppressed))
      .map((name) => ({ name })),
  };
}

/**
 * Who the choices pass may act for: this turn's participants plus those from the prior turns in the rolling
 * window, scoped to entities that exist. Empty → the choices request gets no entity section, so it cannot
 * spoil or act for anyone not present.
 */
export function presentSceneEntities(
  entities: Entity[],
  participants: string[],
  recent: string[],
): Entity[] {
  const presentNames = new Set([...participants, ...recent]);
  return entities.filter((e) => presentNames.has(e.name));
}
