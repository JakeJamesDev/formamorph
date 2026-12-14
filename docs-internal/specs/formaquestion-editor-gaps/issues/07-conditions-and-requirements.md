# 07: Conditions And Requirements

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. It prints conditions through the formatter the app already has, and exact-text tests check each line.

## What to build

An author asks why something is locked, hidden, off or not equippable, and the answer names the conditions.

- **Items:** equip requirements and the slot rule.
- **Traits:** requirements.
- **Entities:** enabled conditions, and Routine names and conditions.
- **Locations:** enabled conditions, unlock conditions and locked text.
- **Stats:** enabled conditions.
- **Images:** an image with a Visibility rule gets one line with its name or position, and the rule.

Conditions read in the editor's words for Requirement Rows, in fixed English, through the app's formatter. Do not write a second one. An empty condition list reads as "none". This ticket owns the condition lines that tickets 10 and 11 reuse.

Spec: Q4; Page layout; stories 14, 21, 25, 28, 30, 32.

## Acceptance criteria

- [x] Each fact above is on its page under its tab, with exact-text tests. Verified by `conditionPages.test.ts` and `tablePages.test.ts`.
- [x] Each Condition kind has words on the page, and a new kind fails typecheck, proved once. Words: `conditionPages.test.ts` "reads a %s Condition in the editor's words". Typecheck: a temporary `mutant` kind failed `tsc` in `conditionFields.ts`.
- [x] No id shows. A condition on a deleted item reads as the editor shows it. Verified by "names a deleted target by the name its Condition stores, and never by its id".
- [x] An empty requirement or condition list reads as "none". Verified by "reads no rows as none".
- [x] The temporary skips for ticket 07 are gone. Verified by search: no ticket 07 temporary skip is left.
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask. See `docs-internal/changelog.d/formaquestion-editor-gaps-07.md`.

## Landed

**For the next tickets**

- `page.conditions.rows(host, rows)` returns the rule text, or "none". `page.conditions.traitHost` and `statHost` give the host. Use `entityHost` for an entity.
- `conditionLines` and `CONDITION_FIELDS` are in `worldKinds/conditionFields.ts`. The text is fixed English.
- `imageRules(links, host, page)` prints the Visibility rules of a gallery.
- `followedLocationName` in `inPlayGates.ts` names the gate above a location. The editor uses it too.

**Not verified**

- No live AI answered from the new lines. Tests check only the page and request text.

**For you**

- Open a world with a locked location. Ask Formaquestion why it is locked, and judge the answer.
- Blank Locked Text uses the text of the nearest lock in play. The page does not print that inherited text.
