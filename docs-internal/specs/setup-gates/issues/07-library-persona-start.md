# 07: A Library Persona Gets Its Start Once Loaded

Status: ready-for-human
Source: close review 2026-12-23: a library persona's pick reads the open starts before the persona has loaded, so the Custom Persona's own start is not preselected (Q9)
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Q9, D8 and D11 fix the behavior, the fault has a repro, and the screen has mounted tests with library personas to copy.

**What to build:** when a player picks a library persona, the start is preselected under that persona's own default traits, also when the pick happens before the persona has loaded (Q9, D8, D11).

Today Start, Quick Start and a persona click all run the persona pick on a cast without the new library persona. Its default traits join later, when its data has loaded, and nothing runs the start preselection again.

**The repro** (run at the function level in the close review, not on the screen):

- Two flagged starts, Harbor and Hill. A third location, Cellar, is not flagged and needs Strength >= 8. Strength starts at 5.
- The world has a Custom Persona whose Start place is Cellar. It stands in for a library persona, so Cellar is the own start of the pick.
- A library persona has a default trait that adds 5 to this world's Strength.
- Expected: Cellar is preselected. Today: Random, and Quick Start can begin at Harbor or Hill.

## Acceptance criteria

- [x] Start with a preselected library persona (remembered or the global default) shows Cellar selected once the persona has loaded. A mounted case covers it. *(Mounted: "selects it on a remembered persona, and Quick Start begins there". The global default takes the same `firstEntryDraft` path.)*
- [x] A click on a library persona does the same. A mounted case covers it. *(Mounted: "selects it on a persona click, and on a second pick of the same persona".)*
- [x] Quick Start begins at Cellar. A mounted case reads the location that the game start receives. *(Same remembered-persona case reads `locationId` from the game start.)*
- [x] The reverse holds: an own start that the library persona's default trait closes is not used. The screen shows Random, and Quick Start asks for no start. *(Mounted: "does not use a start the persona closes, also once its trait is off again".)*
- [x] A start that the player picks by hand stays, also when they pick it while the persona loads. Random picked by hand counts as a hand pick. D8 decides the rest. *(Mounted: "keeps Random picked by hand while the persona loads". Unit: `entryDraft.test.ts` "picked by hand".)*
- [x] The preselection runs again once per persona pick, when that persona joins the cast. A later change to a trait, an Option or an added character never runs it, and an added library character that loads never runs it. *(Unit: "judges once for each pick", "waits through an added character that loads first".)*
- [x] Picking the same library persona a second time in one visit preselects the same start as the first time. Its data and its earlier picks are already there, so no load happens, and the click must read its default picks (Q9). *(Mounted second pick. Unit: "reads the default picks, not the picks made earlier".)*
- [x] The shared table of new-game setups gets a row for the repro and one for the reverse. The table's Enter World path runs the pick in the order the screen does: the persona first, its data later. Each row fails without the fix. *(Rows `libraryPersonaOpensOwnStart` and `libraryPersonaClosesOwnStart`. Both failed with the rejudge removed.)*
- [x] One changelog fragment. Check the persona and start text in the Starting a Game page, and change it only if it is now wrong. *(Fragment `library-persona-start.md`. Starting a Game, Starting Location section: still correct, unchanged.)*

## Notes

- Q9 and D8 are settled. The fix changes when the pick is judged, not the rule.
- The Test Bench offers no library personas, and a Preset cannot name one, so neither changes.
- Read from the source, not run: a player who presses Start Game before the persona has loaded may also start without its default traits. If you confirm it, record it under Landed. Do not fix it here.

## Landed

The draft keeps the location from before a pick of a library persona that has not loaded. `withLibraryDefaults` judges it again, once, when the persona joins the cast.

**Confirmed from the source, not fixed:** a player who presses Start Game before the persona has loaded starts without its default traits. The start can also be one that the persona closes.

**Also seen, not changed:** the Quick Start list in Starting a Game names an own start only for a world entity. A library persona also starts at the Custom Persona's place. This gap is older than the ticket.

**For the close:** line "Picking a persona now preselects the start that persona opens" in the changelog covers the same subject as this ticket's entry.

**Not verified:** not checked in the running app. The mounted cases cover the screen.

**For you:** none.
