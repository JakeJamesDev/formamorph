# 02: One Lifetime for Every Value

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec's tables settle every value, ticket 01 settles the work that waits or runs late, and an exhaustive test map checks the result.

**What to build:** every Game View Store value and every run handle has one **View Lifetime**, and each action ends values by it (spec: Q1 to Q4, Q6, Q7, Q9, Q10; The lifetime module, The lifetimes, What each action ends, Early Go, Location check).

For the player, a loaded save opens clean on its latest page. The old move offer, typed text, AI context list, viewer controls, Traits search and stat callouts are gone. A roll back, and a regenerate that waits for Send, drop the discarded turn's move offer. Go never moves the player to a place the world does not have.

**Shared pieces this ticket owns:** the lifetime module and the exhaustive test map. Ticket 03 builds on both.

- [ ] One module holds the two exhaustive maps, and they match the spec's tables. A value or handle with no lifetime fails the typecheck, checked in the test style the repo uses for type guards.
- [ ] Its interface is two calls: end the turn, and end the play. Defaults come from the store's and the holder's own factories. View values end in one store landing.
- [ ] Load, roll back, regenerate and send end values through the module. Their hand-written resets of the same values are gone.
- [ ] The test map states the expected lifetime and a filled value for every value and handle. It never reads the module. A new value or handle fails the typecheck until the map holds it, and a check proves that each filled value differs from its default.
- [ ] Each load path is tested against the map: session values stay, and play and turn values stand at their default or at the save's value.
- [ ] A roll back and a regenerate that waits for Send are tested against the map. Session and play values stay, with the exceptions the spec's Testing section names.
- [ ] A send carries no filled turn value into the new turn, and it does not end the new turn's own start values.
- [ ] Roll back, regenerate and send stop a command preview first. The roll back and the regenerate that waits for Send also reset the narration reveal before they write or restore text.
- [ ] The cleanup between turns still reads the unlanded list and the redo turn before those handles end.
- [ ] A regenerate of page one that draws the same opening ends nothing. A Stop keeps its own put-back.
- [ ] An early Go does not survive a load.
- [ ] After a load into another world, Go does nothing and the player stays in place.
- [ ] The shared "can enter" read answers no for an id the world does not have. The "is this location on" read does not change.
- [ ] No save field or export shape changes.
- [ ] Changelog fragment `docs-internal/changelog.d/view-lifetimes-02.md` covers the loaded save that opens clean.

Out of this ticket: the roll back's prefill of the action box (03). Until then, a roll back leaves the box as it is today.
