# 03: Capture The Save Fixtures

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: these fixtures are the proof for every later ticket, and a value the capture misses hides from the gates for the rest of the effort.

## What to build

The effort gets its reference: what today's provider writes and what it loads, stored as data. Tests and fixtures only; no production code changes.

- **Stored records.** At least one for each stored form: a flat envelope, a nested legacy record with real state, and a legacy record that takes the raw best-effort load. The nested and raw records are built by hand; the existing bundled-save and long-save fixtures are prior art for the envelope.
- **World-fit records.** A record with an orphan item, a stat the world added later, a deleted entity that owned trait state, a legacy follower list, and an older chosen Avatar, each with the world it loads against.
- **Capture harness.** One mounted run of the provider for each record gives the expected loaded state, stored as data. The nested record's run calls the real flatten function, not a canned answer. The harness reads the provider's values through one list.
- **Written records.** The records the provider writes for: a playthrough with every field set, one with every field empty, an autosave, and a manual save with and without scene images.
- A test replays each record through the provider and compares with the stored data, so the fixtures are proved against the code they came from.

## Acceptance criteria

- [ ] Each of the three stored forms has a record and a stored expected state, and a test that loads the record through the provider and matches the state.
- [ ] Each world-fit case has a record, a world and a stored expected state, with the same test.
- [ ] The five written records are stored, and a test matches what the provider writes against them.
- [ ] The ticket shows the harness's value list against the save types and the provider's values, and names each provider value the list leaves out with the reason.
- [ ] One guard is proved to bite: with the Q15 fix reverted once, the nested fixture's test is red.
- [ ] The stored records hold no personal data and no image data.
