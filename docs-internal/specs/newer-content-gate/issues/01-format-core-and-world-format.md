# 01: Format Core And World Format

Status: ready-for-human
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

- [x] The world format table (format → shape change → release) is written in the spec, with the evidence for each break: spec "World Format Table"; per-tag file and line in `world-format-audit.md`
- [x] A world using no shape newer than 3.8's stamps 3.8's world format when this app saves it: `worldFormat.test.ts` "is 3.8's world format … after this app migrates it"
- [x] A world file with a format above this app's is refused at import, and the library is unchanged: `MainMenu.worldImport.test.tsx` "refuses a world file in a newer format and stores nothing"
- [x] A released world file with `version` and no `format` imports, and the detector assigns its exact format: `MainMenu.worldImport.test.tsx` "imports a released file …"; exact formats in `contentFormat.test.ts` "detects an unstamped world"
- [x] One detector fixture per world format passes; removing a predicate fails its fixture: 35 fixtures in `__fixtures__/world-formats.json`: at least one per signal, plus format 1 cases for near misses (array-index stats, names in comments, empty lists); the `option` signal removed failed its fixture (6, not 13)
- [x] Changing a field type in `World` fails the type snapshot until a decision is recorded: `Entity.aliases` set to `number[]` failed both snapshot tests; restored
- [x] Reinstating the bug (gate skipped) fails the import test: gate removed from `jsonFileOps` failed the refusal test; restored
- [ ] The worlds-wip notes describe the gate
- [x] Changelog fragment written: `changelog.d/newer-content-gate-01.md`

## Landed

- Gate module: `src/lib/contentFormat.ts` (`READABLE_FORMATS`, `gateContent`, `assertReadable`, `stampContent`, `NewerContentError`). Stamp field names and the legacy read: `src/lib/contentStamp.ts`. World detector: `src/lib/worldFormat.ts`.
- `stampContent` is the one writer helper for every kind; ticket 03 adds its kinds to `READABLE_FORMATS` and the detector map.
- `migrateWorld` reads the stamp back (`appVersion` → `version`, `format` and `formamorphKind` dropped), so every world reader takes stamped content without a gate of its own until ticket 02.
- Type decisions are recorded in `src/lib/worldTypeDecisions.ts`. The newest entry must name the closure hash from `worldTypeSnapshot.test.ts`; the readable closure is `src/lib/__snapshots__/world.types.txt`.

**Not verified**
- The worlds-wip notes describe the gate: the section "Which apps can open a world" is written in `worlds-wip/README.md`, but the ticket hook blocks commits outside the worktree, so it is uncommitted in that repo.

**For you**
- Confirm the world format table matches your memory of which releases broke older readers (the spec's format table).
- Commit the `worlds-wip/README.md` section "Which apps can open a world" in GitHub Desktop.
