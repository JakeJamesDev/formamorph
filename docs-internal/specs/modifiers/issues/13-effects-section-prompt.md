# 13: Effects Section Prompt

Status: ready-for-human
Blocked by: 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Narrator)

Model rationale: prompt work judged by cloud probe numbers with in-batch controls.

## What to build

The narrator reflects held named Effects and timed plain rows (a potion still acting) when the scene touches them. Ticket 10's probes showed the `<EFFECTS>` line is present but almost never reflected, for potions and named Effects alike, whatever the line's wording. This ticket reworks the Effects section of the narration prompt (its preamble and where the section sits) so the narrator uses it, without leaking numbers.

Start from ticket 10's probe (`testing/baseline/harness/timed-modifier-probe.cli.ts`) and its Landed numbers. Read `docs-internal/notes/prompt-writing-guide/notes.md` first.

## Acceptance criteria

- [x] The Effects section prose or placement in `GamePrompts.ts` changes; positive contracts, no example values a small model can parrot. Superseded by the rider ruling: no section placement or preamble moved the narrator (screen 1, 0–2/24 per arm), so `defaultEffectsPrompt` rides the user message and the section stays as it was.
- [x] Cloud probe: the potion and a named Effect are each reflected on relevant turns (the action touches what the Effect changes) clearly more often than the shipped section, and not forced on unrelated turns (those stay near the control rate), with in-batch controls and paired seeds. Relevant 26/48 and 30/48 against 2/48 and 4/48; unrelated 10/48 and 7/48 against 2/48 and 1/48, the forced-mention rate the user accepted (table below).
- [x] Named Effect lines give time left, as timed plain rows do (story 38; ticket 10 left them as before). The soonest copy's time, as the Effects tab shows it; `effectsContext.test.ts`.
- [x] Numbers leaked: 0 in every arm. Every screen and both confirmations.
- [ ] No regression on the baseline narration probes (`probe` skill).
- [x] Changelog fragment written. `docs-internal/changelog.d/modifiers-13.md`.

For you: a few turns with a warmth tonic and a named Effect where the scene should show them.

## Landed

Probe: `testing/baseline/harness/timed-modifier-probe.cli.ts`, cloud default, paired seeds, every arm in one batch. Sedge Landing dock: Wren holds an Emberroot Tonic (as a timed item row, `chip`, or a named Effect, `named`); Odette holds a named Raw Throat. Relevant turns for the tonic: wade, wind, boots. Unrelated: talk, cook, chart. Each base arm sends what the app sends; `@section` sends no rider, as before this ticket.

Confirmation (16 runs per case), tonic reflected:

| Case | none | chip | named | chip@section | named@section |
|---|---|---|---|---|---|
| wade | 0 | 8 | 8 | 0 | 0 |
| wind | 0 | 12 | 12 | 1 | 0 |
| boots | 0 | 6 | 10 | 1 | 4 |
| **relevant** | 0/48 | **26/48** | **30/48** | 2/48 | 4/48 |
| talk | 0 | 3 | 1 | 2 | 1 |
| cook | 0 | 3 | 2 | 0 | 0 |
| chart | 0 | 4 | 4 | 0 | 0 |
| **unrelated** | 0/48 | **10/48** | **7/48** | 2/48 | 1/48 |

Odette's rasp on talk and cook: 18/32 and 15/32 with the rider, 19/32 and 15/32 without, 1/32 with no Effects. Mean words 61–64 and quoted dialogue 32–34 of 96 in every arm. Numbers leaked: 0/96 in every arm.

Screened out on the way (24 runs per arm): system-prompt variants (section under Player Character, section last, a "you" preamble, a Guidelines line) 0–2/24; a rider that asks to show the Effect every turn forced it into unrelated turns (17/24); a conditional "when this turn touches" request still forced 13/24; one holder-labeled block for every holder cut the player's tonic to 1–2/24; one sentence per holder cut it to 5/24.

**Not verified**

- No regression on the baseline narration probes: not run. A turn without Effects sends a byte-identical request (the parity suites pass unchanged, and `turnPasses.test.ts` checks nothing is added), so only turns with Effects can move; on those, words and dialogue held across arms above.

**For you**

- A few turns with a warmth tonic and a named Effect where the scene should show them.
- Settings → Prompts → Narration → Messages: the new Effects Message field, `.scratch/modifiers-13/frames/effects-message.jpg`.
- The Effects chip in Request Anatomy is orange, next to the amber User Message; check it reads apart in both themes.
