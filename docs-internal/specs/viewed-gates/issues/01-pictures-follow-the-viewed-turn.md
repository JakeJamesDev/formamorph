# 01: Pictures Follow the Viewed Turn

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The faults are reproduced, no save or world shape changes, and the spec settles the design (Q1 to Q7, D1 to D9).

**What to build:** Every picture on a past page looks as it did on that turn. A picture ruled on a switched-off stat hides on every page. The **Viewed Gates** module gives the answer, and this ticket builds it.

**The module.** Build it as the spec's "The module" section says, on the play reads and the gate memo that exist. Three points are easy to get wrong:

- The gate held in the memo ignores switched-off stats and keeps characters who are off. No reader takes it. The module builds the readers' gate input from the evaluation's answer: who is on, and which stats are off.
- The viewed state that the Avatar look uses gains the page's location and its met characters. The module reads that same state, so a page has one evaluation.
- The switched-off stats come from the evaluation, not from the old past-page build. That build has a shortcut that returns today's answer when no world stat has a gate. The Traits tab and the Skills list keep the old build until tickets 02 and 03.

**What moves:** the location backdrop picture and its weather mask, the Map Background, the entity gallery, the worn items of an entity, the item pictures of the Inventory tab, and the mention cards. Mention cards take the current turn on every page (Q6). The old gate input entry points are deleted with their last reader.

**What stays:** which place a past page shows (ticket 04), the Traits tab (02) and the Skills list (03). Until 04 lands, a past page in a place that is off now still paints the current place, as today.

- [ ] One table of cases, each with a world, two turns and the expected answer per page, runs against every reader that moves. Later tickets add their readers to it. Each case has a control that shows the other answer.
- [ ] A past page's picture reads that turn's owned and worn items, player and entity stats, time of day, weather and World Option.
- [ ] A picture ruled on a switched-off stat hides on the latest page and on a past page, and returns when the stat was on (Q1). The case covers both directions.
- [ ] A picture that needs a character's trait follows whether that character was on at that turn, in both directions (Q2). A stranded character counts as off. The cases use a world character and a library character.
- [ ] A picture ruled on a gated stat of a character met in play, and of a library character, follows that turn. The cases run in a world with no gated stat of its own and in one that has one.
- [ ] A library character deleted since then still counts on the pages that hold them (D2).
- [ ] A picture that needs the trait of a character who is listed on the page but was off at that turn hides (D8).
- [ ] A past page of a turn with no recorded items fails "owns" Conditions (D4).
- [ ] A script's picture still wins on a past page (D6).
- [ ] The weather mask follows the backdrop picture (D1).
- [ ] On a past page a mention card's picture follows the current turn. A switched-off stat hides it.
- [ ] Every input a gate can read is a required key of the state that the module takes, so a caller that leaves one out fails the typecheck.
- [ ] The staged harness takes weather, World Option values, switched-off traits, script pictures and met characters per turn. It mounts the real view layer for the backdrop and the mention cards.
- [ ] The present cases of the two guards pass unchanged, and their counts were recorded before the first change.
- [ ] The panel render guard gains writes for items, weather, a World Option and entity stats, and one run on a past page in a world with gates. No count is higher than before.
- [ ] The gate evaluation guard gains a past page. Its moved readers and the Avatar look share one evaluation, and the live state keeps its entry.
- [ ] The gallery and backdrop tests that mock the gate read keep their paging cases. Their Visibility rule cases move to the table where it covers them.
- [ ] A changelog fragment tells players about past pages, and tells authors that a picture ruled on a switched-off stat now hides.

For you: in a world with a backdrop ruled on an owned item, own the item, take a turn, lose it, take a turn, then page back. The old page shows the ruled backdrop, and the latest page shows the plain one.
