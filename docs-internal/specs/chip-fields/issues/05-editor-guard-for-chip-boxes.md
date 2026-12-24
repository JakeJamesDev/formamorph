# 05: Editor Guard for Chip Boxes

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. It extends the existing field identity test, and the spec fixes the method.

**What to build:** A test that fails when a Chip box in the World Editor and the field table disagree, so a new Chip box cannot be forgotten (Q11, story 31; spec, The editor guard).

- [ ] The test opens the shared world and visits every panel and tab, as the field identity test does.
- [ ] It puts a Chip in each text box and finds the Chip boxes by what they show. Each box's frame names its field.
- [ ] The found set matches the field table in both directions. D3's old description is the one exception.
- [ ] The boxes that need a state are all visited: a location with a Lock, an entity's own traits and stats, a linked stat, a Copy, and a regex entry.
- [ ] A failure names the field and the panel.
- [ ] A Chip box with no frame fails the test. When the test finds one, this ticket gives that box its frame.
- [ ] The Landed section gives the test's own time. When it is long, split it by panel.

A mismatch between the editor and the spec's table is an intent question for the spec session. Do not change the table to make the test pass.
