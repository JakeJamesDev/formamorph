# 12: Contract GameplayContext

Status: ready-for-agent
Blocked by: 06, 08, 09, 10, 11
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: deleting the old form once no caller remains, with the gates checking the whole result. No listed risk.

**What to build:** the contract step. GameplayContext loses its playthrough setters and values; it keeps UI state only. The game view's remaining ref mirrors of playthrough state go. One mounted smoke test stays for each landing mode and each Listed Action kind (Q7); other mounted tests whose subject moved are gone or moved. ADR-0023 and GLOSSARY.md match the code as built.

- [ ] GameplayContext holds no playthrough state and no playthrough setters.
- [ ] The derived values and playthrough calls that tickets 10 and 11 left on GameplayContext (Q24) read from the store through hooks, so no game panel re-renders on a slice it does not read.
- [ ] The game view holds no ref mirror of a store slice.
- [ ] The runtime character ids are an unsaved slice. The follower book writers (`applyFollowerState`, `placeMoved`) live in a store module, not GameplayContext. The Action List landing takes them from there (Q33).
- [ ] The Turn Landing's context holds no view helpers that close over render state (`positionWorldAt`, `moveByCode`, `takeEarlyGo`, the Inventory pass). They read the store, so the Action List's `clockLanding` dependency needs nothing from the view (Q33).
- [ ] One mounted smoke test exists for each landing mode and each Listed Action kind.
- [ ] ADR-0023 and the Playthrough Store glossary entry match the built code.

For you: Nothing a player sees changes.
