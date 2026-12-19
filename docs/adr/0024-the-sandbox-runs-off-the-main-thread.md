# ADR-0024 — The sandbox runs off the main thread

**Date:** 2026-12-19
**Extends:** ADR-0020

## Context

Every Script ran its QuickJS evaluation on the main thread. A world with a few huge Scripts blocks the page for one whole run: 35–211 ms before the AI, and 59–77 ms for each sentence of a During AI Output Script. A yield between runs cannot split one run, so stage 1 of the Script Landing Freeze could not fix that world shape.

QuickJS handles cannot cross a Worker boundary, and a sync VM in a Worker cannot wait on the main thread without SharedArrayBuffer. So the sandbox needed a contract of plain data before it could move.

## Decision

The sandbox runs in one Web Worker, `src/lib/sandboxWorker.ts`. Only the evaluation moves. The Sandbox Snapshot, program assembly, the result reading and the landing stay on the main thread.

- **Both engines.** The Worker hosts the sync and the Asyncify QuickJS modules. Asyncify runs take turns there, on one queue.
- **Four hook kinds.** Each host function a program calls is one kind:

  | Kind | Crosses as | Examples |
  |---|---|---|
  | 📦 Shipped state | State sent with the run; a rule in the Worker runs over it, and the settled state comes back with the result | placeholder rolls, money |
  | 📄 Shipped data | Answers built before the run, read by slot | HOST_READ |
  | 🔁 Round trip | A request to the main thread; the program waits for the answer | `player.confirm`, `ask`, `input` |
  | 📣 Notify | A one-way message the program never waits on | `player.tell`, `toast`, `show` |

- **Shipped data, not lazy reads.** Every HOST_READ slot a run keeps is built and sent up front, on both engines. A run takes the Asyncify engine only when it waits on the player.
- **Request ids.** Each run carries an id, and each round-trip call carries a call number. A sync run can finish while an Asyncify run waits on a prompt, and each reply reaches its own caller.
- **Order.** Notices and prompts post before the result, in call order, on one channel.
- **Console.** The Worker collects `console.log` output and returns it. The main thread logs it.
- **Failure rule.** A Worker that crashes or never starts fails every waiting run with `SandboxFailed`. No Script's own error handling takes it. The landing stops, lands nothing of that Timing's chain, and tells the player once. Each Turn ticks and item event runs land one at a time, so a crash keeps the ticks that already landed and lands no later one. The turn keeps its narration and choices. A During AI Output round keeps each sentence as streamed and lands nothing, and an On Call Tool answers its empty result. The next run starts a fresh Worker.
- **One transport, two homes.** On the page the client talks to a real Worker. In a Worker scope (the Test Bench) and in Vitest, the same runner answers in-process, behind the same Worker interface, with every message cloned.

## Consequences

- The page draws while a Script runs. The 50 ms slice gate holds on both fixtures.
- Each run pays the clone of its shipped data: about 4 ms at most on the large world, against 55–89 ms of evaluation moved off.
- The During AI Output reveal of each sentence waits on one extra hop to the Worker.
- A Worker crash costs the player that Timing's Script changes, never the turn.
- `player.tell` on the Asyncify engine is a notice now, not a round trip that answered at once.

## Alternatives rejected

**Lazy HOST_READ round trips on Asyncify runs.** The spike measured shipping at 3.4–4.0 ms a run against 55–89 ms moved off, so lazy reads were not needed.

**A SharedArrayBuffer channel for sync hooks.** It needs cross-origin isolation, which can break embedded images.

**Landing the Scripts that ran before a crash.** A Script Landing lands a Timing's chain as one unit (ADR-0020). A partial landing has no path today.
