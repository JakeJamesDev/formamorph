# 02: Default Narration Layout

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: prompt text changes need a probe against the real models and a judgment of the results.

## What to build

A player on the default narration prompts gets a request whose System Prompt stays the same for the whole playthrough. Every chip whose value can change between turns moves from the default System Prompt into the default narration User Message, ahead of the player's action. That covers stats with values, persona values, notes, location, weather, sublocations, reachable locations, every entities chip, inventory and both dictionary chips. The System Prompt keeps the guidelines, markdown guidance, world description, global traits, stat descriptions without values, the persona's fixed parts, output rules and the language line. The Settings Anatomy example shows the new layout. Custom presets and world prompts render as before (spec Q3).

## Acceptance criteria

- [ ] The default System Prompt renders byte-identically on two turns that differ in stats, location, weather, entities, inventory and active lore.
- [ ] Over a multi-turn fixture run with Memory Digests off and no trim, each turn's narration request starts with the previous turn's request up to the start of that turn's tail (prefix helper from 01).
- [ ] The same holds on a turn that changes stats, location, entities and inventory together.
- [ ] A custom System Prompt that holds scene chips renders exactly as before.
- [ ] The Settings → Prompts → Narration → Anatomy example request shows the scene chips in the User Message.
- [ ] A narration probe compares the old and new default layouts on the same saves, and the new layout matches the old one on each case. Results are in the ticket.
- [ ] The prompt docs show the new default layout.

For you: read a few turns in a bundled world with the default prompts, and judge whether the narration still tracks location, stats and present characters.
