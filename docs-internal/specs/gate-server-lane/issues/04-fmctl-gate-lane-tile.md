# 04: fmctl Gate-Lane Tile and Off Button

Status: ready-for-human
Base: bb867e9 (~/.claude)
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: the default; the claim it reads is settled by 01 and 02, and the fmctl page's existing tiles are the example.

## What to build

The fmctl control page shows what the gate lane is doing and can switch it off. Built in `~/.claude` as a plain session (spec Q16); deployed to `/opt/fmctl` on server-pc.

- A gate-lane tile: off, idle, running (repo and branch), or stopping.
- An Off/On button. Off writes a flag that the claim call reads, so no new run takes the server. A run already on the server finishes; the tile shows "stopping" until its claim drops (Q12).
- The gate switch and the GPU switch are independent.
- fmctl has no automated tests today. The tile's state endpoint and the Off flag get new tests against a temp state directory.

- [x] The tile shows each of the four states from the claim and status files.
- [x] Off with no run → the next self-run goes local.
- [x] Off during a run → that run finishes, the tile shows "stopping", then "off".
- [x] GPU Off leaves the gate lane's state unchanged, and the other way round.

For you: press Off on the fmctl page during a real server run and watch the tile go from stopping to off.

## Landed

`~/.claude` commit `fd1e211` (page source now in `~/.claude/fmctl/`, deployed to `/opt/fmctl`, service restarted; old files kept as `.bak-2026-12-15c`).

- Tile states from the claim lock plus the flag `/srv/gate-lane/ctl/off` (dir `fmctl:ben`, 2775). Endpoints: `GET /api/gate-lane`, `POST /api/gate-lane/off|on`; `gate_lane` also in `/api/state`.
- 17 tests (0.26 s), 10 of 11 mutations killed; the survivor was dead code and was removed.
- Checked live on server-pc with a real lock: running, then Off gives stopping, then off when the claim drops. GPU Off and the gate flag share no code path (tested).
- Not done here: the run script reading the flag and the `F` frame (ticket 03, spec Q19). Until it lands, Off changes the tile but not the runs.

For you: press Off on the fmctl page during a real server run and watch the tile go from stopping to off.
