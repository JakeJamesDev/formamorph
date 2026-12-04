# 09: Landing Script Text

Status: ready-for-human
Blocked by: 08
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Pattern work that copies ticket 08's template-and-catalog path, with a result that tests on the generated output check.

## What to build

The text in the landing page's tour and hero scripts comes from the landing namespace (Q22).

- Move the tour steps, the hotspot notes, the palette names and the hero story text into the landing namespace.
- The generator gives the scripts their text for the page's language. The scripts hold no English sentences of their own.
- The screenshot capture reads the hero story from the same source as the page.
- Screenshots stay English.

**From ticket 08's landing.** The template and generator are in the `landing/` root. A `{{json $.landing.…}}` marker hands a script its text as a JSON string; the inline download script already uses it. The generator refuses any tag inside such a string.

## Acceptance criteria

- [x] The English page shows the same tour, hotspot, palette and hero text as before. A DOM read of each lists the text. A jsdom dump of every step, hotspot, palette, and hero text is identical at `a5b8a2ef5` and after. Reads of the dev preview (`/landing/`, Browser pane and headless Chromium) listed the same text; see Text read.
- [x] With the test-only language, the generated page's tour and hero text come from that language, shown by a test on the generated output. `landing/pageScripts.test.ts`; a hardcoded palette name in `tour.js` turned 3 of its cases red.
- [x] The tour and hero scripts contain no user-facing English sentence. Give the search you ran and its result. See Script search.
- [x] The screenshot capture still finds the hero story. Name how you checked without a new capture. `heroTurn()` in `scripts/lib/heroTurn.mjs` deep-equals the `FM_HERO_TURN` of `a5b8a2ef5`, and `pageScripts.test.ts` "is the turn the English page draws" compares it with the drawn page.
- [x] The developer guide's landing section covers script text. `src/i18n/README.md`, "The landing page", "Script text".

## Text read

| Part | Text |
|---|---|
| Steps (kicker: title) | Play: A Narrator That Follows Your Lead · Inventory: Pick It Up, Use It, Give It Away · Library: Hundreds of Worlds to Explore · Create: Build Your Own World · Your Setup: Any AI Model, Any Look · Avatars: A 3D Character of Your Own. Each body is unchanged. |
| Hotspots | 4, 4, 3, 3, 3 and 2 notes per step, labels and tips equal to the old script's. |
| Palettes | Graphite, Purple, Forest, Rose, Monochrome; each button is "<name> theme". |
| Hero | The action "I check under the adventurers' back table.", three narration paragraphs, three choices. |

## Script search

`grep -noP` over `tour.js`, `hero.js` and `hero-turn.js` for quoted strings with two words in a row, and for capitalized quoted words. Hits: CSS class names, CSS values, one apostrophe in a comment, and the kept strings below.

**Kept English, by the spec session's ruling** (bundled-world content tied to the screenshot pixels, Q15 and Q22):

| String | Where |
|---|---|
| `Faith`, `Renown` (stat names) | `hero-turn.js` |
| `Beer-Stained Barrow Map` (new item; the page never draws it) | `hero-turn.js` |
| Stat descriptor words the hero draws | captured `shots/hero/layout.js` |

## Landed

`e2e/landing.spec.ts`, page, tour and hero groups: 40 passed, 18 skipped, in 1.7 min.

**Not verified:**
- A hero capture run. `captureSiteShots.mjs --only hero --verify-only` stops in `prepareGame` before it opens the page: "Cannot read properties of undefined (reading 'includes')". `scripts/lib/demoGame.mjs` reads `entity.locations`, which Wenna Tallow in `emberwatch.json` no longer has. The branch changes neither file.
- The live deploy.

**For you:**
- After the next site deploy, open formamorph.ai and confirm the feature tour's text, hotspot notes, theme names and the hero's played turn read as before.

**Notes for later tickets:**
- Ticket 10 builds its test-only language with `markedCatalog` from `landing/testHelpers.ts`; `runLandingScripts` there runs a generated page's scripts.
- The hero narration is three keys placed at the English capture's paragraph positions, and dialogue color needs straight double quotes. Both are first-language concerns.
