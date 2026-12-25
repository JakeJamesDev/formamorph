# 10: Pinned Blueprints Travel as Blueprints

Status: ready-for-human
Source: close review 2026-12-24: a Blueprint that only a stat Link band Pin names travels as an ordinary shared Placeholder, so import points the Pin at a new Placeholder outside Blueprints (D6).
Blocked by: none
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The fault is reproduced, the card's field for Blueprints exists already, and D6 with Blueprints Q85 and Q86 fixes the result.

**What to build:** An imported character's Pin on a Blueprint points at the world's own Blueprint, or it is dropped. This holds when the character has no Copy of that Blueprint (D6, D12).

**The fault.** Albus links the Blueprint stat Trust and has his own version of its bands. One band pins the Blueprint Garb. He has no Copy of Garb, because a band Pin makes none (D9). Run on 2026-12-24 at 6bb6119bf, export then import:

| World | Now | Must be |
|---|---|---|
| No Garb | Adds an ordinary Garb, and the Pin points at it | The Pin is dropped, and nothing is added |
| Blueprint Garb with other values | Adds an ordinary Garb, and the Pin points at it | The Pin points at the world's Garb |
| The same Blueprint Garb | The Pin keeps its target | No change |
| Blueprint Garb with other values, and Albus has a Copy of Garb | The Pin points at the world's Garb | No change |

**Where it goes wrong.** The export picks the carried Blueprints from the entity's Copies only (`carriedBlueprints`), so a Blueprint that only a Pin names goes in the shared list. The import (`bindCarriedBlueprints`) stops early when the entity has no Copy and the card carries no Blueprint. Card replacement also picks Blueprints from Copies only (`withKeptFieldPlaceholders`).

- [x] Each row of the table has a test. The first two are red before the fix. `blueprintTravel.test.ts`, "a Blueprint that only a band Pin names"; red at Base.
- [x] A Pin that binds by name takes the value with the same text. A value that the world's Blueprint lacks drops the Pin (Blueprints Q86). "has its Pin moved to the world’s Blueprint of that name", "loses a Pin at a value the world’s Blueprint lacks".
- [x] The card carries a Blueprint that only a Pin names in its Blueprints list, and not in its shared list. The Pins on a stat Link Override's snapshot count too. "is carried as a Blueprint", "is carried when only the Override’s snapshot pins it".
- [x] A Blueprint that a pinned Blueprint's values or their Pins reach travels in the Blueprints list too. "carries the Blueprints it reaches", "reaches a Blueprint through a chip", "only a Pin’s own text places".
- [x] The shared Placeholders that such a Blueprint's values use still travel (D12). "carries the Blueprints it reaches" asserts Tone in the shared list.
- [x] A shared Placeholder that only a Blueprint without a Copy uses travels in the card, and import does not add it. "adds no shared placeholder only it uses", "that the pinned value places", "asks about no shared placeholder".
- [x] A Pin on an ordinary world Placeholder still carries it as a shared Placeholder. "leaves a Pin at an ordinary placeholder in the shared list".
- [x] A library character keeps the Blueprint through a second export, and through a card replacement that keeps the linked stat. "second export", "card replacement" tests.
- [x] Each import path gives the same result: into the open world, into a stored world, a library update, and a library Persona at play. `useLibraryLinking.arrival.test.tsx` (open world); `blueprintTravel.test.ts` (the other three).
- [x] The existing "no Chip and no Pin at a missing Placeholder" import tests stay green. Affected tests gate.
- [x] The final report reminds the user which list of the card now holds these Blueprints. In the ticket session's final report.
- [x] The changelog entry "Exported characters and dictionaries now carry every placeholder their own content uses" still reads true. Fold into it through a fragment only if it does not. Read against the change; it still holds, so no fragment.

No released build made a card with this fault, so a card that ticket 07's code exported needs no repair.

For you: in a character, change the bands of a linked Blueprint stat, and pin a Blueprint on one band. Export the character and import it into a world whose Blueprint of that name has other values. The band's Pin names that world's Blueprint, and no new Placeholder appears.

## Landed

Export and import now treat a Pinned Blueprint as a Blueprint. The exported character card holds it in `blueprints`, not in `sharedPlaceholders`. The world bundle, Save to Library, editor export and world-save write-back pass the world's Blueprint list.

**Not verified**

- Nothing in the running app. All evidence is from tests.
- Seen in review, not tested, outside this ticket: `keepInstalledCopies` (world update) can push a pooled Placeholder into a world that lacks the Blueprints folder.

**For you**

- In a character, change the bands of a linked Blueprint stat, and pin a Blueprint on one band. Export the character and import it into a world whose Blueprint of that name has other values. The band's Pin names that world's Blueprint, and no new Placeholder appears.
