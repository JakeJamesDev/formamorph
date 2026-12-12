# 04: Fresh Names And Working Source Links

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium, because a small fix with clear tests. No in-repo example covers the one-list type, so it is not a Sonnet ticket.

## What to build

A rename reaches the next answer, and a source link opens the thing it names.

- **Freshness:** effects, bodies, currencies and entity groups join the parts that the world index compares. The compared parts and the index's input type come from one list, so a new input cannot be left out.
- **Links:** a World Option source opens that Option. A custom prompt source opens its Custom Prompts sub-tab.

Page text does not change, so this can land before or after ticket 01.

Spec: Freshness; Source links; stories 43, 45.

## Acceptance criteria

- [x] A rename in each compared part gives a new index with the new name. `worldIndex.test.ts`, "a rename in each slice the index compares", one case per slice. No page prints an entity group's name, so that case checks only the new index. The old slice list fails four cases
- [x] An index input that is missing from the list fails typecheck, proved once by making the change and undoing it. Without `effects`, typecheck failed at the read in `worldIndex.ts`. Without `entityGroups`, it fails at the placeholder reader, which now names its fields
- [x] A World Option source opens the Option, and a custom prompt source opens its sub-tab. `WorldEditor.worldSourceOpen.test.tsx`, with Simple mode and Authoring Tour cases
- [x] A rebuild on the largest bundled world stays under 50 ms, with the number in the ticket: median 13.2 ms on Emberwatch
- [x] A changelog fragment with the topic Formaquestion names the fixed links and names

## Landed

**Not verified**

- None.

**For you**

- In the World Editor in Simple mode, ask Formaquestion about a World Script, then select its name under **Sources**. Judge whether the switch to Advanced is clear.
