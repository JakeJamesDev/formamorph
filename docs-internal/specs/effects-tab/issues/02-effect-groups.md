# 02: Effect Groups

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: high
Spec: the spec's Q6 and Q8; Implementation Decisions, Group tree, Data shape and Effect group panel.

Model rationale: copies the Item groups pattern onto the Effects list; the shape and the tree drag are fiddly but have direct prior art.

## What to build

In the Effects tab, an author can make a group, nest groups, rename and delete them, collapse and expand them, and drag Effects into and out of them. Group delete treats its Effects the same way an item group delete treats its items. The groups and the order survive export and import. A world with no Effect groups opens with every Effect at the top level, in its current order.

## Acceptance criteria

- [ ] The world holds an optional `effectGroups` list in the Item group shape; each Effect holds an optional `groupId` and `order`. No migration or compat code.
- [ ] The Effects list toolbar makes a group; groups nest, rename, delete, collapse and expand.
- [ ] Effects drag into, out of and between groups, and reorder inside one.
- [ ] Selecting a group shows the Effect group panel.
- [ ] An Effect group tree helper on the shared group tree module is tested directly: flatten, root count, duplicate and group delete.
- [ ] A world with nested Effect groups keeps `effectGroups`, `groupId` and `order` through export and import; a world without them loads with all Effects at the top level.
- [ ] Each new guard fails when its bug returns (drop `effectGroups` on export; ignore `groupId` in flatten).
- [ ] The wiki's world format page documents `effectGroups`, `groupId` and `order`.
- [ ] Frames: `.scratch/frames/effect-groups-light.png` and `.scratch/frames/effect-groups-dark.png` at 1280 wide, with one nested group open.

For you: drag a few Effects between nested groups on `#dev?modal=worldEditor&tab=effects` and check that it feels the same as the Items list.
