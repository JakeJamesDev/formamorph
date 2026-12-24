# 07: A Library Persona Gets Its Start Once Loaded

Status: ready-for-agent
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

- [ ] Start with a preselected library persona (remembered or the global default) shows Cellar selected once the persona has loaded. A mounted case covers it.
- [ ] A click on a library persona does the same. A mounted case covers it.
- [ ] Quick Start begins at Cellar. A mounted case reads the location that the game start receives.
- [ ] The reverse holds: an own start that the library persona's default trait closes is not used. The screen shows Random, and Quick Start asks for no start.
- [ ] A start that the player picks by hand stays, also when they pick it while the persona loads. Random picked by hand counts as a hand pick. D8 decides the rest.
- [ ] The preselection runs again once per persona pick, when that persona joins the cast. A later change to a trait, an Option or an added character never runs it, and an added library character that loads never runs it.
- [ ] Picking the same library persona a second time in one visit preselects the same start as the first time. Its data and its earlier picks are already there, so no load happens, and the click must read its default picks (Q9).
- [ ] The shared table of new-game setups gets a row for the repro and one for the reverse. The table's Enter World path runs the pick in the order the screen does: the persona first, its data later. Each row fails without the fix.
- [ ] One changelog fragment. Check the persona and start text in the Starting a Game page, and change it only if it is now wrong.

## Notes

- Q9 and D8 are settled. The fix changes when the pick is judged, not the rule.
- The Test Bench offers no library personas, and a Preset cannot name one, so neither changes.
- Read from the source, not run: a player who presses Start Game before the persona has loaded may also start without its default traits. If you confirm it, record it under Landed. Do not fix it here.
