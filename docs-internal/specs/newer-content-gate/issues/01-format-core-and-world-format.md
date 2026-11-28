# 01: Format Core And World Format

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Opus at high: it sets the shared shape every later ticket builds on, and the world format history needs a careful check of each past migration against older readers.

## What to build

The client gate module and the world format, end to end through world file import.

- One module answers, for a kind and raw content: readable, or not readable with the needed format. It holds one map of the highest format this app reads per kind. Later tickets add their kinds to it; this ticket owns its shape and the three field names.
- The world detector returns the lowest format whose shape a world uses. Formats are numbered back through history: check each candidate in the spec's table against the reader of the release before it, and give each release that really broke an older reader its own format. The 3.8 Media List move and the 3.9 Layered Images are known breaks. Every format is detectable from shape (Q38).
- World files and published world content write `formamorphKind`, `format` (the detector's answer) and `appVersion`. Readers accept `version` as `appVersion` on released files.
- World file import runs the gate before `migrateWorld` and refuses newer-shape files with the "Needs a newer Formamorph" message. Nothing is stored on a refusal.
- Detector fixtures: one per world format. A type-closure snapshot of `World` (compiler API) fails on any type change until the change records a new format or "additive, no new format". Decide where those decisions are recorded and say so in the ticket's Landed section.
- The worlds-wip repo's notes record the gate (spec, WIP worlds).

Spec: Q5, Q15, Q20, Q23–Q25, Q28–Q30, Q32, Q34, Q38; stories 1, 2, 13, 24, 29–31, 34, 35.

## Acceptance criteria

- [ ] The world format table (format → shape change → release) is written in the spec, with the evidence for each break
- [ ] A world using no shape newer than 3.8's stamps 3.8's world format when this app saves it
- [ ] A world file with a format above this app's is refused at import, and the library is unchanged
- [ ] A released world file with `version` and no `format` imports, and the detector assigns its exact format
- [ ] One detector fixture per world format passes; removing a predicate fails its fixture
- [ ] Changing a field type in `World` fails the type snapshot until a decision is recorded
- [ ] Reinstating the bug (gate skipped) fails the import test
- [ ] The worlds-wip notes describe the gate
- [ ] Changelog fragment written

For you: confirm the world format table matches your memory of which releases broke older readers (the spec's format table).
