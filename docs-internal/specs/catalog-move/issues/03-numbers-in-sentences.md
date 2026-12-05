# 03: Numbers In Sentences

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: A clear-scope change with a unit test that pins the output. The catalog's number format is the in-repo neighbor of the format module.

## What to build

A number that a player reads inside a catalog sentence takes the format of the player's region (Q2).

- The number goes through the format rule from Translation Setup: the catalog's own number format where it reads the same locale, or the format module.
- A plural key still gets the raw count for its plural choice.
- Prove it on the pilot's keys: a save count of 1,000 shows as `1,000` for English in a US region.
- This is the one visible change of the effort. Add its changelog entry as a fragment.
- The guide's plural example and its "Pass a value" section show the pattern.

## Acceptance criteria

- [ ] A unit test pins `1,000` for English in a US region, and a different grouping for another region.
- [ ] The plural form is right for 1, 2 and 1,000.
- [ ] The Load Game dialog shows a formatted count in a mounted test.
- [ ] The guide shows the one way to put a number in a sentence.
- [ ] The changelog fragment names the change.
