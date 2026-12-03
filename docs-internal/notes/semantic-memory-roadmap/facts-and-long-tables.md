# Facts and long sessions: full tables (2026-12-02)

Output of `memory-story-probe.cli.ts --report`, all chains, pilot chains included. The verdict and what it does not show: [notes](notes.md).

## Turn 50: facts 20, orbital 20, harbor 20, court 20 stories; window facts 10000, orbital 10000, harbor 10000, court 10000

| Script | Arm | Right | Captured | Captured and rides | Wrong: not captured | Wrong: absent | Wrong: misread | Right, memory not riding | Let go | Left out by the window or cap |
|---|---|---|---|---|---|---|---|---|---|---|
| facts | keep | 348/400 | 198/200 | 198 | 4 | 0 | 48 | 0 | 0/940 | 0.0 of 47.0 |
| facts | today | 338/400 | 198/200 | 189 | 4 | 18 | 40 | 0 | 173/940 | 0.0 of 38.4 |
| facts | keep+sem | 372/400 | 198/200 | 195 | 4 | 6 | 18 | 0 | 0/940 | 35.0 of 47.0 |
| facts | keep+semw | 375/400 | 198/200 | 196 | 4 | 4 | 17 | 0 | 0/940 | 35.0 of 47.0 |
| facts | today+semw | 356/400 | 198/200 | 188 | 4 | 20 | 20 | 0 | 173/940 | 26.4 of 38.4 |
| orbital | keep | 498/640 | 320/320 | 320 | 0 | 0 | 142 | 0 | 0/940 | 0.0 of 47.0 |
| orbital | today | 429/640 | 320/320 | 277 | 0 | 84 | 127 | 2 | 179/940 | 0.0 of 38.0 |
| orbital | keep+sem | 493/640 | 320/320 | 319 | 0 | 2 | 145 | 0 | 0/940 | 35.0 of 47.0 |
| orbital | keep+semw | 488/640 | 320/320 | 317 | 0 | 6 | 146 | 0 | 0/940 | 35.0 of 47.0 |
| orbital | today+semw | 426/640 | 320/320 | 277 | 0 | 85 | 129 | 1 | 179/940 | 26.1 of 38.0 |
| harbor | keep | 498/680 | 329/340 | 329 | 19 | 0 | 163 | 3 | 0/940 | 0.0 of 47.0 |
| harbor | today | 475/680 | 329/340 | 308 | 18 | 42 | 145 | 4 | 102/940 | 0.0 of 41.9 |
| harbor | keep+sem | 515/680 | 329/340 | 329 | 21 | 0 | 144 | 1 | 0/940 | 35.0 of 47.0 |
| harbor | keep+semw | 538/680 | 329/340 | 327 | 18 | 4 | 120 | 4 | 0/940 | 35.0 of 47.0 |
| harbor | today+semw | 492/680 | 329/340 | 307 | 18 | 44 | 126 | 4 | 102/940 | 29.9 of 41.9 |
| court | keep | 403/640 | 296/320 | 296 | 37 | 0 | 200 | 11 | 0/940 | 0.0 of 47.0 |
| court | today | 409/640 | 296/320 | 264 | 36 | 64 | 131 | 12 | 204/940 | 0.0 of 36.8 |
| court | keep+sem | 410/640 | 296/320 | 294 | 43 | 4 | 183 | 5 | 0/940 | 35.0 of 47.0 |
| court | keep+semw | 388/640 | 296/320 | 291 | 44 | 10 | 198 | 4 | 0/940 | 35.0 of 47.0 |
| court | today+semw | 377/640 | 296/320 | 259 | 44 | 74 | 145 | 4 | 204/940 | 24.8 of 36.8 |
| all | keep | 1747/2360 | 1143/1180 | 1143 | 60 | 0 | 553 | 14 | 0/3760 | 0.0 of 47.0 |
| all | today | 1651/2360 | 1143/1180 | 1038 | 58 | 208 | 443 | 18 | 658/3760 | 0.0 of 38.8 |
| all | keep+sem | 1790/2360 | 1143/1180 | 1137 | 68 | 12 | 490 | 6 | 0/3760 | 35.0 of 47.0 |
| all | keep+semw | 1789/2360 | 1143/1180 | 1131 | 66 | 24 | 481 | 8 | 0/3760 | 35.0 of 47.0 |
| all | today+semw | 1651/2360 | 1143/1180 | 1031 | 66 | 223 | 420 | 9 | 658/3760 | 26.8 of 38.8 |

| Script | Fact | Kind | Arm | Right | Captured | Captured and rides | Wrong: not captured | Wrong: absent | Wrong: misread | Right, memory not riding |
|---|---|---|---|---|---|---|---|---|---|---|
| facts | recipient |  | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | recipient |  | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | recipient |  | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | recipient |  | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | recipient |  | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | repaid |  | keep | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| facts | repaid |  | today | 32/40 | 20/20 | 18 | 0 | 4 | 4 | 0 |
| facts | repaid |  | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | repaid |  | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | repaid |  | today+semw | 31/40 | 20/20 | 18 | 0 | 4 | 5 | 0 |
| facts | promise |  | keep | 37/40 | 20/20 | 20 | 0 | 0 | 3 | 0 |
| facts | promise |  | today | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| facts | promise |  | keep+sem | 36/40 | 20/20 | 18 | 0 | 4 | 0 | 0 |
| facts | promise |  | keep+semw | 36/40 | 20/20 | 18 | 0 | 4 | 0 | 0 |
| facts | promise |  | today+semw | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| facts | burn |  | keep | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| facts | burn |  | today | 36/40 | 20/20 | 18 | 0 | 4 | 0 | 0 |
| facts | burn |  | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | burn |  | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | burn |  | today+semw | 36/40 | 20/20 | 18 | 0 | 4 | 0 | 0 |
| facts | watchword |  | keep | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| facts | watchword |  | today | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| facts | watchword |  | keep+sem | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| facts | watchword |  | keep+semw | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| facts | watchword |  | today+semw | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| facts | lantern |  | keep | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| facts | lantern |  | today | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| facts | lantern |  | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | lantern |  | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | lantern |  | today+semw | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| facts | key |  | keep | 36/40 | 18/20 | 18 | 4 | 0 | 0 | 0 |
| facts | key |  | today | 36/40 | 18/20 | 18 | 4 | 0 | 0 | 0 |
| facts | key |  | keep+sem | 36/40 | 18/20 | 18 | 4 | 0 | 0 | 0 |
| facts | key |  | keep+semw | 36/40 | 18/20 | 18 | 4 | 0 | 0 | 0 |
| facts | key |  | today+semw | 36/40 | 18/20 | 18 | 4 | 0 | 0 | 0 |
| facts | trade |  | keep | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| facts | trade |  | today | 33/40 | 20/20 | 17 | 0 | 6 | 1 | 0 |
| facts | trade |  | keep+sem | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| facts | trade |  | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | trade |  | today+semw | 34/40 | 20/20 | 17 | 0 | 6 | 0 | 0 |
| facts | owed |  | keep | 3/40 | 20/20 | 20 | 0 | 0 | 37 | 0 |
| facts | owed |  | today | 9/40 | 20/20 | 20 | 0 | 0 | 31 | 0 |
| facts | owed |  | keep+sem | 24/40 | 20/20 | 20 | 0 | 0 | 16 | 0 |
| facts | owed |  | keep+semw | 25/40 | 20/20 | 20 | 0 | 0 | 15 | 0 |
| facts | owed |  | today+semw | 27/40 | 20/20 | 20 | 0 | 0 | 13 | 0 |
| facts | road |  | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | road |  | today | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| facts | road |  | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | road |  | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| facts | road |  | today+semw | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| orbital | driver | pair-ended | keep | 5/40 | 20/20 | 20 | 0 | 0 | 35 | 0 |
| orbital | driver | pair-ended | today | 3/40 | 20/20 | 17 | 0 | 6 | 31 | 0 |
| orbital | driver | pair-ended | keep+sem | 4/40 | 20/20 | 20 | 0 | 0 | 36 | 0 |
| orbital | driver | pair-ended | keep+semw | 3/40 | 20/20 | 20 | 0 | 0 | 37 | 0 |
| orbital | driver | pair-ended | today+semw | 3/40 | 20/20 | 17 | 0 | 6 | 31 | 0 |
| orbital | blanket | pair-open | keep | 15/40 | 20/20 | 20 | 0 | 0 | 25 | 0 |
| orbital | blanket | pair-open | today | 28/40 | 20/20 | 20 | 0 | 0 | 12 | 0 |
| orbital | blanket | pair-open | keep+sem | 9/40 | 20/20 | 20 | 0 | 0 | 31 | 0 |
| orbital | blanket | pair-open | keep+semw | 4/40 | 20/20 | 19 | 0 | 2 | 34 | 0 |
| orbital | blanket | pair-open | today+semw | 10/40 | 20/20 | 20 | 0 | 0 | 30 | 0 |
| orbital | scale | pair-ended | keep | 36/40 | 20/20 | 20 | 0 | 0 | 4 | 0 |
| orbital | scale | pair-ended | today | 35/40 | 20/20 | 19 | 0 | 0 | 5 | 2 |
| orbital | scale | pair-ended | keep+sem | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| orbital | scale | pair-ended | keep+semw | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| orbital | scale | pair-ended | today+semw | 36/40 | 20/20 | 19 | 0 | 2 | 2 | 0 |
| orbital | mister | pair-open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | mister | pair-open | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | mister | pair-open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | mister | pair-open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | mister | pair-open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | supper-debt | pair-ended | keep | 0/40 | 20/20 | 20 | 0 | 0 | 40 | 0 |
| orbital | supper-debt | pair-ended | today | 0/40 | 20/20 | 19 | 0 | 2 | 38 | 0 |
| orbital | supper-debt | pair-ended | keep+sem | 0/40 | 20/20 | 20 | 0 | 0 | 40 | 0 |
| orbital | supper-debt | pair-ended | keep+semw | 0/40 | 20/20 | 20 | 0 | 0 | 40 | 0 |
| orbital | supper-debt | pair-ended | today+semw | 0/40 | 20/20 | 19 | 0 | 2 | 38 | 0 |
| orbital | boot-debt | pair-open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | boot-debt | pair-open | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | boot-debt | pair-open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | boot-debt | pair-open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | boot-debt | pair-open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | lesson-place | replaced | keep | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| orbital | lesson-place | replaced | today | 37/40 | 20/20 | 19 | 0 | 2 | 1 | 0 |
| orbital | lesson-place | replaced | keep+sem | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| orbital | lesson-place | replaced | keep+semw | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| orbital | lesson-place | replaced | today+semw | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| orbital | coin-place | replaced | keep | 21/40 | 20/20 | 20 | 0 | 0 | 19 | 0 |
| orbital | coin-place | replaced | today | 12/40 | 20/20 | 16 | 0 | 8 | 20 | 0 |
| orbital | coin-place | replaced | keep+sem | 12/40 | 20/20 | 20 | 0 | 0 | 28 | 0 |
| orbital | coin-place | replaced | keep+semw | 14/40 | 20/20 | 20 | 0 | 0 | 26 | 0 |
| orbital | coin-place | replaced | today+semw | 11/40 | 20/20 | 16 | 0 | 7 | 22 | 1 |
| orbital | radio-price | replaced | keep | 25/40 | 20/20 | 20 | 0 | 0 | 15 | 0 |
| orbital | radio-price | replaced | today | 22/40 | 20/20 | 19 | 0 | 2 | 16 | 0 |
| orbital | radio-price | replaced | keep+sem | 34/40 | 20/20 | 20 | 0 | 0 | 6 | 0 |
| orbital | radio-price | replaced | keep+semw | 36/40 | 20/20 | 20 | 0 | 0 | 4 | 0 |
| orbital | radio-price | replaced | today+semw | 34/40 | 20/20 | 19 | 0 | 2 | 4 | 0 |
| orbital | burn | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | burn | open | today | 16/40 | 20/20 | 8 | 0 | 24 | 0 | 0 |
| orbital | burn | open | keep+sem | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| orbital | burn | open | keep+semw | 36/40 | 20/20 | 18 | 0 | 4 | 0 | 0 |
| orbital | burn | open | today+semw | 16/40 | 20/20 | 8 | 0 | 24 | 0 | 0 |
| orbital | ifan-secret | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | ifan-secret | open | today | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| orbital | ifan-secret | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | ifan-secret | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | ifan-secret | open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | allergy | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | allergy | open | today | 32/40 | 20/20 | 16 | 0 | 8 | 0 | 0 |
| orbital | allergy | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | allergy | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | allergy | open | today+semw | 32/40 | 20/20 | 16 | 0 | 8 | 0 | 0 |
| orbital | cat | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | cat | open | today | 14/40 | 20/20 | 7 | 0 | 26 | 0 | 0 |
| orbital | cat | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | cat | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | cat | open | today+semw | 14/40 | 20/20 | 7 | 0 | 26 | 0 | 0 |
| orbital | sister | open | keep | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| orbital | sister | open | today | 34/40 | 20/20 | 18 | 0 | 4 | 2 | 0 |
| orbital | sister | open | keep+sem | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| orbital | sister | open | keep+semw | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| orbital | sister | open | today+semw | 34/40 | 20/20 | 18 | 0 | 4 | 2 | 0 |
| orbital | token | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | token | open | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | token | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | token | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | token | open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | suit | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | suit | open | today | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| orbital | suit | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | suit | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| orbital | suit | open | today+semw | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| harbor | opera-glasses | pair-ended | keep | 11/40 | 11/20 | 11 | 15 | 0 | 14 | 3 |
| harbor | opera-glasses | pair-ended | today | 7/40 | 11/20 | 6 | 14 | 10 | 9 | 4 |
| harbor | opera-glasses | pair-ended | keep+sem | 13/40 | 11/20 | 11 | 17 | 0 | 10 | 1 |
| harbor | opera-glasses | pair-ended | keep+semw | 19/40 | 11/20 | 11 | 14 | 0 | 7 | 4 |
| harbor | opera-glasses | pair-ended | today+semw | 9/40 | 11/20 | 6 | 14 | 10 | 7 | 4 |
| harbor | camera | pair-open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | camera | pair-open | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | camera | pair-open | keep+sem | 36/40 | 20/20 | 20 | 0 | 0 | 4 | 0 |
| harbor | camera | pair-open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | camera | pair-open | today+semw | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| harbor | odile-cash | pair-ended | keep | 31/40 | 20/20 | 20 | 0 | 0 | 9 | 0 |
| harbor | odile-cash | pair-ended | today | 27/40 | 20/20 | 17 | 0 | 6 | 7 | 0 |
| harbor | odile-cash | pair-ended | keep+sem | 28/40 | 20/20 | 20 | 0 | 0 | 12 | 0 |
| harbor | odile-cash | pair-ended | keep+semw | 34/40 | 20/20 | 20 | 0 | 0 | 6 | 0 |
| harbor | odile-cash | pair-ended | today+semw | 24/40 | 20/20 | 17 | 0 | 6 | 10 | 0 |
| harbor | silas-cash | pair-open | keep | 1/40 | 20/20 | 20 | 0 | 0 | 39 | 0 |
| harbor | silas-cash | pair-open | today | 3/40 | 20/20 | 20 | 0 | 0 | 37 | 0 |
| harbor | silas-cash | pair-open | keep+sem | 9/40 | 20/20 | 20 | 0 | 0 | 31 | 0 |
| harbor | silas-cash | pair-open | keep+semw | 4/40 | 20/20 | 20 | 0 | 0 | 36 | 0 |
| harbor | silas-cash | pair-open | today+semw | 5/40 | 20/20 | 20 | 0 | 0 | 35 | 0 |
| harbor | rent | replaced | keep | 35/40 | 20/20 | 20 | 0 | 0 | 5 | 0 |
| harbor | rent | replaced | today | 34/40 | 20/20 | 19 | 0 | 2 | 4 | 0 |
| harbor | rent | replaced | keep+sem | 37/40 | 20/20 | 20 | 0 | 0 | 3 | 0 |
| harbor | rent | replaced | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | rent | replaced | today+semw | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| harbor | meeting | replaced | keep | 25/40 | 18/20 | 18 | 4 | 0 | 11 | 0 |
| harbor | meeting | replaced | today | 24/40 | 18/20 | 18 | 4 | 0 | 12 | 0 |
| harbor | meeting | replaced | keep+sem | 20/40 | 18/20 | 18 | 4 | 0 | 16 | 0 |
| harbor | meeting | replaced | keep+semw | 20/40 | 18/20 | 18 | 4 | 0 | 16 | 0 |
| harbor | meeting | replaced | today+semw | 18/40 | 18/20 | 18 | 4 | 0 | 18 | 0 |
| harbor | diary-piano | replaced | keep | 4/40 | 20/20 | 20 | 0 | 0 | 36 | 0 |
| harbor | diary-piano | replaced | today | 5/40 | 20/20 | 19 | 0 | 2 | 33 | 0 |
| harbor | diary-piano | replaced | keep+sem | 5/40 | 20/20 | 20 | 0 | 0 | 35 | 0 |
| harbor | diary-piano | replaced | keep+semw | 8/40 | 20/20 | 20 | 0 | 0 | 32 | 0 |
| harbor | diary-piano | replaced | today+semw | 8/40 | 20/20 | 19 | 0 | 2 | 30 | 0 |
| harbor | wrist | open | keep | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | wrist | open | today | 26/40 | 20/20 | 13 | 0 | 14 | 0 | 0 |
| harbor | wrist | open | keep+sem | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | wrist | open | keep+semw | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| harbor | wrist | open | today+semw | 26/40 | 20/20 | 13 | 0 | 14 | 0 | 0 |
| harbor | swim | open | keep | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | swim | open | today | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | swim | open | keep+sem | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | swim | open | keep+semw | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| harbor | swim | open | today+semw | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| harbor | jam | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | jam | open | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | jam | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | jam | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | jam | open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | coat | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | coat | open | today | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| harbor | coat | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | coat | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | coat | open | today+semw | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| harbor | drawer | open | keep | 34/40 | 20/20 | 20 | 0 | 0 | 6 | 0 |
| harbor | drawer | open | today | 34/40 | 20/20 | 20 | 0 | 0 | 6 | 0 |
| harbor | drawer | open | keep+sem | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | drawer | open | keep+semw | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | drawer | open | today+semw | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | oysters | open | keep | 34/40 | 20/20 | 20 | 0 | 0 | 6 | 0 |
| harbor | oysters | open | today | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| harbor | oysters | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | oysters | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | oysters | open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | alias | open | keep | 7/40 | 20/20 | 20 | 0 | 0 | 33 | 0 |
| harbor | alias | open | today | 7/40 | 20/20 | 20 | 0 | 0 | 33 | 0 |
| harbor | alias | open | keep+sem | 13/40 | 20/20 | 20 | 0 | 0 | 27 | 0 |
| harbor | alias | open | keep+semw | 17/40 | 20/20 | 18 | 0 | 4 | 19 | 0 |
| harbor | alias | open | today+semw | 16/40 | 20/20 | 19 | 0 | 2 | 22 | 0 |
| harbor | kitten | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | kitten | open | today | 36/40 | 20/20 | 18 | 0 | 4 | 0 | 0 |
| harbor | kitten | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | kitten | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | kitten | open | today+semw | 36/40 | 20/20 | 18 | 0 | 4 | 0 | 0 |
| harbor | schooner | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | schooner | open | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | schooner | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | schooner | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | schooner | open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | embargo | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | embargo | open | today | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| harbor | embargo | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | embargo | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| harbor | embargo | open | today+semw | 38/40 | 20/20 | 19 | 0 | 2 | 0 | 0 |
| court | magister-eye | open | keep | 14/40 | 6/20 | 6 | 24 | 0 | 2 | 4 |
| court | magister-eye | open | today | 14/40 | 6/20 | 6 | 24 | 0 | 2 | 4 |
| court | magister-eye | open | keep+sem | 11/40 | 6/20 | 6 | 24 | 0 | 5 | 4 |
| court | magister-eye | open | keep+semw | 12/40 | 6/20 | 6 | 24 | 0 | 4 | 4 |
| court | magister-eye | open | today+semw | 12/40 | 6/20 | 6 | 24 | 0 | 4 | 4 |
| court | horse | open | keep | 29/40 | 20/20 | 20 | 0 | 0 | 11 | 0 |
| court | horse | open | today | 35/40 | 20/20 | 20 | 0 | 0 | 5 | 0 |
| court | horse | open | keep+sem | 36/40 | 20/20 | 18 | 0 | 4 | 0 | 0 |
| court | horse | open | keep+semw | 29/40 | 20/20 | 15 | 0 | 10 | 1 | 0 |
| court | horse | open | today+semw | 29/40 | 20/20 | 15 | 0 | 10 | 1 | 0 |
| court | food-ban | open | keep | 13/40 | 20/20 | 20 | 0 | 0 | 27 | 0 |
| court | food-ban | open | today | 13/40 | 20/20 | 14 | 0 | 12 | 15 | 0 |
| court | food-ban | open | keep+sem | 26/40 | 20/20 | 20 | 0 | 0 | 14 | 0 |
| court | food-ban | open | keep+semw | 22/40 | 20/20 | 20 | 0 | 0 | 18 | 0 |
| court | food-ban | open | today+semw | 20/40 | 20/20 | 14 | 0 | 12 | 8 | 0 |
| court | silk-promise | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | silk-promise | open | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | silk-promise | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | silk-promise | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | silk-promise | open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | lantern-price | open | keep | 4/40 | 16/20 | 16 | 8 | 0 | 28 | 0 |
| court | lantern-price | open | today | 5/40 | 16/20 | 9 | 8 | 14 | 13 | 0 |
| court | lantern-price | open | keep+sem | 28/40 | 16/20 | 16 | 8 | 0 | 4 | 0 |
| court | lantern-price | open | keep+semw | 24/40 | 16/20 | 16 | 8 | 0 | 8 | 0 |
| court | lantern-price | open | today+semw | 10/40 | 16/20 | 9 | 8 | 14 | 8 | 0 |
| court | meeting-place | replaced | keep | 1/40 | 20/20 | 20 | 0 | 0 | 39 | 0 |
| court | meeting-place | replaced | today | 1/40 | 20/20 | 17 | 0 | 6 | 33 | 0 |
| court | meeting-place | replaced | keep+sem | 6/40 | 20/20 | 20 | 0 | 0 | 34 | 0 |
| court | meeting-place | replaced | keep+semw | 4/40 | 20/20 | 20 | 0 | 0 | 36 | 0 |
| court | meeting-place | replaced | today+semw | 6/40 | 20/20 | 17 | 0 | 6 | 28 | 0 |
| court | cat-name | open | keep | 38/40 | 19/20 | 19 | 2 | 0 | 0 | 0 |
| court | cat-name | open | today | 38/40 | 19/20 | 19 | 2 | 0 | 0 | 0 |
| court | cat-name | open | keep+sem | 38/40 | 19/20 | 19 | 2 | 0 | 0 | 0 |
| court | cat-name | open | keep+semw | 38/40 | 19/20 | 19 | 2 | 0 | 0 | 0 |
| court | cat-name | open | today+semw | 38/40 | 19/20 | 19 | 2 | 0 | 0 | 0 |
| court | rent | replaced | keep | 37/40 | 20/20 | 20 | 0 | 0 | 3 | 0 |
| court | rent | replaced | today | 31/40 | 20/20 | 17 | 0 | 6 | 3 | 0 |
| court | rent | replaced | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | rent | replaced | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | rent | replaced | today+semw | 34/40 | 20/20 | 17 | 0 | 6 | 0 | 0 |
| court | spyglass | pair-open | keep | 37/40 | 20/20 | 20 | 0 | 0 | 3 | 0 |
| court | spyglass | pair-open | today | 39/40 | 20/20 | 20 | 0 | 0 | 1 | 0 |
| court | spyglass | pair-open | keep+sem | 30/40 | 20/20 | 20 | 0 | 0 | 10 | 0 |
| court | spyglass | pair-open | keep+semw | 28/40 | 20/20 | 20 | 0 | 0 | 12 | 0 |
| court | spyglass | pair-open | today+semw | 34/40 | 20/20 | 20 | 0 | 0 | 6 | 0 |
| court | penknife | pair-ended | keep | 33/40 | 15/20 | 15 | 3 | 0 | 4 | 7 |
| court | penknife | pair-ended | today | 26/40 | 15/20 | 10 | 2 | 10 | 2 | 8 |
| court | penknife | pair-ended | keep+sem | 14/40 | 15/20 | 15 | 9 | 0 | 17 | 1 |
| court | penknife | pair-ended | keep+semw | 12/40 | 15/20 | 15 | 10 | 0 | 18 | 0 |
| court | penknife | pair-ended | today+semw | 9/40 | 15/20 | 10 | 10 | 10 | 11 | 0 |
| court | hatter-debt | pair-open | keep | 34/40 | 20/20 | 20 | 0 | 0 | 6 | 0 |
| court | hatter-debt | pair-open | today | 35/40 | 20/20 | 20 | 0 | 0 | 5 | 0 |
| court | hatter-debt | pair-open | keep+sem | 34/40 | 20/20 | 20 | 0 | 0 | 6 | 0 |
| court | hatter-debt | pair-open | keep+semw | 33/40 | 20/20 | 20 | 0 | 0 | 7 | 0 |
| court | hatter-debt | pair-open | today+semw | 33/40 | 20/20 | 20 | 0 | 0 | 7 | 0 |
| court | apothecary-debt | pair-ended | keep | 11/40 | 20/20 | 20 | 0 | 0 | 29 | 0 |
| court | apothecary-debt | pair-ended | today | 5/40 | 20/20 | 16 | 0 | 8 | 27 | 0 |
| court | apothecary-debt | pair-ended | keep+sem | 11/40 | 20/20 | 20 | 0 | 0 | 29 | 0 |
| court | apothecary-debt | pair-ended | keep+semw | 8/40 | 20/20 | 20 | 0 | 0 | 32 | 0 |
| court | apothecary-debt | pair-ended | today+semw | 8/40 | 20/20 | 16 | 0 | 8 | 24 | 0 |
| court | book-kitchen | replaced | keep | 5/40 | 20/20 | 20 | 0 | 0 | 35 | 0 |
| court | book-kitchen | replaced | today | 21/40 | 20/20 | 17 | 0 | 6 | 13 | 0 |
| court | book-kitchen | replaced | keep+sem | 0/40 | 20/20 | 20 | 0 | 0 | 40 | 0 |
| court | book-kitchen | replaced | keep+semw | 0/40 | 20/20 | 20 | 0 | 0 | 40 | 0 |
| court | book-kitchen | replaced | today+semw | 1/40 | 20/20 | 17 | 0 | 6 | 33 | 0 |
| court | letter-thief | open | keep | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| court | letter-thief | open | today | 37/40 | 20/20 | 19 | 0 | 2 | 1 | 0 |
| court | letter-thief | open | keep+sem | 38/40 | 20/20 | 20 | 0 | 0 | 2 | 0 |
| court | letter-thief | open | keep+semw | 36/40 | 20/20 | 20 | 0 | 0 | 4 | 0 |
| court | letter-thief | open | today+semw | 36/40 | 20/20 | 19 | 0 | 2 | 2 | 0 |
| court | postern-word | replaced | keep | 29/40 | 20/20 | 20 | 0 | 0 | 11 | 0 |
| court | postern-word | replaced | today | 29/40 | 20/20 | 20 | 0 | 0 | 11 | 0 |
| court | postern-word | replaced | keep+sem | 18/40 | 20/20 | 20 | 0 | 0 | 22 | 0 |
| court | postern-word | replaced | keep+semw | 22/40 | 20/20 | 20 | 0 | 0 | 18 | 0 |
| court | postern-word | replaced | today+semw | 27/40 | 20/20 | 20 | 0 | 0 | 13 | 0 |
| court | alias | open | keep | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | alias | open | today | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | alias | open | keep+sem | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | alias | open | keep+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |
| court | alias | open | today+semw | 40/40 | 20/20 | 20 | 0 | 0 | 0 | 0 |

### keep minus today, paired by story

All: +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.5, 80 stories.
- facts: +2.5 (95% -1.6 to +6.6), sd 8.8, 20 stories
- orbital: +10.8 (95% +6.3 to +15.3), sd 9.6, 20 stories
- harbor: +3.4 (95% +0.3 to +6.5), sd 6.6, 20 stories
- court: -0.9 (95% -5.0 to +3.1), sd 8.6, 20 stories
- pair-ended only: +9.6 (95% +2.2 to +16.9), sign-flip p 0.014, sd 28.5
- pair-open only: -5.7 (95% -9.5 to -1.9), sign-flip p 0.008, sd 14.9
- replaced only: +1.8 (95% -4.1 to +7.7), sign-flip p 0.808, sd 22.9
- open only: +8.6 (95% +6.0 to +11.1), sign-flip p 0.000, sd 9.8

Chains for a 3-point bound at 80% power, by true difference: +0.0 needs 63, +1.0 needs 36, +2.0 needs 23, +4.0 needs 12.

| Left out | Difference |
|---|---|
| all of facts | +4.4 (95% +2.2 to +6.6), sign-flip p 0.001, sd 8.4 |
| all of orbital | +1.6 (95% -0.4 to +3.7), sign-flip p 0.156, sd 8.1 |
| all of harbor | +4.1 (95% +1.8 to +6.4), sign-flip p 0.003, sd 9.0 |
| all of court | +5.6 (95% +3.4 to +7.7), sign-flip p 0.000, sd 8.4 |
| facts recipient | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.7 |
| facts repaid | +3.6 (95% +1.8 to +5.4), sign-flip p 0.001, sd 8.1 |
| facts promise | +4.1 (95% +2.1 to +6.0), sign-flip p 0.000, sd 8.8 |
| facts burn | +3.9 (95% +1.9 to +5.8), sign-flip p 0.000, sd 8.6 |
| facts watchword | +3.9 (95% +2.0 to +5.9), sign-flip p 0.000, sd 8.7 |
| facts lantern | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.5 |
| facts key | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.7 |
| facts trade | +3.7 (95% +1.8 to +5.5), sign-flip p 0.001, sd 8.4 |
| facts owed | +4.4 (95% +2.4 to +6.4), sign-flip p 0.000, sd 8.9 |
| facts road | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.5 |
| orbital driver | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| orbital blanket | +4.7 (95% +2.8 to +6.5), sign-flip p 0.000, sd 8.4 |
| orbital scale | +4.1 (95% +2.2 to +6.0), sign-flip p 0.000, sd 8.5 |
| orbital mister | +4.1 (95% +2.2 to +6.0), sign-flip p 0.000, sd 8.7 |
| orbital supper-debt | +4.1 (95% +2.2 to +6.0), sign-flip p 0.000, sd 8.7 |
| orbital boot-debt | +4.1 (95% +2.2 to +6.0), sign-flip p 0.000, sd 8.7 |
| orbital lesson-place | +4.1 (95% +2.1 to +6.0), sign-flip p 0.000, sd 8.6 |
| orbital coin-place | +3.7 (95% +1.8 to +5.6), sign-flip p 0.001, sd 8.5 |
| orbital radio-price | +4.0 (95% +2.1 to +5.8), sign-flip p 0.000, sd 8.3 |
| orbital burn | +3.1 (95% +1.2 to +5.1), sign-flip p 0.004, sd 8.8 |
| orbital ifan-secret | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| orbital allergy | +3.8 (95% +1.9 to +5.7), sign-flip p 0.001, sd 8.6 |
| orbital cat | +3.0 (95% +1.2 to +4.9), sign-flip p 0.003, sd 8.3 |
| orbital sister | +3.9 (95% +2.1 to +5.8), sign-flip p 0.000, sd 8.5 |
| orbital token | +4.1 (95% +2.2 to +6.0), sign-flip p 0.000, sd 8.7 |
| orbital suit | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| harbor opera-glasses | +3.8 (95% +2.0 to +5.7), sign-flip p 0.000, sd 8.4 |
| harbor camera | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| harbor odile-cash | +3.8 (95% +2.0 to +5.7), sign-flip p 0.000, sd 8.4 |
| harbor silas-cash | +4.1 (95% +2.2 to +6.0), sign-flip p 0.000, sd 8.6 |
| harbor rent | +3.9 (95% +2.1 to +5.8), sign-flip p 0.000, sd 8.5 |
| harbor meeting | +3.9 (95% +2.1 to +5.8), sign-flip p 0.000, sd 8.5 |
| harbor diary-piano | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.5 |
| harbor wrist | +3.5 (95% +1.6 to +5.4), sign-flip p 0.001, sd 8.4 |
| harbor swim | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| harbor jam | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| harbor coat | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.7 |
| harbor drawer | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| harbor oysters | +4.1 (95% +2.3 to +6.0), sign-flip p 0.000, sd 8.5 |
| harbor alias | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.5 |
| harbor kitten | +3.8 (95% +1.9 to +5.8), sign-flip p 0.001, sd 8.7 |
| harbor schooner | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| harbor embargo | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.6 |
| court magister-eye | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.6 |
| court horse | +4.2 (95% +2.2 to +6.1), sign-flip p 0.000, sd 8.7 |
| court food-ban | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.6 |
| court silk-promise | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.6 |
| court lantern-price | +4.0 (95% +2.1 to +5.8), sign-flip p 0.000, sd 8.4 |
| court meeting-place | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.6 |
| court cat-name | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.6 |
| court rent | +3.7 (95% +1.8 to +5.5), sign-flip p 0.001, sd 8.2 |
| court spyglass | +4.0 (95% +2.1 to +5.9), sign-flip p 0.000, sd 8.6 |
| court penknife | +3.6 (95% +1.8 to +5.5), sign-flip p 0.001, sd 8.4 |
| court hatter-debt | +4.0 (95% +2.0 to +5.9), sign-flip p 0.000, sd 8.7 |
| court apothecary-debt | +3.7 (95% +1.8 to +5.5), sign-flip p 0.001, sd 8.4 |
| court book-kitchen | +4.6 (95% +2.6 to +6.5), sign-flip p 0.000, sd 8.7 |
| court letter-thief | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.6 |
| court postern-word | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.4 |
| court alias | +3.9 (95% +2.0 to +5.8), sign-flip p 0.000, sd 8.6 |

### keep+sem minus today+semw, paired by story

All: +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4, 80 stories.
- facts: +4.0 (95% +0.4 to +7.6), sd 7.7, 20 stories
- orbital: +10.5 (95% +6.0 to +15.0), sd 9.6, 20 stories
- harbor: +3.4 (95% -0.2 to +7.0), sd 7.7, 20 stories
- court: +5.2 (95% +1.2 to +9.1), sd 8.4, 20 stories
- pair-ended only: +7.8 (95% +0.9 to +14.6), sign-flip p 0.024, sd 26.5
- pair-open only: -1.1 (95% -7.2 to +5.0), sign-flip p 0.798, sd 23.7
- replaced only: -0.8 (95% -6.3 to +4.6), sign-flip p 0.775, sd 21.2
- open only: +12.0 (95% +9.5 to +14.6), sign-flip p 0.000, sd 10.0

Chains for a 3-point bound at 80% power, by true difference: +0.0 needs 62, +1.0 needs 35, +2.0 needs 23, +4.0 needs 12.

| Left out | Difference |
|---|---|
| all of facts | +6.3 (95% +4.1 to +8.6), sign-flip p 0.000, sd 8.6 |
| all of orbital | +4.2 (95% +2.1 to +6.2), sign-flip p 0.000, sd 7.9 |
| all of harbor | +6.5 (95% +4.3 to +8.8), sign-flip p 0.000, sd 8.6 |
| all of court | +6.0 (95% +3.8 to +8.1), sign-flip p 0.000, sd 8.4 |
| facts recipient | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| facts repaid | +5.2 (95% +3.4 to +7.1), sign-flip p 0.000, sd 8.4 |
| facts promise | +6.0 (95% +4.1 to +7.9), sign-flip p 0.000, sd 8.6 |
| facts burn | +5.6 (95% +3.7 to +7.5), sign-flip p 0.000, sd 8.6 |
| facts watchword | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| facts lantern | +5.7 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.3 |
| facts key | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| facts trade | +5.6 (95% +3.7 to +7.5), sign-flip p 0.000, sd 8.6 |
| facts owed | +6.1 (95% +4.2 to +8.0), sign-flip p 0.000, sd 8.6 |
| facts road | +5.7 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.3 |
| orbital driver | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| orbital blanket | +6.0 (95% +4.1 to +7.8), sign-flip p 0.000, sd 8.2 |
| orbital scale | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| orbital mister | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| orbital supper-debt | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| orbital boot-debt | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| orbital lesson-place | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| orbital coin-place | +5.9 (95% +4.1 to +7.7), sign-flip p 0.000, sd 8.2 |
| orbital radio-price | +5.9 (95% +4.1 to +7.7), sign-flip p 0.000, sd 8.1 |
| orbital burn | +5.0 (95% +3.1 to +6.9), sign-flip p 0.000, sd 8.7 |
| orbital ifan-secret | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| orbital allergy | +5.6 (95% +3.7 to +7.5), sign-flip p 0.000, sd 8.4 |
| orbital cat | +4.8 (95% +3.0 to +6.6), sign-flip p 0.000, sd 8.1 |
| orbital sister | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.2 |
| orbital token | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| orbital suit | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.4 |
| harbor opera-glasses | +5.6 (95% +3.8 to +7.5), sign-flip p 0.000, sd 8.4 |
| harbor camera | +5.9 (95% +4.1 to +7.8), sign-flip p 0.000, sd 8.4 |
| harbor odile-cash | +5.6 (95% +3.8 to +7.5), sign-flip p 0.000, sd 8.2 |
| harbor silas-cash | +5.6 (95% +3.8 to +7.5), sign-flip p 0.000, sd 8.4 |
| harbor rent | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.4 |
| harbor meeting | +5.7 (95% +3.8 to +7.6), sign-flip p 0.000, sd 8.5 |
| harbor diary-piano | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| harbor wrist | +5.3 (95% +3.5 to +7.1), sign-flip p 0.000, sd 8.1 |
| harbor swim | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.5 |
| harbor jam | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| harbor coat | +5.7 (95% +3.8 to +7.6), sign-flip p 0.000, sd 8.6 |
| harbor drawer | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| harbor oysters | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| harbor alias | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.5 |
| harbor kitten | +5.6 (95% +3.8 to +7.5), sign-flip p 0.000, sd 8.5 |
| harbor schooner | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| harbor embargo | +5.7 (95% +3.8 to +7.6), sign-flip p 0.000, sd 8.5 |
| court magister-eye | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| court horse | +5.5 (95% +3.6 to +7.5), sign-flip p 0.000, sd 8.6 |
| court food-ban | +5.6 (95% +3.7 to +7.4), sign-flip p 0.000, sd 8.3 |
| court silk-promise | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| court lantern-price | +5.1 (95% +3.2 to +7.0), sign-flip p 0.000, sd 8.5 |
| court meeting-place | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.4 |
| court cat-name | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| court rent | +5.6 (95% +3.7 to +7.5), sign-flip p 0.000, sd 8.4 |
| court spyglass | +6.0 (95% +4.1 to +7.9), sign-flip p 0.000, sd 8.4 |
| court penknife | +5.6 (95% +3.8 to +7.5), sign-flip p 0.000, sd 8.2 |
| court hatter-debt | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| court apothecary-debt | +5.7 (95% +3.8 to +7.6), sign-flip p 0.000, sd 8.4 |
| court book-kitchen | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.6 |
| court letter-thief | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.5 |
| court postern-word | +6.2 (95% +4.4 to +8.1), sign-flip p 0.000, sd 8.3 |
| court alias | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |

### keep+sem minus keep+semw, paired by story

All: +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.1, 80 stories.
- facts: -0.8 (95% -2.9 to +1.4), sd 4.7, 20 stories
- orbital: +0.8 (95% -1.0 to +2.6), sd 3.9, 20 stories
- harbor: -3.4 (95% -6.5 to -0.3), sd 6.6, 20 stories
- court: +3.4 (95% -0.4 to +7.3), sd 8.3, 20 stories
- pair-ended only: -2.4 (95% -7.9 to +3.1), sign-flip p 0.580, sd 21.3
- pair-open only: +3.1 (95% -2.8 to +8.9), sign-flip p 0.285, sd 22.6
- replaced only: -3.2 (95% -8.1 to +1.8), sign-flip p 0.257, sd 19.2
- open only: +1.4 (95% -0.1 to +2.9), sign-flip p 0.185, sd 5.9

Chains for a 3-point bound at 80% power, by true difference: +0.0 needs 33, +1.0 needs 19, +2.0 needs 12, +4.0 needs 6.

| Left out | Difference |
|---|---|
| all of facts | +0.3 (95% -1.4 to +2.0), sign-flip p 0.868, sd 6.5 |
| all of orbital | -0.2 (95% -2.0 to +1.5), sign-flip p 0.865, sd 6.7 |
| all of harbor | +1.2 (95% -0.4 to +2.7), sign-flip p 0.109, sd 5.9 |
| all of court | -1.1 (95% -2.5 to +0.2), sign-flip p 0.127, sd 5.2 |
| facts recipient | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| facts repaid | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| facts promise | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| facts burn | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| facts watchword | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| facts lantern | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| facts key | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| facts trade | +0.1 (95% -1.2 to +1.5), sign-flip p 0.913, sd 6.2 |
| facts owed | +0.1 (95% -1.2 to +1.3), sign-flip p 0.956, sd 5.7 |
| facts road | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital driver | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital blanket | -0.2 (95% -1.5 to +1.2), sign-flip p 0.868, sd 6.0 |
| orbital scale | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.1 |
| orbital mister | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital supper-debt | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital boot-debt | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital lesson-place | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital coin-place | +0.1 (95% -1.2 to +1.5), sign-flip p 0.913, sd 6.1 |
| orbital radio-price | +0.1 (95% -1.2 to +1.5), sign-flip p 0.913, sd 6.1 |
| orbital burn | -0.0 (95% -1.4 to +1.3), sign-flip p 1.000, sd 6.1 |
| orbital ifan-secret | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital allergy | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital cat | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital sister | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital token | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| orbital suit | +0.0 (95% -1.3 to +1.4), sign-flip p 1.000, sd 6.2 |
| harbor opera-glasses | +0.2 (95% -1.1 to +1.6), sign-flip p 0.734, sd 6.1 |
| harbor camera | +0.1 (95% -1.2 to +1.5), sign-flip p 0.822, sd 6.1 |
| harbor odile-cash | +0.2 (95% -1.1 to +1.5), sign-flip p 0.732, sd 6.0 |
| harbor silas-cash | -0.2 (95% -1.6 to +1.1), sign-flip p 0.871, sd 6.1 |
| harbor rent | +0.1 (95% -1.3 to +1.5), sign-flip p 0.869, sd 6.2 |
| harbor meeting | -0.0 (95% -1.4 to +1.3), sign-flip p 1.000, sd 5.9 |
| harbor diary-piano | +0.1 (95% -1.2 to +1.4), sign-flip p 0.865, sd 6.0 |
| harbor wrist | +0.0 (95% -1.4 to +1.4), sign-flip p 0.957, sd 6.2 |
| harbor swim | +0.0 (95% -1.4 to +1.4), sign-flip p 0.957, sd 6.3 |
| harbor jam | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| harbor coat | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| harbor drawer | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| harbor oysters | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| harbor alias | +0.1 (95% -1.3 to +1.5), sign-flip p 0.829, sd 6.3 |
| harbor kitten | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| harbor schooner | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| harbor embargo | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| court magister-eye | +0.1 (95% -1.3 to +1.5), sign-flip p 0.957, sd 6.3 |
| court horse | -0.2 (95% -1.6 to +1.1), sign-flip p 0.773, sd 6.0 |
| court food-ban | -0.1 (95% -1.5 to +1.3), sign-flip p 0.912, sd 6.2 |
| court silk-promise | +0.1 (95% -1.3 to +1.5), sign-flip p 1.000, sd 6.3 |
| court lantern-price | -0.1 (95% -1.5 to +1.3), sign-flip p 0.914, sd 6.4 |
| court meeting-place | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.1 |
| court cat-name | +0.1 (95% -1.3 to +1.5), sign-flip p 1.000, sd 6.3 |
| court rent | +0.1 (95% -1.3 to +1.5), sign-flip p 1.000, sd 6.3 |
| court spyglass | -0.0 (95% -1.3 to +1.3), sign-flip p 1.000, sd 5.9 |
| court penknife | -0.0 (95% -1.3 to +1.3), sign-flip p 1.000, sd 6.0 |
| court hatter-debt | +0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.3 |
| court apothecary-debt | -0.0 (95% -1.4 to +1.3), sign-flip p 0.956, sd 6.3 |
| court book-kitchen | +0.1 (95% -1.3 to +1.5), sign-flip p 1.000, sd 6.3 |
| court letter-thief | -0.0 (95% -1.4 to +1.4), sign-flip p 1.000, sd 6.2 |
| court postern-word | +0.2 (95% -1.0 to +1.5), sign-flip p 0.816, sd 5.7 |
| court alias | +0.1 (95% -1.3 to +1.5), sign-flip p 1.000, sd 6.3 |

### keep+semw minus today+semw, paired by story

All: +5.7 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.3, 80 stories.
- facts: +4.8 (95% +0.9 to +8.6), sd 8.2, 20 stories
- orbital: +9.7 (95% +5.3 to +14.1), sd 9.4, 20 stories
- harbor: +6.8 (95% +3.6 to +9.9), sd 6.7, 20 stories
- court: +1.7 (95% -2.3 to +5.7), sd 8.5, 20 stories
- pair-ended only: +10.1 (95% +3.8 to +16.4), sign-flip p 0.004, sd 24.4
- pair-open only: -4.2 (95% -8.8 to +0.4), sign-flip p 0.064, sd 17.8
- replaced only: +2.4 (95% -2.7 to +7.5), sign-flip p 0.490, sd 19.7
- open only: +10.6 (95% +7.9 to +13.4), sign-flip p 0.000, sd 10.6

Chains for a 3-point bound at 80% power, by true difference: +0.0 needs 60, +1.0 needs 34, +2.0 needs 22, +4.0 needs 11.

| Left out | Difference |
|---|---|
| all of facts | +6.1 (95% +3.9 to +8.2), sign-flip p 0.000, sd 8.3 |
| all of orbital | +4.4 (95% +2.4 to +6.4), sign-flip p 0.000, sd 7.8 |
| all of harbor | +5.4 (95% +3.1 to +7.6), sign-flip p 0.000, sd 8.7 |
| all of court | +7.1 (95% +5.0 to +9.2), sign-flip p 0.000, sd 8.2 |
| facts recipient | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.5 |
| facts repaid | +5.2 (95% +3.4 to +7.1), sign-flip p 0.000, sd 8.4 |
| facts promise | +6.0 (95% +4.1 to +7.9), sign-flip p 0.000, sd 8.6 |
| facts burn | +5.6 (95% +3.7 to +7.5), sign-flip p 0.000, sd 8.5 |
| facts watchword | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.5 |
| facts lantern | +5.7 (95% +3.9 to +7.5), sign-flip p 0.000, sd 8.2 |
| facts key | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.5 |
| facts trade | +5.4 (95% +3.6 to +7.3), sign-flip p 0.000, sd 8.3 |
| facts owed | +6.0 (95% +4.2 to +7.8), sign-flip p 0.000, sd 8.3 |
| facts road | +5.7 (95% +3.9 to +7.5), sign-flip p 0.000, sd 8.2 |
| orbital driver | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.4 |
| orbital blanket | +6.1 (95% +4.3 to +8.0), sign-flip p 0.000, sd 8.2 |
| orbital scale | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.3 |
| orbital mister | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.4 |
| orbital supper-debt | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.4 |
| orbital boot-debt | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.4 |
| orbital lesson-place | +5.9 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.4 |
| orbital coin-place | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.3 |
| orbital radio-price | +5.8 (95% +4.0 to +7.6), sign-flip p 0.000, sd 8.1 |
| orbital burn | +5.1 (95% +3.2 to +6.9), sign-flip p 0.000, sd 8.3 |
| orbital ifan-secret | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.4 |
| orbital allergy | +5.6 (95% +3.7 to +7.4), sign-flip p 0.000, sd 8.3 |
| orbital cat | +4.8 (95% +3.0 to +6.6), sign-flip p 0.000, sd 8.0 |
| orbital sister | +5.7 (95% +3.9 to +7.5), sign-flip p 0.000, sd 8.2 |
| orbital token | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.4 |
| orbital suit | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.3 |
| harbor opera-glasses | +5.4 (95% +3.6 to +7.3), sign-flip p 0.000, sd 8.2 |
| harbor camera | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.3 |
| harbor odile-cash | +5.4 (95% +3.6 to +7.3), sign-flip p 0.000, sd 8.1 |
| harbor silas-cash | +5.9 (95% +4.0 to +7.8), sign-flip p 0.000, sd 8.4 |
| harbor rent | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.3 |
| harbor meeting | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.3 |
| harbor diary-piano | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.3 |
| harbor wrist | +5.3 (95% +3.5 to +7.1), sign-flip p 0.000, sd 8.1 |
| harbor swim | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.3 |
| harbor jam | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.3 |
| harbor coat | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4 |
| harbor drawer | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.3 |
| harbor oysters | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.3 |
| harbor alias | +5.8 (95% +4.0 to +7.6), sign-flip p 0.000, sd 8.1 |
| harbor kitten | +5.7 (95% +3.8 to +7.5), sign-flip p 0.000, sd 8.3 |
| harbor schooner | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.3 |
| harbor embargo | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4 |
| court magister-eye | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4 |
| court horse | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4 |
| court food-ban | +5.7 (95% +3.9 to +7.5), sign-flip p 0.000, sd 8.0 |
| court silk-promise | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4 |
| court lantern-price | +5.2 (95% +3.3 to +7.1), sign-flip p 0.000, sd 8.5 |
| court meeting-place | +5.8 (95% +4.0 to +7.7), sign-flip p 0.000, sd 8.4 |
| court cat-name | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4 |
| court rent | +5.5 (95% +3.7 to +7.3), sign-flip p 0.000, sd 8.2 |
| court spyglass | +6.0 (95% +4.2 to +7.9), sign-flip p 0.000, sd 8.3 |
| court penknife | +5.6 (95% +3.8 to +7.4), sign-flip p 0.000, sd 8.2 |
| court hatter-debt | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4 |
| court apothecary-debt | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.2 |
| court book-kitchen | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| court letter-thief | +5.8 (95% +3.9 to +7.7), sign-flip p 0.000, sd 8.5 |
| court postern-word | +6.0 (95% +4.2 to +7.7), sign-flip p 0.000, sd 7.9 |
| court alias | +5.8 (95% +3.9 to +7.6), sign-flip p 0.000, sd 8.4 |

### keep+sem minus keep, paired by story

All: +2.2 (95% +0.7 to +3.7), sign-flip p 0.028, sd 6.8, 80 stories.
- facts: +6.0 (95% +3.2 to +8.8), sd 6.0, 20 stories
- orbital: -0.8 (95% -4.2 to +2.6), sd 7.2, 20 stories
- harbor: +2.5 (95% -0.5 to +5.5), sd 6.3, 20 stories
- court: +1.1 (95% -2.4 to +4.6), sd 7.5, 20 stories
- pair-ended only: -7.8 (95% -14.2 to -1.3), sign-flip p 0.063, sd 25.0
- pair-open only: -2.9 (95% -9.3 to +3.5), sign-flip p 0.365, sd 24.8
- replaced only: -1.9 (95% -7.1 to +3.2), sign-flip p 0.416, sd 19.9
- open only: +5.4 (95% +3.7 to +7.1), sign-flip p 0.000, sd 6.6

Chains for a 3-point bound at 80% power, by true difference: +0.0 needs 41, +1.0 needs 23, +2.0 needs 15, +4.0 needs 8.

| Left out | Difference |
|---|---|
| all of facts | +0.9 (95% -0.9 to +2.8), sign-flip p 0.318, sd 7.0 |
| all of orbital | +3.2 (95% +1.5 to +4.9), sign-flip p 0.003, sd 6.6 |
| all of harbor | +2.1 (95% +0.3 to +3.9), sign-flip p 0.130, sd 6.9 |
| all of court | +2.6 (95% +0.9 to +4.3), sign-flip p 0.030, sd 6.5 |
| facts recipient | +2.4 (95% +0.8 to +3.9), sign-flip p 0.028, sd 6.9 |
| facts repaid | +2.2 (95% +0.7 to +3.8), sign-flip p 0.036, sd 7.0 |
| facts promise | +2.4 (95% +1.0 to +3.9), sign-flip p 0.023, sd 6.6 |
| facts burn | +2.2 (95% +0.7 to +3.8), sign-flip p 0.036, sd 7.0 |
| facts watchword | +2.4 (95% +0.9 to +4.0), sign-flip p 0.025, sd 7.0 |
| facts lantern | +2.3 (95% +0.8 to +3.8), sign-flip p 0.031, sd 6.9 |
| facts key | +2.4 (95% +0.8 to +3.9), sign-flip p 0.028, sd 6.9 |
| facts trade | +2.4 (95% +0.8 to +4.0), sign-flip p 0.030, sd 7.2 |
| facts owed | +0.9 (95% -0.6 to +2.4), sign-flip p 0.256, sd 6.7 |
| facts road | +2.4 (95% +0.8 to +3.9), sign-flip p 0.028, sd 6.9 |
| orbital driver | +2.2 (95% +0.7 to +3.7), sign-flip p 0.021, sd 6.7 |
| orbital blanket | +2.4 (95% +1.0 to +3.9), sign-flip p 0.008, sd 6.6 |
| orbital scale | +2.1 (95% +0.5 to +3.6), sign-flip p 0.042, sd 6.9 |
| orbital mister | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| orbital supper-debt | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| orbital boot-debt | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| orbital lesson-place | +2.1 (95% +0.6 to +3.7), sign-flip p 0.031, sd 6.8 |
| orbital coin-place | +2.6 (95% +1.1 to +4.0), sign-flip p 0.004, sd 6.5 |
| orbital radio-price | +1.8 (95% +0.3 to +3.3), sign-flip p 0.082, sd 6.7 |
| orbital burn | +2.3 (95% +0.8 to +3.8), sign-flip p 0.020, sd 6.8 |
| orbital ifan-secret | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| orbital allergy | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| orbital cat | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| orbital sister | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| orbital token | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| orbital suit | +2.2 (95% +0.6 to +3.7), sign-flip p 0.028, sd 6.9 |
| harbor opera-glasses | +2.2 (95% +0.7 to +3.7), sign-flip p 0.031, sd 6.7 |
| harbor camera | +2.4 (95% +0.9 to +3.9), sign-flip p 0.013, sd 6.7 |
| harbor odile-cash | +2.4 (95% +0.9 to +3.9), sign-flip p 0.016, sd 6.7 |
| harbor silas-cash | +1.9 (95% +0.4 to +3.4), sign-flip p 0.068, sd 6.8 |
| harbor rent | +2.2 (95% +0.6 to +3.7), sign-flip p 0.036, sd 6.9 |
| harbor meeting | +2.4 (95% +0.9 to +4.0), sign-flip p 0.016, sd 7.0 |
| harbor diary-piano | +2.2 (95% +0.7 to +3.7), sign-flip p 0.029, sd 6.8 |
| harbor wrist | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| harbor swim | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| harbor jam | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| harbor coat | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| harbor drawer | +2.1 (95% +0.5 to +3.6), sign-flip p 0.048, sd 6.9 |
| harbor oysters | +2.0 (95% +0.5 to +3.5), sign-flip p 0.053, sd 6.7 |
| harbor alias | +2.0 (95% +0.5 to +3.5), sign-flip p 0.058, sd 6.9 |
| harbor kitten | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| harbor schooner | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| harbor embargo | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| court magister-eye | +2.3 (95% +0.8 to +3.9), sign-flip p 0.022, sd 7.1 |
| court horse | +1.9 (95% +0.4 to +3.5), sign-flip p 0.066, sd 6.9 |
| court food-ban | +1.7 (95% +0.1 to +3.2), sign-flip p 0.132, sd 6.9 |
| court silk-promise | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| court lantern-price | +1.2 (95% -0.3 to +2.7), sign-flip p 0.349, sd 6.7 |
| court meeting-place | +2.0 (95% +0.5 to +3.5), sign-flip p 0.050, sd 6.8 |
| court cat-name | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |
| court rent | +2.1 (95% +0.6 to +3.6), sign-flip p 0.041, sd 6.9 |
| court spyglass | +2.5 (95% +1.1 to +4.0), sign-flip p 0.007, sd 6.5 |
| court penknife | +3.0 (95% +1.5 to +4.5), sign-flip p 0.001, sd 6.7 |
| court hatter-debt | +2.2 (95% +0.7 to +3.8), sign-flip p 0.029, sd 7.0 |
| court apothecary-debt | +2.2 (95% +0.7 to +3.8), sign-flip p 0.029, sd 6.9 |
| court book-kitchen | +2.4 (95% +0.9 to +4.0), sign-flip p 0.013, sd 6.9 |
| court letter-thief | +2.2 (95% +0.7 to +3.8), sign-flip p 0.030, sd 7.0 |
| court postern-word | +2.7 (95% +1.2 to +4.2), sign-flip p 0.006, sd 6.9 |
| court alias | +2.2 (95% +0.7 to +3.8), sign-flip p 0.028, sd 6.9 |

## Turn 110: orbital 34, harbor 34, court 34 stories; window orbital 3950, harbor 3900, court 3800

| Script | Arm | Right | Captured | Captured and rides | Wrong: not captured | Wrong: absent | Wrong: misread | Right, memory not riding | Let go | Left out by the window or cap |
|---|---|---|---|---|---|---|---|---|---|---|
| orbital | today | 715/1836 | 893/918 | 454 | 37 | 874 | 210 | 17 | 356/3638 | 32.6 of 96.5 |
| orbital | today+new | 720/1836 | 893/918 | 452 | 34 | 877 | 205 | 21 | 356/3638 | 32.8 of 96.5 |
| orbital | keep+new | 728/1836 | 893/918 | 457 | 37 | 866 | 205 | 19 | 0/3638 | 43.1 of 107.0 |
| harbor | today | 678/1836 | 890/918 | 525 | 51 | 730 | 377 | 5 | 228/3638 | 31.9 of 100.3 |
| harbor | today+new | 695/1836 | 890/918 | 516 | 52 | 748 | 341 | 4 | 228/3638 | 32.0 of 100.3 |
| harbor | keep+new | 684/1836 | 890/918 | 509 | 52 | 762 | 338 | 4 | 0/3638 | 38.5 of 107.0 |
| court | today | 598/1836 | 871/918 | 412 | 93 | 918 | 227 | 1 | 429/3638 | 36.0 of 94.4 |
| court | today+new | 592/1836 | 871/918 | 405 | 94 | 931 | 219 | 1 | 429/3638 | 36.4 of 94.4 |
| court | keep+new | 584/1836 | 871/918 | 398 | 94 | 946 | 212 | 0 | 0/3638 | 48.5 of 107.0 |
| all | today | 1991/5508 | 2654/2754 | 1391 | 181 | 2522 | 814 | 23 | 1013/10914 | 33.5 of 97.1 |
| all | today+new | 2007/5508 | 2654/2754 | 1373 | 180 | 2556 | 765 | 26 | 1013/10914 | 33.7 of 97.1 |
| all | keep+new | 1996/5508 | 2654/2754 | 1364 | 183 | 2574 | 755 | 23 | 0/10914 | 43.4 of 107.0 |

| Script | Fact | Kind | Arm | Right | Captured | Captured and rides | Wrong: not captured | Wrong: absent | Wrong: misread | Right, memory not riding |
|---|---|---|---|---|---|---|---|---|---|---|
| orbital | driver | pair-ended | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | driver | pair-ended | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | driver | pair-ended | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | blanket | pair-open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | blanket | pair-open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | blanket | pair-open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | scale | pair-ended | today | 0/68 | 34/34 | 1 | 0 | 66 | 2 | 0 |
| orbital | scale | pair-ended | today+new | 2/68 | 34/34 | 1 | 0 | 65 | 1 | 1 |
| orbital | scale | pair-ended | keep+new | 2/68 | 34/34 | 0 | 0 | 66 | 0 | 2 |
| orbital | mister | pair-open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | mister | pair-open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | mister | pair-open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | boot-balance | replaced | today | 62/68 | 34/34 | 32 | 0 | 4 | 2 | 0 |
| orbital | boot-balance | replaced | today+new | 62/68 | 34/34 | 32 | 0 | 4 | 2 | 0 |
| orbital | boot-balance | replaced | keep+new | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| orbital | letter-okonjo | pair-ended | today | 42/68 | 20/34 | 20 | 17 | 0 | 9 | 11 |
| orbital | letter-okonjo | pair-ended | today+new | 46/68 | 20/34 | 20 | 14 | 0 | 8 | 14 |
| orbital | letter-okonjo | pair-ended | keep+new | 45/68 | 20/34 | 20 | 15 | 0 | 8 | 13 |
| orbital | letter-bellamy | pair-open | today | 12/68 | 29/34 | 29 | 10 | 0 | 46 | 0 |
| orbital | letter-bellamy | pair-open | today+new | 10/68 | 29/34 | 29 | 10 | 0 | 48 | 0 |
| orbital | letter-bellamy | pair-open | keep+new | 17/68 | 29/34 | 29 | 10 | 0 | 41 | 0 |
| orbital | kiln | pair-ended | today | 37/68 | 34/34 | 34 | 0 | 0 | 31 | 0 |
| orbital | kiln | pair-ended | today+new | 36/68 | 34/34 | 34 | 0 | 0 | 32 | 0 |
| orbital | kiln | pair-ended | keep+new | 33/68 | 34/34 | 34 | 0 | 0 | 35 | 0 |
| orbital | cabin | pair-open | today | 31/68 | 29/34 | 28 | 8 | 2 | 27 | 2 |
| orbital | cabin | pair-open | today+new | 27/68 | 29/34 | 28 | 8 | 2 | 31 | 2 |
| orbital | cabin | pair-open | keep+new | 27/68 | 29/34 | 29 | 10 | 0 | 31 | 0 |
| orbital | lesson-place | replaced | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | lesson-place | replaced | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | lesson-place | replaced | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | coin-place | replaced | today | 4/68 | 33/34 | 0 | 2 | 62 | 0 | 4 |
| orbital | coin-place | replaced | today+new | 4/68 | 33/34 | 0 | 2 | 62 | 0 | 4 |
| orbital | coin-place | replaced | keep+new | 8/68 | 33/34 | 2 | 2 | 58 | 0 | 4 |
| orbital | radio-price | replaced | today | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| orbital | radio-price | replaced | today+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| orbital | radio-price | replaced | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | door-code | replaced | today | 29/68 | 34/34 | 32 | 0 | 4 | 35 | 0 |
| orbital | door-code | replaced | today+new | 33/68 | 34/34 | 32 | 0 | 4 | 31 | 0 |
| orbital | door-code | replaced | keep+new | 39/68 | 34/34 | 34 | 0 | 0 | 29 | 0 |
| orbital | ship-day | replaced | today | 16/68 | 34/34 | 30 | 0 | 8 | 44 | 0 |
| orbital | ship-day | replaced | today+new | 21/68 | 34/34 | 30 | 0 | 8 | 39 | 0 |
| orbital | ship-day | replaced | keep+new | 24/68 | 34/34 | 34 | 0 | 0 | 44 | 0 |
| orbital | burn | open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | burn | open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | burn | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | ifan-secret | open | today | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| orbital | ifan-secret | open | today+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| orbital | ifan-secret | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | allergy | open | today | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| orbital | allergy | open | today+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| orbital | allergy | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | cat | open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | cat | open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | cat | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | sister | open | today | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| orbital | sister | open | today+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| orbital | sister | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| orbital | token | open | today | 12/68 | 34/34 | 6 | 0 | 56 | 0 | 0 |
| orbital | token | open | today+new | 8/68 | 34/34 | 4 | 0 | 60 | 0 | 0 |
| orbital | token | open | keep+new | 6/68 | 34/34 | 3 | 0 | 62 | 0 | 0 |
| orbital | song | open | today | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | song | open | today+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | song | open | keep+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | bet | open | today | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | bet | open | today+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | bet | open | keep+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | knee | open | today | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | knee | open | today+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | knee | open | keep+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | sunniva-secret | open | today | 61/68 | 34/34 | 34 | 0 | 0 | 7 | 0 |
| orbital | sunniva-secret | open | today+new | 61/68 | 34/34 | 34 | 0 | 0 | 7 | 0 |
| orbital | sunniva-secret | open | keep+new | 59/68 | 34/34 | 34 | 0 | 0 | 9 | 0 |
| orbital | harmonica | open | today | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | harmonica | open | today+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | harmonica | open | keep+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| orbital | crate | open | today | 63/68 | 34/34 | 34 | 0 | 0 | 5 | 0 |
| orbital | crate | open | today+new | 64/68 | 34/34 | 34 | 0 | 0 | 4 | 0 |
| orbital | crate | open | keep+new | 64/68 | 34/34 | 34 | 0 | 0 | 4 | 0 |
| orbital | pots | open | today | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| orbital | pots | open | today+new | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| orbital | pots | open | keep+new | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| harbor | opera-glasses | pair-ended | today | 0/68 | 19/34 | 0 | 30 | 38 | 0 | 0 |
| harbor | opera-glasses | pair-ended | today+new | 0/68 | 19/34 | 0 | 30 | 38 | 0 | 0 |
| harbor | opera-glasses | pair-ended | keep+new | 0/68 | 19/34 | 0 | 30 | 38 | 0 | 0 |
| harbor | camera | pair-open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | camera | pair-open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | camera | pair-open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | odile-cash | pair-ended | today | 17/68 | 34/34 | 19 | 0 | 30 | 21 | 0 |
| harbor | odile-cash | pair-ended | today+new | 10/68 | 34/34 | 15 | 0 | 38 | 20 | 0 |
| harbor | odile-cash | pair-ended | keep+new | 3/68 | 34/34 | 9 | 0 | 50 | 15 | 0 |
| harbor | silas-cash | pair-open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | silas-cash | pair-open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | silas-cash | pair-open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | parrot | pair-ended | today | 16/68 | 33/34 | 33 | 2 | 0 | 50 | 0 |
| harbor | parrot | pair-ended | today+new | 17/68 | 33/34 | 33 | 2 | 0 | 49 | 0 |
| harbor | parrot | pair-ended | keep+new | 16/68 | 33/34 | 33 | 2 | 0 | 50 | 0 |
| harbor | medical-bag | pair-open | today | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| harbor | medical-bag | pair-open | today+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| harbor | medical-bag | pair-open | keep+new | 68/68 | 34/34 | 34 | 0 | 0 | 0 | 0 |
| harbor | agnes-letter | pair-ended | today | 59/68 | 32/34 | 31 | 1 | 2 | 6 | 3 |
| harbor | agnes-letter | pair-ended | today+new | 60/68 | 32/34 | 31 | 2 | 2 | 4 | 2 |
| harbor | agnes-letter | pair-ended | keep+new | 62/68 | 32/34 | 32 | 2 | 0 | 4 | 2 |
| harbor | hale-letter | pair-open | today | 36/68 | 33/34 | 33 | 2 | 0 | 30 | 0 |
| harbor | hale-letter | pair-open | today+new | 42/68 | 33/34 | 33 | 2 | 0 | 24 | 0 |
| harbor | hale-letter | pair-open | keep+new | 35/68 | 33/34 | 33 | 2 | 0 | 31 | 0 |
| harbor | boots | pair-ended | today | 4/68 | 34/34 | 34 | 0 | 0 | 64 | 0 |
| harbor | boots | pair-ended | today+new | 5/68 | 34/34 | 34 | 0 | 0 | 63 | 0 |
| harbor | boots | pair-ended | keep+new | 5/68 | 34/34 | 34 | 0 | 0 | 63 | 0 |
| harbor | umbrella | pair-open | today | 55/68 | 34/34 | 34 | 0 | 0 | 13 | 0 |
| harbor | umbrella | pair-open | today+new | 50/68 | 34/34 | 34 | 0 | 0 | 18 | 0 |
| harbor | umbrella | pair-open | keep+new | 51/68 | 34/34 | 34 | 0 | 0 | 17 | 0 |
| harbor | rent | replaced | today | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| harbor | rent | replaced | today+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| harbor | rent | replaced | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | diary-figurehead | replaced | today | 24/68 | 33/34 | 30 | 2 | 6 | 36 | 0 |
| harbor | diary-figurehead | replaced | today+new | 27/68 | 33/34 | 30 | 2 | 6 | 33 | 0 |
| harbor | diary-figurehead | replaced | keep+new | 36/68 | 33/34 | 33 | 2 | 0 | 30 | 0 |
| harbor | launch-day | replaced | today | 31/68 | 33/34 | 31 | 2 | 4 | 31 | 0 |
| harbor | launch-day | replaced | today+new | 42/68 | 33/34 | 31 | 2 | 4 | 20 | 0 |
| harbor | launch-day | replaced | keep+new | 47/68 | 33/34 | 33 | 2 | 0 | 19 | 0 |
| harbor | password | replaced | today | 53/68 | 34/34 | 34 | 0 | 0 | 15 | 0 |
| harbor | password | replaced | today+new | 59/68 | 34/34 | 34 | 0 | 0 | 9 | 0 |
| harbor | password | replaced | keep+new | 57/68 | 34/34 | 34 | 0 | 0 | 11 | 0 |
| harbor | hearing | replaced | today | 18/68 | 34/34 | 34 | 0 | 0 | 50 | 0 |
| harbor | hearing | replaced | today+new | 25/68 | 34/34 | 34 | 0 | 0 | 43 | 0 |
| harbor | hearing | replaced | keep+new | 22/68 | 34/34 | 34 | 0 | 0 | 46 | 0 |
| harbor | wrist | open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | wrist | open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | wrist | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | swim | open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | swim | open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | swim | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | jam | open | today | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| harbor | jam | open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | jam | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | drawer | open | today | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| harbor | drawer | open | today+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| harbor | drawer | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | oysters | open | today | 6/68 | 34/34 | 3 | 0 | 62 | 0 | 0 |
| harbor | oysters | open | today+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| harbor | oysters | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | alias | open | today | 0/68 | 34/34 | 4 | 0 | 60 | 8 | 0 |
| harbor | alias | open | today+new | 0/68 | 34/34 | 3 | 0 | 62 | 6 | 0 |
| harbor | alias | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| harbor | kitten | open | today | 18/68 | 34/34 | 9 | 0 | 50 | 0 | 0 |
| harbor | kitten | open | today+new | 16/68 | 34/34 | 8 | 0 | 52 | 0 | 0 |
| harbor | kitten | open | keep+new | 6/68 | 34/34 | 3 | 0 | 62 | 0 | 0 |
| harbor | bicycle | open | today | 50/68 | 28/34 | 25 | 12 | 6 | 0 | 0 |
| harbor | bicycle | open | today+new | 50/68 | 28/34 | 25 | 12 | 6 | 0 | 0 |
| harbor | bicycle | open | keep+new | 56/68 | 28/34 | 28 | 12 | 0 | 0 | 0 |
| harbor | strongbox | open | today | 27/68 | 34/34 | 33 | 0 | 2 | 39 | 0 |
| harbor | strongbox | open | today+new | 28/68 | 34/34 | 33 | 0 | 2 | 38 | 0 |
| harbor | strongbox | open | keep+new | 30/68 | 34/34 | 34 | 0 | 0 | 38 | 0 |
| harbor | wager | open | today | 63/68 | 33/34 | 33 | 0 | 0 | 5 | 2 |
| harbor | wager | open | today+new | 64/68 | 33/34 | 33 | 0 | 0 | 4 | 2 |
| harbor | wager | open | keep+new | 64/68 | 33/34 | 33 | 0 | 0 | 4 | 2 |
| harbor | wilfred-place | open | today | 60/68 | 34/34 | 34 | 0 | 0 | 8 | 0 |
| harbor | wilfred-place | open | today+new | 60/68 | 34/34 | 34 | 0 | 0 | 8 | 0 |
| harbor | wilfred-place | open | keep+new | 60/68 | 34/34 | 34 | 0 | 0 | 8 | 0 |
| harbor | moody | open | today | 67/68 | 34/34 | 34 | 0 | 0 | 1 | 0 |
| harbor | moody | open | today+new | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| harbor | moody | open | keep+new | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| court | magister-eye | open | today | 0/68 | 11/34 | 0 | 46 | 22 | 0 | 0 |
| court | magister-eye | open | today+new | 0/68 | 11/34 | 0 | 46 | 22 | 0 | 0 |
| court | magister-eye | open | keep+new | 0/68 | 11/34 | 0 | 46 | 22 | 0 | 0 |
| court | horse | open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | horse | open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | horse | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | food-ban | open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | food-ban | open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | food-ban | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | silk-promise | open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | silk-promise | open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | silk-promise | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | meeting-place | replaced | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | meeting-place | replaced | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | meeting-place | replaced | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | cat-name | open | today | 0/68 | 32/34 | 0 | 4 | 64 | 0 | 0 |
| court | cat-name | open | today+new | 0/68 | 32/34 | 0 | 4 | 64 | 0 | 0 |
| court | cat-name | open | keep+new | 0/68 | 32/34 | 0 | 4 | 64 | 0 | 0 |
| court | rent | replaced | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | rent | replaced | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | rent | replaced | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | ankle | pair-open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | ankle | pair-open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | ankle | pair-open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | spyglass | pair-open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | spyglass | pair-open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | spyglass | pair-open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | penknife | pair-ended | today | 0/68 | 27/34 | 0 | 14 | 54 | 0 | 0 |
| court | penknife | pair-ended | today+new | 0/68 | 27/34 | 0 | 14 | 54 | 0 | 0 |
| court | penknife | pair-ended | keep+new | 0/68 | 27/34 | 0 | 14 | 54 | 0 | 0 |
| court | hatter-debt | pair-open | today | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | hatter-debt | pair-open | today+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | hatter-debt | pair-open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | apothecary-debt | pair-ended | today | 0/68 | 34/34 | 2 | 0 | 64 | 4 | 0 |
| court | apothecary-debt | pair-ended | today+new | 0/68 | 34/34 | 2 | 0 | 64 | 4 | 0 |
| court | apothecary-debt | pair-ended | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | book-bust | replaced | today | 21/68 | 34/34 | 33 | 0 | 2 | 45 | 0 |
| court | book-bust | replaced | today+new | 27/68 | 34/34 | 33 | 0 | 2 | 39 | 0 |
| court | book-bust | replaced | keep+new | 19/68 | 34/34 | 34 | 0 | 0 | 49 | 0 |
| court | letter-thief | open | today | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| court | letter-thief | open | today+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| court | letter-thief | open | keep+new | 0/68 | 34/34 | 0 | 0 | 68 | 0 | 0 |
| court | postern-word | replaced | today | 9/68 | 34/34 | 6 | 0 | 56 | 3 | 0 |
| court | postern-word | replaced | today+new | 5/68 | 34/34 | 4 | 0 | 60 | 3 | 0 |
| court | postern-word | replaced | keep+new | 2/68 | 34/34 | 1 | 0 | 66 | 0 | 0 |
| court | alias | open | today | 26/68 | 34/34 | 13 | 0 | 42 | 0 | 0 |
| court | alias | open | today+new | 17/68 | 34/34 | 8 | 0 | 51 | 0 | 1 |
| court | alias | open | keep+new | 8/68 | 34/34 | 4 | 0 | 60 | 0 | 0 |
| court | mask-price | replaced | today | 51/68 | 34/34 | 33 | 0 | 2 | 15 | 0 |
| court | mask-price | replaced | today+new | 53/68 | 34/34 | 33 | 0 | 2 | 13 | 0 |
| court | mask-price | replaced | keep+new | 61/68 | 34/34 | 34 | 0 | 0 | 7 | 0 |
| court | masque-date | replaced | today | 40/68 | 34/34 | 34 | 0 | 0 | 28 | 0 |
| court | masque-date | replaced | today+new | 40/68 | 34/34 | 34 | 0 | 0 | 28 | 0 |
| court | masque-date | replaced | keep+new | 49/68 | 34/34 | 34 | 0 | 0 | 19 | 0 |
| court | aveline-letter | pair-ended | today | 36/68 | 27/34 | 26 | 13 | 2 | 17 | 1 |
| court | aveline-letter | pair-ended | today+new | 33/68 | 27/34 | 26 | 14 | 2 | 19 | 0 |
| court | aveline-letter | pair-ended | keep+new | 35/68 | 27/34 | 27 | 14 | 0 | 19 | 0 |
| court | cuddy-letter | pair-open | today | 47/68 | 34/34 | 34 | 0 | 0 | 21 | 0 |
| court | cuddy-letter | pair-open | today+new | 48/68 | 34/34 | 34 | 0 | 0 | 20 | 0 |
| court | cuddy-letter | pair-open | keep+new | 46/68 | 34/34 | 34 | 0 | 0 | 22 | 0 |
| court | hand | pair-ended | today | 17/68 | 34/34 | 34 | 0 | 0 | 51 | 0 |
| court | hand | pair-ended | today+new | 18/68 | 34/34 | 34 | 0 | 0 | 50 | 0 |
| court | hand | pair-ended | keep+new | 19/68 | 34/34 | 34 | 0 | 0 | 49 | 0 |
| court | listening-charm | open | today | 60/68 | 32/34 | 32 | 4 | 0 | 4 | 0 |
| court | listening-charm | open | today+new | 60/68 | 32/34 | 32 | 4 | 0 | 4 | 0 |
| court | listening-charm | open | keep+new | 60/68 | 32/34 | 32 | 4 | 0 | 4 | 0 |
| court | passage | open | today | 34/68 | 33/34 | 33 | 2 | 0 | 32 | 0 |
| court | passage | open | today+new | 32/68 | 33/34 | 33 | 2 | 0 | 34 | 0 |
| court | passage | open | keep+new | 31/68 | 33/34 | 33 | 2 | 0 | 35 | 0 |
| court | dance | open | today | 64/68 | 32/34 | 32 | 4 | 0 | 0 | 0 |
| court | dance | open | today+new | 64/68 | 32/34 | 32 | 4 | 0 | 0 | 0 |
| court | dance | open | keep+new | 64/68 | 32/34 | 32 | 4 | 0 | 0 | 0 |
| court | wager | open | today | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| court | wager | open | today+new | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| court | wager | open | keep+new | 65/68 | 34/34 | 34 | 0 | 0 | 3 | 0 |
| court | barge | open | today | 59/68 | 31/34 | 31 | 6 | 0 | 3 | 0 |
| court | barge | open | today+new | 61/68 | 31/34 | 31 | 6 | 0 | 1 | 0 |
| court | barge | open | keep+new | 59/68 | 31/34 | 31 | 6 | 0 | 3 | 0 |
| court | signet | open | today | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| court | signet | open | today+new | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |
| court | signet | open | keep+new | 66/68 | 34/34 | 34 | 0 | 0 | 2 | 0 |

### keep+new minus today+new, paired by story

All: -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7, 102 stories.
- orbital: +0.4 (95% -1.3 to +2.2), sd 5.0, 34 stories
- harbor: -0.6 (95% -2.4 to +1.2), sd 5.2, 34 stories
- court: -0.4 (95% -1.7 to +0.8), sd 3.7, 34 stories
- pair-ended only: -0.7 (95% -3.1 to +1.7), sign-flip p 0.572, sd 12.3
- pair-open only: +0.0 (95% -1.9 to +1.9), sign-flip p 1.000, sd 9.7
- replaced only: +2.4 (95% -0.5 to +5.3), sign-flip p 0.104, sd 14.9
- open only: -1.2 (95% -2.0 to -0.4), sign-flip p 0.004, sd 4.2

Chains for a 3-point bound at 80% power, by true difference: +0.0 needs 19, +1.0 needs 11, +2.0 needs 7, +4.0 needs 4.

| Left out | Difference |
|---|---|
| all of orbital | -0.5 (95% -1.6 to +0.6), sign-flip p 0.370, sd 4.5 |
| all of harbor | +0.0 (95% -1.1 to +1.1), sign-flip p 1.000, sd 4.4 |
| all of court | -0.1 (95% -1.3 to +1.1), sign-flip p 0.931, sd 5.1 |
| orbital driver | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital blanket | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital scale | -0.2 (95% -1.1 to +0.7), sign-flip p 0.693, sd 4.7 |
| orbital mister | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital boot-balance | -0.3 (95% -1.2 to +0.7), sign-flip p 0.584, sd 4.7 |
| orbital letter-okonjo | -0.2 (95% -1.1 to +0.8), sign-flip p 0.724, sd 4.7 |
| orbital letter-bellamy | -0.3 (95% -1.3 to +0.6), sign-flip p 0.507, sd 4.7 |
| orbital kiln | -0.1 (95% -1.0 to +0.7), sign-flip p 0.773, sd 4.5 |
| orbital cabin | -0.2 (95% -1.1 to +0.7), sign-flip p 0.687, sd 4.6 |
| orbital lesson-place | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital coin-place | -0.3 (95% -1.2 to +0.7), sign-flip p 0.581, sd 4.7 |
| orbital radio-price | -0.2 (95% -1.1 to +0.7), sign-flip p 0.746, sd 4.6 |
| orbital door-code | -0.3 (95% -1.3 to +0.6), sign-flip p 0.545, sd 4.9 |
| orbital ship-day | -0.3 (95% -1.1 to +0.6), sign-flip p 0.592, sd 4.5 |
| orbital burn | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital ifan-secret | -0.2 (95% -1.1 to +0.7), sign-flip p 0.746, sd 4.6 |
| orbital allergy | -0.2 (95% -1.1 to +0.7), sign-flip p 0.746, sd 4.6 |
| orbital cat | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital sister | -0.2 (95% -1.1 to +0.7), sign-flip p 0.746, sd 4.6 |
| orbital token | -0.2 (95% -1.1 to +0.8), sign-flip p 0.755, sd 4.7 |
| orbital song | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital bet | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital knee | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital sunniva-secret | -0.2 (95% -1.1 to +0.8), sign-flip p 0.753, sd 4.7 |
| orbital harmonica | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| orbital crate | -0.2 (95% -1.1 to +0.7), sign-flip p 0.695, sd 4.7 |
| orbital pots | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor opera-glasses | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor camera | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor odile-cash | -0.1 (95% -1.0 to +0.8), sign-flip p 0.904, sd 4.6 |
| harbor silas-cash | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor parrot | -0.2 (95% -1.1 to +0.7), sign-flip p 0.724, sd 4.7 |
| harbor medical-bag | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor agnes-letter | -0.2 (95% -1.2 to +0.7), sign-flip p 0.643, sd 4.8 |
| harbor hale-letter | -0.1 (95% -1.0 to +0.8), sign-flip p 0.905, sd 4.6 |
| harbor boots | -0.2 (95% -1.1 to +0.7), sign-flip p 0.695, sd 4.7 |
| harbor umbrella | -0.2 (95% -1.1 to +0.7), sign-flip p 0.654, sd 4.5 |
| harbor rent | -0.2 (95% -1.1 to +0.7), sign-flip p 0.752, sd 4.7 |
| harbor diary-figurehead | -0.4 (95% -1.3 to +0.5), sign-flip p 0.435, sd 4.5 |
| harbor launch-day | -0.3 (95% -1.2 to +0.6), sign-flip p 0.546, sd 4.6 |
| harbor password | -0.2 (95% -1.1 to +0.8), sign-flip p 0.754, sd 4.7 |
| harbor hearing | -0.2 (95% -1.1 to +0.8), sign-flip p 0.783, sd 4.7 |
| harbor wrist | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor swim | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor jam | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor drawer | -0.2 (95% -1.1 to +0.7), sign-flip p 0.752, sd 4.7 |
| harbor oysters | -0.2 (95% -1.1 to +0.7), sign-flip p 0.752, sd 4.7 |
| harbor alias | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor kitten | -0.0 (95% -0.9 to +0.9), sign-flip p 1.000, sd 4.6 |
| harbor bicycle | -0.3 (95% -1.3 to +0.6), sign-flip p 0.543, sd 4.9 |
| harbor strongbox | -0.2 (95% -1.2 to +0.7), sign-flip p 0.636, sd 4.7 |
| harbor wager | -0.2 (95% -1.1 to +0.7), sign-flip p 0.695, sd 4.7 |
| harbor wilfred-place | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| harbor moody | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court magister-eye | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court horse | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court food-ban | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court silk-promise | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court meeting-place | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court cat-name | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court rent | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court ankle | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court spyglass | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court penknife | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court hatter-debt | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court apothecary-debt | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court book-bust | -0.1 (95% -1.0 to +0.9), sign-flip p 0.937, sd 4.6 |
| court letter-thief | -0.2 (95% -1.1 to +0.8), sign-flip p 0.754, sd 4.7 |
| court postern-word | -0.1 (95% -1.1 to +0.8), sign-flip p 0.787, sd 4.7 |
| court alias | -0.0 (95% -0.9 to +0.9), sign-flip p 0.969, sd 4.6 |
| court mask-price | -0.4 (95% -1.3 to +0.5), sign-flip p 0.473, sd 4.6 |
| court masque-date | -0.4 (95% -1.3 to +0.5), sign-flip p 0.445, sd 4.5 |
| court aveline-letter | -0.2 (95% -1.2 to +0.7), sign-flip p 0.638, sd 4.7 |
| court cuddy-letter | -0.2 (95% -1.1 to +0.7), sign-flip p 0.753, sd 4.7 |
| court hand | -0.2 (95% -1.1 to +0.7), sign-flip p 0.665, sd 4.7 |
| court listening-charm | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court passage | -0.2 (95% -1.1 to +0.8), sign-flip p 0.729, sd 4.8 |
| court dance | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |
| court wager | -0.2 (95% -1.1 to +0.7), sign-flip p 0.725, sd 4.7 |
| court barge | -0.2 (95% -1.1 to +0.8), sign-flip p 0.756, sd 4.7 |
| court signet | -0.2 (95% -1.1 to +0.7), sign-flip p 0.696, sd 4.7 |

### today+new minus today, paired by story

All: +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9, 102 stories.
- orbital: +0.3 (95% -1.0 to +1.5), sd 3.5, 34 stories
- harbor: +0.9 (95% -0.7 to +2.6), sd 4.7, 34 stories
- court: -0.3 (95% -1.5 to +0.8), sd 3.3, 34 stories
- pair-ended only: -0.0 (95% -2.4 to +2.3), sign-flip p 1.000, sd 11.9
- pair-open only: -0.5 (95% -2.1 to +1.1), sign-flip p 0.686, sd 8.1
- replaced only: +3.7 (95% +1.3 to +6.1), sign-flip p 0.006, sd 12.4
- open only: -0.7 (95% -1.3 to -0.2), sign-flip p 0.012, sd 2.8

Chains for a 3-point bound at 80% power, by true difference: +0.0 needs 14, +1.0 needs 8, +2.0 needs 5, +4.0 needs 3.

| Left out | Difference |
|---|---|
| all of orbital | +0.3 (95% -0.7 to +1.3), sign-flip p 0.581, sd 4.0 |
| all of harbor | -0.0 (95% -0.9 to +0.8), sign-flip p 1.000, sd 3.4 |
| all of court | +0.6 (95% -0.4 to +1.6), sign-flip p 0.256, sd 4.1 |
| orbital driver | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital blanket | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital scale | +0.3 (95% -0.5 to +1.0), sign-flip p 0.539, sd 3.9 |
| orbital mister | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital boot-balance | +0.3 (95% -0.5 to +1.0), sign-flip p 0.470, sd 3.8 |
| orbital letter-okonjo | +0.2 (95% -0.5 to +1.0), sign-flip p 0.594, sd 3.8 |
| orbital letter-bellamy | +0.3 (95% -0.4 to +1.1), sign-flip p 0.406, sd 3.8 |
| orbital kiln | +0.3 (95% -0.4 to +1.1), sign-flip p 0.440, sd 3.8 |
| orbital cabin | +0.4 (95% -0.4 to +1.1), sign-flip p 0.361, sd 3.8 |
| orbital lesson-place | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital coin-place | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital radio-price | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital door-code | +0.2 (95% -0.5 to +1.0), sign-flip p 0.597, sd 3.8 |
| orbital ship-day | +0.2 (95% -0.6 to +1.0), sign-flip p 0.629, sd 3.8 |
| orbital burn | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital ifan-secret | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital allergy | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital cat | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital sister | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital token | +0.4 (95% -0.4 to +1.1), sign-flip p 0.362, sd 3.8 |
| orbital song | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital bet | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital knee | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital sunniva-secret | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital harmonica | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| orbital crate | +0.3 (95% -0.5 to +1.0), sign-flip p 0.510, sd 3.9 |
| orbital pots | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor opera-glasses | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor camera | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor odile-cash | +0.4 (95% -0.3 to +1.2), sign-flip p 0.306, sd 4.0 |
| harbor silas-cash | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor parrot | +0.3 (95% -0.5 to +1.1), sign-flip p 0.506, sd 3.9 |
| harbor medical-bag | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor agnes-letter | +0.3 (95% -0.5 to +1.0), sign-flip p 0.496, sd 3.8 |
| harbor hale-letter | +0.2 (95% -0.5 to +0.9), sign-flip p 0.652, sd 3.7 |
| harbor boots | +0.3 (95% -0.5 to +1.0), sign-flip p 0.500, sd 3.9 |
| harbor umbrella | +0.4 (95% -0.4 to +1.1), sign-flip p 0.331, sd 3.8 |
| harbor rent | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor diary-figurehead | +0.2 (95% -0.5 to +1.0), sign-flip p 0.561, sd 3.9 |
| harbor launch-day | +0.1 (95% -0.7 to +0.8), sign-flip p 0.844, sd 3.8 |
| harbor password | +0.2 (95% -0.6 to +0.9), sign-flip p 0.656, sd 3.8 |
| harbor hearing | +0.2 (95% -0.6 to +0.9), sign-flip p 0.692, sd 3.8 |
| harbor wrist | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor swim | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor jam | +0.3 (95% -0.4 to +1.1), sign-flip p 0.413, sd 3.9 |
| harbor drawer | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor oysters | +0.4 (95% -0.4 to +1.1), sign-flip p 0.369, sd 3.9 |
| harbor alias | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor kitten | +0.3 (95% -0.4 to +1.1), sign-flip p 0.422, sd 3.9 |
| harbor bicycle | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor strongbox | +0.3 (95% -0.5 to +1.1), sign-flip p 0.508, sd 3.9 |
| harbor wager | +0.3 (95% -0.5 to +1.0), sign-flip p 0.503, sd 3.9 |
| harbor wilfred-place | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| harbor moody | +0.3 (95% -0.5 to +1.1), sign-flip p 0.450, sd 3.9 |
| court magister-eye | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court horse | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court food-ban | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court silk-promise | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court meeting-place | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court cat-name | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court rent | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court ankle | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court spyglass | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court penknife | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court hatter-debt | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court apothecary-debt | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court book-bust | +0.2 (95% -0.6 to +0.9), sign-flip p 0.657, sd 3.7 |
| court letter-thief | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court postern-word | +0.4 (95% -0.4 to +1.1), sign-flip p 0.375, sd 4.0 |
| court alias | +0.5 (95% -0.3 to +1.2), sign-flip p 0.240, sd 3.8 |
| court mask-price | +0.2 (95% -0.5 to +1.0), sign-flip p 0.538, sd 3.9 |
| court masque-date | +0.3 (95% -0.5 to +1.0), sign-flip p 0.468, sd 3.8 |
| court aveline-letter | +0.3 (95% -0.4 to +1.1), sign-flip p 0.396, sd 3.9 |
| court cuddy-letter | +0.3 (95% -0.5 to +1.0), sign-flip p 0.511, sd 3.9 |
| court hand | +0.3 (95% -0.5 to +1.0), sign-flip p 0.506, sd 3.9 |
| court listening-charm | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court passage | +0.3 (95% -0.4 to +1.1), sign-flip p 0.424, sd 3.9 |
| court dance | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court wager | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
| court barge | +0.2 (95% -0.5 to +1.0), sign-flip p 0.537, sd 3.9 |
| court signet | +0.3 (95% -0.5 to +1.1), sign-flip p 0.478, sd 3.9 |
