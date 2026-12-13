# 06: Teach the Discord Bot Both Models

Status: ready-for-agent
Blocked by: 02
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the bot changes models while it answers (concurrency), and a mixed vector pair in the live database fails no check.

## What to build

Spec: "Part B: the Discord bot (FormamorphServer)"; ruling Q5. The help bot uses the embedding model that the loaded help pack names. It runs on MiniLM until a release carries a LEAF pack, then changes over while it runs.

- **First step:** prove that the server's transformers.js version loads LEAF with its second weights file, and gives the same vectors as the app's version. If it does not, stop and tell the spec session.
- The query embedder knows both models, each with its load path, query prefix and minimum score. LEAF is our pinned copy from ticket 02, at the same id and revision.
- The player's question is a query. Both sides of a stored past answer are documents.
- The pack sync announces a new pack. When its model differs, the bot loads that model and embeds its past answers again. Until all of them are done, the guide is searched by keywords and the old model serves past answers. Then past answers change over in one step.
- A failed load is tried again at each hourly sync. The old model serves past answers until then.
- The two vectors of a pair and its stored model name come from one model, fixed before the first vector is made.
- With no pack stored, the bot loads no model. A pack with an unknown model means keyword search for the guide. A return to an older tag works.
- The LEAF minimum is 0.70 for the guide. For past answers it was never measured: measure it on stored pairs first, read-only, and copy no message text, user name or id into the repo, the ticket or a test.
- Update the operations document.

## Acceptance criteria

- [ ] With a MiniLM pack, the bot's search results are the same as before.
- [ ] With a LEAF pack, a question finds guide sections by meaning at the LEAF minimum.
- [ ] A change of model while running: past answers are found before, during and after it, and the guide falls back to keywords during it.
- [ ] A pair made during the change never holds vectors of two models. Putting the late read of the model name back fails a named test.
- [ ] A failed load is repaired by a later sync, with no restart.
- [ ] An unknown model name, and a return to the older model, both work.
- [ ] The past-answer measurement and the chosen minimum are in this ticket, as numbers only.
- [ ] The operations document says that this deploy comes before the first app release with LEAF.

For you: deploy the server before the first app release that has LEAF. Then ask the bot a question in Discord and check that it still links a guide page.
