# 17: Update and Remove Workshop Worlds

Status: ready-for-agent
Blocked by: 16 — Bring Subscribed Worlds Into the Library
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency with a running game, and a wrong answer can delete a world.
Spec: `docs-internal/specs/steam-build/spec.md` ("Workshop"; Q29 and Q32)

## What to build

Subscribed worlds stay current, and a Steam problem never removes one.

- An update replaces the library world. Saves follow the existing rule: they pick up the world's authoring and keep the numbers already applied.
- An update waits while the player is in that world, and applies when they leave.
- Unsubscribing removes the library world when no save uses it. With a save, the world stays, marked as unsubscribed and no longer updated, until the player deletes it. An item removed from the Workshop counts as unsubscribed.
- Only a clear answer from Steam, for the account that subscribed, counts. First confirm the connection and the account. Then ask about that one item. A closed Steam, a failed list, a disabled item or another Steam account removes nothing.
- A player who subscribes again gets updates again.
- A damaged update leaves the current version in place.

## Acceptance criteria

- [ ] An update reaches the library, and a save in that world follows the existing rule.
- [ ] An update during play applies only after the player leaves.
- [ ] Unsubscribing removes a world with no save, and keeps and marks one with a save.
- [ ] A closed Steam, a failed list, a disabled item and a second account each remove nothing. Each has its own test.
- [ ] A removed item behaves as unsubscribed.
- [ ] A damaged update keeps the old version.
