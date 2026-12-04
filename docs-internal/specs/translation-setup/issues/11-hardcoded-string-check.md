# 11: Hardcoded String Check

Status: ready-for-agent
Blocked by: 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It adds a check to the lint that every gate run goes through. A wrong scope there turns unrelated gate runs red, or passes while it checks nothing.

## What to build

A check names hardcoded user-facing strings in the areas whose text has moved to the catalog (Q12).

- Use the library's own lint command. Confirm its package identity and version from the registry first.
- A config lists the moved areas. The check is an error inside them and does not run outside them.
- The check runs as part of the project's lint, so the gates cover it with no new gate command.
- The list starts with the landing page's scripts, if the command can check them. Find out first whether it reads plain script and module files or only components, and record the answer in the ticket.
- If it cannot check the landing scripts, the list starts empty, and a fixture proves the check.

## Acceptance criteria

- [ ] A hardcoded user-facing string in a listed area fails the lint, and the output names the file and the string.
- [ ] The same string in an unlisted area passes.
- [ ] A string that is not user-facing, such as a class name or a key, passes in a listed area.
- [ ] The ticket records whether the command checks plain modules, with the run that showed it.
- [ ] The changed-file lint for a file outside every listed area takes no measurably longer. Give both times from one session.
- [ ] The developer guide says how to add an area to the list when its text moves.
