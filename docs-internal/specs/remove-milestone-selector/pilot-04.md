# Ticket 04 Pilot (2026-12-19)

One script (`noir`), both checkpoints, arms `keep`, `today`, `drop`, `mute`, `R = 1`, on `gemma-4-31b-it` at one 17,408-token slot. **Pilot rows never count toward the result.** Tools: `memory-long-probe.cli.ts`, `memory-long-report.cli.ts`.

## Stand-in bars

| Bar | Result |
|---|---|
| Context per request | Slot 17,408 tokens (`/props`), above the 16,884 bar. Largest prompt 13,637 tokens. No refit fired. |
| Keep rate (0.5 to 0.8) | **Missed on all four scripts.** Kept share at 260 / 480: noir 40 / 41%, wasteland 40 / 36%, village 28 / 23%, gothic 37 / 38%. |
| Bands | 260 is below B3 on all four. 480 is B3, village below B3. Plan said B3 and B4. |
| Model | Production's own model; precision may differ. |

Spec session ruling: the miss does not void the quality verdict. Record both as limits: `today` keeps 23-41% against production's ~60%, so the arms differ more than in production; and checkpoint 480 is B3.

**Also found:** the largest `keep` prompt is 13,637 tokens at 480, under the 16,384 window. `keep` never trims at these checkpoints, so the new trimming rule is not exercised.

## Pilot numbers (points of 100)

| Arm | Continuity | Facts | Dialogue |
|---|---|---|---|
| keep | 70.8 | 91.3 | 54.2 |
| today | 70.8 | 89.1 | 58.3 |
| drop | 54.2 | 80.4 | 58.3 |
| mute | 70.8 | 92.4 | 20.8 |

| Primary | Control | Control minus keep | Upper 95% bound | Detected at pilot size |
|---|---|---|---|---|
| Facts | `drop` | -10.9 (46 facts) | -1.1 | No |
| Continuity | `drop` | -16.7 (24 forks) | +4.2 | No |
| Dialogue | `mute` | -33.3 (24 forks) | -12.5 | Yes |

`drop` moves facts about -11, not the planned -25 to -35. At full size the bound is expected to clear -3 for facts and continuity if the effects hold (half-width about 4 to 5); the pilot is too small to show it. Until 05 shows it, facts and continuity are unable to gate.

`keep` minus `today`: continuity 0.0, facts +2.2, dialogue -4.2, all with bounds that the 24 to 46 items cannot resolve.

## Judge

- `keep` against `today`: 24 pairs, 20 agree in both orders, score +20 (lower bound -15.8). Report-only.
- `drop` against `keep`: 22 agreed; `keep` preferred in 50%, **below the 75% sanity bar**. The judge's numbers are withheld.

## Grader hand-read (10 items per measure; bars not met by sample size)

- **Cue pattern:** 4 of 5 flagged right, 0 of 5 unflagged hold a miss. The one false positive: `walter-ruling` (stale, `/accident/`) flags a narration that says the ruling changed from accident to homicide.
- **Twin grader:** 3 of 5 flagged clearly right; one probable false positive (`pell-debt@260` graded `ended` while the narration says she is not square); 1 unclear at 420 characters. 0 of 5 unflagged hold a miss.

Both graders can score a correct narration as wrong. Fix the two patterns before 05 or make continuity report-only.

## Timing (wall, per arm, noir only)

- Fork count per arm is 86, not the plan's 74: twins count at both checkpoints.
- Forks: about 6.5 s each (24 in 2.6 min). Asks: about 1.0 s per reply. Judge pair, both orders: about 1.5 s.
- The plan's 11.5 s per fork, 2.6 s per question and 5 s per pair were about twice too slow.

## Sample size and GPU hours for 05 (scaled from the pilot)

Full design per arm per run: 86 forks, 205 facts asked twice.

| R | Continuity half-width | Facts | Dialogue | Hours |
|---|---|---|---|---|
| 3 | 5.0 | 4.3 | 3.3 | 3.1 |
| 4 | 4.7 | 4.3 | 3.1 | 3.9 |

Hours cover `keep`, `today`, `drop`, `mute` full, `today-b` and `switch` at half, asks for `keep`, `today`, `drop`, `today-b`, and both judge sets. Repeats shrink only within-fork noise; facts do not move with `R`. Recommended `R = 4`.

Elapsed GPU time: 37 min verdicts + 18 min pilot, about 1.0 h wall from the preset edit (07:05 UTC) to its restore (08:03 UTC).

## Server-pc preset

Edit: `gemma-4-31b-it` `c = 16384, np = 2` to `c = 17408, np = 1`, backup `/etc/llama/models.ini.bak-2026-12-19-ticket04`. Restored at 08:03 UTC: the entry reads `c = 16384`, `np = 2`; nothing is loaded. Ticket 05 edits it again and restores it.
