# 12: Entities, Stats, Traits and Skills Read Single Values

Status: ready-for-human
Blocked by: 07, 11
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical move of readers to the hooks that tickets 10 and 11 built.

**What to build:** Typing in Entities, Stats, Traits or Skills redraws only what shows the change (spec, D8).

- [x] No file of these areas holds a whole-world read. A component moves completely in one step and never mixes the two ways (D8). *(a grep of the ticket's files finds no whole-world hook)*
- [x] Tickets 12, 13 and 14 can run at the same time, so each shared file has one owner. This ticket owns `EntityFields`, `EntityNodePanel`, `HostGateField`, `EntityBodyField`, `StatDescriptorsSection`, `RemoveEntityDialog` and `RemoveStatDialog`. It leaves the files that tickets 13 and 14 own. *(the diff edits no file of 13 or 14 but the shared test mock)*
- [x] `useWorldEntityTraitStore`, `useSpendFallback` and `useRemoveEntity` take per-value reads. Ticket 11 left them for this ticket. *(per-value reads; typecheck and `useRemoveEntity.test.tsx`)*
- [x] A file that only writes uses the stable actions context. *(spec review of the diff)*
- [x] The Entities and Skills toolbars no longer run the list half a second time (spec, D11). *(`worldToolbars.test.tsx`; the toolbars read search, add menu and folds)*
- [x] This covers the shared field sections that these tabs own, such as descriptors, modifiers, an entity's traits, stats and skills, and avatars. *(spec review of the diff and the redraw rows)*
- [ ] A rename shows at once in every open part that prints the name.
- [x] Rows for the four tabs in both layouts: type one letter in a field, and write to a list that the tab does not show. *(`areaTabs.rows.ts`, 231 redraw tests pass)*
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. *(gates and the ten files pass; changes are listed below)*
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). *(table below)*
- [x] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x. Run the pairs in turns while nothing else uses the CPU: ticket 11's pairs varied too much to show a difference. *(table below)*

For you: In a large world, type in an entity's description and rename a stat. Both should feel quick, and the new name should show everywhere.

## Landed

**What changed**

- Each reader of these four tabs takes per-value reads. A file that only writes takes the stable actions.
- `managers/useTreeSelect.ts` is new. The toolbars and footers use it, so a write that changes no input rebuilds no tree.
- The pin editors of these tabs use ticket 14's `usePinWorld`.

**Redraws that another file still causes (for ticket 15)**

| Row | Part that still redraws | Cause |
|---|---|---|
| Write a list the Stats tab does not show | `stat detail` | `PlaceholderField` reads the whole world. The script box also reads currency names, which is a correct read. |
| Write a list the Traits tab does not show | `trait detail` | `PlaceholderField` reads the whole world. |

`CodeRenameProvider` in `components/editor/CodeRenameOffer.tsx` also reads the whole world. No ticket owns it. Ticket 15's lint rule will need it moved.

**Test helpers, mocks and tests that changed**

- `src/test/authoredWorldMock.ts`: main already held the same change after the rebase, so this ticket adds no line to it.
- `StatManager.testCode.test.tsx`: the name field mock now passes `onChange`, `onFocus` and `onBlur` through.
- `useRemoveEntity.test.tsx`: its mount and world helpers take overrides.
- New: `worldToolbars.test.tsx`, `test/redrawRows/areaTabs.rows.ts`, and new cases in the persona, traits mirror, rename, remove and stat adapter tests.
- No step and no assertion of an existing test changed.

**Review findings left as they are (judgment calls)**

- `placeholders`, `placeholderOwners` and `placementLetters` still travel as separate values.
- `useWorldStatsFooter` keeps its name. The toolbars use both `authored` and `world` for the same thing.
- `TraitTree` reads the world at a click through the actions, not `useReadWorld`.

**Times on server-pc** (seconds; base `0e01fb7f8`; both runs together, two workers each; 350 tests passed on each side; timed before the rebase on tickets 13 and 14)

| File | Base | Branch |
|---|---|---|
| authoringTour | 10.2 | 10.1 |
| autoSave | 7.8 | 8.0 |
| fieldIdentity | 16.7 | 16.3 |
| findFocus | 4.9 | 4.8 |
| history | 6.5 | 6.9 |
| historyFieldPulse | 10.1 | 9.9 |
| openingsTab | 9.9 | 9.7 |
| scriptSurfaces | 8.3 | 7.9 |
| scriptsTab | 16.6 | 16.7 |
| tourStart | 3.0 | 3.2 |
| **Total** | **94.0** | **93.5** |

**Editor-speed `typing` step at 6x** (ms; main PC; five alternating pairs; base `0e01fb7f8`; timed before the rebase)

Both builds include main's World Index freeze fix (`bbe29936c`).

| Pair | Base p50 / p95 / max | Branch p50 / p95 / max | Longest block, base / branch |
|---|---|---|---|
| 1 | 736 / 1480 / 1672 | 560 / 1056 / 1304 | 1468 / 1074 |
| 2 | 568 / 1072 / 1640 | 440 / 1016 / 1024 | 1554 / 1000 |
| 3 | 360 / 712 / 840 | 496 / 640 / 952 | 780 / 882 |
| 4 | 432 / 864 / 936 | 1024 / 1688 / 1784 | 850 / 1641 |
| 5 | 552 / 736 / 840 | 296 / 448 / 512 | 787 / 471 |
| **Median** | 552 / 864 / 936 | 496 / 1016 / 1024 | 850 / 1000 |

The runs show no clear speed difference. The same build varies by more than 2x between pairs.

**Not verified**

- A rename shows at once in every open part: the redraw rows show that the name's readers redraw. No test reads the new text in each part, and nobody checked it in the running app.
- The feel of typing in a large world.

**For you**

- In a large world, type in an entity's description and rename a stat. Both should feel quick, and the new name should show everywhere.

**Mutation check**

- M1 test: `is spent when the entity becomes the Custom Persona with a pick`
- M2 test: `worldToolbars.test.tsx`
- M3 test: `worldToolbars.test.tsx`
- M4 test: `worldToolbars.test.tsx`
- M5 test: `worldToolbars.test.tsx`
- M6 test: `stays when a role changes`
- M7 test: `offers to update the code when a global stat takes a Blueprint's name`
- M8 test: `names a currency the entity's stat backs`
- M9 test: `pins in the mirror`
- M10 test: `pins in the mirror`
- M11 test: `worldToolbars.test.tsx`
- M12 test: `worldToolbars.test.tsx`
- M13 test: `worldToolbars.test.tsx`
- M14 test: `names a currency the deleted Blueprint backs`
- M15 test: `worldToolbars.test.tsx`
- M16 test: `has a footer that drops the link's overrides`
- M17 test: `opens its Blueprint`
- M18 test: `has a footer that drops the link's overrides`
- M19 same-behavior: `StatRowFooter` renders it only when the row is linked and its entity exists.
- M20 test: `opens its Blueprint`
- M21 test: `worldToolbars.test.tsx`
- M22 test: `worldToolbars.test.tsx`
- M23 same-behavior: `linkOwner` is set only when `linkRow` is.
- M24 test: `worldToolbars.test.tsx`
- M25 test: `worldToolbars.test.tsx`
- M26 test: `worldToolbars.test.tsx`
- M27 test: `worldToolbars.test.tsx`
- M28 test: `worldToolbars.test.tsx`
- M29 test: `worldToolbars.test.tsx`
