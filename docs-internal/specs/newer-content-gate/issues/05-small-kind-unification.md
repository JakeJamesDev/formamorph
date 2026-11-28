# 05: Small-Kind Unification

Status: ready-for-agent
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

- [ ] Each kind writes the three fields and no old marker
- [ ] A released file of each kind (old field names) still imports
- [ ] A file of each kind with a higher `format` is refused with the standard message
- [ ] A prompt preset or tool pack with a higher format is refused, not imported with a warning
- [ ] Changelog fragment written, naming that new mascot cards, help presets, tool packs and prompt presets do not open on older apps
