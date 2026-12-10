# Spec: Probe Viewer

Status: done
Status note: Closed 2026-12-10. Tickets 01 to 04, last landing c2aec9ef0. Review: spec text corrected; 2 fixes landed (1ee763fa4, a5d8355c2); 4 gaps deferred to the backlog. Gates green on 2026-12-10.
Spec session: probe-viewer — spec

## Problem Statement

Prompt probes report numbers, not evidence. The user cannot see the prompt a probe sent, the output it got back, or why the scorer counted a hit or a miss. So every probe result has to be taken on the agent's word, and a wrong scorer or a wrong label stays hidden.

Each probe writes its own ad-hoc output, so nothing can show it in one place. Some probes rebuild their data after the run, and lose outputs that the app's 50-turn debug log has already dropped.

## Solution

A **Probe Viewer**: one shared run record that probes write while they run, and one dark-mode page that shows any run.

- The page lists every run, newest first. Each run has its own URL.
- A run shows its cases, with each arm side by side, or as tabs in a narrow window.
- For each arm the page shows the input, the metrics, the evidence, the output, and the request split into sections. Each section has a word diff against the other arm and a measured token count.
- The probe declares its metrics, so every number has a tooltip that says what it is and whether higher or lower is better.
- Evidence highlights the exact text that the scorer matched.
- Cases sort by the gap between arms, worst first or best first.
- The agent can star cases with a reason, and a filter shows only the starred ones.
- An export bakes one run into a single self-contained file, which the agent publishes as a private page when the user is away.

The retrieval test from the Fact Ledger work becomes the first tracked probe that writes run records. The probe skill then requires new and edited probes to write them, and every probe report to link its run.

## Rulings

Settled with the user on 2026-12-10 in the grill, after a throwaway prototype on the retrieval runs.

| # | Ruling |
|---|---|
| Q1 | The viewer lives beside the probes in the baseline testing folder. Run records go to the gitignored runs folder |
| Q2 | A standalone HTML/JS page with no build step, served by a small static server from an npm script and a launch configuration entry. It does not depend on the app |
| Q3 | Each probe declares its metrics in the run header: label, explanation, good direction, and which metric is primary for sorting. The viewer hard-codes no probe |
| Q4 | Token counts come from the cloud default endpoint: each distinct text is measured once (`max_tokens` 1, minus an empty-message baseline) and cached by content hash |
| Q5 | A shared writer module records the run while the probe runs. The viewer server measures tokens the first time a run is opened |
| Q6 | Evidence is a message index (or the output), start and end character offsets, a label from the probe's legend, and an optional note |
| Q7 | The A/B diff is a word diff per section. System prompts split at their `##` headings. Other messages pair by position. Unchanged sections collapse |
| Q8 | Arms sit side by side when the window is wide. Below about 1200px they become tabs at fixed positions |
| Q9 | Stars live in a sidecar file per run: case, optional arm, reason. The star filter ignores the arm picker |
| Q10 | An export command writes one self-contained HTML file per run. The agent publishes it as a private artifact page when the user is away or asks |
| Q11 | The retrieval test is the first probe to write run records |
| Q12 | The home page lists every run, newest first, and each run has its own URL |
| Q13 | The run header carries full provenance: probe, git commit plus a dirty flag, a hash of each prompt text used, model and endpoint, sampler settings, arm descriptions, label file and date |
| Q15 | The retrieval port includes the capture driver (without the NanoGPT routing workaround), the scorer with its keys, and the action scripts and labels as committed case files, including the blind choice labels |
| Q16 | The probe skill requires new and edited probes to write run records, and every probe report to link its run in the viewer |
| Q17 | Blind judging is out of scope. The record keeps stable case ids and paired arms for it |
| Q18 | Vitest covers the pure parts through one seam (Testing Decisions). A scripted Playwright load that reads the DOM checks the page once per ticket |
| Q19 | The effort is called Probe Viewer |
| — | Dark mode only. Every data point has a hover tooltip |

## User Stories

1. As the user, I want to see the exact request a probe sent, so that I know what prompt was tested.
2. As the user, I want to see the exact output each arm got back, so that I can judge it myself.
3. As the user, I want to see the best, worst and median cases first, so that I read the few cases that matter instead of all of them.
4. As the user, I want two arms of the same case side by side, so that I can compare them directly.
5. As the user in the narrow Browser pane, I want arms as tabs at fixed positions, so that switching arms never moves what I click.
6. As the user, I want each prompt section to show a word diff against the other arm, so that I can see what changed between arms at a glance.
7. As the user, I want unchanged sections collapsed, so that a 20,000-character prompt stays scannable.
8. As the user, I want token counts per section and per request, so that I can see what each part costs.
9. As the user, I want token counts measured on the model most players use, so that the numbers match real cost.
10. As the user, I want a tooltip on every metric that says what it measures, so that I don't have to guess what a number means.
11. As the user, I want each tooltip to say whether higher or lower is better, so that I can read a result without asking.
12. As the user, I want evidence highlighted in the exact text the scorer matched, so that I can check the scorer's claims.
13. As the user, I want role words and paraphrases highlighted too, not only names, so that evidence matches what the scorer really saw.
14. As the user, I want the agent's starred cases marked, with the reason, so that I know what the agent wants me to look at and why.
15. As the user, I want a filter that shows only starred cases across all arms, so that I can go straight to them.
16. As the user, I want a list of all runs, newest first, so that I can find any run.
17. As the user, I want each run to have its own link, so that the agent can send me straight to it.
18. As the user, I want each run to show its provenance, so that I know which commit, prompts, model and samplers produced it.
19. As the user, I want to know when a run came from a dirty working tree, so that I don't mistake an uncommitted prompt for the committed one.
20. As the user, I want the viewer in dark mode, so that it matches how I work.
21. As the user away from the PC, I want a run as a private page I can open on another device, so that I can review results remotely.
22. As the user, I want the viewer to start from one command and a launch entry, so that it opens in the Browser pane without setup.
23. As the agent, I want a shared writer that probes call during the run, so that no output is lost to a short debug log.
24. As the agent, I want the probe to declare its metrics and legend, so that the viewer works for any probe without changes.
25. As the agent, I want to add stars after reading a run without rewriting its records, so that I can point the user at what I found.
26. As the agent, I want the retrieval test tracked and writing records, so that the context-selection work can use it with the viewer.
27. As the agent, I want the retrieval cases (action scripts and labels) committed, so that a rerun uses the same labels.
28. As the agent, I want the probe skill to require records and a run link, so that I never report numbers without the run behind them.
29. As a developer, I want the pure parts covered by unit tests in the gates, so that the record shape and the diff stay correct.
30. As a developer, I want a run record shape that keeps stable case ids and paired arms, so that blind judging can be added later without a new format.
31. As a developer, I want token counts cached by content hash, so that opening a run again makes no network calls.
32. As a developer, I want the viewer to run without the app, so that tooling breaks never block the game and the reverse.

## Implementation Decisions

- **Run record.** A run is a folder in the gitignored runs folder. It holds:
  - a run header file: provenance (Q13), the arms with descriptions, the metric declarations (Q3) and the evidence legend
  - one JSON Lines file of records
  - an optional stars sidecar (Q9)
  - a token cache that the viewer server fills
- **Record shape.** One record per case and arm. It holds:
  - the stable case id and the arm
  - the input (for example the player action)
  - the full request messages
  - the output
  - the metric values
  - the evidence list
  
  The prototype's draft, trimmed to the decision-rich parts:

  ```
  record: { case, arm, input, request: { messages }, output, metrics: { <id>: number|null }, evidence: [
    { target: 'request' | 'output', message?: number, start, end, label, note? } ] }
  header: { probe, date, commit, dirty, dirtyFiles, prompts: { <name>: hash }, model, endpoint, samplers, labels,
    arms: [{ id, description }], metrics: [{ id, label, explain, better: 'higher'|'lower'|'none', primary? }],
    legend: [{ label, explain, tone }] }
  stars: [{ case, arm?, note }]
  ```
- **Run folder.** A run is a folder per probe and start time inside the runs folder, holding `run.json` (header), `records.jsonl`, `stars.json` and `tokens.json`. The viewer ignores the older flat files already in the runs folder (ticket 01 ruling).
- **Shared writer.** A harness module that a probe opens with its header and then feeds records as cases finish. It writes as it goes, so a crashed run keeps what it already wrote. It computes the prompt hashes, the git commit and the dirty state itself. `dirty` is true when a tracked file differs from HEAD (untracked files are ignored), and `dirtyFiles` lists those files, because the shared checkout is almost always dirty from peer sessions (ticket 01 ruling).
- **Sample run.** One fixture module writes a small two-arm run through the writer, with one case missing an arm. Tests write it into a temp folder. A `--sample` flag on the viewer's npm script writes it into the runs folder (ticket 01 ruling).
- **Viewer server.** A small static server started by an npm script and a launch configuration entry. It serves the page and lists the runs. On the first open of a run, it measures token counts for each distinct section and output with the cloud default endpoint (Q4), before it answers the run request. It sends 6 requests in parallel with 3 retries each, and caches the counts by content hash with the empty-message baseline. A text that still fails shows "?" and is measured again on the next open. The page shows a measuring state meanwhile (ticket 01 ruling).
- **Run loader.** A pure module that turns a run folder's files into what the page shows:
  - cases grouped with their arms
  - request sections (system prompts split at `##` headings, other messages paired by position)
  - per-section word diffs between paired arms
  - evidence placed by offset
  - sort orders by the primary metric: largest gap between arms, worst, best
  - star placement
  
  The page and the export both use it.

  Comparison rules (ticket 02 ruling):
  - Each arm diffs against the first declared arm, the control. System sections pair by message index and heading, and other messages pair by index. A section in one arm only shows as wholly inserted or removed. When a case has no control record, its first declared arm that exists acts as the control for that case.
  - Each column marks only its own differing words: removed in the control, inserted in the other arm. Unchanged sections collapse unless they hold evidence.
  - "Gap" is the spread of the primary metric across arms. "Worst" and "best" rank each case by its worst or best arm, and they are off when the metric's `better` is `none`. Cases missing an arm or a value sort last.
  - Overlapping evidence splits into segments whose hover lists every label. A label not in the legend gets the neutral tone.
- **Page.** Dark only.
  - The home page shows the run list. A run view has a case list that never moves on selection, and arm columns that become tabs below about 1200px (Q8).
  - Every metric, legend entry and size has a tooltip built from the header's declarations.
  - Collapsed sections show their token counts. Evidence highlights by offset in both the request and the output.
- **Export.** A command that writes one run as a single self-contained HTML file. Repeated prompt text is stored once and referenced, as the prototype did, to keep the file small. The agent publishes it as a private artifact page (Q10).
  - Ticket 03 rulings:
    - The export is an `--export <run id> [--out <file>]` flag on the viewer script. Its default output is `export.html` in the run folder.
    - The export fills the token cache first, as opening the run does. It opens straight to that run, with working sorts, star filter and tabs, and no run list.
    - The size check compares the export's stored request text (each distinct section once) with the sum of the records' request text, and needs it under half. A shared system section appears once in the file. Page code, outputs, metrics and the token cache are fixed overhead outside the check.
- **Stars (ticket 03 ruling).**
  - A writer helper adds a star to `stars.json` without touching the records, and a `--star <run id> <case> "<reason>" [--arm <id>]` flag on the viewer script calls it.
  - A case row gets one ★ when any star hits it. The reasons show above the case, and an arm-specific reason is prefixed with its arm, whose column or tab also gets a ★.
- **Retrieval port (Q15).** These move into the tracked baseline testing area:
  - the capture driver that plays a world through the real app on the cloud endpoint, without the NanoGPT routing workaround
  - the scorer with its keys (names, pronoun, meaning, recall)
  - the Emberwatch and Vane Hollow action scripts in name and role-word form, the pre-registered labels and the blind choice labels
  
  The capture writes records during the run, with metrics for in prompt, pre-fetched, missing, noise and needed, plus evidence for each record.

  Ticket 04 rulings:
  - One run per world. The run plays the names capture and then the roles capture, with arms `names` and `roles` and cases `<world>#<turn>`. Each labeled turn is scored as soon as it goes idle.
  - A raw turn log in the run folder lets a `--rescore` pass write a new run without replaying.
  - The blind choice labels fit only the choice actions of the prototype captures. A new capture writes different actions, so they are committed as a record of the prototype. The choice arm stays out of new runs until a relabel step exists.
  - The recall key is the real lexical `recallMatches`, top 5 over earlier digests. The prototype's mention key is dropped.
  - Evidence spans by record state:
    - An in-prompt record's span contains its text.
    - A fetched record's span marks the action text that fetched it: the matched name, the pronoun, or the whole action for the meaning, lore and recall keys. Its note names the record and its keys.
    - A missing record, which no key fetched, gets no span and is listed in the record only.
- **Probe skill (Q16).** The skill states that a new or edited probe writes run records through the shared writer, and that each probe report links the run in the viewer.

## Testing Decisions

- A good test writes a run the way a probe does, loads it the way the page does, and asserts on what the page would show. It never inspects the writer's files or the loader's internals directly.
- **One seam: the run loader**, fed by the shared writer. Tests cover:
  - cases group with their arms, and a case missing an arm still shows
  - system prompts split at their headings, and other messages pair by position
  - the word diff marks inserted and removed words, and an unchanged section reports no change
  - evidence lands on the right text by offset, in the request and in the output
  - the gap, worst and best sorts follow the declared primary metric and its direction
  - a star with no arm marks every arm of its case, and the star filter is independent of the arm choice
  - provenance in the header round-trips, including the dirty flag
- Guards must bite: each sort and diff test fails when its rule is reversed.
- Prior art: the score tests beside the probes in the baseline testing harness (for example the focus classifier score tests).
- The page itself is checked once per ticket with a scripted Playwright load that reads the DOM: the run list renders, a case opens, tooltips carry the declared text, and the case list does not move on selection.
- Model quality stays the probes' job, outside the gates.

## Out of Scope

- Blind judging mode (Q17). It is the next effort, once the user finds the viewer useful.
- Porting existing probes that are not edited. Only new and edited probes adopt the record (Q16).
- A light theme.
- Live dashboards or watching a run in progress. Runs are viewed after they finish.
- Loading probe requests into the app's own AI Context view.

## Further Notes

- A throwaway prototype answered the shape questions on the retrieval runs. It found that:
  - records must be written at capture time
  - a per-section diff beats a "differs" flag
  - evidence needs offsets
  - the Browser pane opens local files as `data:` URLs, so the viewer needs an HTTP server
  - two columns are cramped at the pane's width
- The prototype's numbers (names, roles and choice sets; precision sweep) are recorded with the Fact Ledger work. The port should reproduce them as a check that it moved correctly.
- Hooks block ticket sessions from editing `.claude/launch.json` and the probe skill. The spec session applied both after the landings: the `probe-viewer` launch entry runs the viewer's npm script on port 5360, and the probe skill carries the run-record rule, the retrieval probe row and the star/export step.
- The port found that the prototype scorer counted an earlier turn as in the prompt whenever the debug log had dropped its narration. The tracked probe captures every narration, so that error is gone.
- The server's own token count is an estimate (characters divided by a configured ratio). That is why the viewer measures tokens instead of reusing it.
