# 02: Stats Pass Holds Only the Picked Stats

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: changes what the stat pass prompt carries (its readings and schema) on every stat-moving turn; only probe numbers can judge it.

## What to build

When the Stat Pick names stats, the stat pass asks about those stats only. The stat request builds with `omit` holding every stat the pick didn't name, so its readings and its response schema narrow together. The stat pass prompt text stays the shipped one (spec Q6).

- The text stat pass narrows the same way, to the picked player and global stats.
- A world with a Script Tool for stats still gets the tool offer on a narrowed stat pass, exactly as today.
- A picked fully locked stat stays in the narrowed request (spec Q3).
- The Inventory pass's currency omit still applies on top of the pick.

## Acceptance criteria

- [x] Through the turn runner with a fake request adapter: a one-stat pick sends a stat request whose readings and schema hold that stat only; a pick across two owners keeps both owners' picked stats and their owner keys; the text-pass form lists only the picked stats; a tool world's narrowed request still offers its tools. `statPick.test.ts`: "sends a stat request whose schema holds only the stat it picks", "keeps each owner's picked stat under its owner key, and reads only those" (both concurrency modes), "is the stat request a world's stat Tools are offered to". The text-pass form was dropped by the spec session (Q7 makes it unreachable).
- [x] End-to-end probe numbers (pick plus narrowed stat pass against today's full stat pass) on the cloud default (5+ runs, in-batch control) and on the hosted 31B: gold cells found, invented changes, sign errors, input and output tokens, on the bundled cases and the community cases. Bar: no gold cell lost against the full pass on the 31B, and cloud exact-match within its batch noise of today's. Numbers in Landed; the bar was missed, and the user ruled to land as built (spec Q10).
- [ ] The spec's Further Notes get the bundled end-to-end row.
- [x] Changelog entry folded into ticket 01's. A fragment under ticket 01's Stat Updates group; fragments can't append to an existing lead.

For you: check a stat-moving turn on Formamorph AI changes the same stats as before, and that the Stats call in the AI context line is smaller.

## Landed

The stat request rebuilds over only the picked stats, per owner (`createStatRequest` `keep`, keyed by `statAddress`). `keyedScene` drops every unpicked stat from the Player Character and In Scene readings, and the currency omit keeps its scope. The live turn gets the rebuild through `TurnMaterial.pickedStatRequest` from `advance`. The re-roll narrows through `statsAfterPick`. The user ruled to land as built on every endpoint (spec Q10).

End-to-end probe (`testing/baseline/harness/stat-pick-e2e-probe.cli.ts`, both arms in one batch; the tool worlds take the confirm path):

| Set | Model | Arm | Exact | Gold cells | Invented | Sign err | In tok/turn | Out tok/turn | Stat calls |
|---|---|---|---|---|---|---|---|---|---|
| Bundled (124) | cloud, 5 runs | full | 82.1% | 185/270 | 13 | 0 | 2245 | 64 | 100% |
| Bundled | cloud | picked | 76.8% | 152/270 | 29 | 0 | 2097 | 37 | 69.4% |
| Community (32) | cloud, 5 runs | full | 68.1% | 25/60 | 113 | 0 | 3548 | 254 | 100% |
| Community | cloud | picked | 63.1% | 15/60 | 37 | 0 | 4019 | 56 | 71.9% |
| Bundled (124) | hosted 31B, 3 runs | full | 95.2% | 159/162 | 18 | 0 | 2214 | 84 | 100% |
| Bundled | hosted 31B | picked | 97.6% | 156/162 | 0 | 0 | 1496 | 33 | 42.5% |
| Community (32) | hosted 31B, 3 runs | full | 79.2% | 25/36 | 3 | 0 | 3491 | 249 | 100% |
| Community | hosted 31B | picked | 87.5% | 36/36 | 0 | 0 | 3291 | 25 | 46.9% |

Tokens per turn count every call the arm sent, the pick included. Paired exact, picked − full (95% CI):

| Set | Cloud | Hosted 31B |
|---|---|---|
| Bundled | −5.3 [−9.3, −1.4] | +2.4 [−0.1, +4.9] |
| Community | −5.0 [−14.6, +4.6] | +8.3 [−4.5, +21.1] |

Losses against the full pass:
- **Cloud bundled, 14 cells.** These are mostly entity stats the pick never names. Lost 5/5: gold-shared-haul Bram Vigor−, gold-buy-eels Odette Stock−, gold-wick-supper Wick Trust+, gold-rest-by-fire Odette Stock−. Across the picked arm's gold misses, 79 cell-runs were never picked and 39 were picked but not moved. Under ticket 01 a non-empty pick sent the full pass, which hid these misses.
- **Cloud community.**
  - glowing-c-oracle Path of the Silver Ether+ lost 5/5. The pick names Ether and Sap, and the narrowed pass follows the narration's "silver sap" lure.
  - futanari-c-bust Breasts+ lost 4/5.
- **31B bundled.** gold-slime-spotted Panic+ lost 3/3. The pick names Suspicion and Stamina, not Panic.
- **31B community.** None lost.

**Not verified**
- The spec's Further Notes row: `spec.md` is the spec session's file and it is editing it now. The rows above are ready to fold in.
- The bar: cloud bundled exact falls outside batch noise, and the 31B loses one cell. The user ruled to land anyway (Q10).
- The GameViewer closures (live `pickedStatRequest`, re-roll `snapshotOf`) are checked by reading only. The tests use a stand-in built from the same `createStatRequest` and `keyedScene`.
- The tool-world test holds only because the tool offer depends on the request type (`requestTransport.ts`). It would not catch a narrowing that drops tools some other way.
- The probe trims the rendered readings by text, not through the app's narrowing. `--dry` matched every stat line on all 156 cases. The probe keeps the full request's key numbering, but the app renumbers a name clash that the narrowing removes.
- On the turn an endpoint first refuses the schema, the text fallback goes out narrowed. Later turns take the text pass with no pick.

**For you**
- Check a stat-moving turn on Formamorph AI changes the same stats as before, and that the Stats call in the AI context line is smaller.
- On the cloud default, watch for entity stats (Trust, Stock, Vigor on a character) that no longer move on turns where they should.
