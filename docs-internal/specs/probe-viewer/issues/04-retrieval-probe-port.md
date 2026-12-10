# 04: Retrieval Probe Port

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium, the default: a port with a known result to reproduce. The `.scratch/nanogpt/` capture and scorer are the example, and its recorded numbers check the result.

## What to build

The retrieval test becomes a tracked probe that writes run records during capture (Q11, Q15).

- **Capture driver.** It plays a world through the real app on the cloud default endpoint with a scripted action list (null takes the first suggested choice). It drops the NanoGPT routing workaround and keeps no NanoGPT reference. It writes each turn's full narration request and reply as it happens, so nothing depends on the 50-turn debug log.
- **Scorer.** It uses the keys: names, pronoun, meaning (entity/location cosine, 0.39, cap 1), semantic lore (the real matcher), and recall. Per labeled turn and arm, it writes a record with these metrics: in prompt, pre-fetched, missing, noise, needed (primary: pre-fetched plus in prompt over needed). It also writes evidence: each needed record's section span in the request, and each fetched record with its key.
- **Case files**, committed beside the other baseline cases:
  - the Emberwatch and Vane Hollow action scripts, in name and role-word form
  - the pre-registered labels
  - the blind choice labels
- **Probe skill.** New and edited probes write run records through the shared writer, and every probe report links its run in the viewer (Q16). The skill file sits outside git, so edit it in the main checkout and say so in the landing.
- An npm script for the probe, and a changelog fragment (🛠️).

## Acceptance criteria

- [ ] A 60-turn capture of each world writes a run that the viewer opens, with full request and output for every scored turn.
- [ ] The scored numbers reproduce the recorded ones within cloud drift: locations by name scan about 11 of 14, and role-word lore in prompt about 26 of 48. Report both.
- [ ] Every evidence span in a record points at text that contains the record it names.
- [ ] No file of the probe names NanoGPT.
- [ ] The probe skill states the record and run-link rule.

For you: open one Emberwatch run in the viewer and check that `emberwatch#4` shows what the prototype showed.
