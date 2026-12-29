# 07: Split Stats, Traits, Items and Locations

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a repeat of ticket 06's pattern on four tree tabs; no decision is open.

**What to build:** Stats, Traits, Items and Locations run only while their tab is open, in the form that ticket 06 set (spec, D11).

- [x] Each of the four adapters has a list half and a detail half, and neither runs while its tab is hidden. `worldTabs.rows.ts`: each row fails on a part it does not list.
- [x] No toolbar runs its tab's list half a second time (spec, D11). `listEditorToolbar`, ticket 08's function.
- [x] The Landed section lists every state in the four adapters and says where it went (D3). See Landed.
- [x] The Locations view and its canvas come back as the author left them. `locationsTab`: "returns to the canvas after a visit to another tab"; live preview.
- [x] Each tab's rule file holds its own rule instead of the interim check. The four `rules.ts` files.
- [x] Each confirm dialog of these tabs is its own part. Three `Remove*Dialog.tsx` files.
- [x] Rows for the four tabs in both layouts: fold a group, select another item, change a sub-tab, open the tab for the first time, open it again. `worldTabs.rows.ts`, plus a desktop entity-pick row.
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. One redraw-test assertion changed; see Landed.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). See Landed.

## Landed

**States in the four adapters, and where each went (D3)**

| State | Now |
|---|---|
| Stats pending delete | `RemoveStatDialog` |
| Traits pending delete (`useRemoveWorldTrait`) | `RemoveWorldTraitDialog`; the tree keeps its own instance |
| Items pending delete | `RemoveItemDialog` |
| Locations entity pick, its full-screen request and refs | `EntityPickPart`, always mounted, takes `children` |
| Panel tabs, open placeholder, open Connection, List/Canvas | already in the Editor View Store; the parts read them |
| Canvas picked ids, History place and reveals | stay in `TabHost`; the list reads them through `LocationLinksContext` |
| Drop refusals in the trait and stat trees; canvas internal state | unchanged, inside those components |

**Beyond the ticket**

- The Stats and Traits footers have their own hooks, so a panel-tab change redraws the detail only.
- `listEditorToolbar` is a copy of ticket 08's function, with its lint fix.

**Review findings left as they are (judgment calls)**

- The trait and stat adapters repeat the checks of `holdsTrait` and `holdsStat` over a tree they already built.
- The three dialogs share their pending-state shape.
- Only the test benches use the composed `useWorld*Adapter` hooks.

**Test helpers and mocks that changed**

- `WorldEditor.redraws.test.tsx`: it counts the four tab modules.
- The same file, "Select a location without running the Bench": desktop now proves the click through `location detail`, not `detail footer`. Locations has no footer, so the footer no longer redraws.
- `src/test/redrawRows/worldTabs.rows.ts`: new.
- `WorldEditor.locationsTab.test.tsx`: one new test.

**Times on server-pc** (seconds; base `82a50d294`; both runs together, two workers each; no gate run or timing at the start; all 345 tests passed in each)

| File | Base | Branch |
|---|---|---|
| `authoringTour` | 14.5 | 12.5 |
| `autoSave` | 17.9 | 17.3 |
| `fieldIdentity` | 29.5 | 23.1 |
| `findFocus` | 7.3 | 8.2 |
| `history` | 8.9 | 12.0 |
| `historyFieldPulse` | 14.4 | 12.0 |
| `openingsTab` | 11.6 | 13.3 |
| `scriptSurfaces` | 16.9 | 11.1 |
| `scriptsTab` | 21.7 | 19.0 |
| `tourStart` | 6.1 | 5.9 |
| Run duration | 93.7 | 87.3 |

Single run; per-file times move by a few seconds between files in both directions.

**Not verified**

- Items panel and the Stats and Traits footers in the live app. Only the tests cover them.

**For you**

- Nothing: the ticket changes nothing the author sees.
