# 11: Stat And Trait Facts

Status: ready-for-agent
Blocked by: 07, 09, 10
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. Many fields, but each has a clear source and an exact-text test.

## What to build

An author asks how far the AI can move a stat, what a threshold means, why a trait cannot be picked, and what uses it.

- **Stat:** the four limits on what the AI can change, each descriptor's threshold with its unit, Placeholder pins on a descriptor, and morph and color bindings.
- **Trait:** morph and color pins, Placeholder pins, and "used by": each Condition that names the trait, and each item and trait row that gives it.
- **Groups:** a stat's or trait's page holds its group's AI description, pick limits and members. A group gets no page. This includes the groups that an entity owns.

Spec: Q7; New pages (no page of their own); stories 30 to 33, 35.

## Acceptance criteria

- [ ] Each fact above is on its page under its tab, with exact-text tests
- [ ] A descriptor at 50 reads as 50% or 50 points, as the editor shows it
- [ ] A trait page lists every Condition and row that names the trait, with a count when cut
- [ ] The temporary skips for ticket 11 are gone
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
