# 03: Library Updates Through World Arrival

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk, concurrency: library sync and Check for Updates write to an open world after file reads, from a world they read before. The new chip notice also needs wording the user approves.

**What to build:** library sync, Check for Updates and World Doctor's Replace give a copy the same placement and cleaning as Add from Library (spec: the Update arrival, "Order inside an Add or Update", and those three callers). Replace now places the Avatar. All three remove Blueprint chips that do not belong in the text, and say so.

**Shared pieces this ticket owns:** the Update arrival, and the chip notice text that fits every path.

- [ ] The failing tests come first for the spec's Reproduce first items 3 and 4, and for one synced copy that clears another entity's unreadable Avatar pick. If one does not reproduce, the ticket records it and drops that fix.
- [ ] Replace places the picked item's Avatar, images and sound. The world keeps the copy's folder, places, Skill list and Body pick.
- [ ] All three paths remove chips that name one of the world's Blueprints from the entity's own text. Chips in copy values and in the entity's own trait text stay.
- [ ] The count includes chips lost in binding. One action or one sync pass shows at most one chip notice.
- [ ] When the author owns the library item, the next world save writes the cleaned text back once, and the save after it writes nothing (D6).
- [ ] An Update changes only its own copy. Another entity's unreadable Avatar pick stays.
- [ ] Library sync and the open-world branch of Check for Updates read the world again after Load. An edit made while files load stays.
- [ ] Two copies of one item in the open world both keep their update and share one new placeholder.
- [ ] Library sync does not mark a copy as a Local Replacement.
- [ ] A failed read leaves the world as it was and shows the current error message.
- [ ] Supporter content checks still run first in each caller.
- [ ] The placement steps these callers held are gone, and the table covers every content kind for the Update arrival.
- [ ] The user approved the notice wording, written from the Writing Guide, before the landing. All locales have it.
- [ ] Help pages that describe Blueprint chips or library updates match the new behavior.
- [ ] A changelog fragment covers Replace, the chips and the Avatar picks.

Out of this ticket: chips that an earlier sync or Replace already left in a world, and leftover library Avatar picks (06).
