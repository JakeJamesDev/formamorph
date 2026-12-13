# 04: Limit Diary Entries and Diary Priority

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, and it carries over stored settings.

## What to build

Spec: "The split", "Which diary entries are sent", "The rows" and the diary rows of "Stored settings"; rulings Q9, Q16, Q19, Q22, Q24, Q25. A player sets one limit for each character's diary and one slider between Newest and Most Relevant. Limit Newest Entries and Relevant Entries go away. Diaries no longer need Semantic Memory.

- Limit Diary Entries is a checkbox and a number, at least 1. It is on at 5 for a new player. Off sends the whole diary.
- Diary Priority is the two-ended slider from prototype variant A (`.scratch/memory-settings-rework/prototype.html`). It shows a count at each end. The newest entry always goes in.
- The stored value is the share. The relevant count is the share times the highest relevant count, and an exact half rounds toward Newest. A limit change never rewrites the share.
- Away from all Newest, the setting needs the model. The download starts when the player releases the slider, or when a limit or Character Diaries is turned on above a stored share. The progress shows in the row the player used.
- The slider is disabled with its reason in the description line when there is no limit, the limit is 1, or Character Diaries is off.
- The two unreleased diary counts get no carry-over. First check with `git merge-base --is-ancestor` that `e970fa467` is in no release tag. If it is, ask the spec session.

This ticket owns the split helper and the slider row. Ticket 05 uses both for memories, so build them for both kinds.

## Acceptance criteria

- [ ] Limit 5 at 3 and 2, with Semantic Memory off and the model ready, sends the newest three and the two closest older entries in story order.
- [ ] While the model is missing or an action has no vector, the newest five go in.
- [ ] Changing 3 and 2 at a limit of 5 to a limit of 10 gives 6 and 4, and back to 5 gives 3 and 2. Each end stays the end.
- [ ] A drag away from Newest and back before release downloads nothing. A release away from Newest downloads.
- [ ] Each disabled state gives its reason, and the stored share comes back when the row is enabled again.
- [ ] Each stored diary state in the spec's table gives its result, through real stored keys.
- [ ] The slider works by keyboard and announces both counts.
- [ ] The rows keep their positions through every state, at 1280 and 390 wide.
- [ ] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/diary-priority.png`, `.scratch/frames/diary-priority-disabled.png`.
- [ ] The two-ended slider has a Design System entry and a showcase example.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] The guide pages, help topics and surface registry use the new names.
- [ ] Changelog fragment, with the unreleased entry on the diary counts folded in.

For you: Settings › Output › Characters, Advanced. Drag Diary Priority with a mouse and on a phone, and judge if the two ends are clear.
