# 01: Measure the Real Idle Share

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk: a read-only query over the hosted server and one number into the spec; no code or prompt text changes.

## What to build

The saving from Item Pick depends on how many real turns are idle for the Inventory pass (spec Q3). Find the share of real Inventory calls on Formamorph AI that recorded no item or money change, and report it to the spec session.

- Read what the hosted server stores about Inventory calls, over `ssh formamorph-api` (staff access; never ask for a token). Prompt type, prompt and completion tokens per call are the likely fields.
- If the server keeps no reply text, a completion-token cutoff may separate an empty reply from one with operations. Check that cutoff against the probe's own replies before using it (an empty schema reply is a handful of tokens).
- Report the share overall and per world where the data allows, over a stated date range and call count.
- The probe's break-even is about 34% idle. The case set is 50% idle.

## Acceptance criteria

- [x] The idle share, its date range, call count and method (field or cutoff) are sent to the spec session in one message, for the spec's Further Notes. Sent: about 88% of 28,040 calls, 2026-11-18 to 2026-12-18, `output_tokens` cutoff.
- [x] If the stored data can't tell an idle call from a changed one, the message says what the server stores and what it would take to measure, and ticket 02 stays blocked for a ruling. Not triggered: the cutoff separates them (86.2% to 88.1% across cutoffs of 15 to 34 tokens). The message also says no world field is stored.
- [x] No account, user or world identifier from production goes into any tracked file or the message; numbers only. Only counts and shares were sent.

For you: if the share is below about 34%, decide whether Item Pick goes ahead.

## Landed

Read-only measurement: no code changed. The spec session ruled that ticket 02 moves the probe and scorer into the harness.

**Not verified**
- Per-world idle share: the server stores no world field.
- The 526 calls of 16 to 34 output tokens: not classified, they move the share by under 2 points.

**For you**
- The share is about 88%, above the 34% break-even. Decide whether Item Pick goes ahead.
