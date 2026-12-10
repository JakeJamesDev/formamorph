# 05: Guide Search and Wiki Links

Status: ready-for-human
Base: 419ec36
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q10, Q22, Q25, Q27)

Model rationale: clear scope over the pack ticket 02 defines; tests and the review check ranking and links.

## What to build

Answers come from the guide as of the newest release. The bot searches the help pack's sections by keyword and by MiniLM query vectors, gives Sonnet the top hits and read-only tools (search the guide, read one section), and ends each answer with one wiki link from the section it used, wrapped so Discord shows no embed. When the answer depends on the player's version, it asks; when a newer release fixes the problem, it says so from the pack's changelog.

## Acceptance criteria

- [x] Keyword and vector search over a fixture pack return the expected top sections for a few known questions. `discordBotGuide.test.js` › "guide search over the help pack": a 38-section slice of the 3.11.0 pack with real vectors, and MiniLM query vectors of four questions.
- [x] The query model loads once at start, not per message. "the query model" › "loads once, however many questions it embeds"; `run.js` loads it before the gateway. The real loader ran against MiniLM: it loaded in 2.4 s, embedded in 2–7 ms, and gave the fixture's vectors exactly.
- [x] Sonnet gets only read-only tools. "gives Sonnet the top hits and only the read_guide tool"; `read_guide` reads the loaded pack only.
- [x] Each answer carries at most one wiki link, taken from the pack's section URL and wrapped to suppress the embed. "ends with the one wiki link…", "removes wiki links the model wrote itself", "keeps the link and the mention when an answer is cut to three messages".
- [x] The pack's changelog is available to the answer step. Q40: the prompt lists each release, newest marked; `read_guide` reads and searches the notes. "the release list in the prompt", "runs the model's tool calls through read_guide".

## Landed

**Not verified**

- None of the criteria. No live Sonnet call ran: there is no local Anthropic key. The tool loop and the top-level `cache_control` are tested against a fake SDK client only.

**For you**

- After deploy, the first bot start downloads MiniLM (about 23 MB) into `/srv/formamorph/data/discord-bot/models/`. Check the journal for `Query model: Xenova/all-MiniLM-L6-v2 loaded.`
- Ask a few real #help questions once the bot is enabled. Check that the link points at the section the answer used, and that Discord shows no preview card.

**Notes for later tickets**

- `read_guide` is the answer model's one tool (`guideTools.js`). Ticket 08 adds past-answer search as its own tool (Q40); pass it next to `READ_GUIDE_TOOL` and route it in the tool's `run`.
- The model adapter's `complete` takes `tools`, `runTool` and `toolRounds`, and sums the usage of every round into one `discord_usage` row.
- `guideIndexOf(pack)` caches one index per pack object. `index.resolve(id)` accepts the ids a model writes: exact, `Changelog#<version>`, or an anchor alone.
