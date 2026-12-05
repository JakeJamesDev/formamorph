# Spec: Translation Corrections

Status: done
Status note: Closed 2026-12-05. Tickets 01 to 12, last landing 73e4cac48; four of them in FormamorphServer (87fce39, 45ac7b9, a04112a, 8fd3f31, not deployed). Review: one fix in d89e8beab and one spec line corrected; 9 gaps and 3 groups of mutant survivors deferred to the backlog. The close run was red on `src/managers/SortableTree.test.tsx`, a file of another effort; ticket 12 found the cause in test state and fixed it in 73e4cac48. Gates green on 2026-12-05 after it: lint, and the full test run again with 42,058 passed.
Spec session: translation-corrections — spec

## Problem Statement

Formamorph can show a language other than English, and nobody can supply or check one.

- The developer reads English only. An AI draft of another language has no reader who can tell good text from bad.
- A player who sees a wrong word has no way to say so, short of a feedback thread that names no string.
- English text has the same problem at a smaller size: a typo stays until the developer finds it.
- No rule says who decides that a changed sentence is right, how the change reaches a build, or what a contributor grants when they send text for a paid product.

The Translation Setup effort ruled that translations are AI drafts corrected by community submissions, with no exemption for English (its Q2), and left the system to this effort (its Q5).

## Solution

A person who sees wrong text sends a **correction**. A **reviewer** for that language accepts or declines it. Accepted text ships in the next release.

1. **Send.** Any signed-in account sends a correction for one string, in the app on the text itself or on formamorph.ai from a list of all strings. Before the first one, the person accepts the contributor agreement.
2. **Vote.** People vote on pending corrections. Votes order the reviewer's queue and decide nothing.
3. **Review.** Staff appoints reviewers per language. A reviewer accepts one correction for a string, declines the others with a reason, or writes the text. Staff can overrule in every language.
4. **Follow.** A **My Corrections** list shows each correction as pending, accepted or declined.
5. **Draft.** Staff opens a language. Before each release, a Claude Code session writes a draft for every string that has no translation. Players see a draft language marked as a draft, with its reviewed share.
6. **Export.** Before each release, a script writes the accepted corrections into the catalog files and prints each change with a back-translation. The developer reads the list and commits.
7. **Credit.** A contributor with an accepted correction can choose to show their name in a credits list for that language.

This effort ships English corrections only. The test language proves the draft, stale and export paths. No real language opens here.

The names in this spec (correction, reviewer, My Corrections, term list) are working names. User-facing copy comes from the Writing Guide, not from this spec.

## Rulings

Settled in the grill on 2026-12-04. A settled ruling reopens on new evidence, never on a new opinion.

### People

- **Q2. Any signed-in account can send a correction.**
- **Q3. Reviewers per language decide.** Staff appoints them. Staff can overrule every decision.
- **Q4. Only staff opens a language.**
- **Q18. A reviewer can accept a correction that they wrote.** The export back-translation (Q15) is the second check.
- **Q22. A reviewer can flag a person. Only staff removes a person's right to send corrections.**

### Surfaces

- **Q1. A person sends a correction in the app and on formamorph.ai.**
- **Q12. A person picks text with a right-click item, and with a long-press on mobile.** The prototype compared it with a mode and with a list of the screen's text (see Prototype).
- **Q17. A My Corrections list shows each outcome,** with the reviewer's reason. No message is sent per decision.
- **Q20. All catalog text is open to corrections:** the game, the Electron shell, error messages, the account pages and the landing page. Text outside the app is corrected from the website list. Legal text stays English-only (Translation Setup Q24).
- **Q21. Reviewers work on the website and in the app.**
- **Q11. Votes order the queue. The reviewer decides.**

### Text

- **Q5. Accepted corrections ship in the next release,** through an export script (Translation Setup Q6 holds).
- **Q6. When the English text of a string changes, its translations stay and are marked for review.**
- **Q10. Players see an AI draft, marked as a draft with its reviewed share.**
- **Q13. Drafts are written before each release,** for strings with no translation only.
- **Q14. Claude writes the drafts.** The draft ticket compares one namespace against a local model by back-translation, as a check of this ruling's assumption. The check does not block.
- **Q16. A Claude Code session step writes the drafts.** No API key, no per-token bill.
- **Q15. The export lists each accepted change with a back-translation to English.** The developer reads it before the commit.
- **Q23. Each language has a term list:** game terms with their fixed translation, one file per language in the repo.

### Rights and credit

- **Q8. The contributor agreement is the existing `CLA.md`.** It gets a second way to accept: in the app or on the site, recorded on the Formamorph account with date and version. Counsel reads the edit.
- **Q7. A credits list per language, opt-in.** Off by default.
- **Q19. On account deletion, accepted text stays, pending corrections are deleted and the credit is removed.**

### Scope and order

- **Q9. We build our own system.** No free hosted platform fits a paid, non-open-source product, and none gives in-app corrections with Formamorph accounts.
- **Q24. This effort runs in parallel with the text move.** The Catalog Pilot area landed, so the in-app part can start on it.
- **Q25. This effort ships English corrections only.** The first real language is a later step. That step turns on the language setting and the account language field.

### Assumptions the user confirmed

1. English follows Q3. Staff is its reviewer until staff appoints a person.
2. A correction that breaks a placeholder or a plural form is refused at submit.
3. A new agreement version asks each contributor to accept again.
4. The Privacy Policy gets a paragraph for corrections, credits and Q19.
5. Translation memory, screenshots per string and mail notices are out of scope.

## User Stories

### A player who sees wrong text

1. As a player, I want to pick a text on the screen and correct it there, so that I do not describe where the text is.
2. As a player, I want the dialog to show the English text and the current text, so that I know what I change.
3. As a player on mobile, I want the same action without a mouse, so that I can correct text on my device.
4. As a player, I want to add a short note to my correction, so that the reviewer knows my reason.
5. As a player, I want to see the corrections that other people sent for the string, so that I do not send the same text again.
6. As a player, I want to vote for a correction, so that I can support it and not write my own.
7. As a player, I want to take my vote back, so that a wrong tap is not final.
8. As a player without an account, I want a sign-in prompt when I start a correction, so that I know what I need.
9. As a player, I want to read the contributor agreement before my first correction, so that I know what I grant.
10. As a player, I want to accept the agreement one time, so that later corrections have no extra step.
11. As a player, I want a clear refusal when my text drops a placeholder, so that I can repair it.
12. As a player, I want a clear refusal when my text lacks a plural form that the language needs, so that the sentence works for every count.
13. As a player, I want a clear message when I reach the hourly limit, so that I know when to continue.
14. As a player, I want no correction action on text that is not in the catalog, so that I do not send a correction that cannot be used.
15. As a player, I want world text, narration and other content left out of the action, so that I correct interface text only.
16. As a player of English, I want to correct an English sentence in the same way, so that a typo gets repaired.

### A contributor who works through a language

17. As a contributor, I want a page with every string of a language, so that I can work through it in one sitting.
18. As a contributor, I want to filter the list by state (draft, needs review, has corrections), so that I find where help is needed.
19. As a contributor, I want to search the list by English text, current text or key, so that I find one string.
20. As a contributor, I want the detail of a string to show the term list entries that it contains, so that I use the fixed terms.
21. As a contributor, I want to correct landing page and account page text from that list, so that text outside the app is covered.
22. As a contributor, I want a My Corrections list on the site and in the app, so that I see what happened to each one.
23. As a contributor, I want the reviewer's reason on a declined correction, so that I learn the house style.
24. As a contributor, I want to withdraw a pending correction, so that I can remove a mistake.
25. As a contributor, I want to see that my accepted correction is in a release, so that I know when players get it.
26. As a contributor, I want to turn on my name in the credits for a language, so that my work is recognized.
27. As a contributor, I want my name absent from the credits until I turn it on, so that nothing is published without my choice.
28. As a contributor, I want to propose a change to the term list as a correction, so that a bad fixed term can be repaired.
29. As a contributor who deletes their account, I want my name removed from the credits, so that my personal data does not stay.

### A reviewer

30. As a reviewer, I want a queue of the strings with pending corrections in my language, most votes first, so that I handle what bothers players most.
31. As a reviewer, I want to accept one correction and decline the others for that string in one step, so that a string is settled at once.
32. As a reviewer, I want to give a reason when I decline, so that the contributor learns from it.
33. As a reviewer, I want to edit a correction before I accept it, so that a nearly right text does not need a second round.
34. As a reviewer, I want to write the text of a string myself, so that I can repair a draft nobody corrected.
35. As a reviewer, I want a list of translations that went stale because the English changed, so that I check them against the new English.
36. As a reviewer, I want to confirm a stale translation as still correct, so that an English typo fix costs me one click.
37. As a reviewer, I want to see the English text that a correction was written against when it is no longer the current one, so that I do not accept text for an old sentence.
38. As a reviewer, I want to mark a draft string as reviewed without a change, so that the reviewed share reflects my reading.
39. As a reviewer, I want to flag a person who sends junk, so that staff can act.
40. As a reviewer, I want the same queue on the website and in the app, so that I work where I am.
41. As a reviewer, I want no access to another language's queue, so that my role is clear.
42. As a reviewer, I want to undo my own decision until the next export, so that a wrong click is not shipped.

### Staff

43. As staff, I want to give and remove the reviewer role per language, so that I control who decides.
44. As staff, I want to accept, decline or undo any decision in any language, so that I can overrule.
45. As staff, I want a list of flagged people with their corrections, so that I can judge a flag.
46. As staff, I want to remove a person's right to send corrections, so that abuse stops.
47. As staff, I want a blocked person's pending corrections out of every queue, so that reviewers do not handle them.
48. As staff, I want to be the English reviewer by default, so that English text changes only with my approval.
49. As staff, I want to see who accepted each correction and when, so that I can trace a bad change.

### The developer at release time

50. As the developer, I want one step that drafts every string with no translation in each open language, so that a release never ships a missing text.
51. As the developer, I want the draft step to follow the term list, so that game terms stay consistent.
52. As the developer, I want a draft to be marked as not reviewed in the repo, so that the build knows the reviewed share.
53. As the developer, I want one script that writes accepted corrections into the catalog files, so that I do not copy text by hand.
54. As the developer, I want the script to print each change with its language, key, old text, new text and a back-translation, so that I read what ships.
55. As the developer, I want to leave one change out of an export, so that a change I do not trust does not ship.
56. As the developer, I want an accepted English correction to mark that string for review in every language, so that translations follow the source.
57. As the developer, I want the export to name the tests that assert on a changed English sentence, so that I update them in the same commit.
58. As the developer, I want the server to learn the strings of a release from one upload step, so that the website list equals the shipped text.
59. As the developer, I want a correction for a removed string closed with a stated reason, so that queues hold no dead items.
60. As the developer, I want the system proven on the test language, so that drafts, stale marks and export work before a real language opens.

### Players of a draft language

61. As a player, I want a draft language marked as a draft in the language picker, so that I know nobody checked all of it.
62. As a player, I want to see the reviewed share of a language, so that I can judge its state.
63. As a player, I want a stale translation to stay on screen, so that one screen never mixes two languages.
64. As a player, I want no language picker while English is the only language, so that Settings holds no dead control.

### Everyone

65. As a contributor, I want the Privacy Policy to say what is stored with a correction and what happens on deletion, so that I can decide before I send.
66. As a contributor, I want to accept a new agreement version before my next correction, so that my grant always matches the current text.
67. As a GitHub contributor, I want my pull request acceptance to work as before, so that the agreement edit changes nothing for me.
68. As a keyboard user, I want the correction action and dialogs reachable without a mouse, so that I can contribute.
69. As a player who never contributes, I want no new control in my way, so that the game reads as before.

## Implementation Decisions

### The model

- **A string** is a namespace plus a key. The plural forms of one key are one string: the list shows one row, and the field has one input per form that the language needs. A string in a language has a text and a **state**: `draft` (written by the AI, read by nobody), `reviewed`, or `needs-review` (the English changed after the last review).
- **The repo holds the states.** One status file per language sits beside its catalog files. For each string it stores `draft` or `reviewed`, and a hash of the English text that the translation was made from. English has no status file. A string with a translation and no entry is `draft`.
- **Stale is computed, never stored.** A string is `needs-review` when its stored hash differs from the hash of the current English text. One write function in the tooling marks strings and records the current hash; nobody edits the file by hand.
- **The status file and the term list are not UI text.** The app, the site and the per-key test selection skip them by name, from one shared list of non-UI catalog files. No status file and no tooling code ships in a build.
- **The reviewed share** of a language is the count of `reviewed` strings over all English strings, without the term list. A string with no translation counts as not reviewed.
- **A language is a draft** while it has a `draft` string. A stale string or a missing string alone does not make it one.
- **A status or catalog file that disagrees with English fails the tooling,** with the key named: a status entry or a translation for a key that English lacks, and a status entry for a key that the language does not translate.
- **The term list** is the namespace `terms`: the English file holds each term under an id, and a language's file holds its fixed translation. A term matches a string when the English term is in the string's English text as whole words, in any letter case. The English term list starts empty; the user names the terms.
- **A correction** belongs to one string and one language. It holds the proposed text, an optional note, the author, the English hash it was written against, and a status: `pending`, `accepted`, `declined`, `withdrawn`, `closed` (the string was removed or the author was blocked), `shipped`.
- **A reviewer's own edit** is a correction that is created and accepted in one action. A "reviewed, no change" action is a correction with the current text.
- **A term list change** is a correction on a string of the term list, which the system treats as one more namespace per language.

### Server (FormamorphServer)

- New tables: corrections, votes (one per account per correction), reviewers (account plus language), flags, agreement acceptances, and the catalog snapshot (strings, English text, and per-language text and state for the released version).
- **Routes for people:** list the strings of a language with filters and search, send a correction, withdraw one, vote and take a vote back, list my corrections, read and accept the agreement, set the credit choice, read the credits list.
- **Routes for reviewers:** read the queue of a language, accept (with an optional edit), decline with a reason, confirm a stale string, undo a decision that is not yet exported, flag a person. The server checks the reviewer row for that language. Staff passes every language check.
- **Routes for staff:** give and remove a reviewer role, list flags, block and unblock a person, upload a catalog snapshot, read the accepted corrections that are not yet shipped.
- **Validation at submit** is the server's: the proposed text keeps every placeholder of the English text, and a plural string has every form that the language needs. The server has the one implementation. A refusal uses the coded error shape from Translation Setup, so the client translates it.
- **Rulings from ticket 02's questions:**
  - A language's list holds every English string. One with no translation is a row with no text and the state `missing`, and a person can send a correction for it. English rows have no state. The languages list marks English as the source.
  - **Other people's pending corrections are public as text, vote count, and "mine" and "voted" marks.** The author and the note go to reviewers and staff only. A note is free text, and a public note would be an unmoderated comment channel.
  - One account has at most one pending correction per string. A second send is refused with the id of the first, so the client can offer to replace it (withdraw, then send). Votes never move to a changed text.
  - A text equal to another person's pending correction is refused with that correction's id, so the client can offer the vote. Texts are compared after trimming and Unicode normalization.
  - Plural placeholders: the required set is the union over the English forms. Every proposed form keeps each of them except `count`; `count` must be in the proposed `other` form when English has it. Tags inside a sentence count as placeholders.
  - The forms a language needs are its plural categories from `Intl.PluralRules`, as i18next uses at runtime. A form outside them is refused.
  - Send limit: 60 per hour per account, the Mention corrections number. Staff is not exempt.
  - One account can vote for two corrections of one string.
  - A correction stores the English hash and the English text it was written against, so the detail and the queue can show the older English.
  - A withdrawn correction stays in the table and is absent from My Corrections.
  - The corrections table has its decision columns from the start: reason, who decided, when, and the release that shipped it.
- **Rulings from ticket 04's questions:**
  - An accept with an edit keeps the correction's author and stores the author's original text beside the accepted text. Undo restores the original.
  - "Shown text is right" is stored with the reviewer as the decider and no author, so it gives no credit and needs no agreement. It works only on a `draft` or `needs-review` string.
  - A string has at most one accepted text that is not yet shipped. A second accept is refused; the reviewer undoes the first.
  - Between an accept and the next release, the public string detail shows the accepted text, and a send equal to it is refused as a duplicate.
  - For a language that is not English, a correction is shipped when the snapshot holds its text and the string's state is `reviewed`. For English, the text alone decides.
  - A decline needs a reason. On an accept and on "shown text is right" the reason is optional: when given, it is stored on the corrections that the action declines; when not, they carry no reason, and the client says in words that another text was accepted.
  - One action is one decision with an id. Undo takes that id and reverses the whole action.
  - The queue is the strings with pending corrections plus the stale strings with no accepted text for the current English, by votes, then pending count, then key. Each item carries its corrections with author and note.
- **Rulings from ticket 10's questions:**
  - **A decision holds for the English it was made against.** The accepted list gives, per item, the English text at the time of the accept. The export does not write an accepted text whose English differs from the catalog's English at write time, changes by the same export included. The report names it with the reason "English changed".
  - **The server returns such a correction to the reviewer.** On a snapshot, an accepted, not shipped correction whose string's English differs from the English of its decision has that decision undone by the undo rules, and it is marked as written against older English. The queue then shows it. Ticket 05 builds both server parts.
  - The export never decides by the author. A deleted account's accepted text also has no author. Text equal to the catalog is marked reviewed with no change; text that differs is written.
  - An item for a language other than English that carries no English of its decision is not written. So translations export only from a server that has ticket 05. English items need no such field.
  - The tooling has its own copy of the placeholder and plural check, because the two repos share no code. A table of cases taken from the server's tests pins the two to one rule. An entry whose shape differs from English (text against forms) does not fit.
  - The wrappers read the server address and a staff token from the environment. No address has a default, so a run never reaches a live server unless the developer sets one. The token is never an argument and is never printed.
- **Limits:** the account rate limiter and the blocked-address refusal that Feedback filing uses. A blocked person gets a coded refusal, and their pending corrections close.
- **Snapshot upload** replaces the stored strings. A pending correction whose string is gone closes with the reason "text removed". A pending correction whose English hash is old stays and is marked as written against older English. An accepted correction whose text equals the snapshot text becomes `shipped`. No separate acknowledgment exists.
- **Agreement rulings from ticket 03's questions:** the server's copy is the text a person accepts in the app, so ticket 03 writes section 8's second way there and ticket 06 brings `CLA.md` level with it. Acceptances are one row per account per version with a hash of the text, never overwritten. They are deleted with the account (user ruling, 2026-12-04; name it to counsel, because the proof of who granted a text goes with them). No switch, no staff exemption. The read gives a hash of the text, and the accept sends it back; the server refuses a hash that is not the current text's, so the stored hash is always the text the person saw. Section 8 changes one existing sentence: a pull request signer is not asked again "for subsequent pull requests", because they are still asked on their Formamorph account before a first correction.
- **Agreement:** the server serves the agreement text and its version in the way it serves policies. Acceptance is stored per account with version and date. A send without a current acceptance gets a coded refusal that the client turns into the agreement step.
- **Account deletion:** pending corrections and votes are deleted, the credit row is deleted, and accepted and shipped corrections lose their author link.
- **Credits:** the list for a language holds the display names of accounts with at least one accepted correction in it and the credit choice on.

### Catalog tooling (formamorph)

One module of plain functions, with thin command wrappers:

- **Status:** compute the state of every string of a language from the catalogs and the status file.
- **Missing list:** give the strings of a language with no translation, with their English text and the term list entries they contain. The draft step reads this.
- **Write drafts:** take drafted text, validate placeholders and plural forms, write the catalog and mark each string `draft`.
- **Export:** take the accepted corrections from the server, write them into the catalogs, mark them `reviewed` against the current English hash, and give a change report. An accepted English correction changes the English catalog, which makes the other languages stale by hash. The wrapper can leave named changes out.
- **Affected tests:** for a changed English sentence, name the tests the key maps to, through the existing per-key test selection.
- **Snapshot:** build the upload body from the catalogs and status files. The tooling and the server both build against this shape:

  ```json
  {
    "release": "<app version of the catalogs>",
    "languages": {
      "en":  { "game": { "loadGame.title": { "text": "Load Game" },
                         "loadGame.folderSaves": { "forms": { "one": "…", "other": "…" } } } },
      "qaa": { "game": { "loadGame.title": { "text": "…", "state": "draft" } } }
    }
  }
  ```

  A key is its dotted path inside the namespace, without a plural suffix. A plural key carries `forms`; every other key carries `text`. English has no `state`. The term list of a language is a namespace of its own in that language.
- **Language summary:** give, per language, whether it is a draft and its reviewed share. The language picker reads this when the first-language step builds it.

### Contracts between the repos

Each server ticket records its final routes, bodies and error codes in its `## Landed` section, under "Contract". An app ticket that calls them is blocked by that server ticket and builds against that record. The snapshot body above is the one shape that two unblocked tickets share, so it is fixed here.

The two wrappers that talk to the server use a staff sign-in. They never use a production key in a test.

### The draft and back-translation step

- **Rulings from ticket 11's questions:** an open language is every folder of the shipped catalogs except English; the test language is never drafted by a release run. Term list entries with no translation are drafted first and marked `draft`. A string with text is never drafted or overwritten, whatever its state; a plural string gets only the forms it lacks. A back-translation goes on every changed entry of a language other than English. The Q14 check drafts the Load Game group into German, outside the tracked files.
- A project skill, run by a Claude Code session in the release steps. It reads the missing list, writes drafts through the tooling, then adds a back-translation to each line of the export's change report.
- The skill writes text for players, so it follows the Writing Guide's voice in the target language as far as that applies, and the term list always.
- The first run compares one namespace against a local model by back-translation and records the result in its ticket (Q14).

### Client

- **A correction service** holds every call. The app and the site both use it, as Feedback does.
- **Shared screens:** the correction dialog, My Corrections, the strings list and the review queue are components that both the app and the site render. They hold no game code, and the site's bundle boundary test must stay green.
- **In-app pick (Q12, P1):** a right-click on a text opens a menu with one action item for the correction. On mobile a long-press does the same.
  - It acts on catalog text only, and it knows the namespace and key of the text that was picked.
  - The picked text gets an outline while the menu is open.
  - On a surface that owns a context menu, the item is a row in that menu, placed by the context menu rule in the Design System. It never replaces that menu.
  - Text fields keep their own right-click.
  - It adds no measurable cost to a render when nobody uses it.
  - **Finding the key.** The Catalog Pilot showed that catalog text reaches the screen by four paths: JSX, a prop that another component draws, a handler, and a shared helper. So the pick cannot depend on a wrapper at each call site. It works from the text on screen back to the key, and it must match a sentence that holds values (`Delete save “{{name}}”`). The pick ticket chooses the mechanism and measures its cost.
  - **One text, several keys.** Two keys can read the same (the pilot has a tooltip and a dialog title that both read `Delete save`). When the picked text fits more than one key, the dialog lists the candidates by their screen group and the person chooses. A correction always belongs to one key.
  - **Text that is not catalog text.** Content a person wrote can equal a catalog sentence, for example a save that kept its default name. The pick offers the item only when the text fits a key, and the dialog shows the English and the key group, so a wrong match is visible before a send.
  - **Text a right-click cannot reach** is corrected from the strings list: tooltips, labels for screen readers, toasts that leave the screen, and text in shared helpers that has not moved to the catalog yet.
- **Correction dialog (P2): vote first.** One side shows the English and the text shown now, with the fixed terms. The other side lists other people's corrections with a vote button each, then the person's own text as the last choice, off until they choose it. The own-text field keeps its place and size in both states. The sign-in step and the agreement step show inside the same dialog.
- **Strings list (P3): list and detail panes.** Filters and search sit above the list. A row shows the text, the English, the count of pending corrections and the state. The detail pane has a fixed layout: key, state, English (and the older English when it changed), the field, other people's corrections with votes, and Send.
- **Review queue (P4): queue and detail panes.** The queue orders strings by votes. The detail pane shows the English, the text shown now, the corrections as one choice with the changed words marked, an editable text to accept, a decline reason, and three actions: decline all, shown text is right, accept. A handled row stays in its place, marked as handled, until the reviewer leaves the queue. After an action the next row is selected.
- **Reviewer and staff entry points:** the website has the full screens. In the app, the review queue opens for a reviewer or staff, and the staff actions (roles, flags, blocks) join the existing staff panel.
- **Language picker:** no picker exists yet; the first-language step builds it. This effort gives it the data: the tooling's language summary. That step decides how the summary reaches the app, for example a small generated file at build time, and draws the draft mark and the reviewed share (Q10).
- **Credits:** the Credits dialog and the site get a list per language. The credit choice is an account setting.
- **Dev routes:** every new dialog and screen gets a dev route entry.
- **Design:** the screens use the Design System's existing patterns. A new visual pattern needs the user's approval first.

### Documents

- `CLA.md` section 8 gets the second way to accept. The text is a proposal for counsel; the ticket does not publish it without the user's go-ahead.
- The Privacy Policy gets one paragraph: what a correction stores, who sees the author, the credit choice, and Q19. It ships in one policy publish with the feature, run by the user.
- The translation guide for developers gets a section on the release steps: draft, export, read, commit, snapshot.

### Order

- Server tables and routes, the catalog tooling, the website list and the review screen do not need moved text.
- The Catalog Pilot landed on 2026-12-04 (`14b1c93f2`): the Load Game dialog and its save list read 46 keys from the `game` namespace. The in-app pick builds on that area and waits for nothing.
- Most app text is still inline. The pick works only where text has moved, so its reach grows with the whole-app move.
- **From the Catalog Move effort (2026-12-04):** app text will sit in several namespaces: `game` loads at start, and `play`, `editor`, `settings` and `help` load in the background. The tooling and the pick never assume one namespace. That effort adds English keys only and leaves the test language `qaa`, its status file and the catalog tooling alone, so `qaa` will lack thousands of translations as areas land. A test that counts missing strings uses fixtures, never the real `qaa`. Catalog Move ticket 03 changes one snapshot test of ticket 01 on this effort's ruling: on the real folders it now asserts a valid state per string and the plural shape, with no pinned English text and no "every string is a draft", because an English edit by that effort rightly makes a `qaa` string stale.
- **Rulings from ticket 07's questions:** the review queue is a third tab of the corrections dialog and of the site page, shown only to a reviewer or staff. A reviewer of several languages chooses one in the queue's header. Leaving the queue means another tab, another language or closing; undo exists only for rows handled in that visit. The choice list ends with "your own text", which credits the reviewer who wrote it and no other person; an edit of a chosen correction keeps its author. Only an accept with own or edited text asks for the agreement. "Shown text is right" stays in place and is off, with a reason, where the server refuses it; with English only, staff uses the decline. Ready decline reasons fill the field and never send by themselves. Staff gives the reviewer role in a new tab of the staff panel, through the existing staff user search.
- **Rulings from ticket 08's questions:** in a menu that exists, the correction row is its own section above the item's own actions, and Delete stays the last row (user ruling, 2026-12-05). The dialog shows each candidate key with its group as the heading and its full id below. The dialog has the optional note, off with the own-text field. The pick matches the current language's text, with English for a key the language lacks, over every loaded UI namespace. After a send the dialog stays open and shows the person's correction in the list.
- **Rulings from ticket 05's questions:**
  - A reviewer flags a person who has a correction in that language. One flag per reviewer, person and language; a repeat updates the note. Staff can clear a person's flags. A block does not clear them.
  - A block refuses a send, a vote, and a reviewer's accept with own or edited text. Existing votes stay. A blocked reviewer keeps the role until staff removes it.
  - The credit choice is one switch per account. The list of a language holds the usernames of people with the choice on and a correction there that is accepted or shipped and has them as author. A reviewer's own text counts for the reviewer. A blocked person stays in the list.
  - Account deletion also deletes the person's declined, withdrawn and closed corrections, the flags on them and their block. Flags they made stay with no flagger.
  - On a snapshot the order is: close removed strings, ship, then return the accepted corrections whose English changed.
- **Rulings from ticket 09's questions:** the credits are a fourth tab of the Credits dialog, not a part of its Credits tab, because the Credits spec rules that tab's four names "and no one else". The tab follows the Supporters tab: Community on, the age gate accepted, and absent when no list has a name. The site has its own page for the lists, by address only. Flagged people are a section of the staff panel's Reviewers tab, with block, unblock and clear, and a confirm step on block and clear. The flag action is a button on a correction's author line in the review pane.
- **Entry points (user rulings, 2026-12-05):** the app opens the corrections dialog from the Feedback hub. The site's page is reachable by address only until the user adds a link.
- The world and save formats do not change.

## Testing Decisions

A good test here proves a behavior that a person or a release depends on, through a public interface: a route's response, a function's output files, a rendered screen. It does not assert on table layout, call order or exact copy.

- **Server routes** (existing seam; prior art: the Feedback and Mention correction route tests). Cover: send, validation refusals, the limit, the agreement gate, votes, queue order by votes, accept and decline, edit on accept, undo before export, the reviewer's language check, staff overrule, flag and block, snapshot effects on pending and accepted corrections, deletion. Each permission test has a matching refusal test for the wrong role.
- **Catalog tooling** (new seam, plain functions over fixture folders; prior art: the landing generator tests and the per-key test selection tests). Cover: state from hashes, stale after an English change, the missing list, a draft write, an export with an English correction that makes another language stale, a left-out change, placeholder and plural refusals. Run them on the test language and one fixture language with more plural forms than English.
- **Mounted client components with the network stubbed** (existing seam; prior art: the Feedback dialog tests and the overwrite picker test). Cover: the correction dialog's three gates (sign-in, agreement, send), a coded refusal shown in words, My Corrections states, the review queue's accept and decline, the credits list with the choice off and on.
- **No automated test** covers the text that Claude writes. Its input and its written files go through the tooling tests. The back-translation list is the human check.
- **Guards must bite:** for each permission check and each validation, reinstate the bug and watch the right test fail.
- Formamorph AI is not used. No test calls `api.formamorph.ai` or uses a production key.

## Out of Scope

- A real translated language, the visible language setting and the account language field. They come with the first language.
- Moving app text to the catalog. The Catalog Pilot and its follow-up own that.
- Translation memory, automatic suggestions from similar strings, and a screenshot per string.
- Mail or in-app messages about a decision.
- Live delivery of corrections between releases.
- Corrections for world content, narration, AI prompts, the guide, the changelog, staff-written text and legal text.
- A hosted or self-hosted translation platform, and import or export in a platform's format.
- Layout mirroring for right-to-left languages.
- Votes that accept a correction without a reviewer.
- A request counter for new languages.

## Open Items From Landings

Found by a ticket and not fixed there. Each names its owner.

Ticket 09 (`5b1b60dc0`) closed three of them: this effort's files are on their own literal guard line, the state filter keeps its space across a language change, and a failed Replace keeps the text and says that the earlier correction was withdrawn. It added two: staff screens show language codes (`en`), and three more server sentences read poorly (`CREDIT_CHOICE_INVALID`, `FLAG_ACCOUNT_UNKNOWN`, `BLOCK_ACCOUNT_UNKNOWN`), which the client never draws.

- **The literal guard and this effort's files** (ticket 06). Catalog Move's literal guard admits only that effort's lines, so the corrections screens stay on the old hardcoded-string check. The Catalog Move spec session opened the guard's list to this effort on 2026-12-05. Owner: ticket 09, the last ticket that adds screens, adds one line for this effort, moves every file of tickets 06 to 09 to it and fixes the findings. Tickets 07 and 08 still add their files to the old check's list.
- **A second language moves the list's controls** (ticket 06). Picking a language that is not the source adds the state filter, which moves the "has corrections" checkbox and the search. It cannot happen while English is the only language. Owner: ticket 09 reserves the filter's space, so a language choice moves nothing.
- **Replace can lose the old correction** (ticket 06). Replace withdraws, then sends. When the send then fails, the old correction is gone. Owner: ticket 09 keeps the person's text in the field and says in words that the earlier correction was withdrawn.
- **Server sentences that read poorly** (ticket 06): "Send voted as true or false.", "No correction with that id.", "…is not a string state.", and the raw status word in the not-pending refusal. The client catalog must copy them. Owner: the user decides on a server copy pass; no ticket has it.
- **The choice step will show more often** (ticket 08). The Catalog Move work added a second key that reads "Load Game" and a second delete confirm, so those two picks now open the choice between keys first. As more text moves, more sentences will have two keys. Owner: the user decides whether the pick should prefer the key of the open screen; no ticket has it.
- **A real touch screen** (ticket 08). Long-press ran on Chromium's touch events only. Owner: the user's device check.
- **A test run that held after its report** (ticket 07). One gate run of the node test project took 366 s while Vitest reported 104 s; the run before held about 24 s. Other sessions' gates were queued at the time. Settled at the close: the full run took 559 s against Vitest's own 533 s, a gap of 26 s.
- **Removing a reviewer moves the rows below it** (ticket 07), in the staff panel's Reviewers tab. It is a list edit. Owner: none; accepted as it is unless the user says otherwise.
- **A back-translation shows meaning drift only** (ticket 11, the Q14 check). It did not show four different German words for "save", unit letters that read wrong in German, or dropped quotes. Term consistency is the term list's job. Owner: the user decides whether opening a language needs a filled term list first; the first-language step applies it.
- **The draft skill has not run in a fresh session** (ticket 11). The session that wrote it ran its steps. The skill is untracked. Owner: the first real draft run.
- **Undo beside a newer equal text** (ticket 04). An undo can return a declined correction to the queue beside a newer pending one with the same text. The queue shows both. Owner: none; accepted as it is.

## Prototype

- **Question:** what should the in-app pick, the correction dialog, the strings list and the review queue look like?
- **Verdict (2026-12-04):** P1 pick = A, the right-click item. P2 dialog = B, vote first. P3 list = B, list and detail panes. P4 review = A, queue and detail panes.
- **Not chosen:** a Correct Text mode and a list of the screen's text (pick); one column and a small popover (dialog); a table with a dialog and one string at a time (list); one at a time with keys and a dense table (review).
- **Source:** branch `prototype/translation-corrections`, commit `be3dafc9a`, in the worktree `.claude/worktrees/prototype-translation-corrections`. It never merges to main.
- **Launch:** the `proto-translation-corrections` entry of that worktree's launch file, port 5352, then `#dev?proto=pick` (or `dialog`, `list`, `review`, `mine`).
- **Limits:** fake French data in memory. The pick made up its keys from the words on screen and replaced every existing context menu. Long-press was not tested on a touch device. The copy is placeholder text.

## Further Notes

- **Not legal advice.** The agreement edit and the policy paragraph need counsel before a paid release, as the Steam release checklist already says for `CLA.md`.
- **Research on 2026-12-04:** Crowdin, Transifex and hosted Weblate give free plans to open-source projects only. Self-hosted Weblate is free and has reviewers, votes and source review, but no in-app editing, and it needs a second service and a sign-in bridge. Crowdin has in-app editing, is paid, and needs its own accounts. The current Crowdin price was not confirmed.
- **Existing shapes to copy:** Feedback (one service, an app view and a site view), Content Reports (staff panel tab, resolve per target) and Mention corrections (accept and reject per item, an export).
- **No scoped role exists today.** Account types are `normal`, `mod`, `dev` and `admin`. The reviewer row is the first role with a scope.
- **An accepted English correction changes text that tests assert on.** The export names those tests; the developer updates them in the export commit.
- **Anti-abuse:** nothing tracked names an account that prompted a block or a flag rule.
