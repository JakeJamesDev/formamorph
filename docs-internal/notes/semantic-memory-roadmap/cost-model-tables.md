# Memory cost model: full tables (2026-12-02)

Output of `memory-cost-model.cli.ts --totals`. How to run it: [notes](notes.md).

Modeled, not production. facts: 24 stored stories, world veilwood.
Narration system prompt characters by world: open-chat 3344, drone 12055, valentines 12757, rampage 13758, veilwood 15440, sugarscape 16287, slime 17607, emberwatch 19407.
Characters per token: input 4.44, output 4.93. Stored summary 86 characters, stored narration 705, long narration 1600.
Stats 6, items 0, locations 13. Saving = today's cost minus keep-all's, as a percent of today's, without cache / with the prefix cached.

### Mark: 10,750-token window, 18% dropped, Thinking Off

#### Turn 50, stored summaries, stored narrations

Memories in the narration: today 38.3, keep 46.0. Stories with a trimmed band: today +0.0%, keep +0.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 4,861 | 3,417 | 105 | 41.3% | 45.5% |
| narration | keep | 5,011 | 3,458 | 105 | 42.5% | 47.3% |
| choices | today | 2,167 | 2,035 | 39 | 18.2% | 16.1% |
| choices | keep | 2,167 | 2,035 | 39 | 18.2% | 16.1% |
| statUpdates | today | 1,571 | 1,411 | 49 | 13.7% | 13.0% |
| statUpdates | keep | 1,571 | 1,411 | 49 | 13.7% | 13.0% |
| narratedMove | today | 1,123 | 926 | 1 | 9.0% | 8.5% |
| narratedMove | keep | 1,123 | 926 | 1 | 9.0% | 8.5% |
| summary | today | 659 | 452 | 17 | 5.7% | 6.4% |
| summary | keep | 659 | 452 | 17 | 5.7% | 6.4% |
| milestoneSelect | today | 1,498 | 1,390 | 7 | 12.1% | 10.4% |
| **turn** | today | 11,879 | 9,631 | 218 | 100.0% | 100.0% |
| **turn** | keep | 10,532 | 8,282 | 211 | 89.1% | 91.3% |

#### Turn 100, stored summaries, stored narrations

Memories in the narration: today 80.9, keep 96.0. Stories with a trimmed band: today +0.0%, keep +0.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 5,690 | 3,496 | 105 | 42.2% | 48.5% |
| narration | keep | 5,982 | 3,555 | 105 | 44.3% | 51.5% |
| choices | today | 2,167 | 2,035 | 39 | 16.0% | 13.9% |
| choices | keep | 2,167 | 2,035 | 39 | 16.0% | 13.9% |
| statUpdates | today | 1,571 | 1,411 | 49 | 12.1% | 11.2% |
| statUpdates | keep | 1,571 | 1,411 | 49 | 12.1% | 11.2% |
| narratedMove | today | 1,123 | 926 | 1 | 7.9% | 7.3% |
| narratedMove | keep | 1,123 | 926 | 1 | 7.9% | 7.3% |
| summary | today | 659 | 452 | 17 | 5.0% | 5.5% |
| summary | keep | 659 | 452 | 17 | 5.0% | 5.5% |
| milestoneSelect | today | 2,365 | 2,259 | 7 | 16.8% | 13.6% |
| **turn** | today | 13,576 | 10,579 | 218 | 100.0% | 100.0% |
| **turn** | keep | 11,502 | 8,379 | 211 | 85.3% | 89.4% |

#### Turn 200, stored summaries, stored narrations

Memories in the narration: today 163.3, keep 196.0. Stories with a trimmed band: today +0.0%, keep +0.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 7,299 | 4,128 | 105 | 43.4% | 51.1% |
| narration | keep | 7,924 | 4,312 | 105 | 47.0% | 56.1% |
| choices | today | 2,167 | 2,035 | 39 | 13.0% | 11.2% |
| choices | keep | 2,167 | 2,035 | 39 | 13.0% | 11.2% |
| statUpdates | today | 1,571 | 1,411 | 49 | 9.8% | 9.0% |
| statUpdates | keep | 1,571 | 1,411 | 49 | 9.8% | 9.0% |
| narratedMove | today | 1,123 | 926 | 1 | 6.4% | 5.9% |
| narratedMove | keep | 1,123 | 926 | 1 | 6.4% | 5.9% |
| summary | today | 659 | 452 | 17 | 4.1% | 4.4% |
| summary | keep | 659 | 452 | 17 | 4.1% | 4.4% |
| milestoneSelect | today | 4,058 | 3,956 | 7 | 23.3% | 18.3% |
| **turn** | today | 16,876 | 12,908 | 218 | 100.0% | 100.0% |
| **turn** | keep | 13,444 | 9,136 | 211 | 80.3% | 86.7% |

#### Turn 50, 290 summaries, stored narrations

Memories in the narration: today 38.3, keep 46.0. Stories with a trimmed band: today +0.0%, keep +0.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 6,586 | 3,920 | 105 | 42.3% | 48.8% |
| narration | keep | 7,083 | 4,052 | 105 | 45.4% | 53.1% |
| choices | today | 2,167 | 2,035 | 39 | 14.0% | 12.0% |
| choices | keep | 2,167 | 2,035 | 39 | 14.0% | 12.0% |
| statUpdates | today | 1,571 | 1,411 | 49 | 10.5% | 9.7% |
| statUpdates | keep | 1,571 | 1,411 | 49 | 10.5% | 9.7% |
| narratedMove | today | 1,123 | 926 | 1 | 6.9% | 6.3% |
| narratedMove | keep | 1,123 | 926 | 1 | 6.9% | 6.3% |
| summary | today | 659 | 452 | 58 | 5.1% | 6.0% |
| summary | keep | 659 | 452 | 58 | 5.1% | 6.0% |
| milestoneSelect | today | 3,417 | 3,225 | 7 | 21.1% | 17.2% |
| **turn** | today | 15,523 | 11,969 | 259 | 100.0% | 100.0% |
| **turn** | keep | 12,603 | 8,876 | 252 | 82.0% | 87.2% |

#### Turn 100, 290 summaries, stored narrations

Memories in the narration: today 64.4, keep 64.4. Stories with a trimmed band: today +100.0%, keep +100.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 8,274 | 3,132 | 105 | 41.3% | 52.3% |
| narration | keep | 8,274 | 3,132 | 105 | 41.3% | 52.3% |
| choices | today | 2,167 | 2,035 | 39 | 11.0% | 8.9% |
| choices | keep | 2,167 | 2,035 | 39 | 11.0% | 8.9% |
| statUpdates | today | 1,571 | 1,411 | 49 | 8.3% | 7.2% |
| statUpdates | keep | 1,571 | 1,411 | 49 | 8.3% | 7.2% |
| narratedMove | today | 1,123 | 926 | 1 | 5.4% | 4.7% |
| narratedMove | keep | 1,123 | 926 | 1 | 5.4% | 4.7% |
| summary | today | 659 | 452 | 58 | 4.0% | 4.5% |
| summary | keep | 659 | 452 | 58 | 4.0% | 4.5% |
| milestoneSelect | today | 6,215 | 6,027 | 7 | 30.0% | 22.4% |
| **turn** | today | 20,010 | 13,983 | 259 | 100.0% | 100.0% |
| **turn** | keep | 13,794 | 7,957 | 252 | 70.0% | 77.6% |

#### Turn 200, 290 summaries, stored narrations

Memories in the narration: today 64.4, keep 64.4. Stories with a trimmed band: today +100.0%, keep +100.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 8,274 | 3,517 | 105 | 32.8% | 43.3% |
| narration | keep | 8,274 | 3,340 | 105 | 32.8% | 43.9% |
| choices | today | 2,167 | 2,035 | 39 | 8.7% | 7.6% |
| choices | keep | 2,167 | 2,035 | 39 | 8.7% | 7.6% |
| statUpdates | today | 1,571 | 1,411 | 49 | 6.6% | 6.2% |
| statUpdates | keep | 1,571 | 1,411 | 49 | 6.6% | 6.2% |
| narratedMove | today | 1,123 | 926 | 1 | 4.3% | 4.0% |
| narratedMove | keep | 1,123 | 926 | 1 | 4.3% | 4.0% |
| summary | today | 659 | 452 | 58 | 3.2% | 3.8% |
| summary | keep | 659 | 452 | 58 | 3.2% | 3.8% |
| milestoneSelect | today | 11,625 | 11,448 | 7 | 44.5% | 35.1% |
| **turn** | today | 25,420 | 19,789 | 259 | 100.0% | 100.0% |
| **turn** | keep | 13,794 | 8,164 | 252 | 55.5% | 65.6% |

#### Turn 50, stored summaries, 1600 narrations

Memories in the narration: today 38.3, keep 46.0. Stories with a trimmed band: today +0.0%, keep +0.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 5,850 | 3,424 | 324 | 45.0% | 50.1% |
| narration | keep | 6,001 | 3,459 | 324 | 46.0% | 51.4% |
| choices | today | 2,409 | 2,035 | 39 | 16.7% | 14.3% |
| choices | keep | 2,409 | 2,035 | 39 | 16.7% | 14.3% |
| statUpdates | today | 1,814 | 1,411 | 49 | 12.9% | 12.0% |
| statUpdates | keep | 1,814 | 1,411 | 49 | 12.9% | 12.0% |
| narratedMove | today | 1,366 | 926 | 1 | 9.0% | 8.7% |
| narratedMove | keep | 1,366 | 926 | 1 | 9.0% | 8.7% |
| summary | today | 902 | 452 | 17 | 6.3% | 7.1% |
| summary | keep | 902 | 452 | 17 | 6.3% | 7.1% |
| milestoneSelect | today | 1,498 | 1,390 | 7 | 10.0% | 7.7% |
| **turn** | today | 13,839 | 9,638 | 436 | 100.0% | 100.0% |
| **turn** | keep | 12,492 | 8,283 | 429 | 91.0% | 93.6% |

#### Turn 100, stored summaries, 1600 narrations

Memories in the narration: today 80.9, keep 96.0. Stories with a trimmed band: today +0.0%, keep +0.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 6,679 | 3,748 | 324 | 45.4% | 51.3% |
| narration | keep | 6,971 | 3,839 | 324 | 47.2% | 53.5% |
| choices | today | 2,409 | 2,035 | 39 | 15.0% | 12.9% |
| choices | keep | 2,409 | 2,035 | 39 | 15.0% | 12.9% |
| statUpdates | today | 1,814 | 1,411 | 49 | 11.6% | 10.9% |
| statUpdates | keep | 1,814 | 1,411 | 49 | 11.6% | 10.9% |
| narratedMove | today | 1,366 | 926 | 1 | 8.1% | 7.9% |
| narratedMove | keep | 1,366 | 926 | 1 | 8.1% | 7.9% |
| summary | today | 902 | 452 | 17 | 5.7% | 6.5% |
| summary | keep | 902 | 452 | 17 | 5.7% | 6.5% |
| milestoneSelect | today | 2,365 | 2,259 | 7 | 14.2% | 10.6% |
| **turn** | today | 15,536 | 10,831 | 436 | 100.0% | 100.0% |
| **turn** | keep | 13,462 | 8,664 | 429 | 87.6% | 91.7% |

#### Turn 200, stored summaries, 1600 narrations

Memories in the narration: today 161.5, keep 166.0. Stories with a trimmed band: today +50.0%, keep +100.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 8,235 | 3,553 | 324 | 45.8% | 54.4% |
| narration | keep | 8,286 | 3,433 | 324 | 46.1% | 55.2% |
| choices | today | 2,410 | 2,035 | 39 | 12.6% | 10.6% |
| choices | keep | 2,410 | 2,035 | 39 | 12.6% | 10.6% |
| statUpdates | today | 1,814 | 1,411 | 49 | 9.8% | 8.9% |
| statUpdates | keep | 1,814 | 1,411 | 49 | 9.8% | 8.9% |
| narratedMove | today | 1,366 | 926 | 1 | 6.8% | 6.5% |
| narratedMove | keep | 1,366 | 926 | 1 | 6.8% | 6.5% |
| summary | today | 903 | 452 | 17 | 4.7% | 5.3% |
| summary | keep | 903 | 452 | 17 | 4.7% | 5.3% |
| milestoneSelect | today | 4,058 | 3,956 | 7 | 20.3% | 14.4% |
| **turn** | today | 18,785 | 12,333 | 437 | 100.0% | 100.0% |
| **turn** | keep | 14,778 | 8,257 | 429 | 80.0% | 86.5% |

#### Turn 50, 290 summaries, 1600 narrations

Memories in the narration: today 38.3, keep 46.0. Stories with a trimmed band: today +0.0%, keep +0.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 7,575 | 3,933 | 324 | 45.2% | 51.7% |
| narration | keep | 8,072 | 4,052 | 324 | 47.8% | 55.2% |
| choices | today | 2,409 | 2,035 | 39 | 13.4% | 11.4% |
| choices | keep | 2,409 | 2,035 | 39 | 13.4% | 11.4% |
| statUpdates | today | 1,814 | 1,411 | 49 | 10.4% | 9.6% |
| statUpdates | keep | 1,814 | 1,411 | 49 | 10.4% | 9.6% |
| narratedMove | today | 1,366 | 926 | 1 | 7.2% | 7.0% |
| narratedMove | keep | 1,366 | 926 | 1 | 7.2% | 7.0% |
| summary | today | 902 | 452 | 58 | 5.7% | 6.7% |
| summary | keep | 902 | 452 | 58 | 5.7% | 6.7% |
| milestoneSelect | today | 3,417 | 3,225 | 7 | 18.2% | 13.6% |
| **turn** | today | 17,483 | 11,983 | 477 | 100.0% | 100.0% |
| **turn** | keep | 14,563 | 8,876 | 470 | 84.5% | 89.9% |

#### Turn 100, 290 summaries, 1600 narrations

Memories in the narration: today 49.0, keep 49.0. Stories with a trimmed band: today +100.0%, keep +100.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 8,267 | 3,301 | 324 | 41.2% | 50.6% |
| narration | keep | 8,267 | 3,167 | 324 | 41.2% | 51.1% |
| choices | today | 2,409 | 2,035 | 39 | 11.3% | 9.6% |
| choices | keep | 2,409 | 2,035 | 39 | 11.3% | 9.6% |
| statUpdates | today | 1,814 | 1,411 | 49 | 8.7% | 8.1% |
| statUpdates | keep | 1,814 | 1,411 | 49 | 8.7% | 8.1% |
| narratedMove | today | 1,366 | 926 | 1 | 6.1% | 5.9% |
| narratedMove | keep | 1,366 | 926 | 1 | 6.1% | 5.9% |
| summary | today | 902 | 452 | 58 | 4.8% | 5.7% |
| summary | keep | 902 | 452 | 58 | 4.8% | 5.7% |
| milestoneSelect | today | 6,215 | 6,027 | 7 | 27.8% | 20.1% |
| **turn** | today | 20,973 | 14,152 | 477 | 100.0% | 100.0% |
| **turn** | keep | 14,758 | 7,991 | 470 | 72.2% | 80.4% |

#### Turn 200, 290 summaries, 1600 narrations

Memories in the narration: today 49.0, keep 49.0. Stories with a trimmed band: today +100.0%, keep +100.0%.

| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |
|---|---|---|---|---|---|---|
| narration | today | 8,267 | 3,184 | 324 | 33.2% | 43.6% |
| narration | keep | 8,266 | 3,184 | 324 | 33.2% | 43.6% |
| choices | today | 2,410 | 2,035 | 39 | 9.1% | 8.2% |
| choices | keep | 2,410 | 2,035 | 39 | 9.1% | 8.2% |
| statUpdates | today | 1,814 | 1,411 | 49 | 7.0% | 6.9% |
| statUpdates | keep | 1,814 | 1,411 | 49 | 7.0% | 6.9% |
| narratedMove | today | 1,366 | 926 | 1 | 4.9% | 5.0% |
| narratedMove | keep | 1,366 | 926 | 1 | 4.9% | 5.0% |
| summary | today | 903 | 452 | 58 | 3.9% | 4.8% |
| summary | keep | 903 | 452 | 58 | 3.9% | 4.8% |
| milestoneSelect | today | 11,625 | 11,448 | 7 | 41.9% | 31.4% |
| **turn** | today | 26,384 | 19,457 | 478 | 100.0% | 100.0% |
| **turn** | keep | 14,759 | 8,008 | 471 | 58.1% | 68.6% |

### Drop rates (18% is the mark)

| Case | Lengths | Turn 50 | Turn 100 | Turn 200 | Passes under |
|---|---|---|---|---|---|
| 6% dropped | stored summaries, stored narrations | +12.5% / +10.5% | +17.1% / +13.4% | +23.5% / +17.7% | none, prefix |
| 6% dropped | 290 summaries, stored narrations | +21.6% / +16.9% | +32.3% / +24.3% (today trimmed) (keep trimmed) | +47.4% / +37.2% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 6% dropped | stored summaries, 1600 narrations | +10.4% / +7.8% | +14.5% / +10.5% | +22.0% / +15.1% (today trimmed) (keep trimmed) | none, prefix |
| 6% dropped | 290 summaries, 1600 narrations | +18.7% / +13.5% | +30.0% / +21.7% (today trimmed) (keep trimmed) | +44.8% / +34.0% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 18% dropped | stored summaries, stored narrations | +10.9% / +8.7% | +14.7% / +10.6% | +19.7% / +13.3% | none, prefix |
| 18% dropped | 290 summaries, stored narrations | +18.0% / +12.8% | +30.0% / +22.4% (today trimmed) (keep trimmed) | +44.5% / +34.4% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 18% dropped | stored summaries, 1600 narrations | +9.0% / +6.4% | +12.4% / +8.3% | +20.0% / +13.5% (today trimmed) (keep trimmed) | none, prefix |
| 18% dropped | 290 summaries, 1600 narrations | +15.5% / +10.1% | +27.8% / +19.6% (today trimmed) (keep trimmed) | +41.9% / +31.4% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 45% dropped | stored summaries, stored narrations | +7.2% / +4.4% | +7.6% / +2.1% | +8.3% / -0.0% | none |
| 45% dropped | 290 summaries, stored narrations | +8.4% / +1.8% | +20.1% / +10.1% (keep trimmed) | +35.4% / +26.4% (today trimmed) (keep trimmed) | none |
| 45% dropped | stored summaries, 1600 narrations | +5.9% / +3.2% | +6.3% / +2.1% | +10.5% / +2.2% (keep trimmed) | none |
| 45% dropped | 290 summaries, 1600 narrations | +7.1% / +1.2% | +21.2% / +14.0% (today trimmed) (keep trimmed) | +33.0% / +23.6% (today trimmed) (keep trimmed) | none |

### Dropped 10 turns later, not on arrival

| Case | Lengths | Turn 50 | Turn 100 | Turn 200 | Passes under |
|---|---|---|---|---|---|
| 6% dropped later | stored summaries, stored narrations | +12.6% / +10.7% | +17.2% / +13.6% | +23.6% / +18.0% | none, prefix |
| 6% dropped later | 290 summaries, stored narrations | +21.8% / +17.2% | +32.4% / +24.5% (today trimmed) (keep trimmed) | +47.5% / +38.0% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 6% dropped later | stored summaries, 1600 narrations | +10.4% / +7.9% | +14.6% / +10.6% | +22.1% / +15.3% (today trimmed) (keep trimmed) | none, prefix |
| 6% dropped later | 290 summaries, 1600 narrations | +18.9% / +13.8% | +30.1% / +21.9% (today trimmed) (keep trimmed) | +44.9% / +34.1% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 18% dropped later | stored summaries, stored narrations | +11.2% / +9.3% | +14.9% / +11.1% | +20.0% / +14.0% | none, prefix |
| 18% dropped later | 290 summaries, stored narrations | +18.8% / +14.2% | +30.3% / +22.6% (today trimmed) (keep trimmed) | +44.8% / +35.4% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 18% dropped later | stored summaries, 1600 narrations | +9.3% / +6.8% | +12.6% / +8.8% | +20.3% / +13.6% (today trimmed) (keep trimmed) | none, prefix |
| 18% dropped later | 290 summaries, 1600 narrations | +16.2% / +11.2% | +28.1% / +20.6% (today trimmed) (keep trimmed) | +42.2% / +31.5% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 45% dropped later | stored summaries, stored narrations | +8.2% / +6.2% | +8.4% / +3.9% | +9.1% / +1.8% | none, prefix |
| 45% dropped later | 290 summaries, stored narrations | +11.2% / +6.9% | +21.9% / +14.2% (today trimmed) (keep trimmed) | +36.3% / +28.9% (today trimmed) (keep trimmed) | none, prefix |
| 45% dropped later | stored summaries, 1600 narrations | +6.8% / +4.6% | +7.0% / +3.4% | +11.3% / +3.6% (keep trimmed) | none |
| 45% dropped later | 290 summaries, 1600 narrations | +9.6% / +5.1% | +22.2% / +16.5% (today trimmed) (keep trimmed) | +33.9% / +24.6% (today trimmed) (keep trimmed) | none, prefix |

### Windows

| Case | Lengths | Turn 50 | Turn 100 | Turn 200 | Passes under |
|---|---|---|---|---|---|
| 8,192 tokens | stored summaries, stored narrations | +10.9% / +8.7% | +14.8% / +10.2% (keep trimmed) | +25.0% / +20.1% (today trimmed) (keep trimmed) | none, prefix |
| 8,192 tokens | 290 summaries, stored narrations | +21.8% / +16.6% (today trimmed) (keep trimmed) | +33.5% / +26.9% (today trimmed) (keep trimmed) | +48.5% / +40.3% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 8,192 tokens | stored summaries, 1600 narrations | +9.0% / +6.1% (keep trimmed) | +14.7% / +10.9% (today trimmed) (keep trimmed) | +22.7% / +16.6% (today trimmed) (keep trimmed) | none, prefix |
| 8,192 tokens | 290 summaries, 1600 narrations | +19.8% / +14.6% (today trimmed) (keep trimmed) | +30.9% / +23.3% (today trimmed) (keep trimmed) | +45.5% / +36.0% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 10,750 tokens | stored summaries, stored narrations | +10.9% / +8.7% | +14.7% / +10.6% | +19.7% / +13.3% | none, prefix |
| 10,750 tokens | 290 summaries, stored narrations | +18.0% / +12.8% | +30.0% / +22.4% (today trimmed) (keep trimmed) | +44.5% / +34.4% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 10,750 tokens | stored summaries, 1600 narrations | +9.0% / +6.4% | +12.4% / +8.3% | +20.0% / +13.5% (today trimmed) (keep trimmed) | none, prefix |
| 10,750 tokens | 290 summaries, 1600 narrations | +15.5% / +10.1% | +27.8% / +19.6% (today trimmed) (keep trimmed) | +41.9% / +31.4% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 16,384 tokens | stored summaries, stored narrations | +10.9% / +8.7% | +14.7% / +10.6% | +19.7% / +13.3% | none, prefix |
| 16,384 tokens | 290 summaries, stored narrations | +18.0% / +12.8% | +24.1% / +14.7% | +37.5% / +26.7% (today trimmed) (keep trimmed) | none, prefix |
| 16,384 tokens | stored summaries, 1600 narrations | +9.0% / +6.4% | +12.4% / +8.3% | +17.1% / +10.3% | none, prefix |
| 16,384 tokens | 290 summaries, 1600 narrations | +15.5% / +10.1% | +21.5% / +12.8% | +35.7% / +24.6% (today trimmed) (keep trimmed) | none, prefix |
| 32,768 tokens | stored summaries, stored narrations | +10.9% / +8.7% | +14.7% / +10.6% | +19.7% / +13.3% | none, prefix |
| 32,768 tokens | 290 summaries, stored narrations | +18.0% / +12.8% | +24.1% / +14.7% | +29.2% / +16.9% | none, prefix |
| 32,768 tokens | stored summaries, 1600 narrations | +9.0% / +6.4% | +12.4% / +8.3% | +17.1% / +10.3% | none, prefix |
| 32,768 tokens | 290 summaries, 1600 narrations | +15.5% / +10.1% | +21.5% / +12.8% | +27.0% / +15.3% | none, prefix |
| 65,536 tokens | stored summaries, stored narrations | +10.9% / +8.7% | +14.7% / +10.6% | +19.7% / +13.3% | none, prefix |
| 65,536 tokens | 290 summaries, stored narrations | +18.0% / +12.8% | +24.1% / +14.7% | +29.2% / +16.9% | none, prefix |
| 65,536 tokens | stored summaries, 1600 narrations | +9.0% / +6.4% | +12.4% / +8.3% | +17.1% / +10.3% | none, prefix |
| 65,536 tokens | 290 summaries, 1600 narrations | +15.5% / +10.1% | +21.5% / +12.8% | +27.0% / +15.3% | none, prefix |

### Precall planner

| Case | Lengths | Turn 50 | Turn 100 | Turn 200 | Passes under |
|---|---|---|---|---|---|
| Thinking Precall | stored summaries, stored narrations | +7.4% / +6.0% | +9.5% / +7.0% | +11.9% / +8.2% | none, prefix |
| Thinking Precall | 290 summaries, stored narrations | +11.1% / +8.1% | +18.1% / +8.0% (today trimmed) (keep trimmed) | +32.7% / +22.1% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| Thinking Precall | stored summaries, 1600 narrations | +6.3% / +4.6% | +8.3% / +5.7% | +12.8% / +9.1% (today trimmed) (keep trimmed) | none |
| Thinking Precall | 290 summaries, 1600 narrations | +9.8% / +6.6% | +17.7% / -3.9% (today trimmed) (keep trimmed) | +31.3% / +20.5% (today trimmed) (keep trimmed) (selector over window) | none |

Largest world: emberwatch, stats 8, items 35.

### Largest world

| Case | Lengths | Turn 50 | Turn 100 | Turn 200 | Passes under |
|---|---|---|---|---|---|
| 10,750 tokens | stored summaries, stored narrations | +9.1% / +7.2% | +12.5% / +9.3% | +19.6% / +13.1% (today trimmed) (keep trimmed) | none, prefix |
| 10,750 tokens | 290 summaries, stored narrations | +15.6% / +11.4% | +27.8% / +21.5% (today trimmed) (keep trimmed) | +41.8% / +33.4% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 10,750 tokens | stored summaries, 1600 narrations | +7.6% / +5.4% | +10.7% / +6.7% | +18.5% / +13.0% (today trimmed) (keep trimmed) | none, prefix |
| 10,750 tokens | 290 summaries, 1600 narrations | +15.9% / +11.7% (today trimmed) (keep trimmed) | +25.7% / +18.3% (today trimmed) (keep trimmed) | +39.2% / +30.0% (today trimmed) (keep trimmed) (selector over window) | none, prefix |
| 16,384 tokens | stored summaries, stored narrations | +9.1% / +7.2% | +12.5% / +9.3% | +17.2% / +11.5% | none, prefix |
| 16,384 tokens | 290 summaries, stored narrations | +15.6% / +11.4% | +21.5% / +14.2% | +35.6% / +25.9% (today trimmed) (keep trimmed) | none, prefix |
| 16,384 tokens | stored summaries, 1600 narrations | +7.6% / +5.4% | +10.7% / +6.7% | +15.0% / +9.4% | none, prefix |
| 16,384 tokens | 290 summaries, 1600 narrations | +13.5% / +8.5% | +19.3% / +11.2% | +33.7% / +23.6% (today trimmed) (keep trimmed) | none, prefix |

### Cached input at a tenth of the input price

| Case | Lengths | Turn 50 | Turn 100 | Turn 200 |
|---|---|---|---|---|
| 6% dropped | stored summaries, stored narrations | +6.3% | +6.1% | +6.7% |
| 6% dropped | 290 summaries, stored narrations | +7.9% | +10.8% | +15.8% |
| 6% dropped | stored summaries, 1600 narrations | +3.8% | +4.2% | +4.9% |
| 6% dropped | 290 summaries, 1600 narrations | +5.6% | +9.1% | +14.4% |
| 18% dropped | stored summaries, stored narrations | +4.0% | +2.4% | +1.0% |
| 18% dropped | 290 summaries, stored narrations | +2.8% | +9.9% | +14.1% |
| 18% dropped | stored summaries, 1600 narrations | +2.3% | +2.0% | +4.0% |
| 18% dropped | 290 summaries, 1600 narrations | +1.8% | +7.2% | +13.0% |
| 45% dropped | stored summaries, stored narrations | -1.5% | -9.1% | -16.4% |
| 45% dropped | 290 summaries, stored narrations | -11.3% | -7.2% | +10.0% |
| 45% dropped | stored summaries, 1600 narrations | -1.0% | -4.4% | -10.3% |
| 45% dropped | 290 summaries, 1600 narrations | -7.7% | +3.8% | +8.6% |

### Formaquestion, per question a player asks

| Lengths | Turn | Added input tokens, keep over today | Questions per turn that cancel the saving, no cache |
|---|---|---|---|
| stored summaries, stored narrations | 50 | 150 | 9.1 |
| stored summaries, stored narrations | 100 | 292 | 7.2 |
| stored summaries, stored narrations | 200 | 5 | 704.6 |
| 290 summaries, stored narrations | 50 | 3 | 1057.7 |
| 290 summaries, stored narrations | 100 | -0 | no count |
| 290 summaries, stored narrations | 200 | -0 | no count |
| stored summaries, 1600 narrations | 50 | 150 | 9.1 |
| stored summaries, 1600 narrations | 100 | 2 | 969.5 |
| stored summaries, 1600 narrations | 200 | 4 | 897.5 |
| 290 summaries, 1600 narrations | 50 | 0 | 20872.2 |
| 290 summaries, 1600 narrations | 100 | -0 | no count |
| 290 summaries, 1600 narrations | 200 | -0 | no count |

### Whole story to the turn, mark settings

| Lengths | To 50 | To 100 | To 200 |
|---|---|---|---|
| stored summaries, stored narrations | +8.6% / +7.1% | +10.8% / +8.3% | +14.3% / +10.2% |
| 290 summaries, stored narrations | +13.2% / +10.1% | +19.4% / +13.7% | +30.2% / +22.5% |
| stored summaries, 1600 narrations | +7.3% / +5.5% | +9.2% / +6.5% | +12.8% / +8.1% |
| 290 summaries, 1600 narrations | +11.5% / +8.1% | +17.9% / +12.3% | +28.1% / +20.0% |

Byte comparison: 149,952 requests with no memories are equal in both arms; the other 37,632 carry memories and are equal once the memories are cut out.
