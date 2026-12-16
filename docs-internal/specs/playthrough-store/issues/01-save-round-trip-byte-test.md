# 01: Save Round-Trip Byte Test

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a test-only ticket against today's code, with no listed risk. The Save Codec tests are the in-repo example.

**What to build:** a test that proves a save keeps its exact bytes. It saves, loads and saves again, and compares the bytes. It runs against today's code, before any codec change (spec, Required cases; Q18).

- [x] A round-trip test on a 3.9.0 save passes against today's code and compares bytes, not parsed values. (`a save, loaded and saved again, keeps its bytes > a 3.9.0 save`)
- [x] A round-trip test on a current save with Listed Actions and sent actions passes the same way. (same suite, `a current save with Listed Actions and sent actions`)
- [x] The fixtures use the existing neutral fixture names and hold no personal data. (Wren, Bram, Sedge Landing; no-image-bytes sweep)

For you: Nothing a player sees changes.

## Landed

The test is in `src/contexts/GameplayContext.saveFixtures.test.tsx`. It loads through the mounted provider, saves, loads and saves again. It compares the export's JSON text and every key path. The first generation is pinned in `written/resaved-3.9.0.json` and `written/resaved-current.json`.

It failed when the codec dropped the Action List, when envelope keys swapped, when the load grew the notes, and when an `undefined` key became absent.

**Not verified**

- The 3.9.0 input is hand-built from the `v3.9.0` tag's source. No 3.9.0 build wrote it.

**For you**

- Nothing a player sees changes.
