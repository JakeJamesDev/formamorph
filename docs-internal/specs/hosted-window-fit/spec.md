# Spec: Hosted Window Fit

Status: done
Status note: 2026-12-07. Tickets 01 to 05 are done; the last landing is 9e45780c4 (server 93c50a66bd). Review: spec text corrected, two fixes in 124aca799 and 437397a07. 2 gaps and 69 mutant survivors deferred to the backlog. Gates green on 2026-12-07.
Spec session: hosted-window-fit — spec

## Problem Statement

Players on **Formamorph AI** get "This prompt is longer than your Formamorph AI window." in the middle of a game (bug 286). Every tier sees it, every day, across many accounts.

- The client and the server count a prompt's tokens in two different ways.
  - The client counts the content of the story history at 4 characters per token, against the window less the server's margin, less the output reserve, less its own 5% margin. It leaves out tools, the current user turn and what the request layer adds to the system prompt.
  - The server counts the JSON of the upstream messages plus tools, after its own message reduction, at the admin's token ratio. It refuses when that estimate passes the window plus the margin. The window is a prompt window: output is not part of the check.
- Over the last week's settled calls, the server's estimate averaged about 1.45× the real prompt tokens. A tier holds noticeably less real text than its advertised window.
- Only narration history and the thinking planner band trim to a window. Help holds its story so far to a fixed size. Every other pass sends what it builds.
- On a 413 nothing retries. The player gets an error toast with a Report button.

The token ratio is being raised now as an admin setting, which narrows the gap. The counts still disagree, so refusals near the edge remain.

## Solution

Right before each hosted send, the client counts the request exactly as the server does. When the request is over the window, the pass rebuilds its trimmable part with a smaller budget until it fits. When the parts that are never trimmed do not fit, the client sends nothing and tells the player the world's prompt is too long for their tier. When the server still refuses for the window, the client uses the server's own estimate to trim once more and retries once.

## Rulings

- **Q1.** The client fits hosted prompts to the full `window`. The server margin is a tolerance for drift between the two counts, not a budget the client keeps free. Because the window is prompt-only, the hosted budget does not subtract the output reserve or the banding's own 5% margin.
- **Q2.** On a 413 `window_exceeded`, the client trims once more and retries once, only when the new prompt is smaller. The refusal carries the server's estimate and ratio, so the client knows how far over it was.
- **Q3.** When the fixed parts alone (system prompt, world text, tools, the current turn) exceed the window, the client sends nothing. It shows a can't-fit message with no Report button. Authored content is never cut silently.
- **Q4.** Dense scripts (Chinese, Japanese, Korean) undercount at the shared ratio. Out of scope; recorded below.
- **Q5.** The client measures the final request body as the server measures it: the same message and tool reduction, the JSON of messages and tools, and the ratio the server sends in the **Hosted state**.
- **Q6.** Every hosted call gets the pre-send check. Passes with a trimmable part (narration, thinking, help) rebuild it smaller. Every other pass gets Q3's can't-fit outcome instead of a 413.
- **Q7.** The server records the prompt type on each `window_exceeded` refusal.
- **Q8.** A per-model context length guard on the server is out of scope; recorded below.
- **Q9.** Each tool round runs the same check. It trims again when it can, and ends with the can't-fit outcome when it can't. Tools that already ran keep their results.
- **Q10.** The can't-fit message links to the Formamorph AI tiers. A player whose tier has no larger window gets the message with no link.
- **Q11.** The margin stays as the admin set it. It is revisited with Q13's data.
- **Q12.** A background pass that can't fit shows the message the first time in a session, once per pass type. After that, the pass skips quietly for the rest of the session.
- **Q13.** The server's daily Summary shows window refusals by prompt type, so the status page carries them.

## User Stories

1. As a Supporter, I want a long game to keep running on Formamorph AI, so that I never hit a window error my tier should hold.
2. As a Supporter, I want the window my tier advertises to hold that much real text, so that I get what I pay for.
3. As a Supporter, I want older story history condensed or dropped before a request fails, so that the turn still runs.
4. As a Supporter, I want a refused call retried once with a smaller prompt, so that a small miscount never reaches me.
5. As a Supporter, I want a plain message when my world's fixed prompt is too long for my tier, so that I know the cause is the world, not a crash.
6. As a Supporter on a tier with a larger one above it, I want that message to link to the tiers, so that I can find a bigger window.
7. As a Supporter on the largest window, I want that message without an upgrade link, so that it does not offer what I already have.
8. As a Supporter, I want no Report button on the can't-fit message, so that I do not file a bug for a known limit.
9. As a Supporter, I want a background pass that can't fit to tell me once, so that I know why stats, locations or milestones stopped, without a message every turn.
10. As a Supporter, I want the help window to fit its request too, so that a long game never breaks Help.
11. As a world author, I want the World Editor's description and image passes to say when they can't fit, so that I see the cost of my lore.
12. As a Supporter, I want a tool round that grows the prompt to trim again, so that a long tool loop finishes.
13. As a Supporter, I want my authored world text never cut without notice, so that the narrator always sees the whole world.
14. As the owner, I want the client's count and the server's count to agree, so that refusals only mean a real overflow.
15. As the owner, I want one set of example bodies with their counts, checked by both repos and pinned so a one-sided change fails, so that the counts cannot drift silently.
16. As the owner, I want each window refusal to record its prompt type, and the daily report to show it, so that I can see which pass needs its own trimmer.
17. As the owner, I want the margin to stay a drift tolerance, so that I can tune it from refusal data.
18. As the owner, I want clients already shipped to keep working, so that the server change is safe to deploy first.
19. As the owner, I want a change of the admin token ratio to reach clients through the Hosted state, so that a tuning needs no release.
20. As the owner, I want window refusals per day to drop to near zero after the release, so that I know the fix worked.

## Implementation Decisions

**Server (FormamorphServer)**

- **Hosted state.** It carries the admin token ratio next to the window and the margin, in the ready state and in the null state. It also says whether a tier with a larger window exists above the account's. Both fields are additive; shipped clients ignore them (their state parser picks known fields only).
- **Window refusal body.** A `window_exceeded` refusal adds the server's estimate and the ratio it used, next to the window. The message is unchanged.
- **Refusal prompt type.** Window refusals record the prompt type from the request header, through the refusal path. A new schema step adds the prompt type column with an empty-string default and rebuilds the refusal totals' unique key to include it. None is stored as the empty string, never NULL, so the upsert keeps merging. The server's prompt type list gains `narratedMove`, which is missing today.
- **Daily Summary.** It adds window refusals by prompt type for the day.
- The window check itself does not change.
- **Contract names (ticket 01 ruling).**
  - State: `tokenRatio` reads the admin ratio in every state, null when unset. `largerTier` is a boolean when the account has a tier (owned or unconfirmed-held), else null. It is true only when a higher-ranked tier has a strictly larger configured window; the top tier is always false. It is also false when the account's own tier has no configured window (the state is then `paused`).
  - The `window_exceeded` body: `estimatedPromptTokens` and `tokenRatio` beside `window`.
  - Only `window_exceeded` refusals record the prompt type. Every other code stores the empty string.
  - The daily Summary: each day gets `windowRefusals: [{ promptType, count, accounts }]`, with `promptType` null for none and the field null past retention. The existing `refusals` list is unchanged.
  - Fixture: `tests/fixtures/hostedWindowFit.json`, shaped `{ ratio, bodies: [{ name, body, estimate }] }`. `body` is the client request; the server runs it through its upstream body builder with a fixed config. The pin is the sha256 of the raw bytes, and `.gitattributes` marks the file `-text` in both repos so a CRLF checkout cannot change the hash.

**Client**

- **One hosted prompt counter.** A deep module takes a final request body and the Hosted state's ratio and returns the server's estimate. It applies the server's message reduction (role, content, name, tool calls and tool call id; text parts only; echoed reasoning dropped) and tool reduction (name, description, parameters, strict), then counts the JSON of both. It knows nothing about passes.
- **The check lives at the one choke point every hosted call passes:** the stream request that sends a built spec. Transport passes, help, the single-text callers (help intent, help picks, summaries, description bridge, image prompt) and every tool round go through it.
- **Trimming is a rebuild, not a drop.** The stream spec may carry a fit callback. Given how far over the window the body is, it rebuilds the pass's trimmable part with a smaller budget and returns a new body. The builders already take a budget: narration's banded history, thinking's planner band, help's story so far and earlier exchanges. A spec without a fit callback is all fixed. The check calls the callback until the body fits or the trimmable part is empty.
- **Can't-fit is a distinct outcome**, not a server refusal and not a crash. It shows as a plain toast, never through Error Details, so it has no Report button. The toast names the estimate and the window (Q14), with Open in World Editor in game (Q15) and See Tiers on Patreon when a larger tier exists. The game, Help and the World Editor each raise the same toast for their own passes. Background passes follow Q12. A repeat can't-fit of the same form replaces the open toast, so its numbers stay current. The copy is catalog keys, written from a facts list per the Writing Guide.
- **Can't-fit details (ticket 02 ruling).**
  - The tier link goes to the Patreon page (no tiers page exists); its label names Patreon.
  - With no window known (null state, unavailable, not loaded), the check is skipped and the server judges.
  - Can't-fit when the estimate is over the window; an estimate equal to the window sends.
  - A tool round that would go over fails before it sends. Tools that already ran keep their effects and their rounds stay in the AI context viewer; the pass commits nothing.
  - Help raises the same plain toast. Background passes key the once-per-session rule by request type, for the page load. A foreground pass shows it every time.
  - Between tickets 02 and 03, calls between the window and window plus margin become can't-fit. Ticket 03 lands before any release.
- **Fit details (ticket 03 ruling).**
  - On Formamorph AI every pass reads the full window. No hosted budget subtracts an output reserve or the 5% margin: narration, its rehydrate cap and the planner band alike.
  - Narration's rebuild drops the most recent verbatim turns last, before can't-fit. Player memory notes stay fixed.
  - Help drops earlier exchanges oldest first, then shrinks the story so far.
  - Thinking with no planner band has no fit callback and is fixed.
  - A rebuild in a tool loop keeps earlier rounds' assistant and tool messages and rebuilds only the base history; later rounds keep the trimmed base.
- **Can't-fit message (owner rulings Q14–Q16, ticket 05).** The ticket 02 copy is too long for a toast and blames "the world" being long, which reads wrong.
  - **Q14.** The toast names the numbers, matching the Test Bench readouts. On turn one: "The opening turn for this world needs ~18,400 tokens. Your Formamorph AI window holds 16,384." Later: "A turn at Old Mill needs ~18,400 tokens. Your Formamorph AI window holds 16,384." The figures are the request's estimate and the window; the place is the player's current location. Final wording follows the Writing Guide from these facts.
  - **Q15.** An Open in World Editor button opens this world's Test Bench at the matching instrument: Opening on turn one, AI Context at that location later. The Patreon tier button stays when a larger tier exists.
  - **Q16.** This is ticket 05, blocked only by 02. It lands before any release.
  - **Ticket 05 ruling.** Every in-game pass gets the turn form and the button. Help and the World Editor's own passes get a neutral form with the same two numbers and no button. Turn one means no committed turn yet. With no location, the neutral sentence shows with the button, and AI Context opens with no location. The editor opens as the existing in-game Edit World dialog on the Bench. Only the location seeds the lens, never the persona, and play never writes it into world data. The copy holds no next-step text; the buttons carry the actions. A location the world does not author (found in play) counts as no location: neutral sentence, button kept. With no location the request aims nothing; the lens seeds as usual. The window sentence says "context window" and the neutral form says "This prompt needs…".
- **Retry details (ticket 04 ruling).** "Smaller" means the rebuilt body's estimate at the refusal's ratio is strictly below the sent body's at that ratio. A retry needs all of `window`, `estimatedPromptTokens` and `tokenRatio` in the refusal. The first refusal is noted on the session but never shown; only the final outcome surfaces. The retry takes a fresh turn claim and skips a second pre-send check. It emits its own request debug event, and the AI context capture shows the retried messages.
- **The retry** lives per send in the stream request, so it never stacks with the schema fallback. On a 413 `window_exceeded` it takes the estimate and ratio from the refusal, calls the fit callback with that overage, and resends once when the body got smaller.
- **Hosted narration budget.** The banding takes the full window and skips the output reserve and its 5% margin on Formamorph AI. Other endpoints keep today's budget.
- Without a ratio in the Hosted state (a server not yet deployed), the counter uses the default ratio of 4 characters per token.
- A dev-route or hosted sample shows the can't-fit message in both forms.
- A changelog fragment covers the player-facing fix.

## Testing Decisions

- Tests drive external behavior: what is sent, what is reported, what the server records. No test reads the counter's internals or restates its formula.
- **Shared fixture (contract test).** One file of request bodies with their expected estimates.
  - The server runs each body through its upstream body builder and its prompt count, and checks the expected estimate.
  - The client runs each through its counter and checks the same.
  - Both repos pin the fixture's content hash in their test. A change to the fixture on one side fails that side's test until the pin changes, and the pin is the reminder to change the other repo in the same unit.
- **Client stream request** (prior art: the fake proxy in the hosted request transport tests):
  - a body over the window calls the fit callback and sends one that fits;
  - fixed parts over the window send nothing and report can't-fit;
  - a 413 `window_exceeded` trims with the refusal's estimate and retries once, only when smaller;
  - a second 413 surfaces the refusal; a rate-limited retry surfaces that;
  - a tool round over the window trims again, or ends with can't-fit;
  - without a ratio in the state, the count uses the default.
- **Guards must bite.** Each guard is shown failing with its bug put back: count without tools, fit to window minus margin, keep the output reserve on hosted, retry when not smaller.
- **Server** (prior art: the hosted state, refusal and summary tests): the state carries the ratio and the larger-tier flag; a window refusal carries the estimate and ratio and records its prompt type; two refusals of one type on one day merge; the daily Summary shows them by type.
- **Surfaces:** the can't-fit message in game, in Help and in the World Editor, with and without the tier link; a background pass shows it once a session.

## Acceptance

- Window refusals per day, from the daily Summary, drop to near zero for clients on the release, by prompt type.
- No Formamorph AI bug report shows a raw `window_exceeded` from a client on the release.

## Out of Scope

- **Dense-script undercount (Q4).** Calibrating from the real prompt tokens the upstream usage frame already carries, or a ratio per language.
- **Model context length guard (Q8).** Refusing a prompt above the served model's real context, for direct API callers.
- New trimmers for passes beyond narration, thinking and help. Q13's data decides whether any pass needs one.
- Trimming the system prompt, lore or world text.
- Changing the margin or the ratio in code; both stay admin settings.

## Further Notes

- Deploy the server first. Shipped clients ignore the new state and refusal fields.
- The admin token ratio was a placeholder from the Formamorph AI launch, meant to be tuned from the recorded real prompt tokens. Raising it changes the usage report's cost to reserve ratio from that day on.
- A refused call already holds a per-minute slot on the server, so the retry can be rate limited. The retry never adds a turn call, because a refusal opens no usage row.
- Bug 286 is the tracker report for this effort.
