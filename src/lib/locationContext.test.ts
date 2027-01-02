import { describe, it, expect } from "vitest";
import {
  buildLocationContext, buildSublocationsContext, buildSublocationEntitiesContext,
  buildReachableLocationsContext, buildReachableEntitiesContext,
  navigableDestinations, navigableDestinationEntries, buildDestinationsContext, walkableDestinationEntries, walkableDestinations, sublocationEntityIds, reachableEntityIds, renderEntityRoster,
  buildParentLocationContext, buildSceneEntitiesContext, scenePresentHere, knownEntityIds, buildKnownEntitiesContext,
} from "./locationContext";
import { NONE_PLACEHOLDER } from "./promptFallbacks";
import type { Connection, Entity, GameLocation } from "@/types";
import { AS_LISTED, rosterAsListed } from "@/test/asListed";

const guard: Entity = {
  id: "e1",
  name: "Guard",
  type: "npc",
  aiDescription: "A burly guard in full plate, scarred from old wars.",
  aiSummary: "A burly scarred guard.",
  locations: ["loc1"],
};

const location: GameLocation = {
  id: "loc1",
  name: "North Gate",
  aiDescription: "A towering stone gate, portcullis raised, banners snapping in the wind.",
  aiSummary: "A towering stone gate.",
};

describe("buildLocationContext", () => {
  it("returns the placeholder for a null location", () => {
    expect(buildLocationContext(null)).toBe(NONE_PLACEHOLDER);
  });

  it("emits only allow-listed fields — an unknown field never leaks to the AI by default", () => {
    const out = buildLocationContext({
      ...location,
      playerDescription: "What the player reads.",
      imageTags: "outdoors, dock, sunset",
      // A field the allowlist doesn't name — the whole point is it's dropped without anyone updating this code.
      someFutureField: "secret editor state",
    } as never);
    expect(out).not.toContain("imageTags"); // booru tags for image gen, not story context
    expect(out).not.toContain("sunset");
    expect(out).not.toContain("playerDescription");
    expect(out).not.toContain("What the player reads.");
    expect(out).not.toContain("someFutureField");
    expect(out).not.toContain("secret editor state");
    expect(out).toContain("description:"); // the allow-listed content still lands
  });

  it("folds the legacy `description` into one description line rather than emitting a second key", () => {
    const out = buildLocationContext({ ...location, description: "Legacy text." });
    expect(out).not.toContain("Legacy text."); // authored aiDescription wins
    expect(out.match(/description:/g)).toHaveLength(1); // never two conflicting description lines
  });

  it("falls back to the legacy `description` when a pre-split world has no AI text", () => {
    // migrateWorld renames inGameDescription/detailedDescription but never folds a plain `description`,
    // so dropping it outright would silently mute those locations.
    const out = buildLocationContext({ id: "old", name: "Old Well", description: "A mossy well." });
    expect(out).toContain("description: A mossy well.");
  });

  it("uses full aiDescription by default", () => {
    const out = buildLocationContext(location);
    expect(out).toContain("description: A towering stone gate, portcullis raised, banners snapping in the wind.");
    // The raw summary field is never dumped.
    expect(out).not.toContain("aiSummary");
    expect(out).not.toContain("A towering stone gate.");
  });

  it("prefers aiSummary when preferSummary is set", () => {
    const out = buildLocationContext(location, { preferSummary: true });
    expect(out).toContain("summary: A towering stone gate.");
    expect(out).not.toContain("description:");
    expect(out).not.toContain("portcullis raised");
  });

  it("markdown format emits a bold-key bullet per field", () => {
    const out = buildLocationContext(location, { format: "markdown" });
    expect(out).toContain("- **name:** North Gate");
    expect(out).toContain("- **description:** A towering stone gate, portcullis raised, banners snapping in the wind.");
    // Not the plain form.
    expect(out).not.toContain("name: North Gate\n");
  });

  it("xml format emits a <key> child tag per field (section tag is the location wrapper)", () => {
    const out = buildLocationContext(location, { format: "xml" });
    expect(out).toBe(
      "<name>North Gate</name>\n" +
      "<description>A towering stone gate, portcullis raised, banners snapping in the wind.</description>\n",
    );
  });

  it("no longer emits the entities sub-block (entities are their own section)", () => {
    const out = buildLocationContext(location);
    expect(out).not.toContain("entities:");
    expect(out).not.toContain("Guard");
  });

  it("skips a blank description and prints name exactly once", () => {
    const loc: GameLocation & { entity?: string[] } = { id: "loc2", name: "Empty Field" };
    const out = buildLocationContext(loc);
    expect(out).toBe("name: Empty Field\n");
    expect(out).not.toContain("description:");
  });

  it("never emits the sub-location parentId (editor-only; not part of the AI feed)", () => {
    const loc: GameLocation & { entity?: string[] } = { id: "child", name: "Cellar", parentId: "loc1" };
    const out = buildLocationContext(loc);
    expect(out).toBe("name: Cellar\n");
    expect(out).not.toContain("parentId");
    expect(out).not.toContain("loc1");
  });
});

describe("buildSublocationsContext / buildSublocationEntitiesContext", () => {
  const keep: GameLocation = { id: "p", name: "Keep" };
  const cellar: GameLocation = { id: "a", name: "Cellar", parentId: "p", aiDescription: "A damp stone cellar.", aiSummary: "A damp cellar." };
  const tower: GameLocation = { id: "b", name: "Tower", parentId: "p", aiDescription: "A tall watchtower." };
  const subCellar: GameLocation = { id: "gc", name: "Sub-cellar", parentId: "a" }; // grandchild of Keep
  const locs = [keep, cellar, tower, subCellar];
  const rat: Entity = { id: "g1", name: "Rat", aiDescription: "A big rat.", locations: ["a"] };

  it("sublocations: N/A for null or a childless location", () => {
    expect(buildSublocationsContext(null, locs)).toBe(NONE_PLACEHOLDER);
    expect(buildSublocationsContext(tower, locs)).toBe(NONE_PLACEHOLDER); // Tower has no children
  });

  it("sublocations: lists only direct children (not grandchildren) with their descriptions", () => {
    const out = buildSublocationsContext(keep, locs);
    expect(out).toContain("Cellar: A damp stone cellar.");
    expect(out).toContain("Tower: A tall watchtower.");
    expect(out).not.toContain("Sub-cellar"); // grandchild is not surfaced
  });

  it("sublocations: preferSummary uses the summary, markdown bolds the name", () => {
    expect(buildSublocationsContext(keep, locs, { preferSummary: true })).toContain("Cellar: A damp cellar.");
    expect(buildSublocationsContext(keep, locs, { format: "markdown" })).toContain("- **Cellar:** A damp stone cellar.");
  });

  it("sublocation entities: rosters entities from direct children, N/A when none", () => {
    const out = buildSublocationEntitiesContext(keep, locs, [], [rat], AS_LISTED);
    expect(out).toContain("Rat");
    expect(out).toContain("A big rat.");
    // Cellar's own child (Sub-cellar) has no entities → N/A.
    expect(buildSublocationEntitiesContext(cellar, locs, [], [rat], AS_LISTED)).toBe(NONE_PLACEHOLDER);
    expect(buildSublocationEntitiesContext(null, locs, [], [rat], AS_LISTED)).toBe(NONE_PLACEHOLDER);
  });

  it("sublocation entities: excludeIds drops anyone shown in a higher-precedence roster (present here)", () => {
    expect(buildSublocationEntitiesContext(keep, locs, [], [rat], AS_LISTED, { excludeIds: ["g1"] })).toBe(NONE_PLACEHOLDER);
  });

  it("sublocationEntityIds: deduped union across direct children only", () => {
    expect(sublocationEntityIds(keep, locs, [], [rat], AS_LISTED)).toEqual(["g1"]);
    expect(sublocationEntityIds(tower, locs, [], [rat], AS_LISTED)).toEqual([]);
    expect(sublocationEntityIds(null, locs, [], [rat], AS_LISTED)).toEqual([]);
  });

  it("sublocation entities: someone who belongs to two children is rostered once", () => {
    const bat: Entity = { id: "g2", name: "Bat", aiDescription: "A bat.", locations: ["a", "b"] };
    expect(sublocationEntityIds(keep, locs, [], [rat, bat], AS_LISTED)).toEqual(["g1", "g2"]);
  });
});

describe("buildReachableLocationsContext / buildReachableEntitiesContext", () => {
  // town (Mayor) > { houseA (Alice), Sarah's House (Sarah), Mall } ; houseA > roomA ; plus a top-level location.
  const town: GameLocation = { id: "town", name: "Town", aiDescription: "A small town." };
  const houseA: GameLocation = { id: "a", name: "House A", parentId: "town" };
  const sarahs: GameLocation = { id: "b", name: "Sarah's House", parentId: "town", aiDescription: "Where Sarah lives." };
  const mall: GameLocation = { id: "m", name: "Mall", parentId: "town", aiDescription: "A big mall." };
  const roomA: GameLocation = { id: "ra", name: "Room A", parentId: "a" }; // child of houseA, not a sibling
  const top: GameLocation = { id: "top", name: "Overworld" }; // top-level, no parent
  const locs = [town, houseA, sarahs, mall, roomA, top];
  const sarah: Entity = { id: "sarah", name: "Sarah", aiDescription: "A friendly neighbor.", locations: ["b"] };
  const mayor: Entity = { id: "mayor", name: "Mayor", aiDescription: "Runs the town.", locations: ["town"] };

  it("reachable locations: the containing location and its neighbors — not self, not children", () => {
    const out = buildReachableLocationsContext(houseA, locs, []);
    expect(out).toContain("Town: A small town.");
    expect(out).toContain("Sarah's House: Where Sarah lives.");
    expect(out).toContain("Mall: A big mall.");
    expect(out).not.toContain("House A"); // self
    expect(out).not.toContain("Room A"); // child — that's the sub-locations chip's job
  });

  it("reachable locations: the containing location comes first", () => {
    const lines = buildReachableLocationsContext(houseA, locs, []).trim().split("\n");
    expect(lines[0]).toContain("Town");
  });

  it("reachable locations: an only child still reaches the place that contains it", () => {
    // Room A has no siblings and no children. Without the parent this is N/A and the router has no candidates
    // at all — the player walks in and can never leave.
    expect(buildReachableLocationsContext(roomA, locs, [])).toContain("House A");
  });

  it("reachable locations: N/A for a top-level location with no Connection", () => {
    expect(buildReachableLocationsContext(top, locs, [])).toBe(NONE_PLACEHOLDER);
  });

  it("reachable locations: a parentId pointing at nothing still lists the neighbors", () => {
    const orphaned = [houseA, sarahs, mall]; // no Town in the world
    const out = buildReachableLocationsContext(houseA, orphaned, []);
    expect(out).toContain("Sarah's House");
    expect(out).not.toContain("Town");
  });

  describe("with Connections", () => {
    const harbor: GameLocation = { id: "h", name: "Harbor", aiDescription: "Salt and rope." }; // top-level
    const world = [...locs, harbor];
    const names = (at: GameLocation, connections: Connection[]) => buildReachableLocationsContext(at, world, connections, { nameOnly: true });

    it("lists a place a Connection leads to, from both ends of a two-way one", () => {
      const road: Connection = { id: "road", a: "top", b: "h", aToB: {}, bToA: {} };
      expect(buildReachableLocationsContext(top, world, [road]).trim()).toBe("Harbor: Salt and rope.");
      expect(names(harbor, [road])).toBe("Overworld");
    });

    it("lists the containing location first, then its neighbors, then the places across a Connection", () => {
      expect(names(houseA, [{ id: "road", a: "h", b: "a", aToB: {}, bToA: {} }])).toBe("Town, Sarah's House, Mall, Harbor");
      // A Connection to the containing location itself does not move it down the list.
      expect(names(houseA, [{ id: "door", a: "a", b: "town", aToB: {}, bToA: {} }])).toBe("Town, Sarah's House, Mall");
    });

    it("lists a one-way Connection only from the end the player can leave", () => {
      const drop: Connection = { id: "drop", a: "top", b: "h", aToB: {} };
      expect(names(top, [drop])).toBe("Harbor");
      expect(names(harbor, [drop])).toBe(NONE_PLACEHOLDER);
    });

    it("leaves out a neighbor whose only way is a one-way Connection in", () => {
      expect(names(houseA, [{ id: "chute", a: "m", b: "a", aToB: {} }])).toBe("Town, Sarah's House");
    });

    it("leaves a sub-location to its own chip, even across a Connection", () => {
      const connections: Connection[] = [{ id: "stairs", a: "a", b: "ra", aToB: {}, bToA: {} }];
      expect(names(houseA, connections)).toBe("Town, Sarah's House, Mall");
      expect(buildSublocationsContext(houseA, world, { nameOnly: true })).toBe("Room A");
    });

    it("keeps a Far place, and skips one the world no longer has", () => {
      expect(names(top, [{ id: "sea", a: "top", b: "h", aToB: {}, bToA: {}, distance: "far" }])).toBe("Harbor");
      expect(names(top, [{ id: "gone", a: "top", b: "missing", aToB: {}, bToA: {} }])).toBe(NONE_PLACEHOLDER);
    });
  });

  it("reachable entities: gathers the containing location's cast alongside the neighbors'", () => {
    const out = buildReachableEntitiesContext(houseA, locs, [], [sarah, mayor], AS_LISTED);
    expect(out).toContain("Sarah");
    expect(out).toContain("Mayor");
    expect(out).toContain("Runs the town.");
  });

  it("reachable entities: honors excludeIds, N/A when nobody is left or nothing is reachable", () => {
    expect(buildReachableEntitiesContext(houseA, locs, [], [sarah, mayor], AS_LISTED, { excludeIds: ["sarah", "mayor"] })).toBe(NONE_PLACEHOLDER);
    expect(buildReachableEntitiesContext(top, locs, [], [sarah], AS_LISTED)).toBe(NONE_PLACEHOLDER);
  });

  it("reachableEntityIds: dedupes someone standing in two reachable places", () => {
    const twoPlaceMayor: Entity = { ...mayor, locations: ["town", "m"] }; // Mayor is in Town and at the Mall
    expect(reachableEntityIds(houseA, [town, houseA, sarahs, mall], [], [sarah, twoPlaceMayor], AS_LISTED).sort())
      .toEqual(["mayor", "sarah"]);
    expect(reachableEntityIds(top, locs, [], [sarah, mayor], AS_LISTED)).toEqual([]); // top-level → nothing reachable
  });
});

describe("Known In rosters", () => {
  // rosewood > { throne, inn > cellar, market } ; ashby is top-level, joined to the market by a Connection.
  const rosewood: GameLocation = { id: "rosewood", name: "Rosewood" };
  const throne: GameLocation = { id: "throne", name: "Throne Room", parentId: "rosewood" };
  const inn: GameLocation = { id: "inn", name: "Inn", parentId: "rosewood" };
  const cellar: GameLocation = { id: "cellar", name: "Cellar", parentId: "inn" };
  const market: GameLocation = { id: "market", name: "Market", parentId: "rosewood" };
  const ashby: GameLocation = { id: "ashby", name: "Ashby" };
  const locs = [rosewood, throne, inn, cellar, market, ashby];
  const road: Connection = { id: "road", a: "market", b: "ashby", aToB: {}, bToA: {} };

  const queen: Entity = {
    id: "queen", name: "Queen", locations: ["throne"], knownIn: ["rosewood"],
    aiDescription: "Long history of the crown.", aiSummary: "The ruling queen.",
  };
  const sage: Entity = { id: "sage", name: "Sage", locations: ["throne"], knownIn: "nowhere" };
  const guard: Entity = { id: "guard", name: "Guard", locations: ["throne"] };
  const smith: Entity = { id: "smith", name: "Smith", locations: ["ashby"] };

  it("a pick covers its whole subtree, at any depth", () => {
    expect(knownEntityIds(inn, locs, [queen])).toEqual(["queen"]);
    expect(knownEntityIds(cellar, locs, [queen])).toEqual(["queen"]);
    expect(knownEntityIds(rosewood, locs, [queen])).toEqual(["queen"]);
  });

  it("a pick covers nothing outside its subtree", () => {
    expect(knownEntityIds(ashby, locs, [queen])).toEqual([]);
    expect(knownEntityIds(inn, locs, [{ ...queen, knownIn: ["market"] }])).toEqual([]);
  });

  it("leaves out an unpicked Persona-Only entity and the played persona, however they are picked", () => {
    const only = { ...queen, id: "only", persona: true, personaOnly: true };
    const playable = { ...queen, id: "playable", persona: true };
    expect(knownEntityIds(inn, locs, [queen, only, playable], [], undefined)).toEqual(["queen", "playable"]);
    expect(knownEntityIds(inn, locs, [queen, only, playable], [], { source: "world", entityId: "playable" })).toEqual(["queen"]);
    expect(knownEntityIds(inn, locs, [queen, only], [], { source: "world", entityId: "only" })).toEqual(["queen"]);
  });

  it("leaves out a Persona-Only entity a relationship pulls in", () => {
    const only = { ...guard, id: "only", persona: true, personaOnly: true };
    expect(knownEntityIds(inn, locs, [guard, only], ["guard", "only"])).toEqual(["guard"]);
  });

  it("Nearby and Nowhere entities are never on the known roster", () => {
    expect(knownEntityIds(inn, locs, [sage, guard])).toEqual([]);
  });

  it("an emptied pick list falls back to Nearby: reachable again, not known", () => {
    const emptied = { ...queen, knownIn: [] };
    expect(knownEntityIds(inn, locs, [emptied])).toEqual([]);
    expect(reachableEntityIds(inn, locs, [], [emptied], AS_LISTED)).toEqual(["queen"]);
  });

  it("picks stay fixed when the entity moves", () => {
    const away = { ...queen, locations: ["ashby"] };
    expect(knownEntityIds(cellar, locs, [away])).toEqual(["queen"]);
  });

  it("the reachable roster lists only Nearby entities", () => {
    expect(reachableEntityIds(inn, locs, [], [queen, sage, guard], AS_LISTED)).toEqual(["guard"]);
  });

  it("the sublocations roster lists only Nearby entities", () => {
    expect(sublocationEntityIds(rosewood, locs, [], [queen, sage, guard], AS_LISTED)).toEqual(["guard"]);
  });

  it("the known roster sends name and summary only, even under Full content", () => {
    const owned = { queen: [{ id: "t", name: "Crowned" }] } as never;
    const out = buildKnownEntitiesContext(inn, locs, [queen], { ownedTraits: owned });
    expect(out).toContain("Queen");
    expect(out).toContain("The ruling queen.");
    expect(out).not.toContain("Long history");
    expect(out).not.toContain("Crowned");
  });

  it("the known roster drops anyone a higher scope listed, and is N/A when empty", () => {
    expect(buildKnownEntitiesContext(inn, locs, [queen], { excludeIds: ["queen"] })).toBe(NONE_PLACEHOLDER);
    expect(buildKnownEntitiesContext(ashby, locs, [queen])).toBe(NONE_PLACEHOLDER);
    expect(buildKnownEntitiesContext(null, locs, [queen])).toBe(NONE_PLACEHOLDER);
  });

  describe("Nearby reach", () => {
    it("lists someone one Nearby Connection away", () => {
      expect(reachableEntityIds(market, locs, [road], [smith, guard], AS_LISTED).sort()).toEqual(["guard", "smith"]);
    });

    it("leaves out someone across a Far Connection", () => {
      expect(reachableEntityIds(market, locs, [{ ...road, distance: "far" }], [smith, guard], AS_LISTED)).toEqual(["guard"]);
    });

    it("a one-way leg is Nearby from both ends", () => {
      const oneWay: Connection = { id: "road", a: "market", b: "ashby", bToA: {} };
      expect(reachableEntityIds(market, locs, [oneWay], [smith], AS_LISTED)).toEqual(["smith"]);
      expect(reachableEntityIds(ashby, locs, [oneWay], [{ ...guard, locations: ["market"] }], AS_LISTED)).toEqual(["guard"]);
    });

    it("a Far Connection over an implicit pair drops that sibling", () => {
      const farWalk: Connection = { id: "walk", a: "inn", b: "throne", aToB: {}, bToA: {}, distance: "far" };
      expect(reachableEntityIds(inn, locs, [farWalk], [guard], AS_LISTED)).toEqual([]);
      expect(reachableEntityIds(inn, locs, [], [guard], AS_LISTED)).toEqual(["guard"]);
    });

    it("never chains: two links away is out of reach", () => {
      expect(reachableEntityIds(inn, locs, [road], [smith], AS_LISTED)).toEqual([]);
    });

    it("the sublocations roster drops a child across a Far Connection", () => {
      const farStair: Connection = { id: "stair", a: "rosewood", b: "throne", aToB: {}, bToA: {}, distance: "far" };
      expect(sublocationEntityIds(rosewood, locs, [], [guard], AS_LISTED)).toEqual(["guard"]);
      expect(sublocationEntityIds(rosewood, locs, [farStair], [guard], AS_LISTED)).toEqual([]);
    });
  });
});

describe("navigableDestinations / buildDestinationsContext", () => {
  // hamlet > { green, cottage, eelhouse } ; a two-way Connection joins Green to a top-level Landing.
  const green: GameLocation = { id: "green", name: "Green", parentId: "hamlet" };
  const cottage: GameLocation = { id: "cottage", name: "Cottage", parentId: "hamlet", aiSummary: "A blue-doored cottage." };
  const eelhouse: GameLocation = { id: "eel", name: "Eelhouse", parentId: "hamlet" };
  const landing: GameLocation = { id: "landing", name: "Landing" }; // top-level
  const locs = [green, cottage, eelhouse, landing];
  const greenLanding: Connection = { id: "c1", a: "green", b: "landing", aToB: {}, bToA: {} };
  const conns = [greenLanding];

  // The same hamlet, with the containing location actually present in the world.
  const hamlet: GameLocation = { id: "hamlet", name: "Hamlet", aiSummary: "A reed-thatched hamlet." };
  const nested = [hamlet, green, cottage, eelhouse, landing];

  it("is empty for an unconnected top-level location, however many exist in the world", () => {
    // The shape a real 50-turn session ran in: four top-level locations, none linked to any other.
    // Every one is a dead end, so the location router's reply can never match anything — which is why
    // GameViewer gates the request on this list rather than on `locations.length > 1`.
    const a: GameLocation = { id: "a", name: "Office" };
    const b: GameLocation = { id: "b", name: "Dorms" };
    const c: GameLocation = { id: "c", name: "Academy" };
    expect(navigableDestinations(a, [a, b, c], [])).toEqual([]);
    expect(buildDestinationsContext(a, [a, b, c], [])).toBe(NONE_PLACEHOLDER);
  });

  it("unions Connections + sub-locations + reachable siblings, deduped, excluding self", () => {
    const names = navigableDestinations(green, locs, conns).map((l) => l.name).sort();
    // Landing comes from the Connection; Cottage and Eelhouse are siblings the tree links for free.
    expect(names).toEqual(["Cottage", "Eelhouse", "Landing"]);
  });

  it("includes the containing location, so nesting is two-way", () => {
    expect(navigableDestinations(green, nested, conns).map((l) => l.name).sort())
      .toEqual(["Cottage", "Eelhouse", "Hamlet", "Landing"]);
  });

  it("lets a leaf sub-location back out instead of stranding the player", () => {
    // No children, no siblings, no Connections: the containing location is the only way out. Without it this
    // is empty, the router has zero candidates, and the player is stuck for the rest of the playthrough.
    const cellar: GameLocation = { id: "cellar", name: "Cellar", parentId: "cottage" };
    expect(navigableDestinations(cellar, [hamlet, cottage, cellar], []).map((l) => l.name)).toEqual(["Cottage"]);
  });

  it("skips a Connection pointing at a location the world no longer has", () => {
    const dangling: Connection = { id: "c9", a: "green", b: "gone", aToB: {}, bToA: {} };
    const names = navigableDestinations(green, [green, cottage, eelhouse], [dangling]).map((l) => l.name).sort();
    expect(names).toEqual(["Cottage", "Eelhouse"]);
  });

  it("a top-level location reaches only what a Connection gives it", () => {
    expect(navigableDestinations(landing, locs, conns).map((l) => l.name)).toEqual(["Green"]);
    expect(navigableDestinations(landing, locs, [])).toEqual([]); // no Connection → top-level dead end
  });

  it("a one-way Connection is offered at its start and absent at its end", () => {
    const drop: Connection = { id: "c2", a: "green", b: "landing", aToB: {} };
    expect(navigableDestinations(green, locs, [drop]).map((l) => l.name)).toContain("Landing");
    expect(navigableDestinations(landing, locs, [drop])).toEqual([]);
  });

  it("a one-way Connection between siblings replaces their free travel, both ways", () => {
    // ADR-0002: the pair's implicit link is gone, so Cottage cannot walk back to Green even though the
    // containment tree would otherwise hand it that trip for nothing.
    const oneWay: Connection = { id: "c3", a: "green", b: "cottage", aToB: {} };
    expect(navigableDestinations(green, nested, [oneWay]).map((l) => l.name).sort())
      .toEqual(["Cottage", "Eelhouse", "Hamlet"]);
    expect(navigableDestinations(cottage, nested, [oneWay]).map((l) => l.name).sort())
      .toEqual(["Eelhouse", "Hamlet"]);
  });

  it("a one-way Connection to a child replaces the way back up", () => {
    const chute: Connection = { id: "c4", a: "hamlet", b: "green", aToB: {} };
    expect(navigableDestinations(hamlet, nested, [chute]).map((l) => l.name).sort())
      .toEqual(["Cottage", "Eelhouse", "Green"]);
    // Green keeps its siblings but loses the parent it no longer has an implicit link to.
    expect(navigableDestinations(green, nested, [chute]).map((l) => l.name).sort())
      .toEqual(["Cottage", "Eelhouse"]);
  });

  it("navigates a world with no Connections exactly as it did before they existed", () => {
    expect(navigableDestinations(green, nested, []).map((l) => l.name).sort())
      .toEqual(["Cottage", "Eelhouse", "Hamlet"]);
  });

  it("buildDestinationsContext renders name: summary lines and N/A when nothing is reachable", () => {
    const out = buildDestinationsContext(green, locs, conns, { preferSummary: true });
    expect(out).toContain("Cottage: A blue-doored cottage.");
    expect(out).toContain("Eelhouse");
    const isolated: GameLocation = { id: "iso", name: "Void" };
    expect(buildDestinationsContext(isolated, [isolated], [])).toBe(NONE_PLACEHOLDER);
    expect(buildDestinationsContext(null, locs, conns)).toBe(NONE_PLACEHOLDER);
  });

  it("trails a Connection's travel hint on its destination line, and only its own", () => {
    const portal: Connection = { id: "c5", a: "green", b: "landing", aToB: { hint: "the shimmering portal" }, bToA: { hint: "the shimmering portal" } };
    const out = buildDestinationsContext(green, locs, [portal], { preferSummary: true });
    expect(out).toContain("Landing — via the shimmering portal");
    expect(out).toContain("Cottage: A blue-doored cottage.\n"); // an implicit neighbor carries no suffix
    // The hint says how, never which way: no direction language reaches the prompt.
    expect(out).not.toMatch(/one-way|cannot|return|do not/i);
    const md = buildDestinationsContext(green, locs, [portal], { format: "markdown" });
    expect(md).toContain("- **Landing** — via the shimmering portal");
    const xml = buildDestinationsContext(green, locs, [portal], { format: "xml" });
    expect(xml).toContain("<via>the shimmering portal</via>");
  });

  it("tags a list item's text as summary only when its authored summary won", () => {
    const xml = buildDestinationsContext(green, locs, conns, { preferSummary: true, format: "xml" });
    expect(xml).toContain("<summary>A blue-doored cottage.</summary>");
    expect(buildDestinationsContext(green, locs, conns, { format: "xml" })).not.toContain("<summary>");
  });

  describe("a hint for each direction", () => {
    const hintTo = (from: GameLocation, to: GameLocation, connections: Connection[]) =>
      navigableDestinationEntries(from, locs, connections).find((e) => e.location.id === to.id)?.hint;

    it("gives each trip the hint of the leg it travels", () => {
      const steps: Connection = {
        id: "c6", a: "green", b: "landing", aToB: { hint: "down the steps" }, bToA: { hint: "up the steps" },
      };
      expect(hintTo(green, landing, [steps])).toBe("down the steps");
      expect(hintTo(landing, green, [steps])).toBe("up the steps");
      expect(buildDestinationsContext(landing, locs, [steps])).toContain("Green — via up the steps");
    });

    it("gives no hint to a leg without one, even when the other leg has one", () => {
      const oneSided: Connection = { id: "c7", a: "green", b: "landing", aToB: { hint: "down the steps" }, bToA: {} };
      expect(hintTo(landing, green, [oneSided])).toBeUndefined();
      expect(buildDestinationsContext(landing, locs, [oneSided])).not.toMatch(/^Green — via/m);
    });

    it("offers no return trip on a one-way Connection whose leg has a hint", () => {
      const drop: Connection = { id: "c8", a: "landing", b: "green", bToA: { hint: "down the steps" } };
      expect(hintTo(green, landing, [drop])).toBe("down the steps");
      expect(navigableDestinationEntries(landing, locs, [drop])).toEqual([]);
    });
  });
});

describe("walkableDestinations / buildDestinationsContext reach", () => {
  // farm > { barn, yard } ; town > { store > backroom, well } ; a lane joins Yard to Town both ways.
  const farm: GameLocation = { id: "farm", name: "Farm" };
  const barn: GameLocation = { id: "barn", name: "Barn", parentId: "farm" };
  const yard: GameLocation = { id: "yard", name: "Yard", parentId: "farm", aiSummary: "A muddy yard." };
  const town: GameLocation = { id: "town", name: "Town", aiSummary: "A market town." };
  const store: GameLocation = { id: "store", name: "Store", parentId: "town", aiSummary: "A general store." };
  const backroom: GameLocation = { id: "backroom", name: "Backroom", parentId: "store" };
  const well: GameLocation = { id: "well", name: "Well", parentId: "town" };
  const places = [farm, barn, yard, town, store, backroom, well];
  const lane: Connection = { id: "lane", a: "yard", b: "town", aToB: { hint: "down the lane" }, bToA: {} };
  const names = (from: GameLocation, locations = places) =>
    walkableDestinations(from, locations, [lane]).map((l) => l.name);

  it("lists every place up to 3 moves away, nearest first, and none past it", () => {
    expect(names(barn)).toEqual(["Farm", "Yard", "Town", "Store", "Well"]);
  });

  it("trails a far place with the places it passes through, and keeps a one-move Connection's hint", () => {
    const out = buildDestinationsContext(yard, places, [lane], { preferSummary: true });
    expect(out).toContain("Town: A market town. — via down the lane\n");
    expect(out).toContain("Store: A general store. — via Town\n");
    expect(out).toContain("Backroom — via Town, then Store\n");
    expect(out).toContain("Barn\n"); // a one-move implicit place carries no tail
    const fromBarn = buildDestinationsContext(barn, places, [lane], { preferSummary: true, format: "markdown" });
    expect(fromBarn).toContain("- **Store:** A general store. — via Yard, then Town\n");
  });

  it("keeps only the nearest place of a shared name", () => {
    const farCellar: GameLocation = { id: "far-cellar", name: "Cellar", parentId: "town" }; // 3 moves from the Barn
    const nearCellar: GameLocation = { id: "near-cellar", name: "the cellar", parentId: "farm" };
    const entries = walkableDestinationEntries(barn, [...places, farCellar, nearCellar], [lane]);
    expect(entries.filter((e) => e.location.name.toLowerCase().endsWith("cellar")).map((e) => e.location.id))
      .toEqual(["near-cellar"]);
  });

  it("lists neither place when two of a name are equally near", () => {
    // Both mills sit beside the Barn, one move each.
    const millA: GameLocation = { id: "mill-a", name: "Mill", parentId: "farm" };
    const millB: GameLocation = { id: "mill-b", name: "Mill", parentId: "farm" };
    expect(names(barn, [...places, millA, millB])).not.toContain("Mill");
    // Two moves apart, past the Town: the Yard's own lane makes one nearer, so it lists.
    const millC: GameLocation = { id: "mill-c", name: "Mill", parentId: "town" };
    expect(walkableDestinations(yard, [...places, millA, millC], [lane]).map((l) => l.id)).toContain("mill-a");
  });

  it("drops a far place that shares the current location's name", () => {
    const farBarn: GameLocation = { id: "far-barn", name: "Barn", parentId: "town" };
    expect(walkableDestinations(barn, [...places, farBarn], [lane]).map((l) => l.id)).not.toContain("far-barn");
  });
});

describe("the <ENTITIES> roster", () => {
  it("returns the placeholder for a location with no entities", () => {
    expect(rosterAsListed({ id: "loc2", name: "Empty Field" }, [guard])).toBe(NONE_PLACEHOLDER);
  });

  it("rosters a multi-location entity at every place it lists, simultaneously", () => {
    const roamer: Entity = { ...guard, locations: ["loc1", "docks"] };
    const docks: GameLocation = { id: "docks", name: "The Docks" };
    expect(rosterAsListed(location, [roamer], { nameOnly: true })).toBe("Guard");
    expect(rosterAsListed(docks, [roamer], { nameOnly: true })).toBe("Guard");
  });

  it("emits only allow-listed fields — an unknown field never leaks to the AI by default", () => {
    const out = rosterAsListed(
      location,
      [{ ...guard, playerDescription: "What the player reads.", imageTags: "1girl, blue_hair", placeholders: [], someFutureField: "secret editor state" } as never],
    );
    expect(out).not.toContain("imageTags"); // booru tags for image gen, not story context
    expect(out).not.toContain("blue_hair");
    expect(out).not.toContain("playerDescription");
    expect(out).not.toContain("What the player reads.");
    expect(out).not.toContain("placeholders");
    expect(out).not.toContain("someFutureField"); // dropped without anyone updating the builder
    expect(out).not.toContain("secret editor state");
    expect(out).toContain("description: A burly guard in full plate, scarred from old wars."); // aiDescription still lands
  });

  it("emits a top-level roster (name as subject, indented fields) with full aiDescription by default", () => {
    const out = rosterAsListed(location, [guard]);
    expect(out).toContain("Guard\n");
    expect(out).toContain("  description: A burly guard in full plate, scarred from old wars.");
    expect(out).toContain("  type: npc");
    expect(out).not.toContain("- name:"); // no field-label bullet in the simple form
    expect(out).not.toContain("aiSummary");
  });

  it("markdown format leads each entity with a bold-name bullet and nested bold-key fields", () => {
    const out = rosterAsListed(location, [guard], { format: "markdown" });
    expect(out).toContain("- **Guard**");
    expect(out).toContain("  - **description:** A burly guard in full plate, scarred from old wars.");
    expect(out).toContain("  - **type:** npc");
  });

  it("xml format wraps each entity in <entity> with <name> and one <key> child per field", () => {
    const out = rosterAsListed(location, [guard], { format: "xml" });
    expect(out).toBe(
      "<entity>\n" +
      "  <name>Guard</name>\n" +
      "  <description>A burly guard in full plate, scarred from old wars.</description>\n" +
      "  <type>npc</type>\n" +
      "</entity>\n",
    );
  });

  it("prefers aiSummary for entities when preferSummary is set", () => {
    const out = rosterAsListed(location, [guard], { preferSummary: true });
    expect(out).toContain("  summary: A burly scarred guard.");
    expect(out).not.toContain("description:");
    expect(out).not.toContain("full plate");
  });

  it("falls back to aiDescription when aiSummary is empty or whitespace", () => {
    const ent: Entity = { id: "e2", name: "Merchant", aiDescription: "A shrewd traveling merchant.", aiSummary: "", locations: ["loc1"] };
    const out = rosterAsListed(location, [ent], { preferSummary: true });
    expect(out).toContain("  description: A shrewd traveling merchant.");
  });

  it("returns the placeholder when nobody belongs to the location", () => {
    const elsewhere: GameLocation = { ...location, id: "loc-empty" };
    expect(rosterAsListed(elsewhere, [guard])).toBe(NONE_PLACEHOLDER);
  });

  describe("owned traits in force", () => {
    // A wolf with a temperament group; Tamed and Calm are in force, Scarred is owned but not active.
    const wolf: Entity = {
      id: "wolf", name: "Ash", aiDescription: "A gray wolf.", aiSummary: "A gray wolf.", locations: ["loc1"],
      traitGroups: [{ id: "temper", name: "Temperament", aiDescription: "How Ash meets strangers.", parentId: null }],
      traits: [
        { id: "calm", name: "Calm", groupId: "temper", aiDescription: "Ash waits before acting.", modifiers: [] },
        { id: "tamed", name: "Tamed", aiDescription: "Ash obeys the player.", modifiers: [], order: 0 },
        { id: "scarred", name: "Scarred", aiDescription: "An old wound across the muzzle.", modifiers: [], order: 1 },
      ],
    };
    const ownedTraits = { wolf: ["tamed", "calm"] };

    it("gives each trait's AI description under its name in the full context", () => {
      const out = renderEntityRoster(["wolf"], [wolf], { ownedTraits });
      expect(out).toBe(
        "Ash\n" +
        "  description: A gray wolf.\n" +
        "  traits:\n" +
        "    Tamed: Ash obeys the player.\n" +
        "    Temperament:\n" +
        "      How Ash meets strangers.\n" +
        "      Calm: Ash waits before acting.\n",
      );
    });

    it("nests the traits the same way in markdown and xml", () => {
      const md = renderEntityRoster(["wolf"], [wolf], { ownedTraits, format: "markdown" });
      expect(md).toContain("  - **traits:**\n    - **Tamed:** Ash obeys the player.\n    - **Temperament:** How Ash meets strangers.\n      - **Calm:** Ash waits before acting.\n");
      const xml = renderEntityRoster(["wolf"], [wolf], { ownedTraits, format: "xml" });
      expect(xml).toContain("  <traits>\n    <trait>\n      <name>Tamed</name>\n      <description>Ash obeys the player.</description>\n    </trait>\n");
      expect(xml).toContain("  </traits>\n</entity>\n");
    });

    it("gives the summary one line of trait names, in tree order", () => {
      const out = renderEntityRoster(["wolf"], [wolf], { ownedTraits, preferSummary: true });
      expect(out).toBe("Ash\n  summary: A gray wolf.\n  traits: Tamed, Calm\n");
      expect(renderEntityRoster(["wolf"], [wolf], { ownedTraits, preferSummary: true, format: "xml" }))
        .toContain("  <traits>Tamed, Calm</traits>\n");
    });

    it("leaves out an owned trait that is not in force, and the whole line when none is", () => {
      expect(renderEntityRoster(["wolf"], [wolf], { ownedTraits })).not.toContain("Scarred");
      expect(renderEntityRoster(["wolf"], [wolf], { ownedTraits: { wolf: [] } })).not.toContain("traits");
      expect(renderEntityRoster(["wolf"], [wolf])).not.toContain("traits");
    });

    it("keeps the name-only content to names", () => {
      expect(renderEntityRoster(["wolf"], [wolf], { ownedTraits, nameOnly: true })).toBe("Ash");
    });

    it("lists a hidden group's traits with no heading", () => {
      const hidden = { ...wolf, traitGroups: wolf.traitGroups!.map((g) => ({ ...g, aiVisible: false })) };
      expect(renderEntityRoster(["wolf"], [hidden], { ownedTraits })).toBe(
        "Ash\n" +
        "  description: A gray wolf.\n" +
        "  traits:\n" +
        "    Calm: Ash waits before acting.\n" +
        "    Tamed: Ash obeys the player.\n",
      );
    });
  });

  it("skips a rostered id that resolves to no entity, and is N/A when none of them do", () => {
    expect(renderEntityRoster(["missing", "e1"], [guard])).toContain("Guard");
    expect(renderEntityRoster(["missing"], [guard])).toBe(NONE_PLACEHOLDER);
    expect(renderEntityRoster(["missing"], [guard], { nameOnly: true })).toBe(NONE_PLACEHOLDER);
  });

  it("surfaces aliases as an 'also known as' line, joined, right after the name", () => {
    const aka = { ...guard, aliases: ["Matron", "Em"] };
    const simple = rosterAsListed(location, [aka]);
    expect(simple).toContain("  also known as: Matron, Em");
    const md = rosterAsListed(location, [aka], { format: "markdown" });
    expect(md).toContain("  - **also known as:** Matron, Em");
    const xml = rosterAsListed(location, [aka], { format: "xml" });
    expect(xml).toContain("  <name>Guard</name>\n  <aliases>Matron, Em</aliases>\n"); // spaced label can't be an xml tag
  });

  it("emits no alias line when aliases are absent, empty, or blank", () => {
    expect(rosterAsListed(location, [guard])).not.toContain("also known as");
    expect(rosterAsListed(location, [{ ...guard, aliases: [] }])).not.toContain("also known as");
    expect(rosterAsListed(location, [{ ...guard, aliases: ["  "] }])).not.toContain("also known as");
  });

  it("renders pronouns after the aliases in each format", () => {
    const she = { ...guard, aliases: ["Em"], pronouns: " she/her " };
    expect(rosterAsListed(location, [she])).toContain("  also known as: Em\n  pronouns: she/her\n");
    expect(rosterAsListed(location, [she], { format: "markdown" }))
      .toContain("  - **also known as:** Em\n  - **pronouns:** she/her\n");
    expect(rosterAsListed(location, [she], { format: "xml" }))
      .toContain("  <aliases>Em</aliases>\n  <pronouns>she/her</pronouns>\n");
  });

  it("renders an entity with no pronouns exactly as one without the field", () => {
    for (const format of ["simple", "markdown", "xml"] as const) {
      const bare = rosterAsListed(location, [guard], { format });
      expect(rosterAsListed(location, [{ ...guard, pronouns: "" }], { format })).toBe(bare);
      expect(rosterAsListed(location, [{ ...guard, pronouns: "  " }], { format })).toBe(bare);
      expect(bare).not.toContain("pronouns");
    }
  });

  it("never sends the Persona mark to the AI", () => {
    expect(rosterAsListed(location, [{ ...guard, persona: true }])).toBe(rosterAsListed(location, [guard]));
  });

  it("never emits editor-only grouping fields (groupId/order) to the AI", () => {
    // Grouping is purely organizational; the entity context is identical whether grouped or not.
    const grouped: Entity = { id: "g9", name: "Synthia", aiDescription: "The matron.", groupId: "elf", order: 2, locations: ["l"] };
    const loc: GameLocation = { id: "l", name: "Hall" };
    const out = rosterAsListed(loc, [grouped]);
    expect(out).toContain("Synthia\n");
    expect(out).toContain("description: The matron.");
    expect(out).not.toContain("groupId");
    expect(out).not.toContain("order");
  });
});

describe('name-only content variant', () => {
  const here: GameLocation = {
    id: 'l1', name: "Sarah's Place", description: '', aiDescription: 'A cramped flat above the laundromat.',
    aiSummary: 'A cramped flat.',
  } as GameLocation;
  const cast: Entity[] = [
    { id: 'e1', name: 'Sarah Jones', description: '', aiDescription: 'The tenant.', locations: ['l1'] } as Entity,
    { id: 'e2', name: 'Mira', description: '', aiDescription: 'A visitor.', locations: ['l1'] } as Entity,
  ];

  it('returns the bare location name, with none of the description or field labels', () => {
    const out = buildLocationContext(here, { nameOnly: true });
    expect(out).toBe("Sarah's Place");
    expect(out).not.toContain('name:');
    expect(out).not.toContain('laundromat');
  });

  it('returns entity names as a plain comma-separated list', () => {
    expect(rosterAsListed(here, cast, { nameOnly: true })).toBe('Sarah Jones, Mira');
  });

  it('ignores format, since a bare list has nothing to decorate', () => {
    for (const format of ['simple', 'markdown', 'xml'] as const) {
      expect(buildLocationContext(here, { nameOnly: true, format })).toBe("Sarah's Place");
      expect(rosterAsListed(here, cast, { nameOnly: true, format })).toBe('Sarah Jones, Mira');
    }
  });

  it('still returns the N/A placeholder when there is nothing to name', () => {
    expect(rosterAsListed({ ...here, id: 'empty' }, cast, { nameOnly: true })).toBe(NONE_PLACEHOLDER);
  });

  it('leaves the full and summary variants untouched', () => {
    expect(buildLocationContext(here, {})).toContain('laundromat');
    expect(buildLocationContext(here, { preferSummary: true })).toContain('A cramped flat.');
  });
});

describe('buildParentLocationContext', () => {
  const mill: GameLocation = { id: 'p1', name: 'The Old Mill', description: '', aiDescription: 'A gutted mill.', aiSummary: 'A mill.' } as GameLocation;
  const kitchen: GameLocation = { id: 'c1', name: 'Kitchen', description: '', parentId: 'p1' } as GameLocation;
  const locations = [mill, kitchen];

  it('names only the containing location — narrower than reachable', () => {
    expect(buildParentLocationContext(kitchen, locations, { nameOnly: true })).toBe('The Old Mill');
  });

  it('renders the parent in full or summary like any other location list', () => {
    expect(buildParentLocationContext(kitchen, locations, {})).toContain('gutted mill');
    expect(buildParentLocationContext(kitchen, locations, { preferSummary: true })).toContain('A mill.');
  });

  it('is N/A at the top level, so an affixed placement disappears', () => {
    expect(buildParentLocationContext(mill, locations, { nameOnly: true })).toBe(NONE_PLACEHOLDER);
  });

  it('is N/A when the parentId points at nothing', () => {
    const orphan = { ...kitchen, parentId: 'gone' } as GameLocation;
    expect(buildParentLocationContext(orphan, locations, { nameOnly: true })).toBe(NONE_PLACEHOLDER);
  });

  it('excludes the siblings that reachable would include', () => {
    const pantry: GameLocation = { id: 'c2', name: 'Pantry', description: '', parentId: 'p1' } as GameLocation;
    const out = buildParentLocationContext(kitchen, [...locations, pantry], { nameOnly: true });
    expect(out).toBe('The Old Mill');
    expect(out).not.toContain('Pantry');
  });
});

describe('buildSceneEntitiesContext', () => {
  const cast: Entity[] = [
    { id: 'e1', name: 'Sarah Jones', description: '', aiDescription: 'The tenant.' } as Entity,
    { id: 'e2', name: 'Mira', description: '', aiDescription: 'A visitor.' } as Entity,
  ];

  it('lists the recent participants by name, in the order given', () => {
    expect(buildSceneEntitiesContext(['Mira', 'Sarah Jones'], cast, { nameOnly: true })).toBe('Mira, Sarah Jones');
  });

  it('keeps a name no authored entity matches — a character the narration invented', () => {
    expect(buildSceneEntitiesContext(['Mira', 'the ferryman'], cast, { nameOnly: true }))
      .toBe('Mira, the ferryman');
  });

  it('matches names case-insensitively when resolving descriptions', () => {
    expect(buildSceneEntitiesContext(['mira'], cast, {})).toContain('A visitor.');
  });

  it('drops unresolvable names from the described rendering, which has nothing to say about them', () => {
    const out = buildSceneEntitiesContext(['Mira', 'the ferryman'], cast, {});
    expect(out).toContain('Mira');
    expect(out).not.toContain('ferryman');
  });

  it('is N/A when nobody has taken part, so an affixed placement disappears', () => {
    expect(buildSceneEntitiesContext([], cast, { nameOnly: true })).toBe(NONE_PLACEHOLDER);
    expect(buildSceneEntitiesContext(['nobody known'], cast, {})).toBe(NONE_PLACEHOLDER);
  });
});

describe('scenePresentHere (phantom-presence filter for the now-line)', () => {
  const cast: Entity[] = [
    { id: 'e1', name: 'Dean Wolfram' } as Entity,
    { id: 'e2', name: 'Professor Serana' } as Entity,
  ];

  it('drops a defined entity whose home is elsewhere — the character the dialogue kept naming', () => {
    expect(scenePresentHere(['Dean Wolfram', 'Professor Serana'], cast, ['e1'])).toEqual(['Dean Wolfram']);
  });

  it('keeps a defined entity present at this location', () => {
    expect(scenePresentHere(['Professor Serana'], cast, ['e1', 'e2'])).toEqual(['Professor Serana']);
  });

  it('keeps a name no defined entity matches — ad-hoc and just-discovered characters', () => {
    expect(scenePresentHere(['the ferryman'], cast, ['e1'])).toEqual(['the ferryman']);
  });

  it('matches names case-insensitively and tolerates surrounding space', () => {
    expect(scenePresentHere([' dean wolfram '], cast, ['e1'])).toEqual([' dean wolfram ']);
    expect(scenePresentHere([' dean wolfram '], cast, [])).toEqual([]);
  });

  it('with an empty location roster, only unresolvable names survive', () => {
    expect(scenePresentHere(['Dean Wolfram', 'the ferryman'], cast, [])).toEqual(['the ferryman']);
  });
});
