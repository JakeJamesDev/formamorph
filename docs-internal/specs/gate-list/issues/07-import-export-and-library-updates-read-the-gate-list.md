# 07: Import, Export and Library Updates Read the Gate List

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Behavior stays the same, and the present tests and the shared world check it.

**What to build:** The last places that list Gates by hand read the Gate module. Nothing changes for the user (Q1, D1, D11, D12; spec, Who moves onto it).

- [ ] Import, export, the library update review, and the code that keeps lost targets take their Gates from the module. The code that keeps lost targets keeps its own way to pair two versions.
- [ ] An exported entity carries the current name of every trait and stat its Conditions name, one row per Gate, stored Blueprint values included.
- [ ] An imported entity's Conditions find the world's traits by name, one row per Gate.
- [ ] A library update keeps a target that the world lost, one row per Gate.
- [ ] A record with nothing to rewrite comes back as the same object.
- [ ] Formaquestion's list of what uses a trait reads the module. Its answers stay the same, and a Condition on a trait's group is still not a use.
- [ ] Every helper that this effort leaves with no caller is gone. Outside migrations and the code that checks Conditions during play, no code lists Gates by hand. The Landed section says how this was checked.
- [ ] The shape of an exported file does not change.
- [ ] No changelog fragment, because no user sees a change.
