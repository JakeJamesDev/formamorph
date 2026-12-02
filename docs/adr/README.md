# Architecture Decision Records

An ADR records **why** the code is the way it is. The code itself says **what** the app does, and it stays the source of truth for that.

## ✅ When a decision gets an ADR

All three must be true:

| Test | Question |
|---|---|
| Hard to reverse | Would changing our mind later cost real work? |
| Surprising without context | Would a reader of the code wonder why we did it this way? |
| A real trade-off | Were there real alternatives, and did we pick one for a reason? |

## 📄 Format

- File name: `NNNN-slug.md`, with the next free number.
- First line: `# ADR-NNNN — <the decision>`. Second line: `**Date:** YYYY-MM-DD`.
- Sections: **Context**, **Decision**, **Consequences**, **Alternatives rejected**. A small decision can be one paragraph.
- No Status line. Every ADR in this folder is in force.

## 🔁 When a decision changes

1. Write a new ADR for the new decision.
2. Under **Alternatives rejected**, list the old approach: what we did, and why we dropped it.
3. Delete the old ADR. If only part of it changed, cut that part out. Git keeps the old text.

An ADR that only adds to another one keeps both files. Say so in its header: `**Extends:** ADR-NNNN`.

A change that refines a decision without replacing it can go in the ADR itself, as a dated amendment: `**Amended YYYY-MM-DD:**` followed by what changed and why.

Delete any ADR that no longer meets the three tests.
