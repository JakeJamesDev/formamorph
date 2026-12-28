# 02: Tuning Choice in the Import Dialog

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec gives the three labels and when the checkbox shows, and the dialog tests and one measurement check the result.

**What to build:** the import dialog tells the player what happens to the **Tuning**, and lets them choose whenever a choice exists (spec: Q4, Q7; Import dialog, Copy and docs).

- [ ] The tuning checkbox shows when the file holds any Tuning field, read from the table, or while Overwrite is checked. A file with only a reasoning budget shows it.
- [ ] The checkbox starts checked. Clearing Overwrite on a file with no tuning hides it again.
- [ ] The label has three forms: a new preset, an overwrite with tuning in the file, and an overwrite with no tuning in the file. It starts from the spec's proposed text and follows the Writing Guide. It never says that only the prompt text is imported.
- [ ] An overwrite by a file with no tuning applies the default tuning when the box is checked. It keeps the current tuning when the box is unchecked.
- [ ] The Overwrite checkbox stays under the pointer when the player checks it, so a second click in the same place clears it. The position is measured in the running app before and after the click, at a desktop and a mobile width, for a file with tuning and a file without. The numbers go in the ticket.
- [ ] The dialog tests cover when the checkbox shows, and its label in each of the three cases.
- [ ] All four locales hold the new labels.
- [ ] The help page on prompts describes the checkbox as its labels do.
- [ ] Changelog fragment `docs-internal/changelog.d/prompt-preset-fields-02.md` covers the tuning choice on an overwrite.

Out of this ticket: what a replace keeps or drops (01).

For you: read the three labels in the import dialog. Import a file over one of your presets to see the overwrite forms.
