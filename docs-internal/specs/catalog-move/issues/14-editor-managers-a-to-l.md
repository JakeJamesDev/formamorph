# 14: Editor Managers, A To L

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the files directly in the managers folder whose names start with A to L, in either case.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. 659 keys in `editor`; every importer outside the World Editor is behind the Library modals' `editor` gate (import trace), or a dev-only showcase.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. Changed-file lint gate green.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text (`EffectScripts`), expression (`BodiesSection`), prop (`CurrenciesEditor`), handler (`AvatarStore` toast), plain module (`layeredRig.ts`): each named by `i18next/no-literal-string`, all restored.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Review gates green; edits listed below.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`, 3 of 3.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. Seven entries in `src/i18n/README.md`, listed below.

For you: open the entity, dictionary and location editors. Each must read as before.

## Landed

**Strings moved:** 659 keys (664 with plural forms) under `editor.<fileName>`, one group per file. Largest: `layeredImageParts` 74, `entityFields` 62, `locationCanvas` 38, `blueprintRefusalNotice` 33. Bare button words read `shared.buttons.*`.

**Renamed exports** (spec session ruling Q1): the 31 ⓘ constants became camelCase functions (`BODIES_INFO` → `bodiesInfo()`, `LAYER_TRANSITION_COPY` → `layerTransitionCopy()`, …); `VRM_STORE_HINT` → `vrmStoreHint()`. New: `entryNamed` in `layeredRig.ts`. Label tables that keep their shape (`PERSONA_ROLES`, `MODES`, `STACK_MODES`, `WHENS`, `ENTRIES`) hold getters.

**Visible changes:**
- Numbers in sentences take `, number`: the layered image's Variant size warning shows `1,024 × 1,024` where it showed `1024 × 1024` (Q2).
- `ItemEffectsFields` unit words are plural keys: a typed −1 now reads the singular (`Minute`). The field's `min={0}` makes it an invalid entry.

**Tests edited:**
- `src/managers/editorHelpCopy.test.ts`: this ticket's rows call the new functions (Q1). Assertions unchanged.
- `src/lib/worldSearchLabels.test.ts`: its caption scan also resolves `label=`, `<Label>` and `<InfoLabel field=` captions read through `t(($) => $.editor.…)` from `editor.json`. Without it, four captions this ticket moved read as missing. Assertions unchanged.
- `src/test/helpLineScan.ts` (+ a new case in its test): the scan reads a getter whose body is one `return`, so table hints (`STACK_MODES`, persona roles) stay judged by `editorHelpCap.test.ts`. The new case fails with the getter read removed.

**Guard exemptions added:** no config change. Reasoned disables: history field paths and field keys passed to `fieldFrame` / generic `setField` / `handleChange` (about 30, `history field path, not text`), Select value ids (`EFFECT_DURATION`, `NONE_BODY`, `NO_CURRENCY`, `DEFAULT_LOOK`), a tab value id, `step="any"`, the storage key `FORMAMORPH_canvasKeyOpen`, a class list with `content-[""]`, the MiniMap theme colors and key names in `LocationCanvas`, a layout default `fit = 'height'`. Three old `react-hooks/exhaustive-deps` disables gained their reasons. Many ids pass by type instead (typed wrappers `itemFrame`, `entityFrame`, renamed camelCase id arrays).

**Default names moved (Q8):** `New Body` (`bodiesSection.newBody`), `New Currency` (`currenciesEditor.newCurrency`), read with `i18n.t` at creation.

**History labels (Q2):** whole keys with `{{name}}` and their own Unnamed keys where the old code had a fallback: Add, Rename, Replace and Delete Avatar; Edit Visibility Rule and Remove Variant; Set Persona, Set Avatar, Change Known In, the map gestures (`mapStepLabel`), the layer steps, Edit Weather Mask.

**Copy faults** (key — sentence — fault):
- `itemRows.notStackable` — "{{name}} isn't Stackable" — straight apostrophe.
- `itemEffectsFields.selectStat` / `selectTrait` — "Select stat" / "Select trait" — lowercase beside `selectBody` "Select Body".
- `currenciesEditor.selectStat`, `itemManager.selectItem`, `itemRows.selectItem` — "Select stat" / "Select item" — lowercase noun.
- `addModifierMenu.noEffectsYet` — "No Effects yet"; `itemRows.noStackableLeft` — "No Stackable items left" — mixed case.
- `entityOwnerRow.expandEntity` / `collapseEntity` — "Expand entity" / "Collapse entity" — sentence case on a control label.
- `entityTraitsEditor.searchPlaceholder` — "Search or add new traits" — other boxes say "Filter …"; "add new" is redundant.
- `locationConnections.makeConnectionTip` / `makeConnectionLabel` — "Make a Connection to {{name}}" / "Make Connection to {{name}}" — one button, two wordings.
- `locationKnownHere.makeKnownLabel` / `makeKnownPlaceholder` — "Make an Entity Known Here" / "Make an entity known here" — one control, two casings.
- `locationCanvas.startingLocation` — "Starting location" — sentence case; `locationManager.startingLocation` is "Starting Location".
- `locationCanvas.knownInPick` — "Known In Pick" — the Canvas Key calls the mark "Known In".
- `dictionaryTree.addEntry`, `deleteDictionary`, `expandDictionary`, `collapseDictionary`, `effectManager.addTag` — "Add entry", "Delete dictionary", … — sentence case beside Title Case siblings.
- `layeredImageParts.noVariantSelected` / `noVariantsYet` — "No Variant Selected" / "No Variants Yet" — title case beside `layeredImageEditor.noLayersYet` "No Layers yet".
- `avatarStore.errorReadingFile`, `avatarStore.errorCopying` — "Error … Please try again." — opens with "Error", says "Please".
- `imageTagsField.addImage` / `primaryImage` — "Add an Image" / "Primary image" — mixed case in one widget.
- `layeredImageParts.dragLayer` — "Drag {{name}}" — names the gesture, not the handle's action.
- `avatarStore.deleteTitleUnnamed` — "Delete Unnamed?" — reads as a name.
- `editMaskButton.pictureChoiceUnnamed` — "Unnamed, Image {{number, number}}" — reads as a name.

**Text that stayed English, with its owner:**
- `src/lib/bodies.ts` (`bodyLabel`, `bodyBoxLabel`): the `Unnamed Body` fallback reaches BodiesSection's collapse, expand and slot sentences as `{{name}}`. Needs a raw twin like `entryNamed`; tickets 19 to 21.
- `src/lib/entityRelationships.ts` (`PERSONA_TARGET_LABEL`, `UNKNOWN_TARGET_LABEL`): the row labels. Their `’s Role` sentences are now whole keys here. Tickets 19 to 21.
- `src/lib/entityPresenceCopy.ts` (`KNOWN_IN_INFO`, `KNOWN_IN_LABEL`, the pick help lines), `src/lib/items.ts` (`ITEM_WHEN_LABEL`, `WHEN_EMPTY_LABEL`), `src/lib/regenUnits.ts`, `src/lib/locationCanvas.ts` (`UNNAMED_LOCATION`), `src/lib/canvasEdgePath.ts` (`CONNECTION_STYLES`), `src/lib/canvasMenu.ts`, `src/lib/mediaImages.ts` (`BODY_SUBJECT`), `src/lib/effectPresets.ts` (preset names), `src/lib/locationPresenceReasons.ts` (reasons; `LocationEntitiesHere` upper-cases the first letter in code): tickets 19 to 21.
- `MODIFIER_KIND_LABEL` (`ModifierSentence.tsx`), `useMediaItemActions.ts`, the panel tab modules: ticket 15.
- Marks with no letters, which the guard does not see: `{a} — {b}` (`ConnectionInspector`), `' › '` breadcrumbs (`LocationCanvas`), `' · '` in `layerNames` (`layeredRig.ts`), and the counts `({n})` and `enabled/total` in `DictionaryTree` (no number format outside a sentence).
- The design-system showcase renders `BodyLayoutEditor`, `GroupFooterActions`, `ItemModifiersField`, `LocationCanvas` and `entityOwnerRow` with no `editor` gate; it is dev-only.

**Guide additions** (`src/i18n/README.md`): verb agreement with a joined list; History labels with Unnamed twins; a raw twin of a fallback helper; a table typed by an interface; `Trans` from a plain function; field names through a typed `keyof` wrapper; old reasonless disables; a storage key under an all-caps name.

**Not verified:** nothing left unticked.

**For you:**
- Open the entity, dictionary and location editors. Each must read as before.
- The Variant size warning in a layered image now groups digits at 1,000 px and up (`1,024 × 1,024`).
