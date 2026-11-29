# World format audit: v2.17.0 -> v2.18.0 -> v2.19.0 -> v3.0.0 -> v3.0.1

Method: `git diff` of src/types/*, src/lib/version.ts per pair, plus the readers/writers behind each change (stat code executor, openingCue lib, chip regexes, entityFile, librarySources). v3.0.0 -> v3.0.1 touches no type, version.ts or format code (only bundled-world content).

## BREAKS

### B1. 2.19.0: stat code API reshaped (map-form `stats`, `self`, write-not-return)
- Shape change: `Stat.code` text now targets a new sandbox: `stats` is a by-name map (`stats['X']` / `stats.X`), `self` is the current stat, value may be set via `self.value` with no return, `self.min/max/regen` writes set bounds, `placeholders` / `traits.<name>.enabled` readable/writable. migrateWorld step `migrateStatCode` -> `migrateStatLookups` rewrites every old `stats.find(s => s.name === 'X')` to `stats['X']` and `stats.find(s => s.id === currentStatId)` to `self`, so ANY world re-saved by 2.19 with templated stat code carries the new form.
- Evidence 2.18 misreads: `v2.18.0:src/lib/statCodeExecutor.ts:124-125` injects only `const stats = [<array>]` and `currentStatId` (no `self`, no `placeholders`, no `traits`) -> `stats['X'].value` is a TypeError, `self` a ReferenceError; `:157-160` rejects a run that returns nothing ("Code must return a number"), so write-only code fails.
- Shape signal: NO STRUCTURAL SIGNAL. Only a code-text heuristic: some `stat.code` (or `stat.beforeCode`) matches `/\bself\b|\bstats\s*\[|\bstats\.(?!find\b|filter\b|map\b|forEach\b|some\b|every\b|reduce\b|length\b)[A-Za-z_$]|\bplaceholders\b|\btraits\b/`. Partial structural signal: some stat has a non-empty `beforeCode` string (true only for 2.19+ content, but misses code-box-only worlds).

### B2. 3.0.0: opening cue moved into `worldOverview.openings` (and entity openings)
- Shape change: `worldOverview.openingCue` / `openingCueEnabled` removed; replaced by `worldOverview.openings: Opening[]` (`{id, text, kind: 'action'|'narration'}`), `openingWeights`, `openingsEnabled`; entities gain `openings` / `openingWeights`. migrateWorld step `migrateOpeningCue` moves the cue, unconditionally.
- Evidence 2.19 misreads: `v2.19.0:src/lib/openingCue.ts:18` reads only `overview.openingCue`; `:50` falls back to the shipped `OPENING_SCENE_CUE` when absent, so a 3.0 world's authored opening is silently replaced by the default cue (and `narration` openings / entity openings vanish). Also `v2.19.0:src/contexts/GameDataContext.tsx:329` keeps only `openingCue`.
- Shape signal: `Array.isArray(worldOverview.openings) && worldOverview.openings.length > 0`, or some `entity.openings` is a non-empty array. A 3.0 world with no openings reads the same in 2.19 (default cue either way), so it needs no gate. Edge: `openingsEnabled === false` with openings present is new-shape too, and 2.19 applies the default cue, which matches what 3.0 does.

### B3. 3.0.0: `{{user}}` Player Name chip in world text
- Shape change: authored text fields may now hold the `{{user}}` macro as a live chip (`v3.0.0:src/lib/userMacro.ts:11`, joined into `CHIP_RE` at `v3.0.0:src/lib/placeholders.ts:62`), resolved to the persona's name. 2.19 only substituted it at SillyTavern import time (`v2.19.0:src/lib/tavernCard.ts:30-34`), so no 2.19 world stored it.
- Evidence 2.19 misreads: `v2.19.0:src/lib/placeholders.ts:52` `TOKEN_RE` matches only `{{ph:...}}`; a `{{user}}` passes through as literal braces to the AI and the player.
- Shape signal: some string field anywhere in the world JSON matches `/\{\{\s*user\s*\}\}/i`. Weak only in that a hand-typed literal could exist in older content; no structural marker.

## Candidates judged NOT breaks
- 2.18 `Entity.link` / `Dictionary.link` (`ContentLink`) + `normalizeContentLinks`: added optional record; the step only drops a non-record. 2.17 ignores it.
- 2.18 `CommunityLink.sourceAuthorName`, `FocusFieldHint`: library metadata / UI type, not world content.
- 2.19 `Stat.beforeCode`: added optional field; 2.18 ignores it (behavior lost, not misread). Listed as a partial signal for B1.
- 2.19 `Entity.locationRefs`: off-world (library item / bundle) only, added alongside, cleared on import; not in world files.
- 2.19 `ContentLink.connections` / `bundledFrom`: added optional fields inside an optional record.
- 2.19 `PlayerStat.codeBounds`, VrmLicense fields, `AvatarListingContent`: save / library shapes, not world.
- 3.0 `Entity.pronouns`, `Entity.persona`, `WorldOverview.playerSetting` (`'open'|'fixed'|'cast'`): new optional fields; absence = old behavior. Fixed/cast restriction is lost in 2.19 but not misread.
- 3.0 `DictionaryMetadata`/`EntityMetadata` `author`, `libraryDetails`: library records only.
- 3.0 entity card JSON import (`readTavernJson`), `cardOpening`: import paths; card openings fall under B2.
- 3.0.1: no format change.
# World format audit, range 3.1-3.2 (v3.0.1 -> v3.2.3)

Method: `git diff` of src/types (world.ts, index.ts; World embeds only ChatMessage from ai.ts, unchanged) and src/lib/version.ts per consecutive tag pair, plus the stat-code sandbox for 3.2.0. World-shape diffs exist only in 3.1.0, 3.1.1 (migration only), 3.2.0 (migration + sandbox), 3.2.1 (refactor only), 3.2.3. 3.1.2 and 3.2.2 touch no world shape.

## BREAKS

### B1. 3.1.0 — Connection legs
- Shape: `Connection {from, to, twoWay, aiHint}` -> `{a, b, aToB?: {hint?}, bToA?: {hint?}}` (fields moved/renamed).
- N-1 misread: v3.0.1 src/lib/locationGraph.ts:71-72 (`connection.from === id` / `connection.twoWay && connection.to`), also :41, :101-102. A leg record has no `from`/`to`, so every authored connection offers no travel.
- Signal: some `connections[i]` has string `a` or `b` (or key `aToB`/`bToA`), i.e. lacks `from`.

### B2. 3.1.0 — playerSetting split
- Shape: `worldOverview.playerSetting: 'open'|'fixed'|'cast'` -> `allowedPersonas: 'any'|'world'` + `startPersona: {source:'none'}|{source:'world', entityId}` (field moved).
- N-1 misread: v3.0.1 src/lib/personaPick.ts:8-9 (`worldPlayerSetting` reads `overview.playerSetting`; absent = 'open'), used by `preselectPersona` :48-54. A world limited to its cast or starting on None reads as Open.
- Signal: `worldOverview.allowedPersonas === 'world'` OR `worldOverview.startPersona` present. (`allowedPersonas: 'any'` with no startPersona reads the same as Open: no break there.)

### B3. 3.1.0 — exclusive -> pick counts
- Shape: `TraitGroup.exclusive: true` -> `maxPicks: 1` (field moved; `minPicks`/`maxPicks > 1` are new), on world and entity-owned groups.
- N-1 misread: v3.0.1 src/lib/traitSections.ts:68 (`exclusive: node.group.exclusive === true`), src/lib/traitEffects.ts:100,112. A pick-one group becomes pick-any.
- Signal: some `traitGroups[i]` (world or `entities[j].traitGroups`) has `maxPicks === 1`. Wider: any `minPicks`/`maxPicks` present (the other values are new constraints 3.0.1 ignores; additive by the rule, but same signal).

### B4. 3.1.0 — Blueprints (trait Blueprints group + placeholder blueprints/copies)
- Shape: `TraitGroup.system: 'blueprints'` makes the traits under it link-only originals; `PlaceholderGroup.system: 'blueprints'` makes its placeholders blueprints; `Placeholder.blueprintId` + `valueOverrides` make a copy whose `values` now hold only its own values (existing field changes meaning); `PlaceholderPin.placeholderId` may name a blueprint, traced per bearer.
- N-1 misread: v3.0.1 src/lib/traitSections.ts:41 (`buildTraitSections` offers every group's traits, so Blueprints originals are offered to the player); v3.0.1 src/lib/placeholders.ts:400 (`ph.values` is the whole value list, so a copy rolls only its own values, often none) and :211, :337.
- Signal: some `traitGroups[i].system === 'blueprints'` OR some `placeholderGroups[i].system === 'blueprints'` OR any placeholder anywhere (world, entity, book/dictionary owned) with a string `blueprintId`.

### B5. 3.2.0 — stat code routes (sandbox surface)
- Shape: stat `code`/`beforeCode` text targets a new sandbox: `clock.*` replaces the flat `deltaHours`/`elapsedHours`/`day`/`daypart`/`startDay`/`startDaypart` (removed), new roots `entities`, `dictionaries`, `persona`; owned/nested placeholders reached by their one path (`entities.X.placeholders.Y`). `migrateStatCode` rewrites old routes (src/lib/statCodeRoutes.ts at v3.2.0). Existing field (`code`) changes meaning.
- N-1 misread: v3.1.2 src/lib/statCodeExecutor.ts:611 declares only the flat clock names (from `resolveClock`); the program (:600-616) defines no `clock`, `entities`, `dictionaries` or `persona`, so 3.2.0 code throws ReferenceError and the stat's code errors every turn.
- Signal (textual, heuristic): some `stats[i].code` or `stats[i].beforeCode` reads a free identifier `clock`, `entities`, `dictionaries` or `persona` (regex `\b(clock|entities|dictionaries|persona)\s*[.\[]`). Weak: a local variable of the same name would false-positive; a parse (as statCodeRoutes does with lezer) makes it exact. Nested-path `placeholders.A.B` reads are NOT reliably distinguishable from 3.1.2 code.

### B6. 3.2.3 — Requirement Rows
- Shape: `Trait.requires: TraitRequirement[]` (any one) -> `TraitRequirementRow[]` = `{all: TraitRequirement[]}` (any row whose conditions all hold), and conditions gain `not?: true`. Same on entity-owned traits and both sides of `TraitLink.overrides[id].requires`.
- N-1 misread: v3.2.2 src/lib/traitGates.ts:180-187 (`requirementHolds` switches on `req.kind`; a row has no `kind`, falls to the group branch, never holds: the trait locks forever). v3.2.2 src/lib/entityFile.ts:180-185 (`cardRequirement` drops an entry with no `id`/`kind`, so a card's gates vanish). `not` is ignored, inverting a condition.
- Signal: some `requires[i]` (on `traits[]`, `entities[j].traits[]`, or `entities[j].traitLinks[k].overrides[*].requires.value|blueprint`) is an object with an `all` array (no `kind`).

## NOT breaks

- 3.1.0 `Trait.requires` (flat list), `Trait.mode` ('alwaysOn'|'hidden'): added optional fields. N-1 ignores them, so a gated trait is always available and a Hidden trait shows as Optional (behavior degrades, but additive by the rule).
- 3.1.0 `Entity.traits`, `traitGroups`, `traitLinks`, `traitPlacement`: added optional; N-1 ignores entity-owned traits.
- 3.1.0 `Entity.personaOnly`, `customPersona`, `startingLocationId`, `Entity.blueprints` (off-world): added optional.
- 3.1.0 `GameLocation.openings`, `openingWeights`; `Opening.self`: added optional (N-1 draws a Self opening as an Others opening; additive).
- 3.1.1 `dropRootTraitLinks`: narrows which links exist (only Blueprints originals); 3.1.0 reads the remaining links fine.
- 3.1.2: no world-shape change (ai/gameplay/users types only).
- 3.2.0 types: `supporter`, `feedback`, `users`, `ai` — not world content.
- 3.2.1 version.ts: `implicitPairs` -> `isImplicitPair` refactor inside the old-connection migration; no shape change.
- 3.2.2: no type or migration change.
- 3.2.3 Stat/Entity/Location/Trait doc-comment rewording: no shape change.
# World format audit, range 3.3-3.5 (v3.2.3 -> v3.5.2)

Method: `git diff vA vB -- src/types src/lib/version.ts` per pair, then the N-1 reader at its tag.
3.3.2->3.3.3, 3.5.0->3.5.1, 3.5.1->3.5.2: no world-type or migrateWorld change (3.3.1->3.3.2 only adds `World.tools`).

## BREAKS

| # | Release | Shape change | N-1 misread (file:line at N-1 tag) | Shape signal |
|---|---|---|---|---|
| B1 | 3.3.0 | `Entity.images` goes `Base64Data[]` -> `GalleryImage[]` (`{data, requires?}`) | v3.2.3 `src/lib/entityImages.ts:17` keeps only `typeof === 'string'`: every gallery image is dropped | some `entity.images[i]` is a non-null object |
| B2 | 3.3.0 | Condition owner key `bearer` -> `owner` (migrateRequirementRows / `conditionWithOwnerKey`) | v3.2.3 `src/lib/traitGates.ts:194` reads `req.bearer`; `owner` ignored, so an "Ash: Tamed" condition reads as same-owner | some requirement Condition (trait/entity/link/override/image `requires[].all[]`) has key `owner` |
| B3 | 3.3.0 | New Condition kind `'stat'` (`StatRequirement`) | v3.2.3 `src/lib/traitGates.ts:199-200`: non-`trait` kinds fall to `traitsBelow(set, req.id)` = group lookup, never holds (Not = always holds) | some Condition `kind === 'stat'` |
| B4 | 3.3.0 | `world.stats` can hold Blueprint stats (not the player's), marked by a `statGroups` group with `system: 'blueprints'` | v3.2.3 has no `statGroups`; `src/contexts/GameDataContext.tsx:388` loads every `world.stats` entry as a player stat | some `world.statGroups[i].system === 'blueprints'` (with stats under it via `groupId`) |
| B5 | 3.3.0 | Dictionary `matchWholeWords` now applies to regex keywords too (meaning change, no shape change) | v3.2.3 `src/lib/dictionaryUtils.ts:178` (`wholeWord: !useRegex && matchWholeWords`) and `:39` ignore it under regex | **NO SIGNAL** (`useRegex && matchWholeWords` can be stored by 3.2.3 too; only a weak hint) |
| B6 | 3.3.1 | Stat `beforeCode`/`code` -> `scripts: Script[]` (migrateStatScripts; also stat-link overrides `beforeCode`/`code` -> one `scripts` override) | v3.3.0 `src/lib/statCodeTiming.ts:37-40` (`CODE_FIELD`, `boxCode`) reads only `beforeCode`/`code`: all stat code silently gone | some stat (world `stats[]` or `entity.stats[]`) has a `scripts` array, or a statLink override keyed `scripts` |
| B7 | 3.4.0 | Script API text: `diary(who, line)` -> `entities[who].diary(line)`, `memory.add/pin` -> `memories.add/pin`, `player.askText` -> `player.input` (migrateWorldScriptText) | v3.3.3 `src/lib/statCodeExecutor.ts:1155` defines top-level `memory`/`diary` only; `:1237` `PLAYER_CALLS` has `askText`, no `input`: new code throws (ReferenceError / not a function) | Weak, text-only: some script `code` (stat/trait/world `scripts[]`, tool `handler.kind==='script'`) uses `memories.` / `.diary(` member call / `player.input`. Not exclusive (author could declare a local `memories`) |
| B8 | 3.4.0 | Persona `startingLocationId` removed; a persona's `locations` become its starts (unflagged ones offered, default `own[0]`) | v3.3.3 `src/lib/personaPick.ts:98-102` (`personaStartLocation`: named, else first *flagged* own location, else null) and `offeredStartLocations` below it: a persona with unflagged locations starts at Random, its locations not offered | **NO SIGNAL** (absence of `startingLocationId` is also every 3.3.3 Automatic persona) |
| B9 | 3.5.0 | New Condition kind `'time'` (`{kind:'time', dayparts}`) | v3.4.0 `src/lib/traitGates.ts:337` handles only `stat`; rest goes to `targetOn` `:296-303` -> `traitsBelow(set, undefined)`, never holds | some Condition `kind === 'time'` |
| B10 | 3.5.0 | Location `backgroundImage` -> `images: GalleryImage[]` (migrateLocationGalleries) | v3.4.0 reads only `location.backgroundImage` (e.g. `src/components/authoringTour/InPlayPane.tsx:139`, `src/lib/imageSlots.ts:33`): no backdrop | some `location.images` is an array |
| B11 | 3.5.0 | `worldOverview.use3DModel` + `customPlayerVRM` removed -> `worldOverview.vrmStore`, `legacyVrmFallback`, `entity.vrmPick` (migrateLegacyPlayerAvatar) | v3.4.0 `src/contexts/GameDataContext.tsx:400-402`: absent `use3DModel` defaults **true**, absent `customPlayerVRM` -> null: world Avatar lost, per-entity picks ignored, 3D step shown | Partial: `'vrmStore' in worldOverview` or `'legacyVrmFallback' in worldOverview` or some `entity.vrmPick`. A 3.5.0 world with no Avatars has none of these yet still misreads (3D on) -> **NO SIGNAL** for that sub-case |

## Judged NOT breaks

- 3.3.0 `Stat.regenUnit`: optional, display only; `regen` stays per hour.
- 3.3.0 `Stat.groupId`/`order`, `World.statGroups` (non-Blueprints): organization only; N-1 shows flat.
- 3.3.0 `Entity.stats`/`statGroups`/`statLinks`/`statPlacement`: added optional; N-1 ignores entity-owned stats. Caveat: an entity stat sharing a global stat's id lets a persona trait's statChange hit the global stat in 3.2.3.
- 3.3.0 `StatChange.target` / `TraitStatToggle.target` `'global'`: added optional on entity-trait rows N-1 never acted on separately.
- 3.3.0 `TraitGroup.aiVisible` / `StatGroup.aiVisible`: optional; N-1 shows the heading (cosmetic AI text).
- 3.3.0 `Stat.starting` doc reword ("Base Value before traits"): wording, same field use.
- 3.3.0 migrateStatLists: shape guard on entity stat lists + one Blueprints stat group; no new shape beyond B4.
- 3.3.0 migrateGlobalScope: legacy `player` target -> `global`, strips owners on global items; output is B2's `owner` shape (absent owner = same as N-1 default).
- 3.3.1 `Trait.scripts`, `World.scripts`, `TraitLinkFields.scripts`, `ScriptTiming`: new optional fields/type, N-1 has no reader (new feature, not a misread of existing content).
- 3.3.2 `World.tools`: added optional.
- 3.4.0 `Entity.presence`/`movement`/`knownIn`/`relationships`, `GameLocation.nearbyUsesConnections`: added optional; absent = prior behavior.
- 3.5.0 `worldOverview.mapBackground`: added optional.
- 3.5.0 `EntityMetadata.vrmLibraryId`: library metadata, not world content.
# World format audit: v3.5.2 -> v3.6.0 -> v3.6.1 -> v3.6.2 -> v3.7.0

Method: `git diff` of src/types (world.ts, ai.ts; index.ts unchanged), src/lib/version.ts, and exported types outside src/types, per consecutive pair. 3.6.0->3.6.1: world.ts unchanged (ai.ts only). 3.6.1->3.6.2: no type or version.ts change.

## BREAKS

### B1. 3.6.0: item Condition (`TraitRequirement` gains `kind: 'item'`)
- Shape: new union member `{ kind:'item', id, status:'owned'|'equipped', state?, identity?, owner?, not? }` in every requirement row (trait rows, gallery image `requires`, item `equipRequires`, ...).
- N-1 misread (v3.5.2 `src/lib/traitGates.ts`): `requirementHolds` (:349) falls through to `targetOn`, which treats any non-trait kind as a group: `idx.traitsBelow(set, req.id)` (:316) finds no group -> positive item Condition is always false, a Not one always true. `resolves` (:372) reads it as a group (missing). `requirementText` (:410) renders it as a stat: "a missing stat undefined undefined". Image gating (`imageVisibility.ts:37`) likewise reads it as a group. `migrateRequirementRows` passes it through unchanged.
- Signal: some requirement-row object with `kind === 'item'` and `status` in `{'owned','equipped'}` anywhere in the world (deep walk). Distinct from `PlacementSource {kind:'item', itemId}` (no `status`) and `CurrencyBacking {kind:'items'}`.

### B2. 3.7.0: `Stat.morphBindings` string[] -> `{ name, by? }[]` (migrateWorldMorphBindings)
- Shape: an existing field changes element type (world stats, entity stats, entity `statLinks` override sides).
- N-1 misread (v3.6.2 `src/lib/bodyMorphs.ts:60`): `for (const name of stat.morphBindings) map[name] = influence` keys the morph map by "[object Object]", so the stat drives no slider; `:93` adds objects to a name set; StatManager.tsx:420 feeds objects to a string multi-select.
- Signal: some `stat.morphBindings[i]` is an object (non-string), in `world.stats[]`, `world.entities[].stats[]`, or an entity `statLinks[]` override's `morphBindings`.

### B3. 3.7.0: entity routines replace `locations`/`presence`/`movement` (migrateEntityRoutines)
- Shape: field moves. An entity with a kind drops `presence`, `movement` and its `locations` list (`withoutMembership`, entityPlaces.ts:178 at v3.7.0) and stores `kind: 'generic'|'unique'`, `starts[]` (place / weight / schedule), `traversable`.
- N-1 misread (v3.6.2 `src/lib/entityPresence.ts:19`, `:26`, `:115`): rosters and placement read only `entity.locations`, so a kinded entity is at no location: it vanishes from every roster and never places. `kind`/`starts` are ignored.
- Signal: some `world.entities[i]` has `kind` (`'generic'|'unique'`) or a `starts` array. (Entity had no `kind` field before 3.7.0; `type` is unrelated.)

### B4. 3.7.0: `GameLocation.nearbyUsesConnections` dropped, meaning flipped to always-on (dropNearbyUsesConnections)
- Shape: removal whose absence N-1 defaults the other way. 3.7.0 means "Nearby reach counts Connections for every location"; v3.6.2 reads absent as parent + siblings only.
- N-1 misread (v3.6.2 `src/lib/locationContext.ts:593`): `const reach = current.nearbyUsesConnections ? ... : parent/siblings`.
- Signal: **NO SIGNAL.** A 3.7.0 world simply lacks the flag, same as a 3.6.2 world with it off. Behavioral drift (reach/context), no crash. Only indirect co-signals (B2/B3/other 3.7.0 shapes) can catch it.

## NOT breaks

- 3.6.0 `ScriptTiming` gains item timings (`gained`/`lost`/`equipped`/`unequipped`/`used`): only on `Item.scripts`, inside the new `items` field N-1 ignores.
- 3.6.0 `World.items/currencies/slots/bodies/placements`, `Entity.body`, `Trait.body`: added optional fields.
- 3.6.0 `Entity.strangerName/strangerDescription`: added optional (N-1 shows the real name before meeting; rule says not a break).
- 3.6.0 / 3.6.1 `Tool.offeredTo` gains `'inventory'` / `'narratedMove'`: N-1 `parseOfferedTo` (v3.5.2 `toolValidation.ts:55`) filters unknown kinds; N-1 has no such prompt, so the drop is correct.
- 3.6.0 `RuleHost` gains `item`: editor-internal type, not stored.
- 3.7.0 `Stat.colorBindings`, `Trait.morphPins/colorPins`, `Entity.onMap`, `Tool.intents`: added optional.
- 3.7.0 `Connection.distance: 'far'`: added optional (N-1 treats Far as Nearby; v3.6.2 `migrateConnectionLegs` rebuilds records and drops it on resave).
- 3.7.0 `worldOverview.openingsEnabled` dropped: N-1 default (absent = on) matches 3.7.0 meaning.
- 3.7.0 persona-only / custom-persona entities keep `locations` (`holdsStartList`): unchanged shape.
# World format audit: v3.7.0 -> v3.8.0 -> v3.9.0 (range 3.8-3.9)

Method: `git diff` of src/types/world.ts, src/types/ai.ts, src/types/index.ts, src/lib/version.ts and the migrators they call; reader evidence via `git show <tag>:<path>`. "Requirement" below = any `TraitRequirement` inside any `TraitRequirementRow.all[]` anywhere in the world (trait requires, gallery `requires`, `enabledWhen`, `unlockedWhen`, `equipRequires`, Routine `requires`, ...).

## BREAKS

### 3.8.0

**B1. Media List move (galleries, covers, sounds become links)**
- Shape: `images[]` slots (entity, location, item, map background, body backdrop image) may be `{ mediaId, requires? }`; `worldOverview.thumbnail` and `worldOverview.bgm` may be `{ mediaId }`; `entity.sound` and `location.ambientSound` may be `{ mediaId }`. The bytes move to `worldOverview.mediaList[id] = { id, name, kind: 'image'|'sound', data, type?, hash? }`.
- Writers: `migrateGalleriesToMediaList` (v3.8.0 src/lib/mediaGallery.ts:71, entities + locations), `migrateOtherImagesToMediaList` (mediaImages.ts:44, items, bodies, map background, cover), `migrateSoundsToMediaList` (mediaSounds.ts:49, sound, ambientSound, bgm). All skip a value when `isMediaRef` (mediaList.ts:13: object with string `mediaId`). They run unconditionally in `migrateWorld` (version.ts, before the version gate).
- 3.7.0 misreads:
  - v3.7.0 src/lib/entityImages.ts:14-19 `galleryImage` returns null for an object without string `data`, so every linked slot is dropped (and `migrateEntityImages` at :73 "drops blanks", so a re-save deletes them).
  - v3.7.0 src/contexts/GameDataContext.tsx:459-460 keeps the object as `thumbnail`/`bgm`; :733 copies it to metadata, rendered as `src={world.thumbnail}` (src/components/WorldCardFace.tsx:82).
  - v3.7.0 src/managers/WorldOverviewManager.tsx:158 wraps bgm as `{ data: <object> }`.
  - v3.7.0 src/components/game/EntityCard.tsx:66 plays `entity.sound.data` (undefined); src/lib/mediaIndex.ts:115/124 skip them.
- Signal (true only for 3.8+): any of these is an object with a string `mediaId`: an `images[i]` of an entity/location/item or `worldOverview.mapBackground.images[i]`; a `bodies[i].backdrop.image`; `worldOverview.thumbnail`; `worldOverview.bgm`; an `entity.sound`; a `location.ambientSound`. (3.7.0 has zero `mediaId`/`mediaList` occurrences in src.) Weaker companion: `'mediaList' in worldOverview` (3.8 writes it, possibly `{}`, on every migrate; an empty list misreads nothing).

**B2. Entity Starts/Traversable moved into Routines**
- Shape: an entity with a `kind` stores `routines: EntityRoutine[]` (`{ id, name, requires?, traversable?, starts }`); top-level `entity.starts` and `entity.traversable` are removed. Writer: `withFlatRoutine` in `migrateEntityRoutine` (v3.8.0 src/lib/version.ts ~line 712).
- 3.7.0 misreads: v3.7.0 src/lib/entityKind.ts:34-36 `routineOf` reads `entity.starts ?? []` and `traversableOf(entity)`; a 3.8 entity gives empty Starts, so it never appears on the map. 3.7 has no `routines` anywhere in src/types.
- Signal: some `entities[i].routines` is an array.

**B3. New schedule action `away`**
- Shape: `ScheduleAction` gains `{ kind: 'away' }` (no `place`, no `stops`).
- 3.7.0 misreads/crashes: v3.7.0 src/lib/positionEngine.ts:104-105 `placesOf` falls through to `action.stops.map(...)`, so `away` throws (stops undefined).
- Signal: some `entities[i].routines[j].starts[k].schedule[n].action.kind === 'away'` (also check the flat `entities[i].starts[k].schedule[n]` path to be safe).

**B4. New condition kind `option` (World Options)**
- Shape: `TraitRequirement` gains `{ kind: 'option', id, name?, valueId?, valueName?, operator?, value?, not? }`.
- 3.7.0 misreads: v3.7.0 src/lib/traitGates.ts:400-408 `requirementHolds` handles stat/time/item and sends everything else to `targetOn` as a trait target (line 408), so the option id is looked up as a trait: wrong truth value.
- Signal: some requirement has `kind === 'option'`. (`world.options` alone is a plain added optional field, NOT a break.)

**B5. Script API renames (script text meaning)** — flag for the spec session: this is the script surface, not JSON structure.
- Shape: 3.8 `migrateWorldScriptText` rewrites `memories.add` -> `memories.append`, item `self.event.copy` -> `instance`, other `self.event.X` -> `args.X` (`self.event.timing` -> a string literal), `items.<X>.copies` / item-script `self.copies` -> `.instances` (v3.8.0 src/lib/scriptTextMigration.ts, `migrateMemoriesAppend`, `migrateItemEvent`, `SCRIPT_TEXT_REWRITES`).
- 3.7.0 misreads: v3.7.0 src/lib/statCodeExecutor.ts:213 exposes `memories.add` (no `append`), :1206 and :1221 expose `self.event.copy` and `items[x].copies`; 3.8 text calls a missing member and throws at run time.
- Signal: HEURISTIC ONLY (text search, can false-positive): some script `code` string contains `memories.append`, or `.instances` on an `items` entry, or (in an item script) `instance`/`args.`. No structural signal.

### 3.9.0

**B6. New condition kinds `weather` and `opening`**
- Shape: `TraitRequirement` gains `{ kind: 'weather', kinds: WeatherKind[], not? }` and `{ kind: 'opening', openings: OpeningKey[], not? }`.
- 3.8.0 misreads: v3.8.0 src/lib/traitGates.ts:447-457 handles stat/option/time/item; both new kinds fall to `targetOn` (line 456) as a trait target with no id.
- Signal: some requirement has `kind === 'weather'` or `kind === 'opening'`.

**B7. Time condition gains Not**
- Shape: `TimeRequirement.not` changes from `undefined` to `true?` (meaning: none of the dayparts). 3.8 complemented by rewriting the dayparts list instead (v3.8.0 traitGates.ts:564), so 3.8 never writes `not` on a time row.
- 3.8.0 misreads: v3.8.0 src/lib/traitGates.ts:450 `return req.dayparts.includes(idx.daypart)` ignores `not`, giving the inverse result.
- Signal: some requirement has `kind === 'time' && not === true`.

**B8. Layered Images (Media List entry kind `layered`)**
- Shape: `MediaEntry` becomes `MediaFileEntry | LayeredMediaEntry`; a layered entry is `{ id, name, kind: 'layered', layers: MediaLayer[] }` with no `data`. Gallery slots link it by `mediaId`. Outside a world (library, card, publish) a slot may be `EmbeddedLayeredImage = { layered: { name, layers }, requires?, weatherMask? }`; 3.9 `migrateWorld` places that into the list (v3.9.0 src/lib/mediaGallery.ts:62 `placeGalleryLayered`).
- 3.8.0 misreads: v3.8.0 src/lib/mediaList.ts:95-97 `mediaEntry` returns undefined for an entry without `data`, so `resolveGalleryImage` (:118-123) drops the slot (silent loss); v3.8.0 src/lib/mediaEntries.ts:20 filters it out of the Media tab. An embedded `{ layered }` slot has neither `data` nor `mediaId` and is dropped at :120.
- Signal: some `worldOverview.mediaList[id].kind === 'layered'`; secondary: some gallery slot (`images[i]`, map background, backdrop image) has a `layered` key.

**B9. Media List entry kind `mask`** (low impact)
- Shape: `MediaFileEntry.kind` gains `'mask'` (a grayscale PNG used by a location slot's `weatherMask`).
- 3.8.0 misreads: the 3.8 kind union is `'image' | 'sound'`; v3.8.0 src/lib/mediaEntries.ts:20-30 lists every entry with data and passes `kind` through, so a mask shows as an unknown-kind Media card. `weatherMask` itself is ignored (optional field).
- Signal: some `worldOverview.mediaList[id].kind === 'mask'`.

## NOT breaks

- **3.9 `migrateAllowedPersonas` (drop `allowedPersonas`)**: the known-break guess does not hold. 3.9 removed the World Only limit entirely (commit 0997412d0 "Drop Allowed Personas"; v3.9.0 src/lib/personaPick.ts has no limit). 3.8 reads absent as Any (v3.8.0 src/lib/personaPick.ts:9-14), which is what 3.9 does; the `startPersona` the migration writes is an existing 3.8 field it reads the same way. A removal N-1 defaults correctly.
- 3.8 `GalleryImage.name`: added optional.
- 3.8 `Entity.quoteColor`, `Entity.enabledWhen`, `GameLocation.enabledWhen` / `unlockedWhen` / `lockedText`: added optional fields; 3.7 ignores them (entity always on, location never locked). Semantic loss, but plain optional additions by the rule.
- 3.8 `Item.groupId` / `order`, `World.itemGroups`: editor-only optional.
- 3.8 `World.options`: added optional (its conditions are B4).
- 3.8 Item Copy -> Instance key renames (`itemCopies`, `copyId`, `targetCopyId`): save-only (`migrateItemInstanceKeys` etc. run in `migrateSave`), not world content. Their script-text side is B5.
- 3.8 Supporter Copy markers: library metadata, not world data.
- 3.9 `weatherMask` on gallery slots, `GameLocation.sheltered`, `worldOverview.defaultTime`, `worldOverview.weather`, `Opening.name` / `time` / `weather`: added optional; 3.8 ignores them (Clear weather, page-one time).
- 3.9 `EntityMetadata.image` widened to `Picture`: library metadata, not world data.
- 3.9 save `memoryEdits`/`memoryDeleted` -> `turnTextEdits`: save-only.
- 3.9 script surface additions (`opening` global, `world.weather`, `layers`, `category` members): additive API, no renames (scriptTextMigration.ts unchanged 3.8->3.9). A 3.9 script that uses them fails in 3.8, but nothing in the JSON shape signals it beyond text search.
- `src/types/ai.ts` (`'weather'` AIRequestType, doc wording) and `src/types/index.ts`: no world shape change.
