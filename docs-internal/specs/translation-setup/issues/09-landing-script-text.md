# 09: Landing Script Text

Status: ready-for-agent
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

- [ ] The English page shows the same tour, hotspot, palette and hero text as before. A DOM read of each lists the text.
- [ ] With the test-only language, the generated page's tour and hero text come from that language, shown by a test on the generated output.
- [ ] The tour and hero scripts contain no user-facing English sentence. Give the search you ran and its result.
- [ ] The screenshot capture still finds the hero story. Name how you checked without a new capture.
- [ ] The developer guide's landing section covers script text.
