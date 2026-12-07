# 02: Client Counter and Can't-Fit

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high because it has a `For you:` line (the can't-fit copy) and changes the one stream choke point every hosted call passes; Opus is the default.

## What to build

A Formamorph AI request that is over the window never reaches the server. The player sees a plain can't-fit message instead of a raw 413.

- **Hosted state:** the client reads the ratio and the larger-tier flag. Without a ratio it uses 4 characters per token.
- **Counter:** a deep module that takes a final request body and the ratio and returns the server's estimate, with the server's message and tool reduction. It passes ticket 01's fixture, copied byte for byte with the same hash pin.
- **Pre-send check:** at the stream request that every hosted call passes, transport passes, Help, the single-text callers and each tool round included. A body over the full window is not sent.
- **Can't-fit outcome:** a distinct outcome, shown as a plain toast with no Error Details and no Report button. It links to the Formamorph AI tiers when a larger tier exists, and has no link otherwise. Game passes show it in game, Help in its own surface, the World Editor's passes in the editor. A background pass shows it the first time in a session per pass type, then skips quietly. The copy is a new catalog key written from a facts list per the Writing Guide.
- **Dev route:** shows the message with and without the tier link.
- A changelog fragment for the player-facing fix.

## Acceptance criteria

- [ ] The counter passes the shared fixture, and the client test fails when the fixture changes without the pin.
- [ ] A hosted body over the window sends nothing and reports can't-fit; one at the window sends.
- [ ] Without a ratio in the state, the count uses 4 characters per token.
- [ ] A tool round over the window ends with can't-fit and keeps the results of tools that already ran.
- [ ] A Help request and a single-text call over the window report can't-fit.
- [ ] The message shows the tier link with a larger tier, and no link without one; it has no Report button.
- [ ] A background pass shows the message once per session per pass type, then skips quietly.
- [ ] Each guard bites: count without tools, and the over-window test goes red; fit to window minus margin, and the at-window test goes red.
- [ ] Frames `.scratch/frames/cant-fit-link.png` and `.scratch/frames/cant-fit-no-link.png`, light and dark, at 1280 wide.

For you: read the can't-fit copy in game and in Help (dev route), and check that it says what to do.
