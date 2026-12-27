# 01: Add Through World Arrival

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: no stored shape changes, and the spec settles the interface. Add from Library is the working example, and its tests stay.

**What to build:** an entity or dictionary added to a world gets the same result from every Add path (spec: Implementation Decisions, "The module has two steps" to "What does not change"). A file imported on the Main Menu into ticked worlds now places its Avatar, images and sound in each world. Add from Library and Import in the World Editor use the same module and keep their behavior.

**Shared pieces this ticket owns:** the World Arrival module with Load and Apply, the Add arrival, the placement order, and the test fixture that lists the content kinds. Give each arrival kind its own source file and its own table file beside the shared fixture, so that tickets 03 and 04 can run at the same time.

- [ ] The failing tests come first for the spec's Reproduce first items 1 and 2. If one does not reproduce, the ticket records it and drops that fix.
- [ ] Load reads and hashes, and writes nothing. When a read fails, it fails as a whole and the world stays as it was.
- [ ] Apply is synchronous and pure. It works on the world it is given at that moment, returns a part with no change as the same object, and returns the number of chips removed, both kinds added together.
- [ ] A Main Menu import places the Avatar in the world's Avatar store, and images and sound in its Media List. A file or Avatar the world already has is reused.
- [ ] A stored world with no Media List gets no partial list from an import.
- [ ] An Avatar this device does not have becomes no Avatar on the added copy (D2). No other entity's pick changes.
- [ ] Two items in one import that need the same new placeholder or file share it.
- [ ] A world that fails is reported by name, and the other ticked worlds still get the import.
- [ ] An edit made to a world while Load runs is still there after the Add, for the open world and for a stored world.
- [ ] Add from Library and World Editor Import call the module. Connect World References and its answers work as before, and one action shows at most one chip notice.
- [ ] The placement steps these callers held are gone. A caller test is deleted only when the table has the same case.
- [ ] The table covers every content kind the spec lists for the Add arrival.
- [ ] A changelog fragment covers the Main Menu import.

Out of this ticket: the Update arrival (03), the Keep arrival (04, 05) and the repair (06).
