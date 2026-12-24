# 08: Blueprints Check Sees Every Use

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Earlier Blueprints rulings and D9 fix the sides, and each hole was reproduced.

**What to build:** The editor refuses each move into or out of Blueprints that would break a Chip or a Pin, and the notice names the use (Q3, D9; stories 18 and 19). The Copies step and Blueprint travel cover the same fields and Pins.

- [ ] A move into Blueprints is refused for each world-side Chip Field in the shared world, and for each kind of world-side Pin. This includes own stat band Pins and World Option Pins.
- [ ] A move out is refused while a Blueprint-side field or Pin names the Blueprint. This includes a Copy's reworded value and a Blueprint stat's band Pin.
- [ ] World trait text, Blueprint values and Copy values stay Blueprint-side. A move that is valid today for them stays valid.
- [ ] A Pin's side comes from the existing Pin rule. This check has no list of its own.
- [ ] The notice names an item, a connection, a stat group or a World Option, in every UI language.
- [ ] The Copies step finds a Blueprint Chip in each field that can hold one, and gives the owner its Copy.
- [ ] Blueprint travel on import rewrites every Chip Field and Pin of the entity. What it drops does not widen beyond D6.
- [ ] Each helper that this ticket leaves with no caller is gone.
- [ ] Docs: the Blueprints page, where it says when a move is refused. One changelog fragment.

For you: use a world Placeholder in an item's name, then drag it into **Blueprints**. The notice names the item.
