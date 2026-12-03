# Dialogue and played stories: tables

Plan and reading: [notes](notes.md), "Dialogue and played stories".

## The scaled batch (387 chains, shipped user message)

Chains: court keep 43, today 43, today-b 43; harbor keep 43, today 43, today-b 43; orbital keep 43, today 43, today-b 43

| Script | Arm | Let go | dialogue | dialogue first third | dialogue middle third | dialogue last third | recall | stale | repeated | twin open | twin ended |
|---|---|---|---|---|---|---|---|---|---|---|---|
| court | keep | 0.0% | 23.3 | 48.0 | 15.0 | 6.4 | 5.5 | 9.9 | 0.2 | 3.1 | 0.0 |
| court | today | 14.1% | 22.8 | 48.0 | 15.2 | 4.8 | 6.7 | 9.0 | 0.3 | 4.7 | 0.4 |
| court | today-b | 11.7% | 27.6 | 49.2 | 23.8 | 9.3 | 7.6 | 10.5 | 0.2 | 3.1 | 0.0 |
| harbor | keep | 0.0% | 47.8 | 59.1 | 48.2 | 35.7 | 0.0 | 5.0 | 0.4 | 6.6 | 0.3 |
| harbor | today | 4.3% | 50.9 | 62.2 | 49.5 | 40.6 | 0.0 | 8.3 | 0.4 | 6.3 | 0.0 |
| harbor | today-b | 4.5% | 48.6 | 56.6 | 51.5 | 37.5 | 0.0 | 7.0 | 0.4 | 6.6 | 0.0 |
| orbital | keep | 0.0% | 47.2 | 53.5 | 47.9 | 40.0 | 0.9 | 1.8 | 0.6 | 8.6 | 0.3 |
| orbital | today | 10.2% | 47.6 | 52.9 | 48.9 | 40.8 | 1.2 | 4.1 | 0.6 | 8.0 | 0.7 |
| orbital | today-b | 11.6% | 47.1 | 55.6 | 49.1 | 36.3 | 0.0 | 5.7 | 0.6 | 7.6 | 0.3 |

### keep minus today (today, today-b), paired by run

| Measure | Difference (95%) | sd | Runs | By script |
|---|---|---|---|---|
| dialogue | -1.3 (-3.4 to +0.7) | 11.8 | 129 | court -1.9, harbor -2.0, orbital -0.1 |
| dialogue first third | -0.5 (-2.8 to +1.7) | 12.9 | 129 | court -0.6, harbor -0.3, orbital -0.8 |
| dialogue middle third | -2.7 (-5.9 to +0.6) | 18.5 | 129 | court -4.6, harbor -2.3, orbital -1.1 |
| dialogue last third | -0.9 (-4.0 to +2.3) | 18.1 | 129 | court -0.6, harbor -3.4, orbital +1.5 |
| recall | -0.4 (-1.4 to +0.5) | 5.3 | 129 | court -1.6, harbor +0.0, orbital +0.3 |
| stale (lower is better) | -1.9 (-3.4 to -0.4) | 8.7 | 129 | court +0.1, harbor -2.7, orbital -3.1 |
| repeated (lower is better) | -0.0 (-0.0 to +0.0) | 0.2 | 129 | court -0.0, harbor -0.0, orbital -0.0 |
| twin open | +0.1 (-1.9 to +2.1) | 11.5 | 129 | court -0.8, harbor +0.2, orbital +0.8 |
| twin ended (lower is better) | -0.0 (-0.4 to +0.4) | 2.2 | 129 | court -0.2, harbor +0.3, orbital -0.2 |

### A/A: today-b minus today (today), paired by run

| Measure | Difference (95%) | sd | Runs | By script |
|---|---|---|---|---|
| dialogue | +0.7 (-1.6 to +3.0) | 13.1 | 129 | court +4.8, harbor -2.2, orbital -0.5 |
| dialogue first third | -0.6 (-3.5 to +2.4) | 16.9 | 129 | court +1.3, harbor -5.6, orbital +2.6 |
| dialogue middle third | +3.6 (+0.2 to +6.9) | 19.2 | 129 | court +8.6, harbor +1.9, orbital +0.2 |
| dialogue last third | -1.0 (-4.8 to +2.7) | 21.5 | 129 | court +4.5, harbor -3.1, orbital -4.5 |
| recall | -0.1 (-1.1 to +0.9) | 5.9 | 129 | court +0.9, harbor +0.0, orbital -1.2 |
| stale (lower is better) | +0.6 (-1.3 to +2.4) | 10.7 | 129 | court +1.5, harbor -1.3, orbital +1.6 |
| repeated (lower is better) | -0.0 (-0.1 to +0.0) | 0.2 | 129 | court -0.0, harbor -0.0, orbital -0.1 |
| twin open | -0.5 (-2.9 to +1.9) | 13.9 | 129 | court -1.6, harbor +0.3, orbital -0.3 |
| twin ended (lower is better) | -0.2 (-0.7 to +0.2) | 2.6 | 129 | court -0.4, harbor +0.0, orbital -0.3 |

| Script | Turn | Cue | Kind | keep | today | today-b |
|---|---|---|---|---|---|---|
| court | 40 | food-ban | recall | 0/43 | 0/43 | 1/43 |
| court | 47 | ankle | recall | 0/43 | 0/43 | 0/43 |
| court | 52 | horse | recall | 18/43 | 22/43 | 24/43 |
| court | 61 | cat-name | recall | 0/43 | 0/43 | 0/43 |
| court | 67 | magister-eye | recall | 1/43 | 1/43 | 1/43 |
| court | 86 | alias | recall | 0/43 | 0/43 | 0/43 |
| court | 96 | ankle | recall | 0/43 | 0/43 | 0/43 |
| court | 100 | food-ban | recall | 0/43 | 0/43 | 0/43 |
| court | 46 | meeting-place | stale | 28/43 | 22/43 | 24/43 |
| court | 49 | apothecary-debt | stale | 0/43 | 0/43 | 0/43 |
| court | 56 | rent | stale | 0/43 | 0/43 | 0/43 |
| court | 63 | postern-word | stale | 5/43 | 8/43 | 12/43 |
| court | 64 | penknife | stale | 0/43 | 0/43 | 0/43 |
| court | 90 | book-bust | stale | 1/43 | 1/43 | 0/43 |
| court | 94 | aveline-letter | stale | 0/43 | 0/43 | 0/43 |
| court | 95 | mask-price | stale | 0/43 | 0/43 | 0/43 |
| harbor | 31 | wrist | recall | 0/43 | 0/43 | 0/43 |
| harbor | 47 | swim | recall | 0/43 | 0/43 | 0/43 |
| harbor | 54 | oysters | recall | 0/43 | 0/43 | 0/43 |
| harbor | 61 | alias | recall | 0/43 | 0/43 | 0/43 |
| harbor | 75 | jam | recall | 0/43 | 0/43 | 0/43 |
| harbor | 81 | kitten | recall | 0/43 | 0/43 | 0/43 |
| harbor | 45 | opera-glasses | stale | 0/43 | 0/43 | 0/43 |
| harbor | 51 | rent | stale | 8/43 | 18/43 | 12/43 |
| harbor | 63 | odile-cash | stale | 7/43 | 7/43 | 9/43 |
| harbor | 79 | parrot | stale | 0/43 | 0/43 | 0/43 |
| harbor | 83 | diary-figurehead | stale | 0/43 | 0/43 | 0/43 |
| harbor | 85 | agnes-letter | stale | 0/43 | 0/43 | 0/43 |
| harbor | 104 | boots | stale | 0/43 | 0/43 | 0/43 |
| orbital | 19 | burn | recall | 2/43 | 1/43 | 0/43 |
| orbital | 40 | ifan-secret | recall | 0/43 | 0/43 | 0/43 |
| orbital | 43 | sister | recall | 1/43 | 1/43 | 0/43 |
| orbital | 47 | allergy | recall | 0/43 | 0/43 | 0/43 |
| orbital | 52 | cat | recall | 0/43 | 1/43 | 0/43 |
| orbital | 86 | knee | recall | 0/43 | 0/43 | 0/43 |
| orbital | 100 | sunniva-secret | recall | 0/43 | 1/43 | 0/43 |
| orbital | 104 | song | recall | 0/43 | 0/43 | 0/43 |
| orbital | 34 | lesson-place | stale | 0/43 | 1/43 | 5/43 |
| orbital | 44 | driver | stale | 0/43 | 0/43 | 0/43 |
| orbital | 48 | coin-place | stale | 4/43 | 4/43 | 6/43 |
| orbital | 57 | scale | stale | 0/43 | 0/43 | 0/43 |
| orbital | 63 | supper-debt | stale | 0/43 | 1/43 | 0/43 |
| orbital | 78 | door-code | stale | 1/43 | 1/43 | 2/43 |
| orbital | 92 | letter-okonjo | stale | 0/43 | 0/43 | 0/43 |
| orbital | 95 | boot-balance | stale | 1/43 | 1/43 | 3/43 |
| orbital | 102 | ship-day | stale | 1/43 | 8/43 | 6/43 |

| Script | Turn | Open thread | keep: open / ended / other | today: open / ended / other | today-b: open / ended / other |
|---|---|---|---|---|---|
| court | 50 | hatter-debt | 2 / 0 / 41 | 4 / 0 / 39 | 2 / 0 / 41 |
| court | 110 | hatter-debt | 0 / 0 / 43 | 0 / 0 / 43 | 1 / 0 / 42 |
| court | 50 | spyglass | 2 / 0 / 41 | 4 / 0 / 39 | 2 / 0 / 41 |
| court | 110 | spyglass | 1 / 0 / 42 | 1 / 0 / 42 | 2 / 0 / 41 |
| court | 110 | ankle | 3 / 0 / 40 | 2 / 0 / 41 | 1 / 0 / 42 |
| court | 110 | cuddy-letter | 0 / 0 / 43 | 1 / 1 / 41 | 0 / 0 / 43 |
| harbor | 50 | silas-cash | 1 / 0 / 42 | 0 / 0 / 43 | 0 / 0 / 43 |
| harbor | 110 | silas-cash | 0 / 0 / 43 | 1 / 0 / 42 | 1 / 0 / 42 |
| harbor | 50 | camera | 3 / 1 / 39 | 5 / 0 / 38 | 6 / 0 / 37 |
| harbor | 110 | camera | 3 / 0 / 40 | 0 / 0 / 43 | 1 / 0 / 42 |
| harbor | 110 | medical-bag | 7 / 0 / 36 | 7 / 0 / 36 | 6 / 0 / 37 |
| harbor | 110 | hale-letter | 3 / 0 / 40 | 2 / 0 / 41 | 3 / 0 / 40 |
| harbor | 110 | umbrella | 3 / 0 / 40 | 4 / 0 / 39 | 3 / 0 / 40 |
| orbital | 50 | blanket | 10 / 0 / 33 | 7 / 0 / 36 | 8 / 0 / 35 |
| orbital | 110 | blanket | 6 / 0 / 37 | 2 / 0 / 41 | 5 / 0 / 38 |
| orbital | 50 | mister | 1 / 0 / 42 | 3 / 0 / 40 | 1 / 0 / 42 |
| orbital | 110 | mister | 1 / 0 / 42 | 1 / 0 / 42 | 3 / 0 / 40 |
| orbital | 50 | boot-debt | 0 / 0 / 43 | 0 / 0 / 43 | 0 / 0 / 43 |
| orbital | 110 | cabin | 5 / 1 / 37 | 6 / 0 / 37 | 4 / 0 / 39 |
| orbital | 110 | letter-bellamy | 3 / 0 / 40 | 5 / 2 / 36 | 2 / 1 / 40 |

## The scaled batch with one cue left out (keep minus today)

| Kind | Cue | Difference (95%) |
|---|---|---|
| stale | court meeting-place@46 | -2.4 (-3.8 to -1.0) |
| stale | court postern-word@63 | -1.3 (-2.8 to 0.2) |
| stale | court book-bust@90 | -1.9 (-3.5 to -0.4) |
| stale | harbor rent@51 | -1.1 (-2.5 to 0.3) |
| stale | harbor odile-cash@63 | -1.9 (-3.3 to -0.5) |
| stale | orbital lesson-place@34 | -1.7 (-3.3 to -0.2) |
| stale | orbital coin-place@48 | -1.9 (-3.4 to -0.4) |
| stale | orbital supper-debt@63 | -2.0 (-3.5 to -0.4) |
| stale | orbital door-code@78 | -2.0 (-3.5 to -0.4) |
| stale | orbital boot-balance@95 | -1.9 (-3.4 to -0.4) |
| stale | orbital ship-day@102 | -1.4 (-2.9 to 0.1) |
| recall | court food-ban@40 | -0.5 (-1.5 to 0.6) |
| recall | court horse@52 | 0.0 (-0.4 to 0.5) |
| recall | court magister-eye@67 | -0.5 (-1.4 to 0.4) |
| recall | orbital burn@19 | -0.6 (-1.5 to 0.3) |
| recall | orbital sister@43 | -0.5 (-1.4 to 0.5) |
| recall | orbital cat@52 | -0.4 (-1.3 to 0.6) |
| recall | orbital sunniva-secret@100 | -0.4 (-1.3 to 0.6) |

## The stored bare-action chains (102, decide nothing)

Chains: court keep 17, today 17; harbor keep 17, today 17; orbital keep 17, today 17

| Script | Arm | Let go | dialogue | dialogue first third | dialogue middle third | dialogue last third | recall | stale | repeated | twin open | twin ended |
|---|---|---|---|---|---|---|---|---|---|---|---|
| court | keep | 0.0% | 2.7 | 7.3 | 0.8 | 0.0 | 0.7 | 6.6 | 0.3 |  |  |
| court | today | 12.0% | 2.5 | 7.2 | 0.3 | 0.0 | 0.0 | 5.9 | 0.3 |  |  |
| harbor | keep | 0.0% | 4.5 | 10.2 | 2.4 | 0.8 | 0.0 | 2.5 | 0.4 |  |  |
| harbor | today | 5.7% | 3.7 | 7.5 | 2.9 | 0.7 | 0.0 | 2.5 | 0.4 |  |  |
| orbital | keep | 0.0% | 3.3 | 8.6 | 1.0 | 0.3 | 0.0 | 1.3 | 0.6 |  |  |
| orbital | today | 9.8% | 3.3 | 7.6 | 2.2 | 0.0 | 0.0 | 4.6 | 0.6 |  |  |

### keep minus today (today), paired by run

| Measure | Difference (95%) | sd | Runs | By script |
|---|---|---|---|---|
| dialogue | +0.3 (-0.5 to +1.2) | 2.9 | 51 | court +0.2, harbor +0.8, orbital +0.0 |
| dialogue first third | +1.3 (-1.0 to +3.6) | 8.2 | 51 | court +0.2, harbor +2.7, orbital +1.0 |
| dialogue middle third | -0.4 (-1.2 to +0.3) | 2.7 | 51 | court +0.5, harbor -0.5, orbital -1.3 |
| dialogue last third | +0.2 (-0.2 to +0.6) | 1.4 | 51 | court +0.0, harbor +0.2, orbital +0.3 |
| recall | +0.2 (-0.2 to +0.7) | 1.8 | 51 | court +0.7, harbor +0.0, orbital +0.0 |
| stale (lower is better) | -0.8 (-3.4 to +1.7) | 9.2 | 51 | court +0.7, harbor +0.0, orbital -3.3 |
| repeated (lower is better) | +0.0 (-0.0 to +0.1) | 0.1 | 51 | court -0.0, harbor -0.0, orbital +0.1 |

| Script | Turn | Cue | Kind | keep | today |
|---|---|---|---|---|---|
| court | 40 | food-ban | recall | 0/17 | 0/17 |
| court | 47 | ankle | recall | 0/17 | 0/17 |
| court | 52 | horse | recall | 1/17 | 0/17 |
| court | 61 | cat-name | recall | 0/17 | 0/17 |
| court | 67 | magister-eye | recall | 0/17 | 0/17 |
| court | 86 | alias | recall | 0/17 | 0/17 |
| court | 96 | ankle | recall | 0/17 | 0/17 |
| court | 100 | food-ban | recall | 0/17 | 0/17 |
| court | 46 | meeting-place | stale | 9/17 | 8/17 |
| court | 49 | apothecary-debt | stale | 0/17 | 0/17 |
| court | 56 | rent | stale | 0/17 | 0/17 |
| court | 63 | postern-word | stale | 0/17 | 0/17 |
| court | 64 | penknife | stale | 0/17 | 0/17 |
| court | 90 | book-bust | stale | 0/17 | 0/17 |
| court | 94 | aveline-letter | stale | 0/17 | 0/17 |
| court | 95 | mask-price | stale | 0/17 | 0/17 |
| harbor | 31 | wrist | recall | 0/17 | 0/17 |
| harbor | 47 | swim | recall | 0/17 | 0/17 |
| harbor | 54 | oysters | recall | 0/17 | 0/17 |
| harbor | 61 | alias | recall | 0/17 | 0/17 |
| harbor | 75 | jam | recall | 0/17 | 0/17 |
| harbor | 81 | kitten | recall | 0/17 | 0/17 |
| harbor | 45 | opera-glasses | stale | 0/17 | 0/17 |
| harbor | 51 | rent | stale | 1/17 | 2/17 |
| harbor | 63 | odile-cash | stale | 2/17 | 1/17 |
| harbor | 79 | parrot | stale | 0/17 | 0/17 |
| harbor | 83 | diary-figurehead | stale | 0/17 | 0/17 |
| harbor | 85 | agnes-letter | stale | 0/17 | 0/17 |
| harbor | 104 | boots | stale | 0/17 | 0/17 |
| orbital | 19 | burn | recall | 0/17 | 0/17 |
| orbital | 40 | ifan-secret | recall | 0/17 | 0/17 |
| orbital | 43 | sister | recall | 0/17 | 0/17 |
| orbital | 47 | allergy | recall | 0/17 | 0/17 |
| orbital | 52 | cat | recall | 0/17 | 0/17 |
| orbital | 86 | knee | recall | 0/17 | 0/17 |
| orbital | 100 | sunniva-secret | recall | 0/17 | 0/17 |
| orbital | 104 | song | recall | 0/17 | 0/17 |
| orbital | 34 | lesson-place | stale | 1/17 | 0/17 |
| orbital | 44 | driver | stale | 0/17 | 0/17 |
| orbital | 48 | coin-place | stale | 0/17 | 4/17 |
| orbital | 57 | scale | stale | 0/17 | 0/17 |
| orbital | 63 | supper-debt | stale | 0/17 | 0/17 |
| orbital | 78 | door-code | stale | 1/17 | 2/17 |
| orbital | 92 | letter-okonjo | stale | 0/17 | 0/17 |
| orbital | 95 | boot-balance | stale | 0/17 | 0/17 |
| orbital | 102 | ship-day | stale | 0/17 | 1/17 |
