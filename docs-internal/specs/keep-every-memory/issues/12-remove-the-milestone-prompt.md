# 12: Remove The Milestone Prompt From Presets And Settings

Status: wontfix
Status note: superseded by [Remove the Milestone Selector](../../remove-milestone-selector/spec.md) (2026-12-18).
Blocked by: 10
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Wide but mechanical deletion with a compatibility rule.

## What to build

The Milestone prompt and everything that configures it are gone (Q9).

- Remove its tab, defaults, reasoning, sampler pin, output cap, AI context preview entries, glyph label and the request type's pass record.
- A stored or imported preset that holds the two prompts, or settings for the request type, loads without error and drops them. ⚠️ Preset export shape: say so in the landing message.
- The old parsers and prompts leave production. The probes' frozen copy stays.
- The Turn Pipeline parity record loses the request.
- Docs list no Milestone prompt.

## Acceptance criteria

- [ ] An old preset with both prompts imports, loses them and keeps every other prompt
- [ ] Stored settings for the old request type cause no error
- [ ] The parity suite passes with the request gone
- [ ] No production code imports the selector prompt or parser
- [ ] Docs and the changelog fragment are updated
