# Cache-Friendly Narration Request — Spec

Status: ready-for-agent
Spec session: narration-prompt-cache — spec
Status note: 2026-11-28, written from 30 days of Formamorph AI usage data. Rulings Q1–Q4 are user-confirmed.

## Problem Statement

Formamorph AI players run out of their weekly allowance sooner than they need to. The allowance is a dollar budget, and about 85% of each turn's cost is prompt tokens. The provider bills a prompt token that it reuses from its cache at about a third of the full price. It reuses only an exact match of the prompt from the first token. When one token differs, the rest of the prompt costs full price.

The narration request puts content that changes every turn near its front. So every turn, almost all of the prompt misses the cache:

- The System Prompt holds the stable guidelines and the world description first. The lore, stats, persona, notes, location, weather, entities and inventory come after them, and these change from turn to turn.
- With Memory Digests on, history opens with the recap exchange. That exchange gains a digest each turn, can drop digests by relevance, and ends with the now-line. Each digest's time stamp also carries a relative reading ("3 hours ago"), which changes every turn.
- When the window fills, the trim drops a little of the oldest history each turn. Then the front of the history changes on every turn.

Measured on production from 2026-11-03, the first usage row, to 2026-11-28, all tiers:

| Measure | Value |
|---|---|
| Share of prompt tokens served from cache, all calls | 38% |
| Same share on narration calls | about 35% |
| Narration cache share on calls less than 30 s after the previous call | 37% |
| Narration cache share for the costliest top-tier account (30k average narration prompt) | 8% |
| Narration share of top-tier spend | 49% |

The cache share is the same on calls 30 s apart, so cache expiry is not the cause. The request layout is the cause.

## Solution

The narration request goes out in three layers, from most stable to least stable:

1. **Stable head:** the System Prompt holds only what stays the same for the playthrough. That is the guidelines, the world description, traits, stat descriptions and the persona's fixed parts.
2. **Append-only history:** the recap exchange and the verbatim turns. A new turn adds to the end and leaves earlier bytes unchanged, until a step trim.
3. **Changing tail:** the narration User Message holds everything that changes per turn: current stats, location, weather, entities, inventory, lore, notes and the now-line. Then it holds the player's action.

On consecutive turns, the provider can then reuse the head and almost all of the history from its cache. The players get the same narration quality and more turns from the same allowance. Local engines get the same benefit: llama.cpp reuses the matching prompt prefix, so prompt processing per turn is shorter.

Estimate: with the narration cache share at about 80%, top-tier spend for the same play falls by about 19%. That gives about 23% more turns per week, with similar gains on the other tiers.

## Rulings

- **Q1 — Test seams.** The main seam is the narration requests that the turn pipeline records over a multi-turn fixture run. The second seam is the banded history builder alone. The production cache share is the final check, not a test.
- **Q2 — Home of the changing chips.** They move into the narration User Message template, which authors already edit and which comes after history. No new marker or concept.
- **Q3 — Custom prompts.** Only the default narration prompt and the bundled worlds change. World narration prompts and player presets keep the order their authors wrote. They keep working, with a lower cache share. There is no migration on load.
- **Q4 — Scope.** Narration only: the request layout, the recap exchange and the step trim. Side calls (choices, milestone select, stat updates and the others) get a follow-up after we measure this one.

## User Stories

1. As a Formamorph AI player, I want each turn to cost less of my weekly allowance, so that I can play more turns in a week.
2. As a Formamorph AI player, I want the narration to read as well as it did before, so that the saving does not cost me story quality.
3. As a Formamorph AI player on the top tier with a long playthrough, I want a full window to stop making every turn miss the cache, so that my long stories are not the most expensive turns.
4. As a Formamorph AI player with Memory Digests on, I want my digests and their time stamps to keep their meaning, so that the narrator still knows when each remembered moment happened.
5. As a Formamorph AI player with Memory Digests off, I want the step trim too, so that a full window does not break the cache each turn.
6. As a local-engine player, I want the stable part of the prompt to come first, so that the engine reuses its prompt cache and starts writing sooner.
7. As a player on a cloud endpoint of my own, I want the same layout, so that my provider's prompt cache lowers my bill too.
8. As a player who never edited the narration prompts, I want the new layout by default, so that I get the saving without any action.
9. As a player with a custom narration preset, I want my preset to keep working as written, so that an update never rewrites my text.
10. As a world author with a world narration prompt, I want my prompt to keep working unchanged, so that my world still plays as I tested it.
11. As a world author, I want to place scene chips in the narration User Message, so that I can write a cache-friendly prompt for my own world.
12. As a world author, I want the dictionary to fire on chips that I place in the User Message, so that moving a chip does not stop my lore from activating.
13. As a world author, I want both lore positions (before and after) to still work in the User Message, so that my lore order survives the move.
14. As a player using Plan or Inline thinking, I want the changing scene context to come late in the request too, so that those modes get the saving.
15. As a player using Plan or Inline thinking, I want the mode directives to stay closest to where the model writes, so that the model still follows them.
16. As a player who opens the AI Context viewer, I want the Request Anatomy to label the scene chips in the User Message, so that I can see what the model read and where.
17. As a player in Settings → Prompts → Narration → Anatomy, I want the example request to show the new layout, so that the preview matches a real turn.
18. As a player, I want a turn's OOC rider and the action list to stay in the User Message after the action, so that bracket turns behave as before.
19. As a player, I want the now-line to sit in the tail, so that the narrator always reads the present place and time next to my action.
20. As a player, I want a remembered scene that a turn recalls in full to sit in the tail, so that a recall on one turn does not break the cache for the history after it.
21. As a player whose window fills, I want history trimmed in large steps, so that the history front stays the same for many turns between trims.
22. As a player whose window fills, I want the verbatim floor kept on every trim, so that the last turns always ride in full.
23. As a player, I want the context meter to show the same counts as the turn sends, so that the meter stays true after the change.
24. As a player who loads an old save, I want the new layout to apply on the next turn, so that I need no migration step.
25. As the operator, I want to see the cache share per client version in the usage data, so that I can confirm the saving after release.
26. As the operator, I want the server to need no change for this, so that the release is client-only.
27. As a developer, I want a test that fails when a change puts per-turn content before history, so that the saving cannot quietly regress.
28. As a developer, I want a test that fails when the recap exchange changes its earlier bytes between turns without a step trim, so that the band stays append-only.

## Implementation Decisions

- **Default narration templates.** Every chip whose value can change between turns of one playthrough leaves the default System Prompt and goes into the default narration User Message, ahead of the player's action. That covers stats with their values, persona values, notes, location, weather, sublocations, reachable locations, every entities chip, inventory and both dictionary chips. The System Prompt keeps the guidelines, markdown guidance, world description, global traits, stat descriptions without current values, the persona's fixed parts, output rules and the language line. If a chip value is stable only in some worlds (for example, the persona), it stays in the head only when its value cannot change in play. Otherwise it goes to the tail.
- **User Message rendering.** The narration User Message renders every prompt chip through Chip Values, the same way the System Prompt does. Today it resolves only the player action. Header, format and affix options work the same in both.
- **Dictionary scan.** The scan corpus covers the chips in both templates. A chip that moves from the System Prompt to the User Message activates the same entries.
- **Thinking modes.** In Plan and Inline modes, the scene chips of the User Message render as a context block before the action, and the mode directives stay last. Authored prose from the User Message stays out of those modes, as it does today.
- **Now-line.** The now-line leaves the recap reply and renders in the tail, before the action. The Now template keeps its own authored surface.
- **Digest time stamps.** A digest in the recap exchange carries only the absolute reading of its time. The relative reading is gone from the band, because the now-line in the tail gives the present time. A parity probe must show that the narrator still orders past events correctly (see Testing Decisions).
- **Recalled scenes.** A turn that is rehydrated or recalled in full for this action rides in the tail, before the action. It is not placed inside the history.
- **Append-only band.** A new digest joins the end of the recap reply. Between step trims, the bytes of earlier digests do not change. Milestone selection and relevance drops run only at a step trim, not on every turn.
- **Step trim.** When the assembled request would exceed the window, the trim cuts history down to a target well below the window, about 70% of the room that history has. Then history grows again for many turns before the next trim. The same rule applies with Memory Digests on (to the band) and off (to the plain history). The verbatim floor is kept on every trim.
- **Request Anatomy.** The sidecar labels the chips in the User Message as Context Runs, and the User Message prose as an Authored Run. The Settings example request uses the new defaults.
- **Context meter.** The meter re-trims with the same step rule, so its counts match the turn.
- **Custom templates (Q3).** A player preset or a world narration prompt that holds the changing chips in its System Prompt renders exactly as before. Nothing moves author text.
- **Bundled worlds.** The bundled worlds that ship their own narration prompt get the same reorder by hand, and each is checked with the world probe.
- **Server.** No server change. The proxy keeps its ruling that it never sends caching fields. This spec relies only on the provider's automatic prefix cache, which the usage rows already show (`cached_tokens`). The usage report already groups calls by client version, so the operator can compare cache share before and after.

## Testing Decisions

- A good test checks the request that leaves the client, not how the client builds it. It asserts on message content and order, never on internal helper calls.
- **Request seam (main).** Run the turn pipeline over a multi-turn fixture playthrough and record each narration request. Serialize each one as its messages in order. For each pair of consecutive turns without a step trim, assert that turn N+1's request starts with all of turn N's request up to the start of turn N's tail. Add a turn that changes stats, location, entities and inventory, and assert the same. A fixture run that crosses a step trim asserts that the prefix holds again on the turns after it. Prior art: the turn pipeline parity tests and the parity recorder.
- **Band seam (second).** Call the banded history builder for consecutive turns. Assert that the recap exchange of turn N is a byte prefix of turn N+1's, until a step trim. Assert that a step trim cuts to the target, keeps the verbatim floor, and leaves room for many turns. Prior art: the existing banded history tests.
- **Prompt seam.** Assert that the default System Prompt renders the same for two turns with different stats, location, entities, inventory and lore. Assert that the dictionary fires the same entries from chips in the User Message as from the System Prompt. Assert that a custom System Prompt that holds scene chips renders as before. Prior art: the narration prompt tests.
- **Thinking modes.** In Plan and Inline modes, assert that the scene context comes after history and the mode directives come last.
- **Quality probe.** Run a narration parity probe on the bundled worlds: old layout against new layout on the same saves, with the time-order and scene-consistency cases from the earlier digest and now-line probes. The new layout must match the old one on each case. This follows the probe bar of earlier memory work (the digest framing and now-line probes).
- **Live check.** Run one multi-turn session through Formamorph AI on the testing key (the server repo's live hosted run, with a captured narration body per turn). Read the cached tokens on each turn.
- **Production check, after release.** Compare narration cache share by client version on the server's usage data. Proposed bar: at least 70% on narration for the new version. The bar is not settled. The user can change it.

## Out of Scope

- Side-call templates (choices, milestone select, stat updates, summary, entity location, inventory and the rest), per Q4. They are about half of top-tier spend and get a follow-up spec after this one is measured.
- Migration of player presets and world narration prompts, per Q3.
- Any change to tier windows, budgets or turn costs on the server.
- A player option to lower the context window below the tier's window. It was the first idea for more turns. The data shows that it saves 2% (32k) to 8% (16k) of top-tier spend. It is a separate decision, and it works with this change.
- Explicit cache fields in the request (`cache_control` and similar). The proxy drops them by ruling.
- Provider stickiness on the upstream. UNVERIFIED: no one has checked whether the upstream keeps a player on one provider for the active model. About 20–25% of narration calls show zero cached tokens, which can point to provider spread. A server-side check comes after this spec lands.

## Further Notes

- Data source: the server's usage rows, 2026-11-03 to 2026-11-28, read with an aggregate-only query. No prompt text is stored there, so the layout analysis comes from the client's prompt code.
- Top-tier cost by part over that range: narration $20.75 of $42.27. Of the narration cost, uncached prompt tokens were $17.98, cached prompt tokens $3.47 and output $2.78.
- On cost estimates: a cached prompt token costs $0.05 per million against $0.14 uncached, at the active model's prices. Raising the narration cache share from 35% to 80% on top-tier narration volume (about 199M prompt tokens in that range) lowers narration prompt cost from about $21.45 to about $13.50.
