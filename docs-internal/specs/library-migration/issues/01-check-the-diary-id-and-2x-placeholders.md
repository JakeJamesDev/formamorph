# 01: Check The Diary Id And 2.x Placeholders

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: two read-and-reproduce checks with a clear question each. The result is a report, and the user rules on it, so a wrong reading is seen before any code changes.

## What to build

Two findings from the review need evidence before the user can rule (Q7, Q19). This ticket produces the evidence. It changes no behavior.

- **Diary id.** A script that names another entity by id is migrated alone, without the world. The rewrite keeps the literal id as the key, where the world's rewrite uses the name. Show what play reads from that call after the character is added to a world.
- **Owner-held placeholders in 2.x worlds.** `migrateWorld` converts only the world's own placeholders to value records. Read the editor at the last 2.x release that had placeholders on entities and dictionaries, and show if it could write them inside a world in the old string form.

Each check ends in a failing or passing test that reproduces the case, kept in the suite when it describes behavior that is correct today, and a short report.

## Acceptance criteria

- [x] The diary check has a test that migrates the script alone, binds the character to a world, and asserts what the diary call resolves to in the sandbox. `src/lib/libraryMigration.diaryId.test.ts`: stored read, fresh-id copy, `bindLibraryEntity`, `runStatCodeTurn`. Mutation: dropping the cast's id lookup turns the home-world case red.
- [x] The diary report says one of: the call resolves as the world's form does; it resolves to a different record; it fails. It names the line that decides it. One verdict per bind case (Q24); see Diary report.
- [x] The placeholder report names the release tag read, the code that writes owner-held placeholders in that release, and the form it writes. `git show <tag>:<path>` output is quoted. See Placeholder report.
- [x] If the old string form can exist inside a world, a test migrates such a world and shows what an owner-held placeholder reads as today. It cannot exist inside a world, so no world test. The save case (Q24) has a fault probe; its code and output are in the report.
- [x] Both reports are in the Landed section and were sent to the spec session in one message.
- [x] No migration behavior changed. World and save `.json` shape unchanged. The branch adds one test file only.
- [x] No changelog fragment.

## Landed

**Not verified**

- None.

**For you**

- Rule on the two faults below (Diary report, second row; Placeholder report, Saves table).

### Diary report

The lone rewrite keeps the literal id: `diary("e-tom", line)` becomes `entities["e-tom"].diary(line)`. The world rewrite gives `entities.Tom.diary(line)`. The key is a name the sandbox does not know, so the entry is unknown. Its diary looks the key up in the cast by id, then by name: `src/lib/statCodeExecutor.ts:2781`. The cast is every non-persona entity in play (`diaryCast`, `src/lib/statCodeExecutor.ts:2899`).

| Bind case | Verdict | How an author reaches it |
|---|---|---|
| Home world: the named entity keeps its id | **Resolves as the world's form does.** Same entity, same line. Test kept in the suite. | The character is exported from a world to the Library and played in that world again. Enter World gives the copy a fresh id (`src/views/EnterWorldFlow.tsx:505`); the authored entity it names keeps its own. |
| The named entity is in the world by name only | **Fails.** The script throws `The game has no entity named "e-tom"`. The whole script run is lost, its stat value too. The world form writes the line. | The named entity also came from the Library, or lives in another world. Each add path mints a fresh id: Enter World (`EnterWorldFlow.tsx:505`), the editor's Add from Library (`src/components/modals/AddEntityModal.tsx:45`), the add to a stored world (`src/lib/addToStoredWorld.ts:84`). The editor paths cannot fix it later: `migrateWorld` only rewrites the retired `diary(...)` form, and the text is already `entities["e-tom"]`. |

Fault probe (did not land). It reuses `stat`, `mira` and `diaryOf` from `src/lib/libraryMigration.diaryId.test.ts`, with `diaryOf` also returning the `console.error` lines. Add this case to that file to re-run it:

```ts
it('the lone form against a Tom with a fresh id', async () => {
  const tomCopy: Entity = { id: randomUUID(), name: 'Tom' };
  await EntityStorageService.storeEntity({ id: 'e-mira', name: 'Mira', data: mira() });
  const stored = await EntityStorageService.getEntityData('e-mira');
  const copy = bindLibraryEntity({ ...stored, id: randomUUID() }, { traits: [], traitGroups: [], entities: [tomCopy], blueprints: [], placeholders: [] });
  const lone = await diaryOf(copy, [tomCopy]);
  const worldForm = migrateWorld({ worldOverview: {}, entities: [mira(), { id: 'e-tom', name: 'Tom' }] }).entities.find((e) => e.id === 'e-mira')!;
  const world = await diaryOf(worldForm, [tomCopy]);
  console.log(JSON.stringify({ tomId: tomCopy.id, lone, world }, null, 2));
  expect(lone.diary).toEqual([{ entity: tomCopy.id, line: 'I saw Tom at the gate.' }]);
});
```

```
"lone":  { "errors": ["Error executing code for Stat Watch (After the AI): Error: The game has no entity named \"e-tom\" ..."] }
"world": { "diary": [{ "entity": "72ff64cf-…", "line": "I saw Tom at the gate." }], "errors": [] }
AssertionError: expected undefined to deeply equal [ { …(2) } ]
```

### Placeholder report

**Tag read: v2.15.2**, the last release whose placeholder values are strings. Value ids (`9a28f72fb`) and placeholders scoped to entities and books (`c0063c082`) both first ship in v2.16.0 (`git tag --contains`). So any owner-held placeholder a release wrote inside a world is in record form.

**Worlds: the string form cannot exist.** In v2.2.2 to v2.15.2 a carried pool is off-world only, and both editor add paths strip it.

`git show v2.15.2:src/types/world.ts` (Entity; Dictionary says the same):

```ts
  /** Placeholder defs this standalone/library item carries so its `{{ph…}}` chips resolve after import
   *  (see lib/placeholders). Populated only off-world (export bundle / library); absent while the entity
   *  lives in a world, where `World.placeholders` is authoritative — it's absorbed there on import. */
  placeholders?: Placeholder[];
...
  values: string[];
```

`git show v2.15.2:src/views/WorldEditor.tsx`:

```ts
  const absorbEntityPlaceholders = (entity: Entity): Entity => {
    if (!entity.placeholders?.length) return entity;
    const { toAdd, idMap } = absorbPlaceholders(entity.placeholders, placeholders);
    ...
      placeholders: undefined,
...
        onAdd={(book) => { const b = absorbDictionaryPlaceholders(book); addDictionary(b); setSelectedItemId(b.id); }}
...
            ...withEntityLocations(absorbEntityPlaceholders(entity), []),
```

The same two call sites are in v2.2.2, the first release with carried placeholders. They are the only v2.15.2 callers of `addEntity(` and `addDictionary(`. The other list writers (`setEntities` / `setDictionaries` in `loadWorldData`, the test bench, the trees, the downscale) only reshape data already in the world. A world file holds an owner-held string pool only if it was written by hand.

**Saves: the string form exists, and play reads it as empty.** The play-start path keeps the carried pool, as strings. Enter World reads the Library record whole and only changes its id.

`git show v2.15.2:src/views/CharacterSelectionModal.tsx`:

```ts
      const loaded = await Promise.all(
        ordered.map((m) => EntityStorageService.getEntityData(m.id).catch(() => null)),
      );
      const characters = loaded
        .filter((e): e is Entity => e !== null)
        .map((e) => ({ ...e, id: randomUUID() })); // fresh id: a runtime copy, independent of the library
```

Books come the same way: `git show v2.15.2:src/views/DictionarySelectionModal.tsx` line 131, `resolved.set(item.book.id, await DictionaryStorageService.getDictionaryData(item.book.id));`. Both reach `onStartGame` through `MainMenu.enterWorld`, then:

`git show v2.15.2:src/views/GameViewer.tsx`:

```ts
      setRuntimeDictionaries(initialDictionaries ?? dictionaries);
...
      // Seed the entry-step characters into the starting location as runtime-only entities (never written
      // to the authored world). They flow through the existing discovered-entity path; loadGame overrides.
      if (location && initialCharacters && initialCharacters.length > 0) {
        setDiscoveredEntities(
          initialCharacters.map((entity) => ({ entity, locationId: location.id, sourceTurnId: INITIAL_SOURCE_TURN_ID })),
```

`git show v2.15.2:src/contexts/GameplayContext.tsx`:

```ts
        dictionaries: runtimeDictionaries, // the player's per-playthrough dictionary set, restored on load
```

Today `migrateSave` converts neither (`src/lib/version.ts:1206`; books get entry keys only). Play joins both pools to the session set unconverted (`src/contexts/GameplayContext.tsx:391` → `libraryPlaceholderSet`).

| Save copy | Reads today | Under the spec |
|---|---|---|
| Added Library character (`discoveredEntities`, `sourceTurnId: 'initial'`) | `From {{ph…}}.` reads `From .` | Ticket 05's save form runs the entry, which converts carried placeholders. Fixed there. |
| Picked Library book (`save.dictionaries`) | `The {{ph…}} runs past it.` reads `The  runs past it.` | Stays broken: the spec keeps the books' current conversion. |

Fault probe (did not land). Save as `src/lib/libraryMigration.savePlaceholdersFault.test.ts` to re-run it. The control proves the read path works once the values are records:

```ts
import { describe, expect, it } from 'vitest';
import { migrateCarriedPlaceholders, migrateSave } from './version';
import { addedCharacters } from './ownedTraitsInPlay';
import { libraryBooksInPlay } from './dictionarySelection';
import { libraryPlaceholderSet } from './libraryPlaceholders';
import { resolvePlaceholders } from './placeholders';
import type { SaveObject } from '@/types';

/** A save as v2.15.2 wrote it after Enter World added a Library character and picked a Library book, each
 *  carrying a placeholder whose values are the retired list of strings. */
const v215Save = () => ({
  version: '2.15.2',
  currentState: {
    playerStats: [], playerTraits: [], visibleEntities: [],
    discoveredEntities: [{
      entity: { id: 'copy-mira', name: 'Mira', aiDescription: 'From {{ph:ph-town:world:p1}}.', placeholders: [{ id: 'ph-town', name: 'Town', values: ['Harrow'] }] },
      locationId: 'inn', sourceTurnId: 'initial',
    }],
  },
  stateHistory: [],
  dictionaries: [{
    id: 'copy-book', name: 'Lore', enabled: true,
    entries: [{ id: 'en1', name: 'Gate', key: ['gate'], value: 'The {{ph:ph-river:world:p2}} runs past it.' }],
    placeholders: [{ id: 'ph-river', name: 'River', values: ['Sable'] }],
  }],
}) as unknown as SaveObject;

describe('FAULT PROBE: string-form carried placeholders in a 2.15.2 save', () => {
  const save = migrateSave(v215Save());
  const characters = addedCharacters(save.currentState.discoveredEntities ?? []);
  const books = libraryBooksInPlay(save.dictionaries ?? [], []);
  const set = libraryPlaceholderSet([], [...characters, ...books]);

  it('control: the same items with their values converted', () => {
    const converted = [...characters, ...books].map((item) => ({ ...item, placeholders: migrateCarriedPlaceholders(item.placeholders) }));
    const fixed = libraryPlaceholderSet([], converted);
    expect(resolvePlaceholders(characters[0]?.aiDescription ?? '', { placeholders: fixed, rolls: {} })).toBe('From Harrow.');
    expect(resolvePlaceholders(books[0]?.entries[0]?.value ?? '', { placeholders: fixed, rolls: {} })).toBe('The Sable runs past it.');
  });

  it('the added character copy', () => {
    expect(resolvePlaceholders(characters[0]?.aiDescription ?? '', { placeholders: set, rolls: {} })).toBe('From Harrow.');
  });

  it('the picked Library book', () => {
    expect(resolvePlaceholders(books[0]?.entries[0]?.value ?? '', { placeholders: set, rolls: {} })).toBe('The Sable runs past it.');
  });
});
```

```
✓ control: the same items with their values converted
× the added character copy   — expected 'From .' to be 'From Harrow.'
× the picked Library book    — expected 'The  runs past it.' to be 'The Sable runs past it.'
```
