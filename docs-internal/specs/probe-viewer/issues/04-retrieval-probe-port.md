# 04: Retrieval Probe Port

Status: done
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

- [x] A 60-turn capture of each world writes a run that the viewer opens, with full request and output for every scored turn. (Live runs `retrieval/2026-12-10T22-04-26-117Z` Emberwatch, 48 records, and `…22-04-26-740Z` Vane Hollow, 52 records; a scripted Playwright load opened both, listed 24 and 26 cases and read both arms' request and output.)
- [x] The scored numbers reproduce the recorded ones within cloud drift: locations by name scan about 11 of 14, and role-word lore in prompt about 26 of 48. Report both. (Live, both worlds summed: locations by name scan 11 of 14; role-word lore in prompt 25 of 48. Re-scoring the prototype's own captures gives 11 of 14 and 26 of 48 exactly.)
- [x] Every evidence span in a record points at text that contains the record it names. (Read per the spec ruling: in-prompt spans hold the record's text, fetched spans mark the name, pronoun or action that fetched it, missing records have no span. The probe re-checks every run: 134 and 113 spans, 0 bad. `retrievalScore.test.ts` covers each span kind.)
- [x] No file of the probe names NanoGPT. (grep over the probe, scorer, tests, case files and npm script: no hits.)
- [ ] The probe skill states the record and run-link rule.

## Landed

**Not verified**
- The probe skill text: a hook blocks ticket sessions from editing `.claude/skills/probe/SKILL.md`. The exact text to add is below, for the user to paste. The spec session applied it on 2026-12-10.

**For you**
- For you: open one Emberwatch run in the viewer and check that `emberwatch#4` shows what the prototype showed. (Use `retrieval/2026-12-10T22-33-17-592Z`, the final-code re-score of the live run. Frame: `.scratch/probe-viewer-04/frames/retrieval-2026-12-10T22-33-17-592Z.png`.)

**Open follow-up**
- The blind choice labels are committed as a record of the prototype only (`retrieval-choice-labels.json`, each with its labeled action). New runs have no choice arm until a relabel step exists.

**Probe skill text (Q16)**, for `.claude/skills/probe/SKILL.md`, after "The probes" table and before "Protocol for a prompt change":

```markdown
## Run records and the run link (required)

- **A new or edited probe writes run records** through the shared writer, `testing/baseline/harness/runRecord.mjs`: `openRun(header)` at the start, then `run.write(record)` as each case finishes, never rebuilt after the run. The header declares the arms, the metrics (label, explain, `better`, one `primary`) and the evidence legend. Each record carries the full request messages, the output, the metric values and evidence spans by offset. Unedited probes adopt it when they are next edited.
- **Every probe report links its run in the viewer.** Start it with `npm run probe-viewer` (or the launch entry) and give the run's URL next to the numbers. Numbers without the run behind them are not a report.
- Point the user at cases with stars (`stars.json` in the run folder); export the run as one file when the user is away.
```

And one row for "The probes" table:

```markdown
| `retrieval-probe.cli.ts` (`npm run probe:retrieval -- --world emberwatch`) | Per labeled turn: needed records already in the narration prompt, and what each pre-turn key (names, pronoun, meaning, semantic lore, recall) would fetch | Writes a run record per world; `--tally <run dirs>` sums runs, `--rescore <run dir>` re-scores a capture log |
```
