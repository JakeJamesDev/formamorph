# 11: Draft Step

Status: ready-for-human
Blocked by: 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It has a `For you:` line, and its main output is text that no gate can judge.

## What to build

Before a release, a Claude Code session writes a draft for every string with no translation, and a back-translation for every exported change (Q13, Q14, Q16).

- **Missing list function** (in the tooling module): the strings of a language with no translation, each with its English text, its plural forms and the term list entries it contains.
- **Write drafts function:** take drafted text, check placeholders and plural forms, write the catalog and mark each string `draft`. A draft that fails a check is not written and is reported.
- **A project skill** for the release steps. The session:
  1. Reads the missing list of each open language.
  2. Writes the drafts through the write function, following the term list.
  3. Fills the back-translation field of the export's change report (ticket 10).
  4. Reports the counts and every draft that failed a check.
- The skill needs no API key. It never calls a hosted model on its own.
- **Prove it on the test language:** remove some of its entries in a fixture copy, run the functions, and see the drafts written and marked.
- **The Q14 check:** draft one namespace into one real language with the session and with the local testing model, back-translate both, and record the comparison in the Landed section. Use the local model only in a window the user agrees to. The check does not block the landing; when no window is agreed, record it under Not verified.
- The translation guide for developers gains the draft step and how to open a language (a folder, an empty term list, a status file).

From ticket 01's landing: the term function and the language summary read the folders on each call. Read the term list one time when the missing list loops over strings.

No real language is added to the catalogs by this ticket.

## Acceptance criteria

- [x] The missing list of a fixture language names exactly the keys with no translation, with their plural forms and terms. *`draftStep.test.ts` › "the missing list" (de and pl fixtures, a partial plural in pl).*
- [x] A draft write stores the text and marks the string `draft`. *"stores the text and marks the string draft…", and "drafts a newly opened language…" into new catalog files.*
- [x] A draft that drops a placeholder, or lacks a plural form that the language needs, is not written and is in the report. *"does not write a draft that drops a placeholder or lacks a needed plural form…": both files byte-equal after.*
- [x] A string that already has a translation is never in the missing list and is never overwritten by a draft write. *"never lists a string with text, whatever its state" and "never overwrites a string that has a translation…" (draft, reviewed and needs-review strings).*
- [x] After the skill runs on the fixture copy of the test language, its missing list is empty. *I ran the skill's steps through the CLI on a copy of `qaa` with five strings removed: one bad draft was refused (`drops {{world}}`), the fixed re-run wrote it, `missing` printed `[]`, all five read `draft`. The test "drafts the removed strings…" pins the same path.*
- [x] The change report from ticket 10 has a back-translation on every entry after the skill's step 3. *Per ruling 3, every `changed` entry outside English. I ran `backtranslate` on an export report of the fixtures: a partial fill exited 1 naming ids 13, 14; the full fill printed "Every change outside English has a back-translation." Tests in "back-translations in the change report".*
- [x] Reinstating a bug (the "already translated" guard removed) turns its test red. *Removing the guard turned "never overwrites…" and "writes the first of two drafts…" red. Four more mutations bit too: the present-forms merge, the placeholder check, the partial-plural list and the English back-translation filter. So did the CLI fallback to the real `qaa` folder. Source restored and checked each time.*
- [x] The Landed section holds the Q14 comparison, or names it as not verified with the reason. *Below.*

## Landed

- Code: `missingStrings`, `writeDrafts`, `fillBackTranslations` and `needsBackTranslation` in `scripts/catalog/catalogTools.mjs`. The CLI commands are `missing`, `draft` and `backtranslate` in `scripts/catalog/cli.mjs`. Tests: `scripts/catalog/draftStep.test.ts` (14 tests, 1.0s). The guide is `src/i18n/README.md`: "Open a language", "Draft the missing strings", and step 3 of "Release the corrections".
- **The skill** is `.claude/skills/translation-drafts/SKILL.md`. It is untracked, so it is not in this commit. I put it in the main checkout after the landing. The README steps are complete without it.
- **Rulings applied** (spec session):
  - The open languages are the folders under `locales/` other than `en`. `draft` and `missing` refuse any other language unless `--folder` names a copy, so a release never writes `qaa`.
  - The term list is in the missing list and comes first.
  - A back-translation goes on each `changed` entry outside English. An English entry keeps `""`.
  - A string with text is never drafted or overwritten. A plural string that has some forms gets only its absent forms.
- **Choices of mine:**
  - A draft for a form that is already present is ignored, and the present text stays.
  - A failed draft makes `draft` exit 1.
  - A present form that breaks a placeholder blocks the draft of its absent forms. The reason names that form, because it is a catalog defect.
  - A partial plural string is marked `draft` as a whole, because its new forms are unread.
- Coverage of the new code: every statement and branch ran, except the English refusal, which got its own test.

**Q14: session vs local model, German, the 45 keys of the `loadGame` group**

- Local model: Gemma 4 31B, `google/gemma-4-31B-it-qat-q4_0-gguf` on Ollama, fully on the GPU (19.3 GB). It was the best open-weight model in WMT26 that fits a 4090, and the user picked it. It ran 3 batches in 351s.
- Both arms got the same missing list and the same rules. Both passed every placeholder and plural check, 45 of 45. 17 texts are identical. Full table: `.scratch/translation-corrections-11/frames/q14-comparison.md`.

| Finding | Session | Local | Does a back-translation show it? |
|---|---|---|---|
| One word for "save" | *Spielstand* throughout | *Spielstand*, *Speicherstand*, *gespeichertes Spiel*, *Speicherdatei* mixed | ❌ All four back-translate to "save" |
| Units in `gameTime` | `Std.` / `Min.` | `h` / `m`: German readers take *m* as meters | ❌ It back-translates fine |
| `loadNote`, `exportNote` | "loading a large save can take a moment" | *Ein großer Speicherstand kann einen Moment dauern* ("a large save can last a moment") | ✅ The meaning drifts |
| `otherWorld` | *in deine aktuelle Welt geladen* ("into") | *in deiner aktuellen Welt* ("within") | ⚠️ Only with a careful reader |
| Quoted "another world" | Quotes kept, as in English | Quotes dropped | ❌ |

- **Verdict:** the Q14 assumption holds. The session drafts read more consistently and follow German UI conventions. The local model is close on meaning but drifts on terms and locale details.
- **Back-translation catches meaning drift only.** Term consistency is the term list's job. Opening a language with an empty term list loses most of that protection, so staff should fill `terms.json` before the first draft run.
- Bias: the session drafted its own arm and back-translated both. I read neither arm blind.

**Not verified**

- Nothing in the acceptance list is unverified.
- The skill has not run in a fresh session. I ran its steps myself in the session that wrote it.

**For you**

- Read the back-translations of one export report and the drafts of one namespace. Judge whether the report is enough for you to approve text in a language you do not read. The filled fixture report is at `.scratch/translation-corrections-11/frames/backtranslated-report.json`. The German drafts of `loadGame` are in the Q14 table above.
- Decide whether opening a language should require a filled term list first. The Q14 run shows that back-translation cannot catch term drift.
