# 01: Save Round-Trip Byte Test

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a test-only ticket against today's code, with no listed risk. The Save Codec tests are the in-repo example.

**What to build:** a test that proves a save keeps its exact bytes. It saves, loads and saves again, and compares the bytes. It runs against today's code, before any codec change (spec, Required cases; Q18).

- [ ] A round-trip test on a 3.9.0 save passes against today's code and compares bytes, not parsed values.
- [ ] A round-trip test on a current save with Listed Actions and sent actions passes the same way.
- [ ] The fixtures use the existing neutral fixture names and hold no personal data.

For you: Nothing a player sees changes.
