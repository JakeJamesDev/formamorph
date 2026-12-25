# Voyage world import: format and field mapping

Status: draft mapping, waiting for rulings. No code yet.

▶ Resume here: settle the open questions at the bottom, then write the spec.

Measured on one real export (format version 39, 5,392 records, 11 MB), checked on 2026-12-21. One world is not every world: test more exports before trusting the counts.

## Sources

| Source | Use |
|---|---|
| [Voyage Creator API guide](https://api.aidungeon.com/creator/v1/agent-guide.md) and [openapi.json](https://api.aidungeon.com/creator/v1/openapi.json) | Official, preview. The container, record types, references, versioning. |
| [Unofficial Voyage API](https://api.unofficial.voyage/) ([schema.json](https://api.unofficial.voyage/schema.json)) | Community. Every field with its type and meaning. Changes with each Voyage patch. |
| [World-Puppeteer](https://github.com/nikolaj-lat/World-Puppeteer) | Community, MIT. Reads and writes the format. |

The export passes the community schema, apart from two `null` success-tier scores.

## File shape

- Settings sit at the top level. Records sit in `entities[id].components`, and the component name is the type.
- Detect it by a numeric `heroesVersion` plus an `entities` object.
- References are ids. An id can look like a name, and it does not change on a rename, so always resolve through `entities`.
- `Order.order` gives the list order.
- The file has no title, description, author or cover. The world name comes from the file name.
- Older exports hold one map per type, keyed by name, with no `entities`.

## Mapping

Fit: ✅ direct · 🟡 converts with a loss · ❌ no equivalent

### World text

| Voyage | Formamorph | Fit | Notes |
|---|---|---|---|
| `storySettings.worldBackground` | `worldOverview.systemPrompt` | ✅ | |
| `narratorStyle` | `worldOverview.systemPrompt`, below the background | ✅ | Not `promptOverrides.systemPrompt`: that replaces the player's whole narration prompt. |
| `aiInstructions.generateStory` | See Q3 | 🟡 | 29,000 characters here, all changed from the community base world's text. |
| Other `aiInstructions` tasks | None | ❌ | They steer Voyage's own AI passes. |
| `WorldLore` | One dictionary, "World Lore" | 🟡 | Voyage finds lore by meaning. We need keywords, so the entry name becomes the keyword. Meaning-based lore (`semanticLore`) is off by default. |
| `Faction` | One dictionary, "Factions" | 🟡 | Name is the keyword. `Secrets` joins the text under a label. |
| `GameMode` | A choice World Option that pins a placeholder in the system prompt | ✅ | Each value's `instructions` becomes a placeholder value. |
| `death`, `endGame` | System prompt text | 🟡 | We have no end-of-game mechanic. |

### Places

| Voyage | Formamorph | Fit | Notes |
|---|---|---|---|
| `Realm` → `Region` → `Location` → `Area` | Nested locations through `parentId` | ✅ | 559 places here. |
| `Description` | `playerDescription` and `aiDescription` | ✅ | |
| `Secrets` | `aiDescription`, under a label | 🟡 | We have no hidden-from-player lore field. The label asks the AI not to reveal it. |
| `SceneImages` | `images`, linked | ✅ | Crop is lost. |
| `Region.gridPosition`, `Transform` | `canvasPosition` | 🟡 | Voyage's y axis points north, so flip it. Region cells and location offsets use different scales. |
| `PlacePaths` | None | 🟡 | Our sibling locations always connect. Only 334 of 4,402 area pairs have a path here, so travel gets looser. A Connection needs at least one direction, so it cannot block a pair. |
| `Location.entryAreaId` | None | ❌ | |
| `Discovery.initialKnown: false` | None | ❌ | Rare here: 5 locations, 1 realm, 1 faction. |

### Characters

| Voyage | Formamorph | Fit | Notes |
|---|---|---|---|
| `NPC.properName` | `Entity.name` | ✅ | Differs from `name` on 158 of 299. |
| `NPC.name`, when it differs | `strangerName` or an alias | 🟡 | A hidden identity and a plain nickname look the same in the file. See Q5. |
| `basicInfo`, `personality`, `abilities`, faction | `aiDescription`, in labeled sections | ✅ | Voyage treats NPC abilities as prose too. |
| `hiddenInfo` | `aiDescription`, under a label | 🟡 | As `Secrets`. |
| `gender` | `pronouns` | 🟡 | A guess from three values. |
| `visualDescription` | None directly | 🟡 | Image-only prose. `imageTags` expects booru tags. Empty in the whole sample. |
| `currentLocation`, `currentArea` | Unique entity, one Routine, one Start | ✅ | Use the area when set. |
| Blank location (154 of 299) | Entity with no kind and no places | 🟡 | Triggers place these in Voyage. Here the player or a script must bring them in. |
| `initialKnown: false` | `onMap: 'onceMet'` | 🟡 | |
| `portraitUrl`, `portraits` | `images`, main portrait first | ✅ | 165 NPCs have several. |
| `NPCType` | An entity `type` label, plus a dictionary entry | ✅ | |
| `level`, `tier`, damage fields, voices | None | ❌ | |
| `PremadeCharacter` | Entity with the Persona mark, linked traits on by default | ✅ | |

### Player build

| Voyage | Formamorph | Fit | Notes |
|---|---|---|---|
| `Resource` | Stat | ✅ | `usageInstructions` → `description`, `maxValue` → `max`, `initialValue` → `starting`. |
| `rechargeRate` | `regen` | 🟡 | Voyage restores per tick, we restore per story hour. **Unverified:** how long a tick is. |
| `attributeSettings` | One stat per attribute | ✅ | 6 here. |
| `attributeStatModifiers` | None in v1 | ❌ | Would need a script. |
| `Trait` | Trait | ✅ | `description` → `playerDescription`, `traitNarrativeEffects` → `aiDescription`. |
| Trait attribute and resource modifiers | Stat rows | ✅ | A resource modifier moves the maximum and the value. |
| Trait skill modifiers | See Q2 | 🟡 | 370 traits use them. |
| `unlockedBy` | `requires`, one row per entry | ✅ | Both are "any of". |
| `excludedBy` | A Not condition in every `requires` row | ✅ | 215 traits have both gates. |
| Gates on a same or later category | Same rows | 🟡 | Voyage ignores these at creation and we would apply them. 16 of 1,868 references here. |
| `requirements` | None | ❌ | Voyage reads it for level-up picks only. |
| `startingItems` on a trait | None directly | 🟡 | Trait rows cannot give items. 38 traits. Name them in `aiDescription`. |
| `TraitCategory` | Trait group, `maxSelections` → `maxPicks` | 🟡 | `maxPicks` counts direct children only, so a category with subcategories imports flat to keep its limit. 4 here. |
| Traits in no category (60) | Leave out, list in the report | 🟡 | Triggers grant these. Imported plainly, the player could pick them. |
| `Ability` | One dictionary, "Abilities" | 🟡 | 1,430 here. The name is the keyword, so the text loads only when it comes up. |
| `skillSettings`, `progressionSettings`, `combatSettings`, `successLevelSettings` | None | ❌ | We have no level, dice or combat system. |

### Items and starts

| Voyage | Formamorph | Fit | Notes |
|---|---|---|---|
| `ItemDefinition` | Item | ✅ | |
| `bonuses` | Text | 🟡 | All 70 here target skills, armor or damage, which have no stat. Attribute and resource bonuses would become equipped rows. |
| `itemSettings.itemSlots` | Slots and one Body, `quantity` → `capacity` | ✅ | We must lay out the slot boxes. |
| `currencyName` | Currency backed by that item | ✅ | |
| `itemSettings.startingItems` | Placements on the player | ✅ | |
| `StoryStart` | A Preset value that sets the location, plus an Opening on that location | 🟡 | See Q4. |
| `StoryStart.authoredOpening` | Opening Narration | ✅ | Unused in this sample. |

### Story logic

| Voyage | Formamorph | Fit | Notes |
|---|---|---|---|
| `Quest` (54), `NarrativeEvent` (225) | A dictionary that is switched off | ❌ | Keeps the text for the author. Switched on, it would leak the plot. |
| `TriggerDefinition` (1,163) | None in v1 | ❌ | 498 hold JavaScript written for Voyage's functions. The other 665 are plain conditions and effects, some of which could become our scripts later. |

## Images

- `uploads/<user>/<file>` resolves to `https://images.aidungeon.com/user_content/<user>/images/uploads/<file>`. One tested, and it loads with open CORS headers.
- Other short forms exist, such as `npc_portraits/<file>`. **Unverified:** where they resolve.
- Link them, do not embed. There are about 1,100, and the two I measured were 1.6 and 1.9 MB. Embedding all of them would pass our 100 MB publish limit many times over.
- Linked images break if Voyage removes them.

## Open questions

1. **Empty regions.** 142 of 162 regions hold no locations, because Voyage fills them in during play. As locations, they become 160 or so siblings that all connect. Recommended: import regions that hold locations, and turn the empty ones into dictionary entries.
2. **Skills.** 66 here. As stats, the AI reads and can change all of them every turn. Recommended: keep them as text on the traits that grant them, plus a "Skills" dictionary.
3. **Narrator instructions.** Recommended: put `generateStory` in a dictionary that is switched off, so the author can pick what to keep. The alternative is to append it to the system prompt, which costs about 7,000 tokens every turn here.
4. **Story starts.** 18 here. Most are 6,000-character instructions to the AI, not prose. An Opening Action would show that text in the player's input box. Recommended: accept that in v1.
5. **NPC names.** Recommended: use `name` as an alias when it contains the proper name or the NPC starts known, else as `strangerName`.
6. **Older exports.** Recommended: refuse them with a message that says to open and export the world again in Voyage.
7. **Reuse terms.** Voyage's terms were not found. Check them before release.

Every import should end with a report of what it left out, as the SillyTavern importer does ([importReport.ts](../../../src/lib/importReport.ts)).
