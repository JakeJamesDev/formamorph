# 03: Insert Only on Script Fences

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: Sonnet at medium. A small change with a named in-repo example (the existing CodeInsert and CodeSnippet answer tests), and the gates check the result.

## What to build

In a Formaquestion answer, script **Insert** shows only on fences tagged `js` or `javascript`, in any case (spec Q4, Q10). Every other fence, untagged ones included, shows Copy alone. Today Insert shows on every fence, so a `yaml` block or a prose block offers to become a script.

## Acceptance criteria

- [x] A `js` fence and a `javascript` fence show Copy and Insert; the timing word after the tag still picks the menu item (CodeInsert.test "shows only on js and javascript fences, in any case", "preselects the box the fence names", "preselects the box a short, capitalized tag names")
- [x] `JS` and `JavaScript` tags count too (same table test)
- [x] An untagged fence, a `ts` fence and a `yaml` fence show Copy only (same table test, plus a broken `entity` fence)
- [x] Guide pages still show Copy alone, as before (answerWiring.test "leaves guide pages with Copy alone")
- [x] A test proves the guard bites: showing Insert on every fence again fails it (ran with the guard forced true: the table test failed on the untagged, `ts` and `yaml` rows)

For you: none.

## Landed

**Not verified:** none.

**For you:** none.
