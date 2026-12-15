# 02: Queue Skip, Outage Re-queue and Kill on Disconnect

Status: ready-for-human
Base: b02c9ba020aea11157e333502b091d45bb97c301
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes the gate queue's ordering and failure handling, a concurrency change in the landing hooks.

## What to build

The server lane stays useful when the queue is busy, and survives failures without false reds or orphan runs. Built in `~/.claude` as a plain session (spec Q16).

- A waiting self-run takes a free server claim from any queue position, even behind a prepare or a loose run. Among self-runs waiting for the server, arrival order holds. A self-run that takes the server leaves the local queue.
- A run whose stream ends without its last exit marker is a transport failure: it returns to the local queue at its original arrival position, and its run-log line records `outage` with the lane it left. `wait` covers the whole time until the lane that finished it.
- The remote gates run in their own process group. When the ssh session drops (the local runner killed, network loss), the server kills that group and the claim drops.
- One server run at a time across all repos (the claim is per server, not per repo).
- Wait notices name the holder of each lane. `--wait` keeps its meaning: it waits for the local lane. The graph rebuild counts only the local queue and local runs.
- The prepare and landing verify tables and tests that copy lock lines or wait wording are updated with the change, not deleted.

- [x] A prepare or a loose run at the head of the local queue → a waiting self-run takes the free server.
- [x] The fake stream ends without the last marker → the run re-queues locally at its old place and ends green there; the log line has `outage`.
- [x] A killed local runner during a server run → the claim drops, and the next run can take the server.
- [x] Two repos' self-runs → only one runs on the server at a time.
- [x] Wait notices name both lanes' holders.

For you: on server-pc, kill a local runner mid-run and confirm no gate process is left on the server.

## Landed

- Commit `bb867e9` in `~/.claude` (Base `b02c9ba`). Server script deployed to server-pc, sha256 equal to the commit's `hooks/gate_lane.py`.
- Spec ruling Q18 applied: arrival order holds per repo, the first ask wins across repos, and a re-queued run stays local.
- Live check done on server-pc: a runner killed mid-gate left no gate process and a free claim; a 40 s gate ran green past the 30 s heartbeat window.
- Tests: `test_gate_lane` 23 green (106 s), `test_prepare` 123 green (379 s), `test_landing` 54 green (254 s). Mutation tables: lane 28 killed; prepare all killed except "a main run names no tree", which also survives on the base commit.

For you: on server-pc, kill a local runner mid-run and confirm no gate process is left on the server.
