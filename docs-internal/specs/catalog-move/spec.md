# Spec: Catalog Move

Status: done
Status note: 2026-12-07. Tickets 01 to 26 are done; the last landing is 854adc4ea. Review: spec text corrected, four fixes in 3927ab035. 4 gaps deferred to the backlog. Closed red: scripts/selectionReplay.test.mjs (1 of 42,667 tests; it passes alone).
Spec session: catalog-move — spec

## Problem Statement

Formamorph can show another language, and almost none of its text can be translated.

- The Translation Setup effort built the catalog. The Catalog Pilot moved one dialog. Every other screen holds its English text inline.
- The client surfaces hold about 330,000 lines of source: the game app, the account site and the Electron shell.
- The hardcoded-string check saw 13 of the pilot's 47 strings. It reads literal JSX text and a fixed list of attributes. It cannot guard a moved area.
- Shared helpers (the confirm dialog, the dialog close button, toasts, import messages) show English on every screen, moved or not.
- Counts inside sentences are raw numbers. `1000` shows with no grouping.

A translator cannot start until the text is in the catalog, and the text does not stay there without a guard.

## Solution

Move every player-facing string of the client surfaces to the catalog, and guard each surface.

- A player sees one change: a number of 1,000 or more in a sentence takes the format of the player's region.
- Every other English sentence reads as before.
- When the effort closes, a lint guard fails on inline player-facing text anywhere in the three surfaces.

Rulings from the grill. Q1 and Q5 set the scope of this spec; Q6 belongs to the server spec.

- **Q1.** The move covers the game app, the account site, the Electron shell and the server error codes.
- **Q5.** Two specs. This one holds the three client surfaces. A second spec holds the server codes and the client's table for them.
- **Q2.** Every number a player reads inside a catalog sentence takes the region's format.
- **Q3.** A sentence that reads wrong moves as it is and goes on a list. A copy sweep fixes the list after the move.
- **Q4.** The end state is no inline player-facing text. The guard covers each whole surface. Developer-only screens stay inline, exempt by name.
- **Q7.** Text that the player reads and the AI prompt also uses is split. The player's copy comes from the catalog. The prompt's copy stays fixed English in code.
- **Q8.** A default name that the app writes into stored data comes from the catalog at creation. The file shape does not change.
- **Q9.** Staff screens stay English: user management, reports, the admin panel, the event form, the message composer and the other screens that only staff can open. The guard exempts them by name.

Rulings that stay from Translation Setup: the bundled guide and help topics, the changelog and What's New, the bundled worlds and the AI prompts stay English-only (Q15). Staff-written text stays as written (Q19).

## User Stories

1. As a player, I want every screen to read as it does today, so that the move changes nothing for me.
2. As a player, I want a large count in a sentence to show in my region's format, so that I read it at a glance.
3. As a player, I want every error message, toast and confirm prompt to keep its words, so that I know what happened.
4. As an author, I want the World Editor to read as it does today, so that my work does not change.
5. As a player on the desktop build, I want the native dialogs and menus to read as before.
6. As a player on the account site, I want every account page to read as before.
7. As a player, I want the AI to get the same prompt text as before, so that narration quality does not change with the move.
8. As a player, I want the name of something the app creates for me to be in my language, so that I do not rename it.
9. As a player, I want a file I exported under one language to open under another, so that default names never break a file.
10. As a translator, I want every player-facing sentence under a key, so that I can translate a whole screen.
11. As a translator, I want whole sentences with named placeholders, so that I never translate fragments.
12. As a translator, I want plural forms as separate keys, so that my language's plural rules work.
13. As a translator, I want the shared buttons (Close, Cancel, Confirm) in one place, so that I translate them once.
14. As a translator, I want no key for text that stays English by ruling, so that I do not translate what never shows.
15. As a developer, I want inline player-facing text to fail the lint in any moved surface, so that text does not come back inline.
16. As a developer, I want the guard to see text in expressions, props, handlers and plain modules, so that the pilot's blind spots are closed.
17. As a developer, I want a named way to exempt a string that is not for the player, so that the guard stays quiet without a blanket disable.
18. As a developer, I want the guard to give few false alarms, so that I trust a failure.
19. As a developer, I want the catalog split so that a screen loads only its own text, so that app start does not load the World Editor's sentences.
20. As a developer, I want the test language built from the English catalog, so that I never write a second file by hand.
21. As a developer, I want a test that every key resolves, so that a removed key fails before a player sees it.
22. As a developer, I want the test gate to select the tests of a changed key, so that a catalog edit runs the right tests.
23. As a developer, I want the guide to hold every pattern the move uses, so that parallel tickets write the same shapes.
24. As a ticket session, I want my area's boundary by folder, so that two tickets never move the same file.
25. As a ticket session, I want the shared helpers moved before my area, so that my screens need no second pass.
26. As the user, I want one list of sentences that read wrong, so that one copy sweep fixes them.
27. As the user, I want each ticket to report the tests it edited and why, so that a weakened test cannot hide in a mechanical move.
28. As the user, I want the developer-only screens named, so that I know what stays English on purpose.

## Implementation Decisions

- **The guard comes first.** The first ticket tests the ESLint plugin for i18next (`eslint-plugin-i18next`, 6.1.5 at the time of writing) in the mode that reads every string literal. The bar: on the pilot's two files as they were before the move, it flags all 47 strings. The ticket reports the false alarms per file and the exemption list it needed. If the plugin cannot meet the bar, the ticket stops and reports; it does not write a custom rule unasked.
- **The plugin has two blind spots,** and config closes both: a string under an all-caps constant declaration (654 such declarations hold text in the app), and a default value of a parameter. A syntax selector on covered files flags them, with the same exemptions as the plugin. No custom rule file.
- **One guard.** When the new guard covers an area, the old check for that area goes away. The effort ends with one guard and no area list.
- **Exemptions are named.** A string that is not for the player is exempt by a rule in the guard's config (a callee, an attribute, a word pattern) or by one marked helper. No file-wide disable. No disable comment without a reason.
- **What is not player-facing:** console and log text, thrown developer errors, keys, ids, class names, test ids, routes, storage keys, protocol values, the prompt copies under Q7, and text in files or data that stay English by ruling.
- **Shared helpers move before the areas.** The text that shared components and helpers own goes to the `shared` namespace: dialog buttons, the confirm dialog's defaults, toast chrome, import and storage messages, shared tooltips. A noun that a helper puts in its own sentence becomes whole sentences per caller or a key the caller passes; no joined fragments.
- **Rulings from ticket 04.** An exported text constant becomes a function that reads the catalog at call time; a test that imported the constant asserts the English sentence as a literal. Punctuation that code adds to a sentence becomes a key that wraps the value, so a translator can change the mark. A helper that got a noun from its caller gets a kind and holds one whole sentence per kind. Guard exemptions for developer text go into the shared lists, each narrow and with a test row.
- **Rulings from tickets 05 and 07.**
  - A path segment or protocol value is not a default name (Q8). It stays fixed English, for example the folder names the app sends to the image server.
  - Lorem ipsum sample text stays inline, with one reasoned disable around the block.
  - A string that is only a brand or product name passes the guard through the shared word list. A sentence that contains one still moves.
  - Proper names and license names in the credits stay in code as values. Each credit line is a catalog sentence.
  - A fallback file name for a download moves to the catalog.
  - A helper that builds a sentence from a caller's noun takes a kind and holds one whole sentence per kind, read through a written-out switch.
  - The update-required dialog shows a feature word that the server sends in English. The word stays as sent. It is a fault for the server codes spec.
- **Rulings from ticket 08.** Vendored code is exempt by a named path list that holds only the copied icon library. The sample phrase that text-to-speech speaks stays fixed English: it follows the language of the voice, not the UI Language. A ticket does not delete an export in another ticket's file; it names the export with no reader in its report.
- **Work that ticket 13 left for its owners.**
  - Ticket 15: the media picker passes media nouns (`Layered Image`, `image`, `sound`) that the code rename offer maps to kinds; type the rename hook's noun as that union so an unknown noun cannot fall back silently. Also the `Publish Size` field name of the media header, and the joined aria-label of a location connection.
  - Ticket 18: the Test Bench tab labels and the labels, reasons and messages of its library folder.
  - Ticket 20: the linking hook places the fallback world name `This world` in its own sentences; make them whole sentences.
  - Tickets 19 to 21: the requirement summary joins `a, b, and c` by hand; the trait gate words, daypart and weather labels, search labels, history labels and editor mode text.
- **Rulings from ticket 13.** The Library's entity and dictionary editor modals sit behind the `editor` gate, so editor files write `editor` also when those modals show them from the main menu. A hand-joined list of nodes goes through a parts helper of the format module. English then gains the serial comma (`A, B, and C`), which is a planned visible change, the same as the number format.
- **Rulings from ticket 16.** The prompt components render outside the editor gate (Settings, the main menu, Formaquestion, the game view, community dialogs), so the area writes `game`; a file writes `editor` only when an import trace proves that every path to it goes through the editor gate. The sample world that fills chip values in a preview is world content and stays inline English (Q15), exempt by a named path list (`SAMPLE_WORLD`). The labels around that preview move.
- **Rulings from ticket 15.** An undo-history label is one whole key, read at the call and written in the UI Language of that moment; a label per media kind comes from a switch on the kind union. A sentence built from interactive tokens is one `Trans` key per sentence shape with one named tag per token, so a translator can reorder them; a phrase passed as token text is a whole key of its own.
- **Work that ticket 16 left for its owners.**
  - Tickets 19 to 21: `ACCESS_LABEL`, `TIMING_SHORT`, `NO_OWNERS_LABEL`, `EMPTY_MARK_LABEL`, the code snippet labels, and the vocabularies' labels, axis labels and help. The chip options dialog compares the axis row names `Only With` and `Stat Detail`; the ticket that moves those labels changes that check to axis ids in the same landing.
  - Ticket 15: the placeholder owner panel joins `Open` with an owner label; make it a whole sentence per owner kind.
  - Ticket 25: the panel shell still selects `button[aria-label="View full screen"]`; change it to a data attribute. CodeMirror's built-in phrases (lint and autocomplete chrome) have no owner; ticket 25 routes them through the catalog or reports why not.
- **Work that ticket 14 left for its owners.**
  - Tickets 19 to 21: the `Unnamed Body` fallback of the body label helpers reaches whole sentences as a name and needs a raw twin; the persona and unknown target labels; the Known In copy; the item timing labels; the regen units; the unnamed location name; the connection styles; the canvas menu; the body subject; the effect preset names; the location presence reasons, whose first letter a manager upper-cases in code.
  - Ticket 25: marks with no letters that join values in code (`{a} — {b}`, ` › ` breadcrumbs, ` · `), and counts outside a sentence (`({n})`, `enabled/total`) that take no number format. Rule each one or report it.
- **Work that ticket 15 left for its owners.**
  - Tickets 19 to 21: the weather mask default names (`{{subject}} Mask`, `{{name}} (Copy)`, Q8); the world prompt kind labels (a copy now lives in the `editor` text; keep one); the opening label; the routine time texts and daypart labels; the weather labels (a manager reads them at module load; it builds its options at render when they become getters); the mask shade labels; the routine action labels; the duration text; the routine label and name; the regen unit labels; the used-by text; the On Map help; the script timing labels; the media kind labels, words and filters; the web link error; the held reasons; the host rule text; the player start label.
  - Ticket 25: the joined aria-label of a location connection (`{{partner}}, {{travel}}`), which tickets 14 and 15 each left to the other, and the nouns of the library add rows and the URL field.
- **Rulings from ticket 19.**
  - A diagnostic line of the Logs panel moves as a whole sentence per reason, with names and the model's op word as values. A copy that a prompt or a tool result also carries stays fixed English (Q7).
  - Text that the model reads back stays fixed English with no key: tool results, tool errors and built-in tool descriptions. A view that shows it verbatim shows it in English; the chrome around the view moves. The same refusal shown to the player elsewhere is a second copy from the catalog.
  - Data for an English-only voice or model (the speech text rules, the mention word lists, tokenizer and probe passage) is exempt by a named path list. A sentence in those folders that a player reads moves.
  - A label module that only a prompt reads joins the prompt copy list by path.
  - Test support with no production reader joins the tests list; text of release tooling takes a reasoned disable.
  - In an Error Details dump the sentences move, and the raw field lines stay fixed English, because staff read them.
  - A codec's fallback name comes from the catalog when it repairs a stored record (Q8).
- **Work that ticket 19 left for its owners.**
  - Ticket 20: the code world lookup reads the old facet label table on screen; change it to `facetLabel`. The code surface's `label` noun (`a Tool script`) becomes a kind, with whole sentences in the readers. The reasoning level label in an Error Details field line.
  - Ticket 21: the request labels of the prompt groups, which the usage rows and the cut-thought errors take as a value; the stat code analysis sentences that take the surface noun; the modifier settle's source label and its log line (change it to `facetLabel`); the trait switch log; the tier-not-open message; the rule text clauses, which an equip refusal shows as a value; the stat code surface help; `This listing is not a prompt preset.`
  - A money refusal that a script reads stays fixed English; the Logs panel shows a catalog copy per kind, and a test pins the two equal in English.
- **Work that ticket 18 left for its owners.**
  - Ticket 20: the image format label, the byte format and the kept-images sentence, which reach finding sentences as values.
  - Ticket 21: the stat code timing labels and the weather labels, which the Test Bench rules index by key, so they stay indexable tables of getters; the rule and row text of a trait gate; the stat descriptor threshold texts; the pin row labels; the publish byte format; the script label; the copy name; the opening label; the placeholder label fallbacks.
  - The Test Bench worker holds its own copy of the English `shared`, `game` and `editor` text. A library module that the worker reaches reads the catalog there with no further work.
- **Work that ticket 17 left for its owners.**
  - Ticket 25: the Formaquestion intent ids (`Chat`, `Help`, `Code`, `World`, `Create`) are model values that AI Context and the Settings tools tab show as labels; give the screens catalog labels by id. Marks with no letters that join values in code (`{kind} › {name}`, `{worldKind} · {name}`, `{page} › {label}`); the AI Context lists show the raw kind id.
  - Ticket 21: the script timing labels of the Insert menu and the publish limit refusal that the mascot size refusal joins in front.
- **Work that ticket 22 left for its owners.**
  - Ticket 20: the seeded world overview `Default {{name}} world`, the `New World` name, the `New Group` series and the image endpoint preset `Default` (Q8).
  - Ticket 25: a file that the account site imports cannot use `fixedEnglish`, because the site boundary test caps its module count; such fixed English takes a reasoned disable. Ticket 25 lists these and rules whether the helper can reach the site.
- **Rulings from ticket 20.**
  - A library file writes `shared` when a site page can show its text, an error message that reaches a site page included. Reach through code that shows nothing on the site does not count. The ticket's report gives the proof per file.
  - No catalog read in the JSON file worker. Text that a worker can produce is written on the page from a kind and values.
  - The audit presentation and admin event modules are staff-only as whole files. The content report module is mixed.
  - The bundled help topics are exempt by a named path list (Q15).
  - The AI Language suggestions stay fixed English (Q7): the picked name is a prompt value that code compares. A picker that shows catalog names and stores the English name is a later change; ticket 25 reports it.
  - An undo-history label from the label module is a whole action phrase per slice and action, joined with the step's name and field through wrap keys that hold the order and the marks. The renderer styles the parts apart, so the parts stay separate.
  - The guard's camelCase pattern was replaced by a linear one that accepts the same strings; the old one never finished on a long base64 string.
- **Work that ticket 20 left for its owners.** The ticket's Landed section has the full list.
  - Ticket 21: delete the duplicate `game.chipVocabulary` format keys after the reads switch to `game.promptVariables.*`; the Action List entry line reads the boolean value label; rule on the unnamed entity name passed into the clause reader; write the access sentences per code surface kind and delete `label`; the reasoning level label; the `This world` fallback; switch this ticket's readers to the fixed timing, weather, prompt label and daypart names; build the body media label without a catalog read in the JSON worker; the next Routine name compares a UI Language name with stored names.
  - Ticket 26: the used-by nouns and clauses in the body and currency delete modules.
  - Ticket 25: marks and joins with no letters in the clock, content link, code card and feedback thread text; the field label id fallback; the `A required source` fallback needs two whole sentences; optional guard keys (`region`, a worker message's `op`) and three more path list entries.
  - No open owner (tickets 07, 08, 11, 13 landed): four screens memoize catalog text and keep the old language until their data changes (contest sections, History rows, the unnamed Location name on the map); the feedback edit dialog lowercases a catalog noun in code; a translated Continue button needs its own key and an id compare; two unused guard disables. The spec session brings these as one triage.
- **Work that ticket 21 left for its owners.**
  - Ticket 26: the clause grammar of the trait gate module, the owner name `Persona`, the used-by text and its callers, and the opening condition's `a missing Opening`.
  - Ticket 25: the player start label in the types folder, which no ticket owned (the component update review and the Routine fields show it; the help world index reads it); the Avatar and world library error strings of the JSON file worker.
  - Judgments to check at the close review: the media index labels read an unstarted catalog in the JSON worker, where only ids and counts reach the page; a new Routine name skips both the UI Language name and a stored English one; Test Code's dropped-write lines are translated while a Tool's Try It lines stay English; the world prompt labels exist once per namespace.
  - Every key under `game.codeReport` is help AI input, guarded by a byte-equal test and a hash pin. A copy fix there is a prompt change.
- **Rulings after ticket 21** (the user, 2026-12-06).
  - A number in a sentence shows every decimal of its value. The number format rule rounds only where the caller passes fraction options. Before this ruling a plain number rounded to 3 decimals.
  - The prompt request test gives each arm a first meeting with the endpoint and sends the turn after the endpoint check stored its answer. It records the bodies sent to the chat endpoint. Before, the check (1.2 s after mount) could land in one arm only.
  - Ticket 25 also owns: a UI Language change shows at once on the three memoized screens; a lazy namespace that fails to load retries and shows an error state, never raw keys.
- **Work that ticket 23 left for its owners.**
  - Ticket 25: the site catalog grew from 1 KB to 10 KB, and the landing and privacy pages' header loads all of it; report the size and split the header's keys out if the cost shows. The account site's static page description (`Sign in to Formamorph.`) is markup with no owner; rule on it in the exemption list.
  - Server codes spec: every server sentence that the site pages show.
- **Rulings from ticket 24.**
  - The engine host process has its own shell text instance. Main sends it the language and the format locale at fork and at each UI Language change. No page-facing shape changes. A sentence that code compares stays fixed English or the compare moves to a code.
  - The pure format locale rule moves to a shared no-import module that the shell and the page both read; the page module keeps its API.
  - A thrown shell message that the page shows verbatim moves, in the shell's language at the throw. Sentinels, invariants, developer meters and protocol text stay. The launcher handoff notice moves.
- **Work that ticket 24 left for its owners.**
  - Ticket 25: the callback hole (in the ticket). About 85 reasoned disables mark ids in untyped CommonJS; the final exemption list names that rule and its reason. `{name} is blocked` (the profile merge reader page) has no catalog and stays English; list it. The pinned shell text builds the test languages in packaged builds too, and only main's pick keeps them out of reach; rule on it.
  - No owner: nothing ran in a real desktop build. `GameDataContext.saveFailure.test.tsx` failed once under load, then passed 5 of 5.
- **Work that ticket 25 left (no ticket is open; the close brings these as one triage).**
  - The changelog's unreleased line about the old hardcoded-string check is false now; the close folds it into the guard entry.
  - CodeMirror's built-in phrases are not routed; each editor setup needs the phrases per UI Language.
  - 52 unused guard disables warn; the ticket's Landed section lists the files.
  - `game.statCodeSurface` (33.8 KB) is the largest eager group and only code editors read it; a move behind a lazy gate needs a ruling.
  - The text load card repeats the Panel Crash Card's shell markup.
  - The AI Language picker shows fixed English names.
  - The spec session confirms the exemptions that ticket 25 added while it moved the guard's finds (style and attribute keys, the theme color pattern, three prompt and model data paths, two docs check files). The two backup error classes are exempt by name because their reader shows a catalog sentence per class; that is the developer route, not a breach of the error callee ruling.
- **Rulings from ticket 25 (the user and the spec session, 2026-12-07).**
  - The callback fix is a wrapper around the plugin's rule, in the guard's config file, under the plugin's rule name (the user). It is the one custom rule code of the effort.
  - Ticket 25 fixes the three findings that had no owner: the feedback edit dialog's lowercased noun, the Continue button's key and id compare, the two unused guard disables (the user).
  - A lazy namespace that fails takes one automatic retry, then the Panel Crash Card composition with a retry control.
  - The catalog's own code (tags, namespace names, globs) is exempt by a named path list of exact files. A file with player text stays out of it.
  - Built-in error callees stay exempt. Every error class of the app is checked.
  - A separator with no letters between two values stays in code. A mark that ends or wraps a sentence goes to a wrap key, and so does a join whose order can change by language. A count outside a sentence takes the number format only where it can reach 1,000.
- **Work that ticket 26 left for its owners.**
  - Ticket 25: a check that every language's clause keys hold the same named tags as English, because a dropped or misspelled tag loses that part with no error. The language switch test of ticket 25 also covers the four readers that ticket 26 keyed on the language (the play panels, the trait tree, the setup trait list, the in-play world).
  - The code cards show the fixed English clause inside catalog frames. That text is the help AI's copy (ticket 21 ruling).
- **Rulings from ticket 26.**
  - A gate verdict that is compared across turns keeps fixed English. A screen that shows a lock line builds the clause in UI mode at render, from the rule or its parts, not from the verdict's text. No stored shape changes for this.
  - A comparison word is one token phrase key, read by the clause's comparison tag and by the picker list. Verbs, possessives and fixed subjects are inside each shape key.
  - Names in the in-use delete confirm join through the list format, and gain the serial comma.
  - Code does not change the case of catalog text. A clause shape that starts a row with a fixed word has a lead form key.
- **Rulings from ticket 22.**
  - A service's client fallback sentence moves; the server's own sentences and codes stay for the server codes spec. A staff-only service joins the staff list with the per-file proof; a staff call in a mixed file takes the reasoned disable.
  - What the account site's import trace reaches writes `shared`; other services, contexts and hooks write `game`.
  - Default names at creation, never rewritten (Q8): the `Default` dictionary book, the `Custom` endpoint preset, and the Library record description of a bundled world (the app's sentence, with the world's name as a value).
  - A game log line that a save stores is a whole sentence in the UI Language of that moment. A copy that a prompt reads stays fixed English.
  - Font names, cache type labels, the AI Language default, image prompt and sampler defaults and Error Details field lines stay fixed English. Setting option labels are getters.
  - A thrown message that a player reads moves; an invariant stays.
- **Rulings from ticket 21.**
  - The source that the stat code sandbox injects is code and is exempt by path. An error that the sandbox throws to a script stays fixed English; the host's sentence around it moves.
  - A code template's code and comments stay English. Its name and description move, and a name that becomes a stored script's name comes from the catalog at insert (Q8).
  - The help lines of the stat code surface move to `game`.
  - A module that only builds prompt history joins the prompt copy list by path; its stopwords follow the story's language, not the UI Language.
  - Sample input that is never stored is sample world content and stays English by path.
  - **User ruling, an exception to Q7:** the code analysis findings and run errors have one copy. The editor shows them in the UI Language, and the help AI's `test_code` tool result always gets the English catalog text. Two tests guard it: the tool result under the test language is byte-equal to English, and a pinned hash fails when the English text of those keys changes, so an edit to the model's input is deliberate. A copy fix to those keys is a model-input change.
  - **User ruling:** the words of a trait rule clause are a ticket of their own (26), which blocks ticket 25. Ticket 21 moves the frames around a rule and the list joins, and leaves the clause's words fixed English. Word-level keys are refused: they break the whole-sentence rule.
  - A name that a world migration writes stays fixed English on the page and in a worker: a migration gives the same result in every UI Language. The JSON file worker gets no catalog; its fallback name and its one error stay English and go to ticket 25.
  - The in-use delete confirm is a sentence grammar across seven files; it stays English in ticket 21 and is the second part of ticket 26.
  - Ticket 21 raised the eager `game` text from 145 KB to 245 KB; about 360 keys are the stat code surface help, which only code editors read. Ticket 25 reports the eager size of each namespace and names what could move behind a gate; it does not move it without a ruling.
- **Rulings from ticket 18.** The user picked the catalog in the Test Bench worker over findings that carry keys: the page sends the UI Language with each message, and the worker waits for the language and its text before it replies, so no reply holds raw keys. The seen record of findings stores its UI Language; after a switch the first pass gives each known finding its new wording with no "new" mark. Opening pick labels that the code editor and the Library reach write `game`; the Test Bench tab labels keep fixed English copies for the Formaquestion prompt, pinned by a test.
- **Rulings from ticket 17.**
  - A file writes `help` only when an import trace proves that every path to it passes a gate that waits for `help`; this holds for a plain module also.
  - Tour step titles and bodies move; a title that the Formaquestion prompt reads keeps a fixed English copy with a pin test.
  - **User ruling (Q8):** the tour's Use Example values are written in the UI Language, from the catalog at the click.
  - **User ruling (Q8):** the default mascot layer names come from the catalog. The default mascot is built at each read, so it follows the UI Language until a copy is stored. The help AI reads the same names as the player. The mascot's voice text is prompt copy and stays English.
  - The mascot name `Morphie` is a proper name. The built-in preset name `Default` shows from the catalog. Fallback names written into stored data come from the catalog at creation.
  - The guide search's stopwords and the `(Part N)` label suffix belong to the English guide (Q15).
- **Rulings from ticket 14.** A shape test over many help sentences calls the getter and keeps its assertions; the literal rule of ticket 04 is for a test that asserts one sentence. A history label for an unnamed thing is a whole sentence of its own, not a fallback name passed as the value.
- **Staff text (Q9), from ticket 11.** A file goes on the staff list as a whole file only when every path that renders it is behind a staff check; the ticket's report gives that proof per file. A staff control inside a player file stays inline with a reasoned disable whose reason starts with "staff-only text (Q9)". The staff list holds one path per line.
- **Findings from ticket 05, for every later ticket.**
  - An effect reads the catalog through the instance, never through a `t` in its dependencies. A `t` dependency made effects run again and moved a capability probe, which the byte-equal prompt test caught.
  - Code must not find an element by its English label. The panel shell returns focus through selectors that match the aria-labels "Edit full screen", "View full screen" and "Preset Actions". The ticket that moves each of those labels changes the selector to a data attribute in the same landing; ticket 25 checks that none is left.
  - A value that code formats to a fixed number of decimals stays a preformatted value where the number format would change the English (`0.50`).
- **Work that ticket 04 left for its owners.**
  - Ticket 10: the main menu view passes `the lorebook in <file>` as a file name into an import sentence. It becomes a whole sentence.
  - Ticket 20: the model size text (`1.2 GB`) does not take the region's number format.
  - Every area: the message of a `WrittenImportError` is player text, and the guard's error-callee exemption lets it pass. An area that throws one moves the message by hand. Ticket 25 narrows the exemption so that the guard sees these messages.
  - Several toasts join whole sentences with a space. That stays; each part is a whole sentence.
- **Namespaces follow loading.** The app does not split its screens' code today, so each lazy namespace is its own chunk. The account site keeps its three-namespace rule. The shell keeps its own catalog.
  - **Eager:** `shared`, `errors`, and `game` (tickets 05, 07, 10, 11, 12, 19 to 22). The name `game` stays, and the pilot's keys stay in it, because the Translation Corrections effort reads both.
  - **Lazy:** `play` (08, 09), `editor` (13 to 16, 18), `settings` (06), `help` (17).
  - The namespace follows where a file renders, not which ticket owns it. A file of a lazy group's ticket that also renders outside that group's gate writes `game`.
  - A label that a prompt also uses keeps a fixed English copy, and a test pins that the English catalog text equals it.
  - A file that the account site imports writes `shared`, because the site loads `shared`, `site` and `errors` only.
  - Only code of a lazy group reads its namespace. Text that plain modules or several screens show goes to an eager namespace.
  - Every lazy namespace starts to load in the background after the first screen. Each group's entry point also awaits its namespace before it renders. A player never sees a raw key.
- **Areas are folders.** Each ticket owns a set of folders and files. No file belongs to two tickets. Library modules that produce player-facing text move with the area that shows it, or in their own ticket when several areas show it.
- **English is equal.** Each catalog sentence equals the inline sentence, character for character, except for number format (Q2). The move is not a copy edit.
- **Copy faults go on one list.** Each ticket names its faults in its Landed section, one line each: the key, the sentence, the fault. The spec session gathers them into one list in this spec's folder. The effort does not fix them.
- **The guard's area list has one line per ticket, 04 to 24,** written by the guard ticket with each ticket's globs and off at first. The Electron folder stays on the root lint ignore list until ticket 24 turns its line on. The config holds a named staff list, empty at first; tickets 10 and 11 fill it (Q9). "Behind the developer flag" means files that only a dev build loads. A ticket turns on its own line only, so parallel tickets never edit the same line.
- **The Translation Corrections effort has its own line in the guard's list,** which its tickets add and extend. Its ticket 09 adds the line. Its files are ignored in this effort's lines, and no ticket of this effort edits them: if ticket 10 or 23 turns its line on before that ticket 09 lands, it adds the ignore for the Corrections files it would cover (the corrections dialog in the menu folder, the translate page of the site). Ticket 25 does not remove the old check before that ticket 09 has landed. Ticket 25 folds that line into the whole surfaces with the others.
- **The guard's area list is the record of ownership.** Where a ticket's "Owns" sentence and its line differ, the line is right. The catalog code itself is in no line; the closing ticket covers it. Both prompt modules of the game components folder are exempt by path (Q15).
- **Ownership is by path.** A ticket moves the text of the files it owns and no other file. Text that its screens show through a file another ticket owns stays for that ticket.
- **Numbers.** A catalog sentence writes `{{count, number}}`. The shared catalog start replaces the library's number formatter with one that calls the format module with the format locale, because the library's own formatter reads the UI Language only. No call site passes a preformatted value. Every number a player reads takes this form, the `errors` namespace included. A plural key still gets the raw count for its plural choice. A unit test pins `1,000` for English in a US region.
- **Dates and lists** use the format module. A hand-joined list becomes a list format call.
- **Text shared with the AI (Q7).** The prompt's copy is a fixed English constant beside the prompt code, exempt by name. The player's copy is a catalog key. A test pins that the request body is byte-equal under the test language.
- **The byte-equal prompt test has one blind spot** (ticket 02): a prompt string that is read at module load stays English in both arms. A ticket that touches a prompt-side module checks module-scope strings by reading and marks them as fixed English.
- **Default names (Q8).** Each default name that the app writes into a world, a save, a preset or the Library comes from the catalog at creation. No migration. No export-shape change: the shape is equal and only the words of a name differ.
- **Developer-only screens stay inline:** the dev router, the design-system showcase, and tools behind the developer flag. The guard exempts them by path, and the spec lists the paths when the ticket lands.
- **English-only content stays out of the catalog (Q15, Q19):** the bundled guide and help topics, the changelog and What's New, the bundled worlds, the AI prompts, staff-written text. The chrome around that content moves.
- **The test language of this effort is generated.** Tests and dev builds build it in memory from the English catalog, under its own private-use tag. No ticket of this effort writes a test-language file. The dev route for the UI Language shows it.
- **`qaa` belongs to Translation Corrections.** Its catalog files, its status file and the catalog tooling stay as that effort keeps them. This effort does not edit or delete them, with one exception. That effort's snapshot test requires every `qaa` string to be a draft, and the user chose to keep that assertion. So a ticket that changes the English text of a key that `qaa` translates also rewrites the `qaa` text and marks it `draft` with the tooling's `markStrings`, as ticket 03 did for five keys. A new key needs nothing: `qaa` has no entry for it.
- **The Electron shell.** Its native dialogs and menus read its own catalog. The context-length number from the Translation Setup backlog takes the region's format here if the main process can reach the format rule; if not, the ticket reports why.
- **Changelog.** One entry for the number format (Q2). The move itself gets no entry.
- **Each ticket reports,** in its Landed section: strings moved, tests edited with the reason, guard exemptions added, copy faults found, and text that stayed English with its owner.

## Testing Decisions

A good test reads what the player reads. No test asserts on a key or on a call to the translation function.

- **Seam 1: the tests that exist today, unedited.** The shared setup loads the English catalog, so English assertions hold. Green means the English is equal. Planned edits: tests that assert a number of 1,000 or more. Any other edit is reported with its reason, and never weakens an assertion.
- **Seam 2: the guard.** Each ticket proves it bites in its area: put one inline string back in a file of each form (JSX, expression, prop, handler, plain module), see the lint fail, restore.
- **Seam 3: one catalog test per surface.** It builds the generated test language from the English catalog and proves that every key resolves and that every plural key has its forms.
- **The prompt bodies.** The byte-equal request test under the test language guards Q7. Prior art: the byte-equal request body tests.
- **No new per-screen tests.** The pilot needed none.
- Prior art: the Catalog Pilot's report, the guard's fixture tests, the landing tests that build the test language in memory.

## Out of Scope

- The server error codes and the client's table for them. They have their own spec.
- Translations, the visible UI Language setting, the account language field, fonts for other scripts, and right-to-left layout.
- Fixes to sentences on the copy-fault list.
- The landing page. Its text moved in Translation Setup.
- Content that stays English by ruling.
- Screenshots and images that hold English text.

## Further Notes

- The pilot's numbers: 47 strings in about 2 minutes of move time, 0 of 20 tests edited, gates and review as the main cost. Tickets can be large; the limit is review size, not move time.
- Sizes at the time of writing, source lines without tests: components 105,000, library modules 160,000, managers 26,000, views 20,000, contexts and services 15,000, the Electron shell 5,400, the account site 2,900.
- The largest single file is the game view, at about 8,600 lines. It is a ticket by itself.
- Parallel tickets all add keys to the same catalog files. The namespace split reduces that; the worktree rebase handles the rest.

## Guard exemptions (final, ticket 25)

The guard covers three surfaces whole: `src/**`, `site/**`, `electron/**`. Config: `eslint.literal-guard.js`. Every list below is exempt by path, with its reason.

| List | Paths | Reason |
|---|---|---|
| `DEV_ONLY` | `src/components/dev/**`, `src/components/design-system/**`, `src/components/DevFixtureLoader.tsx`, `src/components/editor/DevEditorPrompts.tsx`, `src/components/prompt/DevChipOptions.tsx`, `src/components/UiLanguageDevRoute.tsx`, `src/components/ViewportReadout.tsx`, `src/views/DesignSystemShowcase.tsx`, `src/views/ModifierDisplayPrototype.tsx`, `src/lib/dev/**`, `src/lib/devFixtures/**`, `src/lib/dev[A-Z]*`, `src/lib/hostedAi/devHostedSamples.ts`, `electron/perfMeter.cjs` | Developer-only screens and data (Q4) |
| `STAFF_ONLY` | `src/components/menu/{EventsTab,PodiumDialog,MentionsTab,FeedbackTab,FeedbackQueueTab,AdminPanelDialog,AuditLogTab,AutoApprovedTab,BroadcastsTab,EventFormDialog,HostedAiPanel,LinkedAccountsPanel,MailHistoryDialog,MailTab,ManageUsersTab,MessageComposerDialog,ModerationTab,PauseAddressesDialog,PausedNetworksDialog,PoliciesTab,ReportsTab,ReviewItemDialog,ReviewTab,SentMessageList,SentMessagesDialog,ServerSettingsTab,StorageTab,SupporterOnlyCard,SupporterScheduleFields,SuspendDialog,UsageTab}.tsx`, `src/components/menu/{adminPanelTabs,moderationTabs,policiesTabs}.ts`, `src/components/events/PosterPositionDialog.tsx`, `src/components/community/{ModerationMenu,QuarantineDialog,PinnedReviewGroup,useReviewDecision,LikersDialog,SupporterScheduleDialog,UserLikesTab,LikesMarker}.tsx`, `src/services/{HostedAiAdminService,MailHistoryService,MailReportService,StorageReportService,AuditService,ServerSettingsService}.ts`, `src/lib/coref/contributionReview.ts`, `src/lib/{auditPresentation,adminEvents,accountAge,usageReport,storageReport,suspension,takedownNotice}.ts` | Staff-only screens (Q9) |
| `PROMPT_COPY` | `src/components/game/{GamePrompts,ExperimentalPrompts}.ts`, `src/lib/surface/surfaceLabels.ts`, `src/lib/tools/{toolCatalog,rollTool}.ts`, `src/lib/turnPipeline/turnPasses.ts`, `src/lib/formaquestion/{helpPrompt,helpCodeRider,helpWorldRules,helpIntent,helpPicks,helpRoll,helpFace,helpCodeTest,docsLookup,gameWorld,storySoFar,helpCreate,surfaceHint,generalKnowledge,entityBlock,worldIndex}.ts`, `src/lib/{locationContext,bridgeDescription,turnBanding,weatherPass,stagedPlanning,effectsContext,entityFollowing}.ts` | Only the model reads it (Q7, Q15) |
| `CODE_TEXT` | `src/lib/tools/toolTextMigration.ts`, `src/lib/statCodeExecutor.ts` | Every string is script code |
| `SAMPLE_WORLD` | `src/lib/chipValues/sampleScene.ts`, `src/lib/tools/sampleToolSnapshot.ts`, `src/lib/{scriptTestSamples,revealTestScripts,markdownSample,previewValuePool}.ts` | Sample world content (Q15) |
| `ENGLISH_MODEL_DATA` | `src/lib/tts/{textCleanup,britishRules,homographs,textToPhonemes}.ts`, `src/lib/coref/{mentionReading,wordTokenizer,bpe,probePassage}.ts`, `src/lib/{characterCandidates,entityMatch}.ts` | Follows an English-only model's language |
| `ENGLISH_GUIDE` | `src/lib/helpTopics.ts`, `src/lib/docs/{docsChecks,changelogSlice}.ts` | The bundled guide and changelog (Q15) |
| `CATALOG_CODE` | `src/i18n/{app,formatLocale,instance,siteStart,workerStart}.ts`, `src/i18n/nonUiCatalogFiles.mjs`, `electron/{shellLanguage,uiLanguage,generatedLanguage,formatLocaleRule}.cjs` | The catalog's own code: tags, namespaces, globs, format options |
| `VENDORED` | `src/components/game/statusGlyphs/animate-ui/**` | Copied third-party icons |
| `TESTS` | `**/*.test.*`, `**/*.spec.*`, `src/test/**`, `site/test/**`, `src/lib/turnPipeline/{turnTestInputs,parityTestInputs,turnLandingFakePort,scriptLandingFakePort}.ts`, `src/lib/surface/surfaceReportChecks.ts`, `src/lib/componentTypeDecisions.ts`, `src/lib/usernameRuleCases.json`, `electron/fakeLlamaServer.mjs` | Tests and test support |

Exemption rules, each in `eslint.literal-guard.js` with a test row:

- **Callees (`DEVELOPER_CALLEES`).** Translation (`t`, `i18n.*`, `fixedEnglish`), logging, the built-in errors (`Error`, `TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`, `AggregateError`) and `DOMException`, the backup scanner's parse errors, asserts, class-name helpers, DOM, storage, string and regex calls, JSON, URL and Intl, fetch, a funnel step id, query parameters, the shell's paths, files, hashes, processes and headers, event names and lookup keys (`on`, `off`, `once`, `has`, `get`, `delete`). Reason: their arguments never reach the player. Only the call's own arguments pass; a function inside them is checked. An error class of our own is checked, because a player can read its message.
- **Attributes (`DEVELOPER_ATTRIBUTES`).** Class, style, ids, keys, refs, ARIA state, data attributes, link and media attributes, layout variants, SVG presentation attributes. Reason: never text a player reads.
- **Object keys (`DEVELOPER_PROPERTIES`).** All-caps keys, ids, kinds, routes, paths, storage keys, CSS custom properties, inline-style properties, a request's method and auth header, a worker message's `cmd` and `op`, a scan `region` id, JSON Schema `required`, script `code` and `detail`, the shell's backend, phase, origin and process options, a MutationObserver's `attributeFilter`. Reason: protocol and style values.
- **Word patterns (`NOT_WORDS`).** No letter, keys and routes, CSS and class lists, colors from theme properties, brand or product names alone, storage keys, our headers, data URL heads, SVG path data, escapes. Reason: these strings are never words. Each pattern matches in linear time.
- **Elements.** The text of `code`, `pre`, `kbd`, `style`, and `Trans`.
- **Places that are never text.** A comparison, a `switch` case, a member lookup, a TypeScript literal type, an enum member, the default of a layout prop, and the class properties `name` and `displayName`. The lists above also hold form and component props by name (`name`, `value`, `type`, `role`, `icon`, `as`, `mode`, `tone`, `lang`, `form`, `variant`, `size`, `href`, `src`, `url`, `namespace`, `ns`, `glyph`) and the callees `useTranslation`, `getFixedT`, `invariant`, `require`, `import`, `Symbol`, `matchMedia`, `fieldPath`, `getData`.
- **Marked helper.** `fixedEnglish('…')`: text that stays English by ruling. It works in a file the account site imports (an identity function that imports nothing).
- **Reasoned disables.** A disable needs `-- <reason>`. About 85 in the shell mark ids in untyped CommonJS, where no type passes a union value; the rule is "an id in untyped CommonJS takes a reasoned disable". A staff control inside a player file takes a disable whose reason starts `staff-only text (Q9)`.

Rulings of ticket 25 (reported in its Landed section):

- `{name} is blocked` (`electron/profileMergeSource.cjs`, the profile merge reader page) stays English: a developer error in a page with no catalog.
- The shell builds the test languages in packaged builds too. Main picks only a shipped or saved language, so a player cannot reach them; the cost is the generator alone. It stays.
- The account site's static page description (`Sign in to Formamorph.`, `site/index.html`) is markup outside the guard and stays English, like the landing page's search text.
- The account site header loads all of `site` (10 KB, 3 KB gzipped). The cost does not show; no split.
