# 05: Option Value Stat Sentences

Status: ready-for-agent
Blocked by: 01, 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: plugs ticket 01's sentence row into the Option value editor; the stored shape stays.

## What to build

An Option value's Stat Changes read as ticket 01's stat sentences, with no When token. The stat token shows the stat's owner with the stat. The stored shape (a stat change with an owner) does not change.

## Acceptance criteria

- [ ] Each Stat Change reads as a stat sentence that names the owner and the stat (final copy per the Writing Guide), and "Add a modifier…" adds a stat row.
- [ ] Rows written back keep their stored shape and owner.
- [ ] Option value stat rows tests cover the above, with a guard proved to bite.
- [ ] World-Editor-Options follows.
- [ ] Changelog fragment written.
