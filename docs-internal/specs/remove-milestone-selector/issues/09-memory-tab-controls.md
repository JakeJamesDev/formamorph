# 09: Memory Tab Controls

Status: ready-for-human
Blocked by: 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: judgment: a new visual pattern for fixed-place row controls, and player-facing copy (the "Let the Story Decide" wording goes).

## What to build

Turn memories in the Memory tab and Manage Memories show the player's choices only, with controls that never move (spec: The build — Pins, Memory tab; Q15, Q18).

- Every turn memory shows Pin and Forget in fixed places; Clear Pin has its own fixed slot. Using one never moves the others.
- The **Let Go** filter holds forgotten memories. A pin that left for room shows as held.
- Player-written memories keep their current controls.
- The layout follows the Design System; a new visual pattern needs the user's approval first.

## Acceptance criteria

- [x] Control positions measured in every state, and they do not move: live `getBoundingClientRect` reads on a Manage Memories row (pin button, Edit, More) gave identical x and y before and after Forget; Restore takes More's place on deleted rows
- [x] Let Go filter and held state shown per the ledger: `memoryOverrides.test.ts` "shows each pin as kept, let go or held" (a pin that sat a turn out reads Held; a forgotten one reads Let Go)
- [x] Menus open opaque, including over a faded forgotten row inside the dialog: effective opacity 1, solid background, portaled out of the dialog
- [x] Copy checked against the Writing Guide; changelog fragment written (`changelog.d/remove-milestone-selector-09.md`)

## Prototype

- Question: the three-slot strip took too much room and showed too many buttons. Which compact row reads clearest?
- Verdict: B, one status button with a Pin / Default / Forget menu, plus a More menu in Manage Memories. Round 2 tried B2–B4; the user picked "old B".
- Source: branch `prototype/remove-milestone-selector-09` at 2b71ef340, launch entry `prototype-remove-milestone-selector-09` (port 5247).
- The user asked for the Regenerate wording used elsewhere: **Regenerate Memory** with the "Sends to …" line.

## Landed

The user replaced the earlier slots with the prototype's design B. Each story memory has one pin button (`MemoryPinMenu`) that names its state (Pinned, Forgotten, Pin or Forget) and opens a Pin / Default / Forget radio menu. Picking the ticked option changes nothing; **Default** replaces Clear the Pin and the reserved slot (rulings Q-A to Q-C superseded by the prototype verdict). Manage Memories rows show the pin button, Edit, and a More menu (`MemoryMoreMenu`) with Regenerate Memory or Stop Regenerating, Revert to the Original when edited, and Delete This Memory. More spins while its row regenerates.

**Not verified**
- Light theme frames: colors did not change, so only dark was checked.
- de, es and ru: changed English keys show as stale until their next translation pass.

**Follow-ups**
- Diary rows in Manage Memories still use the long "Have Bram Write This Entry Again" button and the five-slot strip.
