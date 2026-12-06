# 08: Guard The Migration Steps

Status: ready-for-human
Blocked by: 04, 05, 06, 07
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet at medium: it copies an in-repo example, the lint rule that holds the routine decision, and the gates check the whole result (the type check and the lint run fail on a miss).

## What to build

A caller cannot build its own migration chain again (Q9).

- Steps inside the migration module lose their export where no other module needs them. The compiler then refuses an outside caller.
- Steps that live in their own files get a lint rule that restricts their import. The rule has a named allowlist: the migration module, each step's own file and tests, and location galleries for the image step.
- The dictionary steps are covered as well as the entity steps.

## Acceptance criteria

- [x] No production file outside the allowlist imports a single entity or dictionary step. Whole-src eslint run: one hit (devRouter), fixed.
- [x] Each step in the migration module that only the module uses is not exported. Every step with an importer has a test importer (Q33), so none was un-exported; the rest were already local.
- [x] A planted import of a restricted step in a production file fails the lint run; the output is quoted in the Landed section, and the planted import is removed. Both kinds planted, removed.
- [x] The location gallery import of the image step passes the lint run. eslint on locationImages.ts clean.
- [x] The rule's message names the entry to call. See the quoted output.
- [x] The stored read's doc comment no longer restates the chain. getEntityData says only "through the Library entity migration".
- [x] No behavior changed. World and save `.json` shape unchanged. Lint config, rule tests and one dev-router import form only.
- [x] No changelog fragment.

## Landed

A planted file imported `migrateEntityRoutine` from `./version`, `migrateEntityTraitRows` from `./traitRowMigration` and `migrateEntityImages` from `./entityImages`. `eslint src/lib/plantedA.ts` reported:

```
1:1  error  version: a migration step is not a way in. Call migrateLibraryEntity or migrateLibraryDictionary, so no caller builds its own chain.  formamorph/module-boundary
2:1  error  traitRowMigration: a migration step is not a way in. Call migrateLibraryEntity or migrateLibraryDictionary, so no caller builds its own chain.  formamorph/module-boundary
3:1  error  entityImages: a migration step is not a way in. Call migrateLibraryEntity or migrateLibraryDictionary; only location galleries call the image step.  formamorph/module-boundary
```

The file is removed. `locationImages.ts` linted clean.

**Not verified**

- None.

**For you**

- The `version` entry in `eslint.config.js` lists step names. A new step export in `version.ts` needs its name added there.
