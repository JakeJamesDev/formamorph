# 19: Give Steam Players Free Turns

Status: ready-for-agent
Blocked by: 07 — Sign In With Steam on the Server
Repo: FormamorphServer
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risks: a migration, and concurrency between turns of one account.
Spec: `docs-internal/specs/steam-build/spec.md` ("Formamorph AI on Steam"; Q10, Q18, Q38, Q39, Q40 and Q43)

## What to build

A Steam player with no subscription gets free Formamorph AI turns each day.

- Free turns use a smaller model and a small context. They reset daily.
- The server holds a turn when it starts. It gives the turn back if no narration text was sent, or if the narration broke on our side or the AI provider's. A turn the player stops after its text starts still counts.
- All calls of one turn share its held turn. One held turn never buys a second narration.
- Each turn has a cost cap. Each account has a daily cost cap over all its free calls, whatever the app calls them. Formaquestion and World Editor helpers have a separate small daily limit.
- There is a limit for each account and one for all Steam accounts together.
- Free turns have their own daily ceiling. Reaching it stops free turns only. It never pauses paid levels or Patreon supporters. Paid Steam levels share the existing ceiling. Today's pause keeps one row per day for all spend, so the free ceiling needs its own.
- A borrowed copy counts against the account that owns the game. A free weekend gets no free turns.
- The anonymous ID that the AI company gets is separate for each player. A borrower and the owner share the count, never that ID.
- The answer to the app holds the turns left and the reset time.
- Every number is a server setting. None is in the repo.

**Docs:** send the spec session new glossary wording for Spend subject and Pause.

## Acceptance criteria

- [ ] Two turns at the same time can't pass the limit.
- [ ] A turn with no text, one that breaks on our side and one that breaks at the provider are given back. A turn stopped after its text starts is not.
- [ ] A call with a wrong or missing type still counts toward the account's cost cap.
- [ ] A second narration on one held turn is refused or counted.
- [ ] The free ceiling stops free turns only. A Patreon supporter and a paid Steam level still work.
- [ ] A borrower and the owner share one count, and a free weekend gets none.
- [ ] A missing setting turns free turns off. It never removes a limit.
