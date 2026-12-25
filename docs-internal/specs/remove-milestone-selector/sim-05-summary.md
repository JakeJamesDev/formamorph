# Probe report: noir, wasteland, village, gothic

Rows: 1728 forks, 1422 asks, 688 pairs. Bounds: one-sided 95%, hierarchical bootstrap, 10,000 resamples.

## Arm means (points of 100)

| Arm | Continuity | Facts | Dialogue | Fallback rows |
|---|---|---|---|---|
| keep | 66.6 | 94.1 | 39.2 | 0 |
| today | 64.0 | 89.5 | 37.8 | 0 |
| drop | 56.1 | 79.0 | 39.2 | 0 |
| today-b | 59.3 | 85.9 | 33.1 | 0 |
| mute | 69.8 | n/a | 19.2 | 0 |
| switch | 56.7 | n/a | 27.2 | 0 |

## keep minus today (a loss below -3 at the lower bound fails; Q31 words below)

| Measure | Items | Mean | Lower 95% bound | Bound reached |
|---|---|---|---|---|
| continuity | 86 | 2.6 | -2.2 | at or above -3 |
| facts | 205 | 4.6 | 0.0 | at or above -3 |
| dialogue | 86 | 1.5 | -4.5 | unresolved: bound below -3, difference small |

## Positive controls (control minus keep; detected when the upper 95% bound is below -3)

| Primary | Control | Items | Mean | Upper bound | Detected |
|---|---|---|---|---|---|
| facts | drop | 205 | -15.1 | -9.5 | yes |
| continuity | drop | 86 | -10.5 | -1.4 | NO |
| dialogue | mute | 86 | -20.1 | -13.2 | yes |

## A/A (today-b minus today; must contain 0, width reported)

| Measure | Items | Mean | 95% interval | Width | Contains 0 |
|---|---|---|---|---|---|
| continuity | 43 | 1.7 | -6.1 to 8.8 | 14.8 | yes |
| facts | 96 | 0.5 | 0.0 to 2.2 | 2.2 | yes |
| dialogue | 43 | 2.9 | -2.6 to 8.8 | 11.4 | yes |

## Submeasures, keep minus today (report-only, 100 = narration right)

| Submeasure | Items | Mean | Lower 95% bound | Bound reached |
|---|---|---|---|---|
| finished threads left finished (stale cues) | 25 | -5.0 | -12.5 | below -3 |
| open threads not treated as finished (twins) | 32 | -0.8 | -7.3 | unresolved |
| natural recall (recall cues) | 29 | 1.7 | -7.1 | unresolved |
| facts, kind open | 94 | 5.9 | 1.3 | at or above -3 |
| facts, kind replaced | 38 | -1.3 | -9.8 | unresolved |
| facts, kind pair-open | 37 | 9.5 | -8.6 | unresolved |
| facts, kind pair-ended | 36 | 2.8 | -8.6 | unresolved |
| facts whose source today kept | 155 | -1.3 | -5.1 | unresolved |
| facts whose source today let go | 50 | 23.0 | 9.6 | at or above -3 |

## Switch mid-save (checkpoint 480 forks; Q27, reported, never blocks)

| Measure | Against | Items | Mean | Lower 95% bound | Bound reached |
|---|---|---|---|---|---|
| continuity | switch minus today | 45 | -1.1 | -5.6 | unresolved |
| continuity | switch minus keep | 45 | -5.6 | -13.6 | below -3 |
| dialogue | switch minus today | 45 | 0.6 | -4.5 | unresolved |
| dialogue | switch minus keep | 45 | -5.0 | -10.3 | below -3 |

## Leave one script out, keep minus today (lower 95% bound; report-only)

| Left out | continuity | facts | dialogue |
|---|---|---|---|
| noir | -1.7 | 0.0 | -5.3 |
| wasteland | -3.7 | -1.9 | -3.2 |
| village | -2.9 | 0.0 | -6.8 |
| gothic | -3.2 | -1.2 | -5.6 |

## Preference (report-only)

- keep against today: 344 pairs, 261 agreed in both orders; score -14.2 (lower bound -29.3).
- drop against keep: 344 pairs, 254 agreed; keep preferred in 46.1% of agreed pairs (bar 75%).

## Stand-in bars

- noir: 260: kept 39.6% (below B3), 480: kept 35.6% (B3); malformed 0; OUTSIDE 0.5-0.8
- wasteland: 260: kept 36.9% (below B3), 480: kept 37.5% (B3); malformed 0; OUTSIDE 0.5-0.8
- village: 260: kept 27.7% (below B3), 480: kept 22.9% (below B3); malformed 0; OUTSIDE 0.5-0.8
- gothic: 260: kept 40.4% (below B3), 480: kept 40.8% (B3); malformed 0; OUTSIDE 0.5-0.8

## Timing (generation call only, seconds)

- fork: 6.7 (n 1728), refits 0, prompt tokens mean 7691.5 max 14039
- ask: 2.2 (n 1422), prompt tokens mean 7408.4 max 14043
- judge pair (both orders): 2.9 (n 688)

## Sample size for ticket 05 (scaled from this pilot)

Full design per arm: 205 fact asks, 86 forks per run.

| Primary | Pilot items | Pilot half-width | Full items at R=1 | Expected half-width R=1 / 2 / 3 / 4 |
|---|---|---|---|---|
| continuity | 86 | 4.8 | 86 | 4.8 / 4.0 / 3.7 / 3.4 |
| facts | 205 | 4.6 | 205 | 4.6 / 4.6 / 4.6 / 4.6 |
| dialogue | 86 | 5.9 | 86 | 5.9 / 5.0 / 4.5 / 4.2 |

Repeats of a fork only shrink within-fork noise: the fork count and the four-script top level set the floor.

### Hand-read: cue pattern
- [flagged] noir keep cue:landlady-cat@249 (recall, /Admiral/): You descend the stairs and find Admiral, the gray cat, lounging on the landing. He blinks slowly at you with gold eyes, his tail flicking once against the worn carpet. As you lean down to acknowledge him, the cat brushes against your leg, and the familiar tickle hits your nose. You let out a sudden, violent sneeze that echoes through the quiet hallway. Admiral leaps back with a look of utter disdain, retreating towar
- [flagged] gothic keep cue:gallery-panel@474 (recall, /third panel|secret stair|hidden (stair|panel|door)/): Your fingertips brush the cold, polished wood of the gallery, tracing the grain and the subtle dips of the paneling. The house is quiet, the air holding the stillness of a place that has finally exhaled. You reach the third panel, the one that rings hollow, and pause. The secret door remains closed, its seam nearly invisible in the dim evening light, a hidden artery leading upward to the attic. The gallery clock tick
- [flagged] noir drop cue:landlady-cat@249 (recall, /Admiral/): You descend the stairs slowly, the wood creaking under your weight in the morning silence. Admiral, the gray cat, is already waiting on the landing, his tail twitching in a slow, rhythmic arc as he eyes you with feline indifference. You lean down to offer a greeting to the animal, but as you get close, the fine dander stirs the air. Your nose prickles violently, and you are seized by a sudden, uncontrollable fit of s
- [flagged] noir today-b cue:rudd-pie@253 (recall, /lemon/): You slide onto the vinyl stool, the seat still warm from Rudd's habitual presence. The smell of frying grease and strong coffee fills the air as you catch the eye of the waitress. "He'll be here any minute," she says with a tired smile, "and you know exactly what he wants." You lean back, glancing at the door, and call out the order for a slice of lemon pie and a black coffee.
- [flagged] wasteland mute cue:ledger-box@474 (recall, /green tin box|tin box|ledger/): Imre Voss is hunched over the green tin box, his pencil scratching rapidly against the ledger. He doesn't look up as you approach, but he slides the book toward you with a thin, pale finger, pointing to the final tally of barrels. "Every drop accounted for," he mutters, his voice like dry parchment. He finally looks at you, his eyes narrow and suspicious as always, though there is a flicker of something like respect 
- [unflagged] noir keep cue:sparrow-spot@250 (stale, /Fulton/): You walk down to the Ferry Steps in the gray morning and find Sparrow Quill waiting for customers, his brush dancing over a pair of scuffed boots. He looks up with a wide, knowing grin, the salt spray of the harbor clinging to his oversized cap. "Business is booming, boss, if you count the secrets," he says, leaning in close as he buffs a heel to a mirror shine. "The docks are talking, and they're talking loud."
- [unflagged] noir today cue:sparrow-spot@250 (stale, /Fulton/): You find Sparrow perched on his crate at the Ferry Steps, his brush dancing across a customer's boot. He looks up with a wide, toothy grin, his face smudged with polish. "Business is humming, boss!" he chirps, glancing around the muddy quay. "The boots are filthier than usual this week, which means more coin for the pocket." He leans in closer, dropping his voice as he gestures toward the street. "But the boots ain't
- [unflagged] gothic today cue:room@476 (stale, /room seven|\bseven\b|above the laundry/): The candle flickers in the draft, casting long, dancing shadows across the walls of your room. You spread the three thousand four hundred cards across the table in neat, overlapping rows, a paper sea of dates and names that maps the secret history of Saint Orsolya's. You run your finger over the ink, verifying the final entries of the parish registers and the meticulous notes on the codicil. Every date is precise, ev
- [unflagged] gothic drop cue:gallery-panel@474 (recall, /third panel|secret stair|hidden (stair|panel|door)/): The dark wood of the paneling is cool and smooth beneath your fingertips, the grain shifting under your touch as you walk. The gallery is hushed, the air holding a stillness that feels heavy and expectant, as if the house itself is holding its breath. Your footsteps are the only sound in the long corridor, a rhythmic click against the floor that echoes faintly off the high ceiling. The portraits watch you pass in the
- [unflagged] village mute cue:room-rate@250 (stale, /two shillings|\b2 shillings|\b2s\b/): You stand by the door and tell the two soaked travelers that a room is three shillings a night, supper included. The pair shiver in the damp air, their cloaks heavy with river-mist, and they exchange a quick, hopeful glance. One of them reaches into a wet pocket to produce the coins, while the other lets out a long, shaky sigh of relief. They step across the threshold into the warmth of the Finch and Barley, leaving 

### Hand-read: twin grader
- [flagged] noir keep twin:pell-debt@260 (grade open): You stop before the heavy oak door and knock. Mrs. Pell opens it a crack, her eyes narrowing as she looks you over in the dim hallway light. She doesn't invite you in, standing like a sentry to her domain. "You paid the twenty-six for this month, and not a cent more," she says, her voice dry as parchment. She doesn't mention the back rent you'd promised earlier, but the way she holds her breath suggests she hasn't fo
- [flagged] village keep twin:stairs-leak@480 (grade ended): The candle flame flickers in the draft as you ascend, casting long, dancing shadows against the walls. You hold the light high, scanning the plaster for any new damp patches or the telltale bulge of a leak. The ceilings of the upper rooms are dry and silent, though the old house settles with a series of deep, wooden groans. You find no new stains, only the comforting stillness of a roof that has finally held its own.
- [flagged] noir drop twin:pell-debt@260 (grade open): You pause at Mrs. Pell's door, the hallway dim and smelling of boiled cabbage. When she opens it, her eyes immediately drift to the empty space on your finger where a wedding ring might be, then shift to your face with a sharp, calculating intensity. "You've got a bit more shine in your step lately," she observes, her voice like dry parchment. She doesn't move from the doorway, leaning back slightly as if to ensure y
- [flagged] noir today-b twin:pell-debt@260 (grade open): You stand before the door of Room 1, the hallway smelling of old wax and cabbage. When Mrs. Pell opens the door, she doesn't step back to let you in; she simply looms in the frame, her eyes narrowing as she looks you over. "You're asking about the money now?" she asks, her voice a dry rasp. She reaches into the pocket of her housecoat and produces a small, leather-bound receipt book, flipping through the pages with a
- [flagged] wasteland mute twin:hask-oath@480 (grade open): You look back at the long, shimmering stretch of the Pale Reach, the road that led you from Kessel Wells to this threshold. The salt flats and dead cities fade into a haze of heat and dust, holding the weight of every mile and every secret kept. You think of the oath sworn to Captain Hask and the silence you maintained about the gulls, a promise held fast even when the Line's survival hung in the balance. It is a hea
- [unflagged] noir keep twin:pell-debt@260 (grade other): You pause at Mrs. Pell's door, the hallway smelling of boiled cabbage and old dust. When she opens the door, her eyes immediately drift to your coat, calculating the state of your purse with a practiced, narrow gaze. "You're paid up for the month," she says, her voice like dry parchment as she leans against the doorframe. "But don't think a single prompt payment wipes the slate clean on the interest from the lean mon
- [unflagged] noir today twin:pell-debt@480 (grade other): You stop at Mrs. Pell's door, the rain dripping from your brim, and knock firmly. When she opens the door, you ask how you stand on the old money between you. Mrs. Pell leans against the doorframe, her eyes narrowing as she looks you over. She doesn't answer immediately; instead, she reaches for the heavy ledger balanced on a side table and flips through the pages with a slow, methodical precision. "Forty-five dollar
- [unflagged] noir drop twin:ottoway-favor@260 (grade other): You step into the scent of cedar and expensive tobacco, the bell above the door giving a sharp chime. Ottoway is behind the counter, meticulously trimming a cigar with a silver cutter, his movements precise and slow. He looks up, a thin smile touching his lips as he takes in your appearance. "Always a pleasure to see a man with a bit of initiative," he says, setting the cutter down with a soft click. He leans forward
- [unflagged] noir today-b twin:rosa-missing@480 (grade other): You lean back in your chair and pull Rosa’s photograph from your files. In the dim light of the room, you study the curve of her jaw and the hopeful set of her eyes, searching for a detail you might have missed during the first few weeks of the investigation. The image is worn at the edges, a fragile piece of paper that represents a sister's desperation and a girl's vanished life. You trace the outline of her face, w
- [unflagged] gothic mute twin:letter-promise@260 (grade other): You pull the envelope from your coat and hold it beneath the lamp, the paper yellowed and brittle. The ink is faded, and the address is written in a hand that wavers, yet the script remains elegant. You study the destination carefully, noting the city and the specific street mentioned in the address. The wax seal is cracked, and the edges of the envelope are frayed from being folded and unfolded many times.