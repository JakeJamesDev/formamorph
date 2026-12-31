// A source scan, since the game view is too large to mount; GameplayContext.persona.test.tsx proves the cast.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

/** The entity names a destructure of `hook()` takes, or [] when the file has none. */
const destructuredFrom = (source: string, hook: string): string[] =>
  [...source.matchAll(new RegExp(`const\\s*\\{([^}]*)\\}\\s*=\\s*${hook}\\(`, 'g'))]
    .flatMap((m) => m[1].split(','))
    .map((part) => part.trim())
    .filter((part) => /^entities\b/.test(part));

describe('entity readers in play', () => {
  const viewer = read('src/views/GameViewer.tsx');
  const panels = read('src/components/game/GamePanels.tsx');
  const liveScene = read('src/lib/chipValues/liveScene.ts');
  const playReads = read('src/lib/playReads.ts');
  const turnReads = read('src/lib/gameActions/turnReads.ts');
  const turnLanding = read('src/lib/gameActions/turnLandingActions.ts');
  const turnActions = read('src/lib/gameActions/turnActions.ts');
  const snapshots = read('src/lib/gameActions/gameSnapshots.ts');
  const saveActions = read('src/lib/gameActions/saveActions.ts');
  const newGameActions = read('src/lib/gameActions/newGameActions.ts');

  it('reads the game view cast from the play reads: the resolved cast, plus the discovered characters that are in play', () => {
    expect(destructuredFrom(viewer, 'useResolvedWorld')).toEqual([]);
    expect(playReads).toMatch(/const allEntities = \(on[^)]*\(\), names[^)]*\(on\)\) => castWithDiscovered\(cast\(on, names\)\.entities, discovered\(on\)\);/);
    expect(viewer).toMatch(/const allEntities = at\.allEntities\(\);/);
  });

  // One row per reader the spec names. Each pattern pins the list the reader is handed to a cast name.
  const readers: Array<{ reader: string; source: string; pattern: RegExp }> = [
    // The roster chips read the live Chip Scene: Here and In Scene from the full cast, the outer scopes from
    // the authored cast. liveScene.test.ts proves the rendering; this pins which list the scene is handed.
    { reader: 'roster chip', source: liveScene, pattern: /entities: allEntities,/ },
    { reader: 'roster chip, sublocations and reachable', source: liveScene, pattern: /outerScopeEntities: ownText\(underBox\(sources\.entities\)\),/ },
    // A before box hands the scene its own cast and the labels read from it.
    { reader: 'before box cast', source: playReads, pattern: /const boxCast = resolvePersona\(state\.personaRef, playNamesOf\(overPins, at\)\.cast\(on\.entities\), \[\]\)\.cast;[\s\S]*?entities: boxCast,\s*strangerLabels: strangerLabels\(boxCast\),/ },
    { reader: 'stranger labels over the store', source: playReads, pattern: /strangerLabelsIn\(of \?\? held\.entities, / },
    { reader: 'prose parse for participation', source: turnActions, pattern: /readNarration\(\{[^}]*entities: named\.allEntities,/ },
    // The turn's cast under the names its Scripts left.
    { reader: "the turn's cast", source: turnActions, pattern: /const allEntities = startReads\.allEntities\(inPlay, names\);/ },
    { reader: 'participation fan-out', source: turnActions, pattern: /splitParticipants\(turnParticipants, turnReads\.liveScene\(null, codeView\)\.entities,/ },
    { reader: 'diaries, view hands over the cast', source: viewer, pattern: /findEntityByCharacterName\(character\.name, allEntities\)\);\s*const found = character\.id === undefined \? byName\(\) : allEntities\.find\(/ },
    { reader: 'diaries, text resolved with its owner', source: viewer, pattern: /entity: found && resolveEntityTexts\(\[found\], resolveEntityText\)\[0\]/ },
    { reader: 'discovery matching', source: viewer, pattern: /entityNames: allEntities\.map\(\(e\) => e\.name\),/ },
    { reader: 'discovery exclusions', source: playReads, pattern: /worldNameExclusions\(\{\s*entities: castWithDiscovered\(held\.entities, runtime\),/ },
    { reader: 'discovery exclusions, the view reads them', source: viewer, pattern: /\.\.\.at\.exclusions\(\),/ },
    // The persona joins the picture by its own slot, never through the cast.
    { reader: 'scene tags', source: read('src/lib/gameActions/sceneImageActions.ts'), pattern: /pickSceneCast\(\{\s*participants, entities: at\.allEntities\(\), persona: at\.cast\(\)\.persona\?\.entity \?\? null,/ },
    { reader: "planner's cast", source: turnActions, pattern: /classifyCast\(castNow, named\.allEntities, named\.playerNames\)/ },
    { reader: 'in-game entity panel, reads the cast itself', source: panels, pattern: /useAllEntities\(\)/ },
    { reader: 'the cast the panel reads', source: read('src/lib/useAllEntities.ts'), pattern: /castWithDiscovered\(entities, inPlay\.discoveredOn\(discoveredEntities\)\)/ },
    // The seed resolves the pick itself, so it reads every world entity: a picked persona-only one is in no cast yet.
    // It reads them where the new game placed them.
    { reader: 'opening pool, new game', source: newGameActions, pattern: /drawNewGameOpening\(\{\s*pick: personaPick, worldEntities: playEntities, / },
    { reader: 'opening pool, regenerate and load', source: newGameActions, pattern: /const poolOf = [\s\S]*?newGamePool\(\{\s*pick, worldEntities: playEntities, [\s\S]*?poolOf\(persona, startId, picked, startUnder\)/ },
    { reader: 'opening pool, a save without a setup', source: newGameActions, pattern: /poolOf\(persona \?\? \{ ref \}, startId, picked, under\)/ },
    // That save's pool reads where the cast stood when the game opened, never where it stands now (Q24).
    { reader: 'opening pool, the placement it reads', source: newGameActions, pattern: /openingPlacesOf\(source\.openingPlacement, positionedCast\(playEntities, ref\), / },
    { reader: 'panels, scene list', source: panels, pattern: /const \{ entities: authoredEntities(?:, \w+)* \} = useResolvedWorld\(\)/ },
    { reader: 'narration edit rescan', source: read('src/lib/gameActions/narrationToolActions.ts'), pattern: /\{ entities: reads\.allEntities\(\), exclusions:/ },
    // The agreement test calls each of these; the scan pins the game view to the call.
    { reader: 'present ids', source: playReads, pattern: /presentEntityIds\(allEntities\(\), standingsOf\(state\), locationId\)/ },
    { reader: 'scene roster override', source: turnReads, pattern: /sceneRosterValues\(liveScene\(sceneLoc, box\), sceneLoc, sceneEntities, withFormer\(mention\)\)/ },
    { reader: 'Inventory pass owners', source: read('src/lib/turnPipeline/inventoryPassLanding.ts'), pattern: /inventoryOwnersIn\(reads\(\)\.chipScene\(location, null\), location, discovered, standings\)/ },
  ];

  // Readers of the authored world slice and of the runtime characters: each is handed the gated list.
  const testBench = read('src/lib/testBench/useTestBench.ts');
  const gated: Array<{ reader: string; source: string; pattern: RegExp }> = [
    { reader: 'the in-play world the snapshots read', source: snapshots, pattern: /const inPlayWorldNow = \(\) => inPlayWorldData\(play\.read\(\)\.gameData\.getWorldData\(\), readsNow\(\)\.inPlay\(\)\);/ },
    { reader: 'Formaquestion Player View', source: snapshots, pattern: /buildPlayerView\(\{\s*world: inPlayWorldNow\(\)[^}]*isEntityOn: inPlay\.isEntityOn/ },
    { reader: 'Formaquestion authored world', source: snapshots, pattern: /playerViewWorld\(inPlayWorldNow\(\), playerViewReach\(\)\)/ },
    { reader: "Tool script's standalone state", source: snapshots, pattern: /const toolScriptSource = \(base: TurnCodeState \| null\): ToolScriptSource => \{\s*const world = inPlayWorldNow\(\);/ },
    { reader: 'script entities, runtime characters', source: turnLanding, pattern: /discovered: laterDiscovered\(reads\.discovered\(\)\)/ },
    { reader: 'script and pin entities, authored', source: read('src/lib/useResolvedWorld.ts'), pattern: /codeEntities = useMemo\(\(\) => \(\{ world: inPlay\.runningEntities, library: libraryOn \}\)/ },
    { reader: 'pins', source: read('src/lib/playPins.ts'), pattern: /world: \{ traits: world\.traits, traitGroups: world\.traitGroups, entities: inPlay\.runningEntities \}/ },
    { reader: 'placeholder pins in view', source: read('src/lib/usePlaceholderResolver.ts'), pattern: /heldPinSet\(\s*\{[^}]*\},\s*inPlay,/ },
    { reader: 'following, runtime characters', source: turnActions, pattern: /\{ runtime: discoveredInPlay, inScene: runtimeInScene \}/ },
    { reader: 'opening pool, picked characters', source: newGameActions, pattern: /const picked = pickedAtStart\(source\.discoveredEntities\)/ },
    { reader: 'stranger labels over the store, runtime characters', source: playReads, pattern: /const discovered = \(on: InPlayWorld = inPlay\(\)\) => on\.discoveredOn\(state\.discoveredEntities\);[\s\S]*?strangerLabelsIn\([^,]+, discovered\(on\), / },
    { reader: 'Test Bench AI context', source: testBench, pattern: /buildAiContext\(benchPlay,/ },
    { reader: 'Test Bench gated world', source: testBench, pattern: /lensInPlayWorld\(lensWorld, benchLens\.lens\)/ },
    { reader: 'Test Bench opening', source: testBench, pattern: /openingLens = useMemo\([\s\S]*?buildLens\(benchWorld,[\s\S]*?lensInPlayWorld\(benchWorld, openingLens\)[\s\S]*?buildOpening\(openingPlay, openingLens,/ },
    { reader: 'Test Bench lens', source: testBench, pattern: /lensStatOverrides\(benchPlay,/ },
    { reader: 'in-game persona picker', source: read('src/components/game/PersonaRow.tsx'), pattern: /pickedAtStart\(inPlay\.discoveredOn\(discoveredEntities\)\)/ },
  ];

  it.each(gated)('$reader reads the gated list', ({ source, pattern }) => {
    expect(source).toMatch(pattern);
  });

  // The save-load orphan check and the opening fold read the authored world: a gated-off entity's item instances
  // are no orphans, and its stats and starting traits seed the save for the day it turns on.
  it('hands the save load the authored entities', () => {
    expect(saveActions).toMatch(/worldEntities: gameData\.playEntities/);
    expect(saveActions).not.toMatch(/worldEntities: [^,]*codeEntities/);
  });

  it.each(readers)('$reader reads the cast', ({ source, pattern }) => {
    expect(source).toMatch(pattern);
  });

  it('never hands the planner trait names as the player', () => {
    expect(viewer).not.toMatch(/classifyCast\([^)]*traits/i);
  });
});
