# Spec: Type Edit Fan-Out

Status: done
Status note: 2026-12-08. Tickets 01 to 02 are done; the last landing is 9733474ed. Review: spec text corrected. 2 gaps deferred to the backlog. Closed red: scripts/selectionReplay.test.mjs failed under full-suite load and passes alone.
Spec session: type-edit-fanout — spec

## Problem Statement

Ticket gates miss the export-shape guard on a type edit, and still run most of the suite.

- **The guard gap.** Four type snapshot tests guard the world, save, component and small-kind export shapes. They read types through the TypeScript compiler, not through imports, so no import edge selects them. Today an edit to the world types selects only the small-kind snapshot: the world, save and component snapshots don't run in ticket gates. Only the full CI run on push catches a shape change, after it landed. No trigger covers type files under the lib folder that a snapshot reads either.
- **The fan-out.** An edit to any file in the shared types folder selects 1,715 of 2,411 test files, including files with no type a test imports. A small lib file selects 26. The types barrel re-exports every types file with a value `export *`. The transformer erases type-only imports, but 45 files import a runtime value through the barrel, so each depends on every types file, and through them most of the suite does.
- Three types files hold runtime values: the player-start marker, the audit action list, and the feedback kind, category and status lists with the votable-board check.
- Since Dec 1 the median prepare test gate took about 380 s and lock waits took 22 h in total. Of 371 main commits, 13 touched the types folder.

## Solution

A type edit runs exactly the type snapshots that read the edited file, and little else. Each type snapshot records the project files its compiler program loads in a committed manifest, and the test selector turns those manifests into triggers. Runtime values move out of the types folder into their own small modules, the barrel re-exports types only, and a lint rule keeps it that way. A world types edit then selects 30 test files: the 26 always-run files and the four snapshots.

## Rulings

- **Q1.** Each group of runtime values gets its own small lib module: the player-start marker, the audit actions, and the feedback lists with the votable-board check. The types files keep their derived types through type-only imports and `typeof`. The barrel becomes type-only re-exports.
- **Q2.** A lint rule on the types folder keeps runtime code out: a types file emits no JS, and the barrel holds only type-only re-exports. Ambient declaration files are exempt.
- **Q3.** The snapshot trigger also covers type files outside the types folder that a snapshot reads. This closes an older gap.
- **Q4.** (Reopened on review evidence: no closure reads the feedback or audit types, and the gameplay types are in the save closure only.) Done means: each types file's `--plan` includes exactly the snapshot tests whose manifest lists it, and nothing else beyond its real importers. Every types file selects 30: lib code imports the barrel, which loads every types file, so each snapshot program holds all of them (ticket 01's measurement; a type-only barrel still loads its modules). Every `*.types.txt` snapshot and decision hash is byte-identical before and after.
- **Q5.** (Reopened on review evidence: a walk of resolved declarations missed a real file. The save closure inlines a union built from `typeof` a lib const, and TypeScript shares one copy of each union, so the walk cannot trace it.) The manifest lists every project source file in the snapshot's compiler program. A file enters the program only through an import from a file already in it, so only an edit to a listed file can add one, and that edit runs the test: a stale manifest fails at once. The entry file is listed. The manifests replace any static types-folder trigger.
- **Q6.** (Reopened on the changelog's own legend: ⚙️ is backend.) One 🛠️ developer tooling entry, written as a changelog fragment.
- **Q7.** Seams: the selector's related-files function in its existing test, the four type snapshot tests, and the existing lint-a-fixture-by-path test pattern. The `--plan` counts and the byte-identical snapshots are the done-bar, not tests.
- **Q8.** Two tickets, in order. Ticket 01 builds the manifests and triggers, which closes the guard gap on its own. Ticket 02 moves the values, makes the barrel type-only and adds the lint rule, blocked by 01: landed first, it would leave a world types edit selecting no snapshot at all.

- **Q9.** The site bundle-boundary ceiling for the feedback route rises from 110 to 112 app modules. The two new modules are the feedback lists and the player-start marker: the same code the route already bundled through the types barrel. The user approved this guard change.

## User Stories

1. As a developer editing the world or save types, I want the world and save type snapshots to run in my ticket gates, so that an export-shape change cannot land unseen.
2. As a developer editing a component type, I want the component type snapshot to run, so that a component shape change is caught before landing.
3. As a developer editing a lib file that a small-kind snapshot reads, I want that snapshot to run, so that the older gap is closed.
4. As a developer editing a lib const whose `typeof` a saved type uses, I want the save snapshot to run, so that a union built from it cannot drift silently.
5. As a developer who adds an import to a file in a snapshot's program, I want the snapshot test to fail until I update its manifest, so that the trigger list never goes stale silently.
6. As a developer updating a manifest, I want the same update flow as the type snapshot itself, so that there is one step to learn.
7. As a developer editing a snapshot or manifest file by hand, I want its test to run, so that a hand edit is checked.
8. As a developer bumping TypeScript, I want the type snapshots to run, so that a compiler change in the closure text shows up.
9. As a developer editing a domain type, I want the gate to select only the tests my edit can reach, so that the gate finishes in about a minute.
10. As a developer editing a domain type, I want typecheck to stay the gate for type errors, so that dropping unrelated tests loses no checking.
11. As a developer who adds a runtime value to a types file, I want lint to reject it and name the rule, so that the fan-out cannot return.
12. As a developer who adds a value re-export to the barrel, I want lint to reject it, so that the barrel stays type-only.
13. As a developer with an ambient declaration file in the types folder, I want lint to leave it alone, so that the guard has no false positives.
14. As a developer importing the player-start marker, I want one obvious lib module for it, so that I import the value from its home.
15. As a developer using the feedback lists, I want them in one feedback module with their derived types still in the types folder, so that value and type stay in sync.
16. As a developer using the audit action list, I want it in its own module, so that an audit type edit stays narrow.
17. As a developer in a parallel session, I want shorter type-edit gate runs, so that I spend less time waiting for the gate lock.
18. As a reviewer, I want each landing commit body to carry the before and after `--plan` counts, so that the effect is on record.
19. As a player, I want no change in saves, worlds or app behavior, so that the refactor is invisible to me.

## Implementation Decisions

- **Program files.** The type-closure helper also reports the project source files in its compiler program, as sorted POSIX repo paths. Files outside the source tree and library files are left out.
- **Manifests.** Each type snapshot test writes its program file list beside its type snapshot and compares it the same way, so the snapshot update flow updates it. The small-kind test has one manifest per kind.
- **Selector triggers.** The test selector reads every manifest at selection time. A changed file that a manifest lists adds that manifest's snapshot test. A missing or unreadable manifest selects its test (fail open), but only when that snapshot test file exists: ghost test paths made the selection-replay test fail with EPERM on its clone delete, root cause not found. An edit to a `*.types.txt` snapshot or a manifest selects its own test, as a `.snap` edit already does. Any change to the package manifest or lockfile selects every type snapshot test, with no version read. The manifests list every source file in the program, JSON included, since a `typeof` JSON import can change a closure.
- **Barrel.** Every line of the types barrel becomes a type-only re-export. The barrel emits no runtime code.
- **Value modules.** Three new lib modules: the player-start marker; the audit action list; the feedback kind, category and status lists plus the votable-board check. The types files derive their union types from these through type-only imports. All 45 value importers import from the new modules. Typecheck names any straggler, since a value read through a type-only re-export is a compile error. The types folder already imports types from lib modules, so this adds no new layering.
- **No value changes.** Every moved value keeps its exact contents. No export shape changes and no migration is needed; the byte-identical snapshots prove it.
- **Lint guard.** A custom `formamorph/*` rule, like the existing module-boundary rule. A plain restricted-syntax block would replace the literal guard's selectors on the source tree, or be replaced by them. The rule rejects anything in a types file that emits JS: value declarations (`enum` and non-`declare` `namespace` included), `export { x }` of a value, `export default`, value re-exports in any types file, imports that are not type-only, and side-effect imports. `declare` forms pass. Ambient declaration files are exempt.
- **Changelog.** One 🛠️ developer tooling line, written as a changelog fragment by ticket 02, which lands last. It covers both: ticket gates now run the type snapshots a type edit reaches, and a type edit no longer runs most of the suite.

## Testing Decisions

- A good test drives the public function and checks what a caller sees: the selected paths, the snapshot result, the lint verdict. It never checks how the selector or the helper is built inside.
- **Selector** (existing selector test file): a listed file selects its snapshot test; an unlisted file does not; a missing manifest selects its test; a `*.types.txt` or manifest edit selects its own test; a TypeScript version change selects every snapshot test. Prove each trigger bites by removing it and watching the selection drop the test.
- **Program files** (the helper, through a small fixture program): each of these edits changes the closure text, and the changed file is in the reported list: a primitive alias in another file, a `typeof` union from a lib const, and the entry file itself. Include the real repo case: the save closure lists the lib module whose const builds the show-size union.
- **Type snapshots** (the four existing tests): each manifest matches the program files.
- **Lint guard** (existing lint-a-fixture-by-path pattern): a value declaration, an `export { x }` of a value, an `export default`, and a value re-export in a barrel each fail; type declarations, type-only imports and type-only re-exports pass; an ambient declaration file passes. The literal guard still fires on a types-folder fixture.
- **Done-bar measurement**: `--plan` counts before and after for the world, gameplay, feedback, audit and barrel types files plus one lib file in a small-kind closure, recorded in each landing commit body.

## Out of Scope

- Splitting the view-mounting tests (GameViewer, WorldEditor, App) or extracting their logic.
- Moving the always-run repo-scanning tests out of the per-change gate.
- Skipping the build by the Vite module graph.
- Gate lock scheduling.
- Other barrels: the two remaining ones export real runtime code.

## Further Notes

- Evidence: a minimal vitest 5.0.5 fixture showed that type-only imports, with or without the `type` keyword, create no related edge; a value import through a value `export *` barrel does; a type-only barrel does not. Vitest builds `related` from the transformed module's dependencies.
- A walk of resolved declarations misses a file whose primitive alias or `typeof` union the closure inlines; the review reproduced both in a fixture and found the show-size case in the save closure. The program file set has no such gap.
- Each snapshot program holds about 520 to 560 of the 2,334 non-test source files, so roughly a fifth of edits also run one to four snapshot files, at about 5 s each to build the program.
- A file reached only through a catalog key or through a deleted file's importers fires no manifest trigger, since its own text is unchanged (ticket 01's landing).
- After ticket 02 the player-start module selects about 1,716 test files. That is correct, since 36 files use the value.
- Payoff: of three recent types-touching commits re-planned without their types files, two dropped from about 1,720 to 185 and 141; the third fans out anyway through other files.
