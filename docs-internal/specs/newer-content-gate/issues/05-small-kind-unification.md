# 05: Small-Kind Unification

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Sonnet at medium: mechanical renames across five small file kinds, against ticket 01's module.

## What to build

Mascot cards, help presets, tool packs, prompt presets and stat template packs use the three standard fields and the one reader rule.

- Writers emit only `formamorphKind`, `format` and `appVersion` (the spec's rename table).
- Mascot cards, help presets, tool packs and prompt presets: renamed files are format 2, since shipped readers refuse them (Q36). Released files read as format 1 through their old marker and format fields.
- Stat template packs carry their existing counter (2) as `format`; their reader starts checking it.
- Every reader refuses only a higher `format`. Prompt presets and tool packs refuse newer files instead of warning.
- Each kind joins the gate module's map.

Spec: Q31's replacement rule, Q32, Q33, Q36; stories 17, 35, 36.

## Acceptance criteria

- [x] Each kind writes the three fields and no old marker: `smallKindFormat.test.ts` "writes the three standard fields and no old marker"
- [x] A released file of each kind (old field names) still imports: `smallKindFormat.test.ts` "reads a released file counted %i as that format"
- [x] A file of each kind with a higher `format` is refused with the standard message: `smallKindFormat.test.ts` "refuses a higher format, whatever else the file holds"; with the gate disabled, 13 tests failed
- [x] A prompt preset or tool pack with a higher format is refused, not imported with a warning: `promptPresetShare.test.ts` and `toolPack.test.ts` "refuses … a newer format"
- [x] Changelog fragment written, naming that new mascot cards, help presets, tool packs and prompt presets do not open on older apps: `changelog.d/newer-content-gate-05.md`

## Landed

- Formats, released counter fields, the kind check and the writer header: `src/lib/smallKindFormat.ts`. The five kinds are in the gate module's maps under the Q45 keys, with no release number for format 2.
- Saving a released prompt listing to the device restamps it under the standard fields.

**Not verified**
- Nothing. Every criterion is ticked.

**For you**
- Export-shape change: new mascot cards, prompt presets, Tool packs and Formaquestion preset files do not open on shipped apps (Q36). Template packs still do.
- A Supporter Mascot in a newer format is only logged by its sync; the player sees no refusal. The spec's boundary list does not name that path.
