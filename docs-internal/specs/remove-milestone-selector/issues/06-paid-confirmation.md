# 06: Paid Confirmation

Status: wontfix
Status note: skipped by the user on 2026-12-19 after reading example pairs from 05 (spec Q33).
Blocked by: 05
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: runs the existing capped paid mode (Keep Every Memory ticket 02), whose guards are already tested; no prompt, save or world change.

## What to build

A short billed run that checks the cost gate's bounds and server-pc's stand-in on Formamorph AI (spec: Paid confirmation; Q8, Q19).

- Use the capped paid mode of the FormamorphServer live harness (Keep Every Memory ticket 02) on the testing key. Never the production key or API.
- The user sets the cap before the first call. The run stops by itself at it.
- Send both arms' real requests at long-save and short-save checkpoints in production order with realistic gaps. Report billed net cost per turn by band and the cached share.
- The run passes on cost when the bill falls between 02's bounds; it decides nothing about size.
- Check 02's caveats: the prefix-cached bound at a low keep rate (0.5) on the long bands B4 and B5, with Memory Cap off. Report the cached share narration really gets there.
- A small fact sample in both arms; agreement with server-pc against the plan's distance.

## Acceptance criteria

- [ ] Cap set by the user and recorded; the run stayed under it
- [ ] Billed net cost per turn by band, against 02's bounds
- [ ] Fact agreement against the plan's distance
- [ ] Results as percentages only in tracked files
- [ ] A `## Verdict`: pass or fail, the numbers, and what they do not show. A fail stops the effort (Q22).

For you: set the spending cap before the run starts.
