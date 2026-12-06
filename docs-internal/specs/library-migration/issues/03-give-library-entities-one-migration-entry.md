# 03: Give Library Entities One Migration Entry

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: a migration on every stored Library read. A dropped or reordered step shows only on a record whose old shape no test holds.

## What to build

A stored Library character passes through one entity entry in the migration module (Q1, Q4). The stored read calls it and holds no chain of its own.

- The entry takes an untyped record and returns it in the current shape.
- It runs the lone counterparts from ticket 02's step array, in the world's order. The stat-list guard runs before any step that reads a link.
- It adds the start-location drop (Q6).
- It converts carried and shared placeholders. Blueprints pass through (Q18).
- It returns the same object when nothing changes.
- It never writes.

This ticket also owns the one placeholder conversion that other callers use. The Library grid rows and a stored world's card blurb call it (Q11). Tickets 04 and 06 use it and do not build their own.

## Acceptance criteria

- [x] The stored entity read calls the entry and imports no single migration step. `getEntityData` calls `migrateLibraryEntity`; `EntityStorageService.ts` imports only it and `migrateCarriedPlaceholders` from `version`.
- [x] The step order in the entry comes from the step array, not from a second list. `LIBRARY_ENTITY_STEPS` filters `WORLD_STEPS` on `record: 'entity'` (Q28). Mutation: the reversed order turned "matches the world migration of the same entity" red.
- [x] A stored record with a start-location field comes back without it; the test fails when the step is removed. "reads a stored start location as gone", through `getEntityData`. Mutation: the step back to world-only turned it red.
- [x] A current-shape record passed to the entry comes back as the same object. "returns a current record as the same object"; "keeps the reference of a current record through the requirement rows and the gallery" covers both counterparts and the def conversion. Mutations: an always-copying entry, always-new requirement rows, the old gallery guard and an always-new def list each turned one of them red.
- [x] A record whose stat or stat-link list holds a null or a string does not throw. "reads stat lists holding a null or a string without a throw".
- [x] A parity fixture migrates one old-shape entity inside a small world and alone, and compares. Each world-only step is a named transform on the world result; placeholder value ids are normalized; no whole field is skipped. "matches the world migration of the same entity": a whole-entity `toEqual`, value ids compared by text. `WORLD_TRANSFORMS` is keyed on the step function; "needs the %s transform to match" proves each one changes the world result. Mutations: a skipped step and Blueprints converted each turned it red.
- [x] The grid rows and the world card blurb use the module's placeholder conversion. `EntityStorageService` `toMetadata` and `worldLibrary` `describeBlurb` call `migrateCarriedPlaceholders` (read, no change needed, Q28).
- [x] The entry's doc comment names each step that runs without world context, and says a read mints new placeholder value ids until the result is stored. The seven `worldPart` steps are named; the spec review checked them against `WORLD_STEPS`.
- [x] Ticket 02's characterization tests and the existing stored-read tests pass unedited. A test that pins a Blueprint conversion on the stored read does not exist today; if one is found, it is named in chat first. Neither file is in the diff; both green with the new step order. No Blueprint test found.
- [x] World and save `.json` shape unchanged. No stored record is rewritten on read. No type or writer changed; `getEntityData` only reads.
- [x] No changelog fragment.

## Landed

**Not verified**

- None.

**For you**

- Nothing a player can see changed.

**Parity transforms (Q28)**

Two world-only steps got a transform: `migrateGalleriesToMediaList` and `migrateSoundsToMediaList`. Each resolves the entity's link back through the world Media List. The others got none:

- `flipEntityLocationMembership`: a Library entity holds no location roster. A world roster adds a location the lone record cannot know.
- `migrateExclusiveGroups`: owned exclusive groups never shipped (Q14).
- `dropRootTraitLinks`: the world holds the link's Blueprint, as the world the link came from does. Without it the world drops the link, which no transform can undo.
- `normalizeContentLinks`: a Library item has no link field.
- World parts, each a no-op on the fixture:
  - Routine: the world has a location the entity does not list and no people fields, so both give the Wander. A world where it lists every location gives Anywhere from the Player Start, and the places are lost.
  - Stat lists: one link per original (Q6).
  - Global scope: the Condition names a trait the world does not hold. Stripping an owner loses it.
  - Stat scripts: the link carries no box override; the fold needs the original.
  - Script text: no other entity named by id (Q25).
  - Trait rows: the Blueprint trait carries no Body rows.
  - Stat toggles: no world trait or Option carries toggles.

**Notes for later tickets**

- `migrateCarriedPlaceholders` now returns the same list when every def already holds value records. That reaches all its callers; their output is unchanged. Ticket 05's save form can rely on it.
- The link override side of the requirement-row step no longer writes `value: undefined` and `blueprint: undefined` keys. The JSON is unchanged.
- `migrateLibraryEntity` is generic (`<T>(record: T): T`) so ticket 04 can pass the file object.
- `dropEntityStartLocation` is exported like the other counterparts; ticket 08's guard covers it.
- Uncovered lines: two defensive guards, a non-array `requires` and a non-record passed to the entry.
