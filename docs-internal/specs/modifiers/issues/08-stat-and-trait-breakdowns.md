# 08: Stat and Trait Breakdowns

Status: ready-for-human
Blocked by: 05, 06, 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Player display)

Model rationale: a new view-model wired into several panels for the player and entities.

## What to build

A player hovers or taps a stat and sees every source acting on it, with amount and time left. Expanding a trait shows what granted it. The body view names what set the Body. A Hidden Effect's line reads "Unknown source"; hidden and unidentified items use the log's names. Entity panels and the entity modal get the same. One breakdown view-model per holder feeds all of these.

Read ticket 11's "Notes for tickets 08 and 09" first: pass `breakdown` for every shown stat, the pass-through CSS rule, and the shared hand-off state. Ticket 11 did not place the components in the entity modal; this ticket does.

## Acceptance criteria

- [x] The stat breakdown, trait sources and body source line use ticket 11's approved components, wired to real data. `StatRow` `breakdown`, `TraitsTab` `sourcesOf`, `InventoryTab` `bodySource` and `EntityBodySource`, through `useModifierBreakdowns`.
- [x] A breakdown view-model returns, per stat, the Modifiers in force with source name, amount and time left; per trait, its granting sources; for Body, the winning source chain. Tested directly. `src/lib/modifierBreakdown.test.ts` and `modifierBreakdown.traitSources.test.ts`, on ledgers the real settles made.
- [x] Hidden Effects read "Unknown source"; hidden and unidentified items use the log's names. Tested in the view-model. Hidden traits read "Unknown source" too (spec session ruling).
- [x] Stats show the breakdown on hover and tap; traits show sources when expanded; the body view names the source. GamePanels harness tests for the player and an entity. `GamePanels.breakdown.test.tsx`, six cases.
- [x] The stat and trait rows keep their positions while a breakdown opens. `e2e/stat-breakdown.spec.ts` measures every stat row while each breakdown opens, desktop and mobile, in the real game. A trait's sources open inline and move the rows below, as ruled.
- [x] The pre-game trait and Option lists use the approved change style in place of the old "Strength: +2 (max)" bullets. `ChangeList`; `StatChangeItem` removed; `SetupTraitList`, `EnterWorldWorkspace` and `GameViewer.optionStatRows` tests read the new lines.
- [x] EntityEquipped's uppercase "EQUIPPED" heading matches the approved Modifier Display pattern. `PanelSubheader`.
- [x] Frames `.scratch/frames/stat-breakdown-light.png` and `.scratch/frames/stat-breakdown-dark.png` at 1280 wide, and `.scratch/frames/stat-breakdown-mobile.png` at 375 wide. Written by `e2e/stat-breakdown.spec.ts` on the `entityEffects` dev fixture.
- [x] Changelog fragment written.

For you: the breakdown's feel on hover and tap in play, on the player and a companion.

## Landed

**Not verified**

- Viewing a past page: the hook reads the snapshot's ledger, Item Instances and item ledger, but no test pages back, since the harness's turn snapshots carry no Modifier ledger.

**For you**

- For you: the breakdown's feel on hover and tap in play, on the player and a companion. Frames: `.scratch/modifiers-08/frames/stat-breakdown-light.png`, `stat-breakdown-dark.png`, `stat-breakdown-mobile.png`.
- Grouped owners (follow-up, approved): identical changes on several characters fold into one line, "Affection +70 · Roxanne, Coco, …", with the first six names and a **+N more** button. Frames: `.scratch/modifiers-08/frames/option-owners-light.png`, `option-owners-dark.png`, and the `-open` pair after **+N more**. Check it on Sunmeadow's Pokémon Master Option.
- A trait's sources in a real game: expand a trait granted by an item, an Effect and another trait (Traits tab).
