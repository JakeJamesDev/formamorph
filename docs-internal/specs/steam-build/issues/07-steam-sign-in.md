# 07: Sign In With Steam on the Server

Status: ready-for-agent
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: a migration adds a second kind of account to the server.
Spec: `docs-internal/specs/steam-build/spec.md` ("Formamorph AI on Steam"; Q12, Q33 and Q38)

## What to build

A Steam player gets a Formamorph AI session from our server, with no account to make.

- The app sends a Steam ticket. The server checks it with Steam, confirms that the account owns the game, and returns a short session. The session reaches Formamorph AI only.
- A Steam account has its own store. It has no username, email, profile or link to a Formamorph account.
- The server stores whether the copy is owned for good, borrowed or from a free weekend, and who owns a borrowed copy.
- Ownership is checked again for each new session, so a refunded copy loses access.
- The server stores the 18+ answer and the accepted terms version. It refuses every AI request and payment without them.
- A Steam account has its own refusal texts. None names Patreon, a Formamorph account or adult content.
- The one entitlement function learns Steam beside Patreon. Until ticket 19, a Steam account has no turns.
- The owner can delete a player's Steam account data with one command. A deleted account that returns the same day doesn't get that day's free turns again. Keep only what that needs.
- Deletion removes the account's rows from the usage table and the refusal table at once. Account deletion today only blanks the user ID and keeps the rows, so a Steam account needs its own rule. The daily spend that the ceilings count stays the same, with no account on it.
- When the owner of a borrowed copy asks for deletion, their Steam ID also goes from each borrower's record. If a borrower signs in again, Steam sends that ID again and the server stores it again.
- The marker for the day's free turns goes when they reset. The accepted terms version is a whole number, from the terms page of ticket 06.

This ticket owns the Steam Web API client and its fake. Tickets 08, 19, 22 and 23 use them. The publisher key is a server secret.

**Docs:** the glossary entries for Formamorph AI and Hosted state describe Patreon only. Send the new wording to the spec session, because the glossary is in the app repo.

## Acceptance criteria

- [ ] A valid ticket for an owned game gives a session. A bad ticket, a reused ticket, a missing game and a failed Steam call each give their own clear refusal.
- [ ] A Steam session is refused on every community route. A test walks the route list.
- [ ] An AI request without the 18+ answer or the current terms is refused.
- [ ] A borrowed copy and a free-weekend copy are stored as such.
- [ ] Deleting an account removes its data, its usage and refusal rows included. The day's use and the day's total spend can't be reset that way.
- [ ] Deleting an owner's data removes their Steam ID from the records of borrowed copies.
- [ ] Existing Patreon and Formamorph account tests pass unchanged.
