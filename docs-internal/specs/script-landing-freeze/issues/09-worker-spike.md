# 09: Worker Spike

Status: ready-for-human
Blocked by: 04, 07
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: A measuring spike; its numbers return to the user if shipping eats the gain (Q8, Q14).

**What to build:** Before the sandbox moves, the spike proves a Worker can host it (Stage 3).

- [ ] QuickJS loads and runs both engines in a module Worker in the web build, the Electron build and the Android APK. Web and Electron verified (`e2e/perf/worker-spike-page.spec.ts`, Electron over `app://local`); the APK is not.
- [ ] A Worker's console output reaches the logs on each build. Web and Electron verified (the page's console and the Worker handle both saw the line); the APK is not.
- [x] The cost of shipped HOST_READ data per run is measured at the second fixture's size, on sync and Asyncify runs. `e2e/perf/worker-spike.spec.ts`, 18 sync and 11 Asyncify runs.
- [x] A channel with request ids returns the right reply to a sync run that finishes while an Asyncify run waits on a prompt. Real Worker, web and Electron: order `prompt, B done, A done`, replies `["A","yes"]` and `["B",2]`.
- [x] The results are in the Landed section and in the spec's Stage 3 section; shipping does not eat the gain, so nothing returns to the user (Q14).

## Landed

**Results** (the shipping numbers are headless Chromium on the Vite dev server, one machine; Electron 42.5 ran the check page only; the second fixture is `scriptLandingBig`, the first `scriptLandingMany`):

- **Shipping cost per run, second fixture.** A run ships 1414 KB in 465 slots (every slot, so the lazy maps' `all` slot repeats its entries) and read 1.1 KB of it in 2 slots. On the main thread, building every answer costs 2.7 ms (sync) and 3.3 ms (Asyncify), and `postMessage`'s clone 0.7 ms: **3.4 ms and 4.0 ms a run, 6.4 ms at most**. Today's reads cost about 0 ms of it, so the net is the same. The Worker's transit (post to arrival, clone and deserialize together) is 4.3–5.0 ms; its deserialize share is not timed apart.
- **What moves off.** The evaluation: 55.6 ms a sync run (63.3 at most) and 89.3 ms an Asyncify run (204.2 at most). The Worker's evaluation matches the main thread's (53.9 and 90.8 ms).
- **Bar (spec Stage 3).** Main-thread shipping stays under 50 ms and under the evaluation it moves, in every run on both fixtures: 0 of 102 runs (29 on the second fixture, 73 on the first). The report prints these counts; no test fails on them.
- **First fixture** (73 sync runs, 103 KB programs): ships 50.5 KB in 43 slots; main-thread cost 0.4 ms a run (1.2 at most) against 9.2 ms moved off.
- **Fidelity.** Every replayed run returned the same completion value as the main-thread run that read the same shipped answers, with the player's recorded answers and the recorded roll and money answers. It does not show that shipped answers equal today's lazy reads.
- **Moved-off figure.** The evaluation on the main thread also holds the roll, money and tell hook calls; in the Worker design those stay on the main thread or ship, so the figure overstates the gain a little.
- **Engines.** In the Worker the sync module loads in 15 ms and the Asyncify module in 19–30 ms, once.
- **Check page** (`scripts/workerSpike/`): both engines run, an Asyncify prompt round trip works, a sync run finishes while an Asyncify run waits, and the Worker's own `console.log` shows in the page's log, on web and in Electron over `app://local`. QuickJS's `console.log` comes back in the result and the main thread logs it, as today.

**Not verified**

- QuickJS in a Worker in the Android APK: no device here.
- A Worker's console output in the Android log: no device here.
- Replay answers prompts at once; a prompt held open for seconds is covered by the channel test only.
- A pause between prompts and a Worker crash are not tried; the build ticket owns the failure rule.

**For you**

- Android: run the check page in the APK. `node scripts/workerSpike/build.mjs dist`, then `npx cap sync android` and `npx cap run android`. The page shows PASS or FAIL per check on screen. For the Worker's own console line, run `adb logcat -s chromium:V Capacitor/Console:V` and look for `[spike worker] page check`. Restore the app afterwards with `npm run android:run`.
