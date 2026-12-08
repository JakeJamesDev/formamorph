# 02: Type-Only Types Barrel

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium because the scope is clear and typecheck, the lint fixtures and the byte-identical snapshots check the result; no export shape changes. Opus is the default.

## What to build

A type edit no longer selects most of the suite, and lint keeps it that way. Spec Rulings Q1, Q2, Q4, Q6; Implementation Decisions "Barrel", "Value modules", "No value changes", "Lint guard", "Changelog".

- **Value modules.** Move the player-start marker, the audit action list, and the feedback lists with the votable-board check into three new lib modules. Their values stay exactly the same. The types files derive their unions through type-only imports and `typeof`. Point all 45 value importers at the new modules.
- **Barrel.** Every line of the types barrel becomes a type-only re-export.
- **Lint guard.** A custom `formamorph/*` rule on the types folder rejects anything that emits JS: value declarations, `export { x }` of a value, `export default`, and value re-exports in the barrel. Ambient declaration files are exempt. The literal guard keeps working on the types folder.
- **Changelog.** One 🛠️ developer tooling fragment in `docs-internal/changelog.d/`, covering this ticket and ticket 01.

## Acceptance criteria

- [x] `--plan` selects 30 for each of the world, gameplay, feedback, audit and barrel types files; each plan includes exactly the snapshot tests whose manifest lists the file. Before and after counts for world, gameplay, feedback, audit and barrel in the landing commit body. Verified: `affectedTests.mjs @<file> --plan` gives 30 for all five (before 1719), each with the four snapshot tests; all nine manifests list all five files.
- [x] No types file except the ambient declaration files emits runtime code, and the barrel holds only type-only re-exports. Verified: `ts.transpileModule` of each `src/types/*.ts` emits only `export {};`; the barrel is 11 `export type *` lines.
- [x] Every `*.types.txt` snapshot and decision hash is byte-identical before and after. Verified: the four snapshot tests pass; only `*.files.txt` changed (each gained the three new lib modules); no `*.types.txt` or `*Decisions.ts` in the diff.
- [x] Lint fixtures: a value declaration, an `export { x }` of a value, an `export default` and a value re-export in a barrel each fail; type declarations, type-only imports, type-only re-exports and an ambient declaration file pass; the literal guard still fires on a types-folder fixture. Verified: `type-only-module` RuleTester rows and the config rows in `eslint.rules.test.ts`; literal guard row `src/types/newTypes.ts` in `eslint.literal-guard.test.ts` still passes.
- [x] The rule bites: a value export added to a types file fails lint with the rule's name. Verified: `export const STRAY = 1;` appended to `src/types/audit.ts` failed `npx eslint` with `formamorph/type-only-module`; reverted.

## Landed

**Not verified**
- None.

**For you**
- Nothing a player can see: no app behavior, save or world shape changes.
