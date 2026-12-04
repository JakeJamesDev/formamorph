# Spec: Sign-In Name Match

Status: done
Spec session: sign-in-name-match — spec
Status note: Closed 2026-12-03. Tickets 01–03 done; last landing bcd5c56a0 (client), cf025ab (server). Review: spec text corrected. Closed red: `scripts/selectionReplay.test.mjs`; eight other tests failed on time or under load and their files pass alone.

Server side: the FormamorphServer repo, `docs-internal/specs/sign-in-name-match/spec.md`. It holds the lookup contract, the unique index and the deploy check. This spec holds the rulings (Q1–Q19) and the user stories.

Follows `docs-internal/specs/username-spaces/` (closed). Reopens its Q15 and username-charset Q8 (sign-in and forgot password match the stored name byte for byte) on new evidence. Every other ruling of both specs stands.

## Problem Statement

A player registers a name, and registration trims it and collapses double spaces. At sign-in, the client sends the typed text as it is, and the server compares it with the stored name byte for byte. So a different capital, a space at either end, or a double space gives "Invalid credentials", the same message as a wrong password.

A mobile keyboard capitalizes the first letter and adds a space after a suggestion. The username boxes do not turn those off. A player on mobile can register "Wren12" without noticing the capital, then fail to sign in as "wren12" with the correct password. A player reported this on 2026-12-03.

Forgot password by name has the same exact match. A wrong capital mails nothing and tells the player nothing.

A second problem came out of the same investigation. Two registrations sent at the same moment can create accounts whose names differ only by capitals, or by a space against `_`. The uniqueness check runs before the password hash, and the database constraint compares byte for byte.

### Evidence (2026-12-03)

| Check | Result |
|---|---|
| Server test app: register "Mira Vale", then sign in with six spellings | Only the exact name signs in. A trailing space, a leading space, lowercase, a double space and the underscore form each return 401 |
| Server test app: three twin names registered at once | All three return 201; three unflagged accounts share one folded name |
| Server test app: the same three with the Q5 index in place | 201, 400, 400; one account |
| Production, read-only counts | 10,543 accounts, 451 flagged. 141 twin groups: 139 with exactly one unflagged account, 2 with none, 0 with two or more |
| Production: stored names with a space at either end or a double space | 140, all flagged |
| Production names copied to an in-memory database | The Q5 index builds. A unique index over all accounts is refused |
| Production process count | One Node process |
| Q3 pick simulated on all 10,549 production accounts | Every account signs in by its exact stored name. No spelling that works today stops or reaches another account. The index step flags 0 accounts |
| Same simulation, capitals and stray spaces | 10,115 accounts accept every spelling. 434 do not, and each behaves as today: 138 unflagged holders whose other spelling is a twin's exact name, and 296 flagged accounts (twins, odd spacing, non-ASCII) |
| Same simulation, flagged twins | 170 flagged accounts reach an unflagged holder's name by an inexact spelling. The holder's password and the holder's reset mail still apply |

## Solution

Sign-in accepts the name in any capitals, with spaces at the ends, with double spaces, and in its underscore form. The stored name signs in exactly as it does today. The password comparison stays exact.

Forgot password by name accepts the same spellings.

The username boxes turn off auto-capitalize, autocorrect and spell check, so a mobile keyboard no longer changes the name.

The database refuses a second unflagged account with the same folded name, on every route.

The server change repairs clients that are already released. The client change ships in the next release.

## User Stories

1. As a player on mobile, I want to sign in when my keyboard capitalized the first letter, so that a correct password is enough.
2. As a player on mobile, I want to sign in when my keyboard added a space after my name, so that a character I cannot see does not lock me out.
3. As a player who registered with a capital I did not notice, I want to sign in with the name in lowercase, so that I do not need to remember the capitals.
4. As a player whose name has a space, I want to sign in with a double space typed by mistake, so that sign-in follows the same tidy rule as registration.
5. As a player whose name has a space, I want to sign in with the underscore form shown in my profile link, so that either form works.
6. As a player who signs in with the exact stored name, I want sign-in to work as before, so that nothing changes for me.
7. As a player on a released build, I want the fix without an update, so that I can sign in today.
8. As a player who forgot the password, I want to ask for the reset mail with my name in any capitals, so that the mail arrives.
9. As a player with a wrong password, I want the same "Invalid credentials" message, so that the message never says whether a name exists.
10. As a flagged player whose stored name has odd spacing, I want to sign in with the exact stored name, so that I can reach the rename dialog.
11. As the unflagged holder of a name that has flagged twins, I want an inexact spelling to reach my account, so that the twins do not block me.
12. As a flagged twin, I want my exact stored name to reach my account and never another one, so that I keep my session.
13. As a flagged twin in a group with no unflagged member, I want my exact stored name to sign in, so that I am not locked out.
14. As any player, I want an inexact name that could mean two accounts refused, so that sign-in never guesses.
15. As any player, I want the password checked against the one account the name picked, so that a tolerant name never opens another account.
16. As a player typing a name on mobile, I want the keyboard to leave my name as typed, so that I register and sign in with the name I meant.
17. As a player using a password manager, I want the game's username box marked as a username field, so that the manager fills it.
18. As a new player, I want a name refused when another account holds it in other capitals, even when both registrations arrive at the same moment, so that nobody can pose as me.
19. As a flagged player renaming, I want the same refusal for a name another account holds, so that the rename route and registration agree.
20. As the operator, I want the database to hold the twin rule, so that a later code change cannot reopen the gap.
21. As the operator, I want the deploy to count twin groups before the index is built, so that the index never fails on boot.
22. As staff, I want the delete, merge and supporter tools to keep the exact name match, so that a tool never acts on a twin.
23. As a reader of the reserved deleted-user name, I want it refused at sign-in in every spelling, so that the reserved account stays out of reach.

## Implementation Decisions

- **Rulings (2026-12-03).**
  - Q1: Sign-in by name is tolerant. This reopens username-spaces Q15 and username-charset Q8. The evidence is the player report, the test-app runs and the production counts above.
  - Q2: Sign-in uses the one existing fold: ASCII lowercase, and a space reads as `_`. So "Jake_James" signs in to "Jake James". The typed name is trimmed and its space runs collapse before the fold, as registration does.
  - Q3: The pick order. An account whose stored name equals the typed text wins. Otherwise the only unflagged account with that folded name wins. Otherwise the only account with that folded name wins. Otherwise sign-in is refused with the wrong-password answer.
  - Q4: Forgot password by name uses the Q3 pick. Forgot password by email is unchanged.
  - Q5: A unique index on the folded name covers unflagged accounts only. Flagged twins keep their names, as username-spaces Q14 requires. This narrows the username-spaces server spec's "no unique index" exclusion: that exclusion was about an index over all accounts, which is still refused.
  - Q6: The password comparison stays exact. The answer for an unknown name, an unclear name and a wrong password is the same.
  - Q7: The client sends the name as typed. It never trims or collapses it at sign-in. 140 flagged accounts hold names with odd spacing, and they sign in only by the exact stored text.
  - Q8: The username boxes in the game's sign-in dialog and on the site's sign-in and register pages turn off auto-capitalize, autocorrect and spell check. The dialog's box also declares itself a username field, as the site pages do.
  - Q9: The delete, merge and supporter tools keep the exact lookup. The tolerant pick is a separate lookup for sign-in and forgot password.
  - Q10: The index step never fails a boot. When it finds two or more unflagged accounts with one folded name, it flags every one but the oldest for rename, then builds the index. This is the twin rule of username-spaces Q3. Production held no such group on 2026-12-03.
  - Q11 (ticket 03, 2026-12-03): Ticket 03 adds no movement to the sign-in dialog. Its criterion on the username box means that the new attributes do not move or resize the box. The dialog's existing layout stays as it is: the register-only help line above the box and the centered dialog that grows in register mode are outside this effort.
  - Q12 (ticket 03, 2026-12-03): Q8 covers only the three boxes it names. The site's reset-password box, the site's rename page and the game's rename dialog do not change.
  - Q13 (ticket 01, 2026-12-03): The reset-mail budget per typed name counts every spelling of one name together. The budget key tidies and folds the typed name as the lookup does, so "Jake James", "jake_james" and "Jake  James" share one budget. An email address keeps its bucket. Ticket 01 owns this change.
  - Q14 (ticket 01, 2026-12-03): The reset route keeps its trim of the typed text. On that route the Q3 exact rule applies to the trimmed text. A flagged account stored with a space at an end gets no reset mail by name, as today, and recovers by email. The site's reset page already trims before it sends, so the raw text never reaches the server from the client.
  - Q15 (ticket 02, 2026-12-03): "Never fails a boot" in Q10 is about twin data only. Any other error in the index step throws as in every schema step. The server never boots without the index.
  - Q16 (ticket 02, 2026-12-03): The placeholder account is never flagged. In its folded-name group it keeps the name, and every other member is flagged, older ones included.
  - Q17 (ticket 02, 2026-12-03): Ticket 02 owns a test-only option on the server's user test helper that sets the rename flag at insert. Ticket 01 seeds its twins in an order that works with and without the index: the flagged twin first, then the unflagged holder.
  - Q18 (ticket 02, 2026-12-03, the user's ruling): Five existing server tests seed two unflagged accounts with one folded name, a state the index forbids: one feedback-mention test and four profile-lookup tests. Ticket 02 reseeds each with the newer twin flagged. The four profile tests keep their assertions. The mention test's expected result changes: every spelling reaches the unflagged holder, because mentions skip flagged accounts. No test is deleted, and the landing notes list each changed line.
  - Q19 (ticket 01, 2026-12-03): Ticket 01's last criterion means that each new test fails when its own rule is removed. A test of an inexact spelling fails with the exact match back. A test for twins, odd spacing, the reserved name, a non-string name or a wrong password fails when the rule it guards is removed. A test that no such change can fail is named in the landing notes as an unchanged baseline.
- **Server.** The lookup, the index and the deploy check are in the server spec.
- **Client rule module.** `checkUsername` is unchanged, and registration uses it as before. Sign-in does not call it. The module also holds the one set of username-box attributes (Q8), which the game's dialog and the site's account form read.
- **Site account form.** The site's shared form field passes input attributes through, so the sign-in and register pages set them on the username box only.
- **Error text.** No new message. A refused sign-in shows the server's text as today.
- **Changelog.** One Fixed entry for the player: signing in no longer depends on capitals or stray spaces in the username. Its second sentence states the keyboard change. The server deploy is not a client release, so the entry lands with the client ticket.
- **Export shape.** No world or save shape changes. No version change.

## Testing Decisions

- Tests exercise behavior through public surfaces: HTTP replies on the server, rendered inputs on the client. No test reads a private helper.
- The client tests assert the attributes on each username box: the game's sign-in dialog in both modes, the site sign-in page, the site register page. Prior art: the sign-in dialog and site page tests.
- A client test asserts the sign-in request carries the typed name unchanged, including an edge space (Q7). Prior art: the AuthService sign-in tests.
- The server spec lists the route and schema-step tests.

## Out of Scope

- A unique index over all accounts. Flagged twins remain.
- Sign-in by email address.
- Any change to the username rule, the rename gate or the rename dialog.
- A different message for an unknown name. One message for every refusal is deliberate.
- Clearing the two all-flagged twin groups. Those accounts sign in by the exact name and rename as before.

## Further Notes

- The server ticket can deploy first and alone. It is the part that helps the reporter.
- With the Q5 index in place, a statement that clears the rename flag on a twin is refused by the database. Today only the rename route clears a flag, and it checks for a twin first. A later staff tool that clears flags must handle the refusal.
- The registration race needs different spellings inside the password hash time, about 50 ms. A double-click sends one spelling twice and was always refused. Production held no race twin on 2026-12-03.
