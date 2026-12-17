# 01: Stat Pick Skips the Stats Pass on Idle Turns

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: adds new prompt text and a new pass that gates the stat pass in the turn runner; only probe numbers can judge it.

## What to build

A turn that moves no stat sends no stat pass. After the narration, the Stat Pick reads the narration and the stat request's readings (no Game World block) and names the stats the turn moved. An empty pick marks the stat pass not due for that turn, its tool offer included. Every other outcome (a pick, an unreadable reply, a failed call) sends today's full stat pass (spec Q5). Ticket 02 narrows the stat pass to the pick.

- The pick prompt is an editable default beside the Stats prompt, with its own prompt group entry, its own sampler pins and its own request type, so it shows as its own call.
- The reply is a list of `Owner/Stat` ids resolved against the stat request snapshot. The reader accepts `/`, ` - ` and `:` between owner and stat. A yes/no per stat form is out (spec, Implementation Decisions).
- The pick is due exactly when the stat pass is due. It covers every owner the stat pass covers.
- The stat re-roll runs the pick as the live turn does.
- The probe harness reads the app's pick prompt rather than its own copy.

## Acceptance criteria

- [x] Through the turn runner with a fake request adapter: an empty pick sends no stat request; a non-empty pick sends the full stat request; an unreadable reply sends the full stat request; a failed pick call sends the full stat request; stat updates off sends no pick request; a pick naming only a fully locked stat still sends the stat request. *(`statPick.test.ts`, concurrent and serial; also a text-pass endpoint and a world's own stat prompt send no pick and the full stat request, per Q7 and Q8. Each guard was mutated and went red.)*
- [x] The pick prompt appears in the prompt settings and an edit to it reaches the pick request. *(Seen in the dev-router Prompts tab; the runner test renders the preset's own prompts into the request.)*
- [ ] The AI context line shows the pick as its own call.
- [x] Probe numbers for the pick prompt, no world text, on the cloud default (5+ runs, in-batch control) and on the hosted 31B through `npm run live:hosted-ai`: changed turns let through and idle turns skipped, on the bundled cases and the community cases. The spec's Further Notes get the cloud row. *(Rows below; sent to the spec session to fold in.)*
- [x] Changelog line and the prompt-settings docs updated.

For you: play a few idle turns and a few stat-moving turns on Formamorph AI and check the AI context line shows a pick and, on idle turns, no Stats call.

## Landed

Probe numbers, shipped wording ("an interactive story game"), JSON pick, no world text:

| Case set | Model | Changed turns let through | Idle turns skipped | Pick input tokens |
|---|---|---|---|---|
| Bundled (129) | cloud, 5 runs | 100% (265/265) | 55.2% (196/355) | ~767 |
| Bundled | cloud, with-world control | 97.0% (257/265) | 31.0% (110/355) | ~1,096 |
| Community (32) | cloud, 5 runs | 55/55 | 45/105 | ~2,352 |
| Community | cloud, with-world control | 55/55 | 47/105 | ~3,016 |
| Bundled (129) | hosted 31B, 3 runs | 96.9% (154/159) | 97.2% (207/213) | ~745 |
| Community (32) | hosted 31B, 3 runs | 33/33 | 51/63 | ~2,328 |

Tool turns: 30/30 on cloud, 18/18 on the 31B. Unreadable: 0 on both. The 31B ran through `live:hosted-ai` as promptType `statUpdates`, because the server's `statPick` type is ticket 03.

Against the full stat pass, a lost turn counts only where the full pass moves a stat (Q9):
- Cloud: look-vane-57 (Vigor −1) lost 3/5 with the earlier wording, 0/5 with the shipped one.
- 31B: roles-emberwatch-31 (Faith +2) lost 3/3; cap2-slime-13 (Assimilation +1) lost 1/3. gold-slime-cover is not a loss: the full pass moves nothing there.

**Not verified**
- The AI context line showing the pick as its own call was not checked in a live turn. The pick has its own request type, label and glyph.
- The 31B full-pass comparison sent the schema path; the shipped path for a Script Tool world (roles-emberwatch-31) is the two-step confirm call.
- Locales other than English show the new strings untranslated.

**For you**
- Play a few idle turns and a few stat-moving turns on Formamorph AI and check the AI context line shows a pick and, on idle turns, no Stats call.
- Ticket 03 (the server's `statPick` type) deploys before release.
