# 02: One Lifetime for Every Value

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec's tables settle every value, ticket 01 settles the work that waits or runs late, and an exhaustive test map checks the result.

**What to build:** every Game View Store value and every run handle has one **View Lifetime**, and each action ends values by it (spec: Q1 to Q4, Q6, Q7, Q9, Q10; The lifetime module, The lifetimes, What each action ends, Early Go, Location check).

For the player, a loaded save opens clean on its latest page. The old move offer, typed text, AI context list, viewer controls, Traits search and stat callouts are gone. A roll back, and a regenerate that waits for Send, drop the discarded turn's move offer. Go never moves the player to a place the world does not have.

**Shared pieces this ticket owns:** the lifetime module and the exhaustive test map. Ticket 03 builds on both.

- [x] One module holds the two exhaustive maps, and they match the spec's tables. A value or handle with no lifetime fails the typecheck, checked in the test style the repo uses for type guards. Evidence: `src/lib/gameActions/viewLifetimes.ts`; `viewLifetimes.test.ts` holds the two `@ts-expect-error` lines; typecheck passed.
- [x] Its interface is two calls: end the turn, and end the play. Defaults come from the store's and the holder's own factories. View values end in one store landing. Evidence: `endViewTurn` and `endViewPlay`; defaults from `emptyGameView()` and `createRunControl()`; one `viewStore.land`.
- [x] Load, roll back, regenerate and send end values through the module. Their hand-written resets of the same values are gone. Evidence: `saveActions.ts`, `turnActions.ts`, `turnRerollActions.ts`.
- [x] The test map states the expected lifetime and a filled value for every value and handle. It never reads the module. A new value or handle fails the typecheck until the map holds it, and a check proves that each filled value differs from its default. Evidence: `src/test/viewLifetimeMap.ts`; `viewLifetimes.test.ts` checks each filled value.
- [x] Each load path is tested against the map: session values stay, and play and turn values stand at their default or at the save's value. Evidence: `saveActions.test.ts`, "view lifetimes at a load": no-target, same-world and cross-world calls. A play value or a turn value moved to `session` fails it.
- [x] A roll back and a regenerate that waits for Send are tested against the map. Session and play values stay, with the exceptions the spec's Testing section names. Evidence: `turnRerollActions.test.tsx`, "view lifetimes". A turn value moved to `session` fails it.
- [x] A send carries no filled turn value into the new turn, and it does not end the new turn's own start values. Evidence: `turnActions.test.tsx`, "view lifetimes at a send": a send and a regenerate that sends at once.
- [x] Roll back, regenerate and send stop a command preview first. The roll back and the regenerate that waits for Send also reset the narration reveal before they write or restore text. Evidence: The same tests read the order of the preview stop, the reveal reset and the restore.
- [x] The cleanup between turns still reads the unlanded list and the redo turn before those handles end. Evidence: `turnRerollActions.test.tsx`: the unsent list comes back and Redo clears.
- [x] A regenerate of page one that draws the same opening ends nothing. A Stop keeps its own put-back. Evidence: `turnRerollActions.test.tsx` for the same opening; the existing Stop tests in `turnActions.test.tsx` pass.
- [x] An early Go does not survive a load. Evidence: `saveActions.test.ts`: "keeps no Go taken before the load".
- [x] After a load into another world, Go does nothing and the player stays in place. Evidence: `saveActions.test.ts`: "leaves the player in place when Go is pressed after a load into another world".
- [x] The shared "can enter" read answers no for an id the world does not have. The "is this location on" read does not change. Evidence: `inPlayWorld.locks.test.ts` and `clockPanelActions.test.ts`.
- [x] No save field or export shape changes. Evidence: Only `earlyGo` moved from the kept list to the reset list in `saveCodec.ts`.
- [x] Changelog fragment `docs-internal/changelog.d/view-lifetimes-02.md` covers the loaded save that opens clean. Evidence: Fragment written; prepare folds it in.

Out of this ticket: the roll back's prefill of the action box (03). Until then, a roll back leaves the box as it is today.

## Landed

**Not verified**

- Nothing was checked in the running app.
- A roll back or a reopen whose state restore fails now leaves the preview stopped and the narration text empty.

**For you**

- Load a save while text waits in the action box and a move offer shows. The loaded save should show neither.
