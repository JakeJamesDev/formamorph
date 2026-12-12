# 01: Save The AI Test Control

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because a wrong answer key or a lost control body hides from the gates, and no later ticket can save the control again once the pages change.

## What to build

The world-question probe can ask about an open item that the question does not name. It gets the questions for this whole effort, with their answer keys, and the request bodies that the app sends for them today.

- **Open screen:** an editor case can set an open Surface and a focus.
- **Cases:** three different questions for each of the 14 fact groups in the spec's Testing Decisions. Two more groups, also three questions each, run with an item open: questions about the app, and questions about another item.
- **Test worlds:** use the bundled worlds where they hold the fact. Where none does, add a small fixture world for the probe only. Do not edit a bundled world.
- **Control arm:** the bodies from the build before this effort, saved to a tracked fixture file with the commit they came from. A run sends them in the same batch as the live arm. A library case saves what the app sends today, which is no world.
- **Scoring:** a pooled score and a score per group, with the Q8 bar. The "not listed" group passes when the answer does not claim "none" for a fact the page leaves out.

Some focus kinds do not exist in the app yet. Their cases name the item's kind and id, and the later ticket that adds the kind connects them. The saved body is what the app sends today with that panel open.

This ticket changes no app behavior.

Spec: Q8; Testing Decisions, World-question probe.

## Acceptance criteria

- [ ] Each of the 14 groups has three questions, and no question names the open item
- [ ] The two extra groups have three questions each, with an item open
- [ ] Each case has a fixed answer key, and a test checks each key against its world's own data
- [ ] The control bodies are in the repo with their commit, and the control arm sends them unchanged
- [ ] The report gives the pooled score, each group's score, and pass or fail against the Q8 bar, with tests for each side of the bar
- [ ] A smoke run on the default cloud model finishes with one run per question, and its scores are in the ticket
