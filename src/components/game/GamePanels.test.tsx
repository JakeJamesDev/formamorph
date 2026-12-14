import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, fireEvent, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getGameplayText } from '@/lib/gameplayTextStore';
import { CONTINUE_CHOICE } from '@/lib/choices';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { defaultSystemPrompt } from './GamePrompts';
import openChat from '@/defaultworlds/open-chat.json';
import { readTurn, renderLeftPanel, renderMiddlePanel, renderRightPanel, statFixture, worldFixture, type Gameplay, type PanelHarness, type TurnFixture } from '@/test/gamePanels';
import { resetTtsPlayback, setTtsPlayback } from '@/test/stubs/ttsPlayback';
import { lastVrmViewerProps, resetVrmViewerStub } from '@/test/stubs/vrmViewer';

import { phValues } from '@/test/placeholderValues';
import { layerOf } from '@/test/memoryChanges';
import { isMemoryDeleted, memoryRewrite } from '@/lib/turnTextEdits';
import ModelStorageService from '@/services/ModelStorageService';
// three.js needs a WebGL context and the TTS engine a Web Audio graph; jsdom has neither.
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
// Stubbed for the same reason as the VRM view: it is a Lexical editor whose caret jsdom cannot drive, and
// these cases are about panel state per turn. The field itself: prompt/TagChipField.test.tsx.
// Same reason, for the Edit Text modal's editor: these cases are about what saving an edit does to the
// turn, not about the field. Its own behavior: prompt/PromptField.markdown.test.tsx.
vi.mock('@/components/prompt/PromptField', () => ({
  default: ({ value, onChange, ariaLabel }: { value: string; onChange: (v: string) => void; ariaLabel?: string }) => (
    <textarea aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock('@/components/prompt/TagChipField', () => ({
  default: ({ value, onChange, ariaLabel }: { value: string; onChange: (v: string) => void; ariaLabel?: string }) => (
    <textarea aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

afterEach(() => {
  resetTtsPlayback();
  resetVrmViewerStub();
  vi.restoreAllMocks();
});

const TURNS = [
  { action: 'walk the dock', narration: 'The dock creaks.', turnId: 't1', choices: ['Keep walking'] },
];

const STATS = [statFixture('Vigor', 50)];

/** The latest page's partial regenerates, including the stats action in its menu. */
const partialRegens = () => {
  const choices = screen.getByRole('button', { name: 'Regenerate Choices' });
  fireEvent.click(within(screen.getByTestId('bubble-actions')).getByRole('button', { name: 'More' }));
  return { stats: screen.getByRole('menuitem', { name: 'Regenerate Stats' }), choices };
};

describe('MiddlePanel — partial regenerate against a scene render', () => {
  it('holds both partial regenerates while a scene image is being drawn', () => {
    const view = renderMiddlePanel({ sceneImageJob: 'image' }, { turns: TURNS, stats: STATS });
    const items = partialRegens();

    // One graphics card can't write and draw at once.
    expect(items.stats).toHaveAttribute('aria-disabled', 'true');
    expect(items.choices).toBeDisabled();

    fireEvent.click(items.stats);
    fireEvent.click(items.choices);
    expect(view.props.handleRegenerateStats).not.toHaveBeenCalled();
    expect(view.props.handleRegenerateChoices).not.toHaveBeenCalled();
    // These two keep the turn, so the picture being drawn is still the right one for it — holding them must
    // not mean killing the render, the way rollback and a full regenerate do.
    expect(view.props.onCancelSceneImage).not.toHaveBeenCalled();
    expect(view.props.abortGeneration).not.toHaveBeenCalled();
  });

  it('holds them while the tag pass runs too', () => {
    renderMiddlePanel({ sceneImageJob: 'tags' }, { turns: TURNS, stats: STATS });
    const items = partialRegens();
    expect(items.stats).toHaveAttribute('aria-disabled', 'true');
    expect(items.choices).toBeDisabled();
  });

  it('offers only the partial regenerates their aux requests are switched on for', () => {
    renderMiddlePanel({}, { turns: TURNS, stats: STATS, settings: (s) => s.setChoicesEnabled(false) });

    // Regenerating choices that are switched off would fire a request whose result nothing displays.
    expect(screen.queryByRole('button', { name: 'Regenerate Choices' })).toBeNull();
    fireEvent.click(within(screen.getByTestId('bubble-actions')).getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menuitem', { name: 'Regenerate Stats' })).toBeInTheDocument();
  });

  it('offers neither when neither is available, and keeps the full regenerate', () => {
    // No stats in this world and choices off.
    renderMiddlePanel({}, { turns: TURNS, settings: (s) => s.setChoicesEnabled(false) });
    expect(screen.queryByRole('button', { name: 'Regenerate Stats' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Regenerate Choices' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Regenerate Narration' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('bubble-actions')).getByRole('button', { name: 'More' }));
    expect(screen.queryByRole('menuitem', { name: 'Regenerate Stats' })).toBeNull();
  });

  it('offers them again with nothing in flight', () => {
    // The other half of the guard: the hold has to be the job's doing, not a permanently dead control.
    const view = renderMiddlePanel({ sceneImageJob: null }, { turns: TURNS, stats: STATS });
    const items = partialRegens();

    expect(items.stats).not.toHaveAttribute('aria-disabled', 'true');
    expect(items.choices).toBeEnabled();

    fireEvent.click(items.stats);
    expect(view.props.handleRegenerateStats).toHaveBeenCalled();
    fireEvent.click(items.choices);
    expect(view.props.handleRegenerateChoices).toHaveBeenCalled();
  });
});

/** Page from the live turn to `page`, as GameViewer does: the viewed turn's scene props change with it. */
const pageBackTo = (
  view: PanelHarness<ReturnType<typeof renderMiddlePanel>['props']>,
  page: number,
  scene: { sceneTurnId: string; sceneTags: string },
) => {
  act(() => { view.gameplay().setUserPage(page); });
  view.setProps({ ...scene, sceneImages: [] });
};

describe('MiddlePanel — scene panel state per turn', () => {
  const TWO_TURNS = [
    { narration: 'Rain on the forest road.', turnId: 't3', sceneTags: '1boy, forest' },
    { narration: 'The dock creaks.', turnId: 't5', sceneTags: '1girl, dock' },
  ];

  it('leaves an edited tag draft behind when the player pages to another turn', () => {
    const view = renderMiddlePanel({}, { turns: TWO_TURNS, stats: STATS });

    // On turn 5, open the tag row and start rewriting the line.
    fireEvent.click(screen.getByRole('button', { name: /^Tags$/ }));
    fireEvent.change(screen.getByLabelText('Scene tags'), { target: { value: 'nsfw, wrong turn' } });

    pageBackTo(view, 1, { sceneTurnId: 't3', sceneTags: '1boy, forest' });

    // A fresh turn arrives with its editor closed — the draft, the open row and the image index all went
    // with turn 5.
    expect(screen.queryByLabelText('Scene tags')).toBeNull();

    // And the leaked line can't be drawn onto this turn: an untouched tag row re-reads this turn's own
    // narration (undefined) rather than sending turn 5's edit.
    fireEvent.click(screen.getByRole('button', { name: /^Tags$/ }));
    expect((screen.getByLabelText('Scene tags') as HTMLTextAreaElement).value).toBe('1boy, forest');
    fireEvent.click(screen.getByRole('button', { name: /Draw again/ }));
    expect(view.props.onSceneImage).toHaveBeenCalledWith(undefined);
    expect(view.props.onSceneImage).not.toHaveBeenCalledWith('nsfw, wrong turn');
  });
});

describe('MiddlePanel — the audio row', () => {
  it('freezes the seek bar and its buttons above the narration once audio exists', () => {
    setTtsPlayback({ duration: 12 });
    const view = renderMiddlePanel({ ttsLoaded: true }, { turns: TURNS, stats: STATS });

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate the audio for this narration' }));
    expect(view.props.onRegenerateTTS).toHaveBeenCalled();
    // The card's row offers the audio entries under Chat's conditions; the corner menu holds the whole-story item only.
    expect(within(screen.getByTestId('bubble-actions')).getByRole('button', { name: 'Text to Speech' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More narration options' }));
    const menu = screen.getByRole('dialog');
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(['Export Story']);
  });
});

describe('LeftPanel', () => {
  it('draws the player model for a world that has one', async () => {
    // User's Default shows a library Avatar, so the player has one in the library.
    vi.spyOn(ModelStorageService, 'getModelMetadata').mockResolvedValue([{ id: 'heron', name: 'Heron' }] as never);
    vi.spyOn(ModelStorageService, 'getModelData').mockResolvedValue({ blob: new Blob() } as never);
    renderLeftPanel({}, {
      world: { worldOverview: { ...worldFixture().worldOverview, legacyVrmFallback: { kind: 'default' } } },
      seed: (gameplay) => gameplay.setCharacterData({
        bodyMorphs: { Belly: 0.25 }, currentHairStyle: 'long', hairLength: 0.5, chosenVrm: null,
      }),
    });

    expect(await screen.findByTestId('vrm-viewer')).toBeInTheDocument();
    expect(lastVrmViewerProps()?.bodyMorphValues).toMatchObject({ Belly: 0.25 });
  });

  // Both built-in prompts place the chip with options, which a raw substring check misses.
  it.each([
    ['the built-in narration prompt', defaultSystemPrompt],
    ['the Open Chat world prompt', openChat.worldOverview.promptOverrides.systemPrompt],
  ])('shows no missing-notes warning under %s', (_name, prompt) => {
    expect(prompt).toMatch(/<NOTES\|/);
    renderLeftPanel({ narrationPrompt: prompt });
    expect(screen.getByPlaceholderText(/Write notes the AI reads/)).toBeInTheDocument();
    expect(screen.queryByText(/so the AI doesn't read these notes/)).not.toBeInTheDocument();
  });

  it('warns when the narration prompt places no notes chip', () => {
    renderLeftPanel({ narrationPrompt: 'Narrate the scene. <LOCATION>' });
    expect(screen.getByText(/so the AI doesn't read these notes/)).toBeInTheDocument();
  });

  it('keeps the notes the player types for the turn', () => {
    const view = renderLeftPanel();
    fireEvent.change(screen.getByPlaceholderText(/Write notes the AI reads/), { target: { value: 'the dock is rotten' } });
    expect(view.gameplay().playerNotes).toBe('the dock is rotten');
  });

  // The bug this guards: the list resolved a scene name to an entity by bare substring, either way round,
  // so "Wolf" and "Direwolf" were interchangeable — the row label came from whichever was authored first.
  // The cast stands at the one location the player is at; `at` places entities elsewhere.
  const HERE_ID = 'yard';
  const LOOK_WORLD = (cast: object[]) => ({
    entities: cast.map((e) => ({ locations: [HERE_ID], ...e })),
    locations: [{ id: HERE_ID, name: 'Gate Yard', isStarting: true }, { id: 'smithy', name: 'Smithy' }],
  });
  const stageYard = (gameplay: Gameplay) => gameplay.setCurrentLocation({ id: HERE_ID, name: 'Gate Yard', isStarting: true } as never);
  const openEntitiesTab = () => fireEvent.mouseDown(screen.getByRole('tab', { name: /Entities/i }));
  const rowNames = () => Array.from(screen.getByRole('tabpanel').querySelectorAll('.truncate')).map((n) => n.textContent);

  it('lists the In Scene entities first, then the quiet ones, in cast order within each', () => {
    const world = LOOK_WORLD([{ id: 'e1', name: 'Hesk' }, { id: 'e2', name: 'Bram' }, { id: 'e3', name: 'Mara' }]);
    renderLeftPanel({ entities: world.entities as never }, {
      world: world as never,
      turns: [{ narration: 'Mara waves.', entities: ['Mara'] }],
      seed: stageYard,
    });

    openEntitiesTab();
    expect(rowNames()).toEqual(['Mara', 'Hesk', 'Bram']);
    const inScene = screen.getByRole('region', { name: 'In Scene' });
    const alsoHere = screen.getByRole('region', { name: 'Also Here' });
    expect(within(inScene).getByText('Mara')).toBeInTheDocument();
    expect(within(inScene).queryByText('Hesk')).toBeNull();
    expect(within(alsoHere).getByText('Hesk')).toBeInTheDocument();
    expect(within(alsoHere).getByText('Bram')).toBeInTheDocument();
    expect(within(alsoHere).queryByText('Mara')).toBeNull();
  });

  it('gives each label its own help topic', () => {
    const world = LOOK_WORLD([{ id: 'e1', name: 'Hesk' }, { id: 'e2', name: 'Mara' }]);
    renderLeftPanel({ entities: world.entities as never }, {
      world: world as never,
      turns: [{ narration: 'Mara waves.', entities: ['Mara'] }],
      seed: stageYard,
    });

    openEntitiesTab();
    for (const title of ['In Scene', 'Also Here']) {
      fireEvent.click(within(screen.getByRole('region', { name: title })).getByRole('button', { name: `About ${title}` }));
      expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    }
  });

  it('says nobody is in the scene and keeps its help when everyone here is quiet', () => {
    const world = LOOK_WORLD([{ id: 'e1', name: 'Hesk' }]);
    renderLeftPanel({ entities: world.entities as never }, { world: world as never, seed: stageYard });

    openEntitiesTab();
    const inScene = screen.getByRole('region', { name: 'In Scene' });
    expect(within(inScene).getByText('No entities are in the scene.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Also Here' })).getByText('Hesk')).toBeInTheDocument();
  });

  it('hides Also Here when everyone here is in the scene', () => {
    const world = LOOK_WORLD([{ id: 'e1', name: 'Mara' }]);
    renderLeftPanel({ entities: world.entities as never }, {
      world: world as never,
      turns: [{ narration: 'Mara waves.', entities: ['Mara'] }],
      seed: stageYard,
    });

    openEntitiesTab();
    expect(screen.queryByRole('region', { name: 'Also Here' })).toBeNull();
    expect(screen.queryByText('No entities are in the scene.')).toBeNull();
  });

  it('labels two present entities whose names share a word with their own names', () => {
    const world = LOOK_WORLD([{ id: 'e1', name: 'Wolf' }, { id: 'e2', name: 'Direwolf' }]);
    renderLeftPanel({ entities: world.entities as never }, { world: world as never, seed: stageYard });

    openEntitiesTab();
    expect(rowNames()).toEqual(['Wolf', 'Direwolf']);
  });

  it('lists nobody who stands elsewhere', () => {
    const world = LOOK_WORLD([{ id: 'e1', name: 'Bram' }, { id: 'e2', name: 'Hesk', locations: ['smithy'] }]);
    renderLeftPanel({ entities: world.entities as never }, { world: world as never, seed: stageYard });

    openEntitiesTab();
    expect(rowNames()).toEqual(['Bram']);
  });

  it('marks the entities following the player, and no one else', () => {
    const world = LOOK_WORLD([{ id: 'e1', name: 'Bram' }, { id: 'e2', name: 'Hesk' }]);
    renderLeftPanel({ entities: world.entities as never }, {
      world: world as never,
      seed: (gameplay) => { stageYard(gameplay); gameplay.setUniqueStates({ e1: { startId: 's', lastRun: 0, follow: { mode: 'following' } } }); },
    });

    openEntitiesTab();
    const mark = screen.getByRole('img', { name: 'Following you' });
    expect(screen.getByText('Bram').closest('div')!.contains(mark)).toBe(true);
    expect(screen.getAllByRole('img', { name: 'Following you' })).toHaveLength(1);
  });

  describe('the eye', () => {
    const eyes = () => screen.queryAllByRole('button', { name: /^(Hide|Show) (?!Entity View)/ }).map((b) => b.getAttribute('aria-label'));
    const CAST = [{ id: 'e1', name: 'Hesk' }, { id: 'e2', name: 'Bram' }, { id: 'e3', name: 'Mara' }, { id: 'e4', name: 'Odo' }];
    /** Mara takes part, Odo follows, and Hesk and Bram are quiet. */
    const stage = (over: { page?: number } = {}) => {
      const world = LOOK_WORLD(CAST);
      const view = renderLeftPanel({ entities: world.entities as never }, {
        world: { ...world, entities: [...world.entities, { id: 'me', name: 'Kate', persona: true, locations: [HERE_ID] }] } as never,
        turns: [{ narration: 'Mara waves.', entities: ['Mara'], locationId: HERE_ID }, { narration: 'Mara nods.', entities: ['Mara'], locationId: HERE_ID }],
        ...over,
        seed: (gameplay) => {
          stageYard(gameplay);
          gameplay.setPersonaRef({ source: 'world', entityId: 'me' });
          gameplay.setUniqueStates({ e4: { startId: 's', lastRun: 0, follow: { mode: 'following' } } });
        },
      });
      openEntitiesTab();
      return view;
    };

    it('hides and shows a quiet entity in its place, and opens nothing', () => {
      const view = stage();
      const before = rowNames();
      expect(eyes()).toEqual(['Hide Hesk', 'Hide Bram']);
      fireEvent.click(screen.getByRole('button', { name: 'Hide Hesk' }));
      expect(view.gameplay().entityHides).toEqual({ e1: HERE_ID });
      expect(rowNames()).toEqual(before);
      expect(eyes()).toEqual(['Show Hesk', 'Hide Bram']);
      fireEvent.click(screen.getByRole('button', { name: 'Show Hesk' }));
      expect(view.gameplay().entityHides).toEqual({});
      expect(rowNames()).toEqual(before);
      expect(view.gameplay().selectedEntityId).toBeUndefined();
      expect(view.props.onEntityClick).not.toHaveBeenCalled();
    });

    it('is on no In Scene, follower or persona row', () => {
      stage();
      expect(rowNames()).toEqual(expect.arrayContaining(['Kate', 'Mara', 'Odo']));
      expect(eyes().filter((label) => /Kate|Mara|Odo/.test(label ?? ''))).toEqual([]);
    });

    it('is off while a turn runs', () => {
      const view = stage();
      act(() => view.gameplay().setIsWaitingForAI(true));
      expect(screen.getByRole('button', { name: 'Hide Hesk' })).toBeDisabled();
      act(() => view.gameplay().setIsWaitingForAI(false));
      expect(screen.getByRole('button', { name: 'Hide Hesk' })).toBeEnabled();
    });

    it('is gone on an earlier page', () => {
      const view = stage({ page: 1 });
      act(() => view.gameplay().setGameStates((states) => states.map((s, i) => (i === 0 ? { ...s, entityHides: { e1: HERE_ID } } : s))));
      expect(rowNames()).toEqual(expect.arrayContaining(['Hesk', 'Bram']));
      expect(eyes()).toEqual([]);
      // The page shows whom it had hidden, though nobody is hidden now.
      expect(view.gameplay().entityHides).toEqual({});
      expect(screen.getByText('Hesk')).toHaveClass('text-muted-foreground');
      expect(screen.getByText('Bram')).not.toHaveClass('text-muted-foreground');
    });
  });

  describe('a stranger', () => {
    const SYLVIE = { id: 'e1', name: 'Sylvie Thornwhistle', strangerName: 'a hooded figure', strangerDescription: 'Face hidden.' };
    const WORLD = LOOK_WORLD([SYLVIE, { id: 'e2', name: 'Bram' }]);

    it('shows by its label and never by its true name', () => {
      renderLeftPanel({ entities: WORLD.entities as never }, { world: WORLD as never, seed: stageYard });

      openEntitiesTab();
      expect(rowNames()).toEqual(['a hooded figure', 'Bram']);
      expect(screen.queryByText('Sylvie Thornwhistle')).toBeNull();
    });

    it('is not listed with no label at all', () => {
      // A Stranger Name whose placeholders resolved blank.
      const unlabeled = LOOK_WORLD([{ ...SYLVIE, strangerName: ' ' }, { id: 'e2', name: 'Bram' }]);
      renderLeftPanel({ entities: unlabeled.entities as never }, { world: unlabeled as never, seed: stageYard });

      openEntitiesTab();
      expect(rowNames()).toEqual(['Bram']);
    });

    it('selects on the first click and opens the stranger popup by id and label on the second, never the full popup', () => {
      const view = renderLeftPanel({ entities: WORLD.entities as never }, { world: WORLD as never, seed: stageYard });

      openEntitiesTab();
      fireEvent.click(screen.getByText('a hooded figure'));
      expect(view.gameplay().selectedEntityId).toBe('e1');
      expect(view.props.onStrangerClick).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText('a hooded figure'));
      expect(view.props.onStrangerClick).toHaveBeenCalledWith('e1', 'a hooded figure');
      expect(view.props.onEntityClick).not.toHaveBeenCalled();
    });

    it('opens the full popup once the story has named it', () => {
      const view = renderLeftPanel({ entities: WORLD.entities as never }, {
        world: WORLD as never,
        seed: (gameplay) => { stageYard(gameplay); gameplay.setMetEntities(['e1']); },
      });

      openEntitiesTab();
      fireEvent.click(screen.getByText('Sylvie Thornwhistle'));
      expect(view.props.onEntityClick).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText('Sylvie Thornwhistle'));
      expect(view.props.onEntityClick).toHaveBeenCalledWith('Sylvie Thornwhistle');
    });
  });

  describe('a stranger with only a Stranger Description', () => {
    const IVO = { id: 'e1', name: 'Ivo the Bold', strangerDescription: 'A broad man in a dented helm.' };
    const WORLD = LOOK_WORLD([IVO, { id: 'e2', name: 'Bram' }]);

    it('shows by its real Name and opens the stranger popup under it', () => {
      const view = renderLeftPanel({ entities: WORLD.entities as never }, { world: WORLD as never, seed: stageYard });

      openEntitiesTab();
      expect(rowNames()).toEqual(['Ivo the Bold', 'Bram']);
      fireEvent.click(screen.getByText('Ivo the Bold'));
      fireEvent.click(screen.getByText('Ivo the Bold'));
      expect(view.props.onStrangerClick).toHaveBeenCalledWith('e1', 'Ivo the Bold');
      expect(view.props.onEntityClick).not.toHaveBeenCalled();
    });

    it('opens the full popup once met', () => {
      const view = renderLeftPanel({ entities: WORLD.entities as never }, {
        world: WORLD as never,
        seed: (gameplay) => { stageYard(gameplay); gameplay.setMetEntities(['e1']); },
      });

      openEntitiesTab();
      // The first click selects the row; the second opens the popup.
      fireEvent.click(screen.getByText('Ivo the Bold'));
      fireEvent.click(screen.getByText('Ivo the Bold'));
      expect(view.props.onStrangerClick).not.toHaveBeenCalled();
      expect(view.props.onEntityClick).toHaveBeenCalledWith('Ivo the Bold');
    });
  });

  it('shows who stood here on a past page, not who stands here now', () => {
    const world = LOOK_WORLD([{ id: 'e1', name: 'Bram' }, { id: 'e2', name: 'Hesk' }]);
    renderLeftPanel({ entities: world.entities as never }, {
      world: world as never,
      turns: [
        { narration: 'Bram nods.', entities: ['Bram'] },
        { narration: 'Hesk leaves.', entities: ['Hesk'] },
      ],
      page: 1,
      seed: (gameplay) => {
        stageYard(gameplay);
        // Live: Bram has gone to the smithy. On page 1 he still stood here.
        gameplay.setEntityPositions({ e1: 'smithy' });
        gameplay.setGameStates((states) => states.map((s) => ({ ...s, locationId: HERE_ID })));
      },
    });

    openEntitiesTab();
    expect(rowNames()).toEqual(['Bram', 'Hesk']);
  });

  it('lists the persona first in every scene, marked as the player, and opens it like any entity', () => {
    const onEntityClick = vi.fn();
    const world = [{ id: 'p1', name: 'Kira', persona: true }, { id: 'e1', name: 'Wolf' }];
    renderLeftPanel({ entities: [world[1]] as never, onEntityClick }, {
      world: { entities: world } as never,
      seed: (gameplay) => gameplay.setPersonaRef({ source: 'world', entityId: 'p1' }),
    });

    fireEvent.mouseDown(screen.getByRole('tab', { name: /Entities/i }));
    const name = screen.getByText('Kira');
    expect(name.parentElement).toHaveTextContent(/^KiraYou$/);
    expect(screen.getByRole('region', { name: 'In Scene' })).not.toContainElement(name);
    expect(name.compareDocumentPosition(screen.getByRole('region', { name: 'In Scene' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(name);
    expect(onEntityClick).not.toHaveBeenCalled();
    fireEvent.click(name);
    expect(onEntityClick).toHaveBeenCalledWith('Kira');
  });

  it('lists no persona and no You mark under None in a world without a Custom Persona', () => {
    const world = [{ id: 'e1', name: 'Wolf' }];
    renderLeftPanel({ entities: world as never }, {
      world: { entities: world } as never,
      seed: (gameplay) => gameplay.setPersonaRef({ source: 'none' }),
    });

    fireEvent.mouseDown(screen.getByRole('tab', { name: /Entities/i }));
    expect(screen.getByText('No entities are in the scene.')).toBeInTheDocument();
    expect(screen.queryByText('You')).toBeNull();
  });
});

describe('MiddlePanel — editing a turn\'s narration', () => {
  // Both characters are authored, so who took part in a turn is re-derivable from whatever text is saved.
  const WORLD = { entities: [{ id: 'e1', name: 'Sedge' }, { id: 'e2', name: 'Marrow' }] };

  const EDITED_TURNS: TurnFixture[] = [
    {
      narration: 'Sedge waits at the dock.', turnId: 't1', choices: ['Wait'],
      entities: ['Sedge'], summary: 'Sedge waited.', diaries: { Sedge: 'I waited.' },
    },
    {
      narration: 'Marrow follows the path.', turnId: 't2', choices: ['Follow', 'Turn back'],
      entities: ['Marrow'], summary: 'Marrow followed.', diaries: { Marrow: 'I followed.' },
    },
  ];

  const setup = (page?: number) => renderMiddlePanel({}, {
    turns: EDITED_TURNS,
    page,
    world: WORLD as never,
    gameplayText: 'Marrow follows the path.',
    seed: (gameplay) => gameplay.setTurnTextEdits(layerOf({
      edits: {
        t1: { text: 'my own memory of turn one', source: 'player' },
        t2: { text: 'my own memory of turn two', source: 'player' },
      },
      deleted: ['t2'],
    })),
  });

  /** Rewrite the viewed turn through its row's Edit and save. */
  const rewriteAs = async (text: string) => {
    fireEvent.click(within(screen.getByTestId('bubble-actions')).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: text } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  };

  it('replaces the narration and leaves the rest of the turn alone', async () => {
    const view = setup();
    await rewriteAs('Marrow stops dead at the treeline.');

    const turn = readTurn(view.gameplay().fullMessageHistory, 2);
    expect(turn.narration).toBe('Marrow stops dead at the treeline.');
    // The turn's identity and its choices are not the player's edit to make.
    expect(turn.turnId).toBe('t2');
    expect(turn.choices).toEqual(['Follow', 'Turn back']);
    // The latest page is the one that drives TTS and the live reveal.
    expect(getGameplayText()).toBe('Marrow stops dead at the treeline.');
  });

  it('re-derives who took part from the edited text', async () => {
    const view = setup();
    await rewriteAs('Sedge waits alone; the path stays empty.');

    // Stale participants drive the choices filter and rehydration — a character edited out of the prose
    // would otherwise keep being treated as present.
    expect(readTurn(view.gameplay().fullMessageHistory, 2).entities).toEqual(['Sedge']);
  });

  it('leaves a character out of the turn when the edit only quotes them', async () => {
    const view = setup();
    await rewriteAs('Sedge waits and says, "Marrow will be late."');

    expect(readTurn(view.gameplay().fullMessageHistory, 2).entities).toEqual(['Sedge']);
  });

  it('stores a new character the edit names, so discovery can find them', async () => {
    const view = setup();
    await rewriteAs('Captain Halric Dune ties off the line.');

    expect(readTurn(view.gameplay().fullMessageHistory, 2).entities).toContain('Captain Halric Dune');
  });

  it("drops the turn's digest and diaries so they rebuild from the edit", async () => {
    const view = setup();
    await rewriteAs('Marrow turns back before the bridge.');

    const history = view.gameplay().fullMessageHistory;
    const edited = readTurn(history, 2);
    // Both were written from prose that no longer exists.
    expect(edited.summary).toBeUndefined();
    expect(edited.diaries).toBeUndefined();
    // And only that turn's: the neighbor's memory of its own text is still true.
    expect(readTurn(history, 1)).toMatchObject({
      summary: 'Sedge waited.', diaries: { Sedge: 'I waited.' },
    });
  });

  it("drops the player's own rewrite of that turn's memory", async () => {
    const view = setup();
    await rewriteAs('Marrow turns back before the bridge.');

    // A player rewrite describes the old prose, and it outranks the rebuilt digest — left in place it
    // would mask the new one forever.
    const layer = view.gameplay().turnTextEdits;
    expect(memoryRewrite(layer, 't2')).toBeUndefined();
    expect(memoryRewrite(layer, 't1')).toMatchObject({ text: 'my own memory of turn one' });
  });

  it("keeps the player's delete of that turn's memory", async () => {
    const view = setup();
    await rewriteAs('Marrow turns back before the bridge.');

    // A delete is "forget this", not a comment on the old prose, so the rebuilt digest stays out of play.
    expect(isMemoryDeleted(view.gameplay().turnTextEdits, 't2')).toBe(true);
  });

  it('edits the turn being viewed, not the newest one', async () => {
    const view = setup(1);
    await rewriteAs('Sedge is already gone when you arrive.');

    const history = view.gameplay().fullMessageHistory;
    expect(readTurn(history, 1).narration).toBe('Sedge is already gone when you arrive.');
    expect(readTurn(history, 2).narration).toBe('Marrow follows the path.');
    // Only the latest page feeds the live reveal text, so editing history must not touch it.
    expect(getGameplayText()).toBe('Marrow follows the path.');
  });

  describe('the scene list', () => {
    const SEDGE_ROW = { name: 'Sedge', revealed: true };
    const MARROW_ROW = { name: 'Marrow', revealed: true };
    const DUNE = { entity: { id: 'd1', name: 'Captain Halric Dune' }, sourceTurnId: 't2' };
    const SCENE_TURNS = [
      { ...EDITED_TURNS[0], scene: [SEDGE_ROW] },
      { ...EDITED_TURNS[1], scene: [MARROW_ROW, { name: DUNE.entity.name, revealed: true }] },
    ];
    const sceneSetup = (page?: number) => renderMiddlePanel({}, {
      turns: SCENE_TURNS,
      page,
      world: WORLD as never,
      seed: (gameplay) => {
        gameplay.setVisibleEntities(SCENE_TURNS[1].scene);
        gameplay.setDiscoveredEntities([DUNE]);
      },
    });

    it("rebuilds the latest page's snapshot and the live list", async () => {
      const view = sceneSetup();
      await rewriteAs('Sedge waits alone; the path stays empty.');

      expect(view.gameplay().gameStates[1].visibleEntities).toEqual([SEDGE_ROW]);
      expect(view.gameplay().visibleEntities).toEqual([SEDGE_ROW]);
    });

    it("rebuilds an older page's snapshot and leaves the live list", async () => {
      const view = sceneSetup(1);
      await rewriteAs('Sedge and Marrow wait at the dock.');

      expect(view.gameplay().gameStates[0].visibleEntities).toEqual([SEDGE_ROW, MARROW_ROW]);
      expect(view.gameplay().visibleEntities).toEqual(SCENE_TURNS[1].scene);
    });

    it('keeps a discovered entity the edit removed, off the list', async () => {
      const view = sceneSetup();
      await rewriteAs('Marrow follows the path.');

      expect(view.gameplay().visibleEntities).toEqual([MARROW_ROW]);
      expect(view.gameplay().discoveredEntities).toEqual([DUNE]);
    });
  });
});

describe('RightPanel', () => {
  it('says which turn is being viewed while paging back through history', () => {
    const turns = [{ narration: 'One.' }, { narration: 'Two.' }];
    renderRightPanel({}, { turns, page: 1, stats: STATS });
    expect(screen.getByText(/Viewing turn 1 of 2/)).toBeInTheDocument();
  });

  it('says nothing on the live turn', () => {
    renderRightPanel({}, { turns: TURNS, stats: STATS });
    expect(screen.queryByText(/Viewing turn/)).toBeNull();
  });

  // A hidden stat has no row at all, which is also what keeps its delta chip, bar band and
  // history deltas off-screen — they only render inside the row.
  it('renders no row for a hidden stat', () => {
    renderRightPanel({}, {
      turns: TURNS,
      stats: [statFixture('Vigor', 50), statFixture('Luck', 30, { hidden: true })],
    });
    expect(screen.getByText('Vigor')).toBeInTheDocument();
    expect(screen.queryByText('Luck')).toBeNull();
  });

  it('keeps the Stats tab when one stat shows', () => {
    renderRightPanel({}, {
      turns: TURNS,
      stats: [statFixture('Vigor', 50), statFixture('Luck', 30, { hidden: true })],
    });
    expect(screen.getByRole('tab', { name: 'Stats' })).toHaveAttribute('aria-selected', 'true');
  });

  it('has no Stats tab and opens on Traits when every stat is hidden', () => {
    renderRightPanel({}, { turns: TURNS, stats: [statFixture('Luck', 30, { hidden: true })] });
    expect(screen.queryByRole('tab', { name: 'Stats' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Traits' })).toHaveAttribute('aria-selected', 'true');
  });

  it('has no Stats tab in a world with no stats', () => {
    renderRightPanel({}, { turns: TURNS, stats: [] });
    expect(screen.queryByRole('tab', { name: 'Stats' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Traits' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('RightPanel — the You mark', () => {
  const mira = { id: 'mira', name: 'Mira', persona: true };
  const asMira = {
    world: { entities: [mira] } as never, turns: TURNS, stats: STATS,
    seed: (gameplay: Gameplay) => {
      gameplay.setEntityStats({ mira: [statFixture('Trust', 60)] });
      gameplay.setPersonaRef({ source: 'world', entityId: 'mira' });
    },
  };

  it('follows the persona’s name on the persona row', () => {
    renderRightPanel({}, asMira);
    const row = screen.getByTestId('persona-row');
    expect(within(row).getByText('Mira').parentElement).toHaveTextContent(/^MiraYou$/);
  });

  it('shows no mark on the persona row under None', () => {
    renderRightPanel({}, { turns: TURNS, stats: STATS, seed: (gameplay) => gameplay.setPersonaRef({ source: 'none' }) });
    const row = screen.getByTestId('persona-row');
    expect(within(row).getByText('None')).toBeInTheDocument();
    expect(within(row).queryByText('You')).toBeNull();
  });

  it('follows the persona’s name on its stat section heading', () => {
    renderRightPanel({}, asMira);
    const section = screen.getByRole('region', { name: 'Mira stats' });
    expect(within(section).getByRole('heading')).toHaveTextContent(/^MiraYou$/);
    expect(within(screen.getByRole('region', { name: 'Global stats' })).queryByText('You')).toBeNull();
  });

  it('marks the Custom Persona entity’s stat heading under None', () => {
    const custom = { id: 'w-you', name: 'Wanderer', customPersona: true };
    renderRightPanel({}, {
      world: { entities: [custom] } as never, turns: TURNS, stats: STATS,
      seed: (gameplay) => {
        gameplay.setEntityStats({ 'w-you': [statFixture('Trust', 70)] });
        gameplay.setPersonaRef({ source: 'none' });
      },
    });
    const section = screen.getByRole('region', { name: 'Wanderer stats' });
    expect(within(section).getByRole('heading')).toHaveTextContent(/^WandererYou$/);
    expect(within(screen.getByTestId('persona-row')).getByText('Wanderer').parentElement).toHaveTextContent(/^WandererYou$/);
  });
});

/** Vigor's authored bands: ≤30 Winded, ≤70 Steady. Above 70 the stat is in no band at all. */
const BANDS = [
  { id: 'b-low', threshold: 30, description: 'Winded' },
  { id: 'b-mid', threshold: 70, description: 'Steady' },
];
/** Vigor at `value`, banded. */
const banded = (value: number) => statFixture('Vigor', value, { descriptors: BANDS });
/** The row a stat's name sits in — the descriptor line and the readout are siblings of that name. */
const statRow = (name: string) => {
  const row = screen.getByText(name).closest('div.mb-2');
  if (!row) throw new Error(`no stat row for ${name}`);
  return row as HTMLElement;
};
/** The descriptor line under a stat's bar, or null when the row doesn't carry one. */
const descriptorLine = (name: string) => statRow(name).querySelector('p');

describe('RightPanel — the stat descriptor line', () => {
  it('names the band the current value falls in', () => {
    renderRightPanel({}, { turns: TURNS, stats: [banded(20)] });
    expect(descriptorLine('Vigor')).toHaveTextContent('Winded');
  });

  it('names the band a higher value falls in instead', () => {
    renderRightPanel({}, { turns: TURNS, stats: [banded(50)] });
    expect(descriptorLine('Vigor')).toHaveTextContent('Steady');
  });

  // An authoring gap is the author's business, not something to present to the player as "no status".
  it('writes nothing when the value sits above every band', () => {
    renderRightPanel({}, { turns: TURNS, stats: [banded(90)] });
    expect(screen.queryByText('Steady')).toBeNull();
    expect(descriptorLine('Vigor')).toHaveTextContent('');
  });

  it('keeps the line in a bandless stat of a world that has descriptors, so rows stay level', () => {
    renderRightPanel({}, { turns: TURNS, stats: [banded(20), statFixture('Coin', 25)] });
    expect(descriptorLine('Coin')).not.toBeNull();
  });

  it('costs a world with no descriptors at all nothing', () => {
    renderRightPanel({}, { turns: TURNS, stats: [statFixture('Vigor', 20), statFixture('Coin', 25)] });
    expect(descriptorLine('Vigor')).toBeNull();
    expect(descriptorLine('Coin')).toBeNull();
  });

  // A hidden stat has no row, so it can't be what puts the line on everyone else's.
  it('does not let a hidden stat reserve the line for the ones the player can see', () => {
    renderRightPanel({}, {
      turns: TURNS,
      stats: [statFixture('Vigor', 20), statFixture('Luck', 30, { hidden: true, descriptors: BANDS })],
    });
    expect(descriptorLine('Vigor')).toBeNull();
  });

  it('offers the full text on hover, so a paragraph-long band can be read without being shown', async () => {
    const long = 'Comfortable enough to stop counting every coin twice over';
    renderRightPanel({}, {
      turns: TURNS,
      stats: [statFixture('Vigor', 20, { descriptors: [{ id: 'b-long', threshold: 30, description: long }] })],
    });

    await userEvent.hover(descriptorLine('Vigor')!);

    expect(await screen.findByText(long, { selector: 'div' })).toBeVisible();
  });
});

describe('RightPanel — the band-change flash', () => {
  const PAGED_TURNS = [
    { action: 'rest', narration: 'You rest.', turnId: 't1', stats: [banded(50)] },
    { action: 'run', narration: 'You run.', turnId: 't2' },
  ];

  /** The span the flash class lands on, inside a stat's descriptor line. */
  const flashSpan = (name: string) => descriptorLine(name)?.querySelector('span');

  it('does not flash a band that was simply there when the panel opened', () => {
    renderRightPanel({}, { turns: TURNS, stats: [banded(20)] });
    expect(flashSpan('Vigor')).not.toHaveClass('stat-band-flash');
  });

  it('flashes when paging back lands on a turn in a different band', () => {
    const view = renderRightPanel({}, { turns: PAGED_TURNS, stats: [banded(20)] });
    expect(flashSpan('Vigor')).toHaveTextContent('Winded');

    act(() => {
      const gameplay = view.gameplay();
      gameplay.setUserPage(1);
      gameplay.setDisplayedMessages(gameplay.fullMessageHistory.slice(0, 2));
    });

    expect(flashSpan('Vigor')).toHaveTextContent('Steady');
    expect(flashSpan('Vigor')).toHaveClass('stat-band-flash');
  });

  it('shows the new band but skips the flash when the player asked for less motion', () => {
    const real = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    try {
      const view = renderRightPanel({}, { turns: PAGED_TURNS, stats: [banded(20)] });
      act(() => {
        const gameplay = view.gameplay();
        gameplay.setUserPage(1);
        gameplay.setDisplayedMessages(gameplay.fullMessageHistory.slice(0, 2));
      });

      expect(flashSpan('Vigor')).toHaveTextContent('Steady');
      expect(flashSpan('Vigor')).not.toHaveClass('stat-band-flash');
    } finally {
      window.matchMedia = real;
    }
  });

  it('leaves a band the player typed themselves alone', () => {
    renderRightPanel({}, { turns: TURNS, stats: [banded(20)] });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Stats' }));

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Vigor' }), { target: { value: '50' } });

    expect(flashSpan('Vigor')).toHaveTextContent('Steady');
    expect(flashSpan('Vigor')).not.toHaveClass('stat-band-flash');
  });
});

describe('RightPanel — typing a stat value', () => {
  /** Edit mode, on the live turn, over one banded Vigor. */
  const renderEditing = (stat = banded(20)) => {
    const view = renderRightPanel({}, { turns: TURNS, stats: [stat] });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Stats' }));
    return view;
  };
  const field = () => screen.getByRole('spinbutton', { name: 'Vigor' });
  const value = (view: PanelHarness<unknown>) => view.gameplay().globalStats[0].value;

  it('leaves the readout as plain text until edit mode is on', () => {
    renderRightPanel({}, { turns: TURNS, stats: [banded(20)] });
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(statRow('Vigor')).toHaveTextContent('20 / 100');
  });

  it('replaces the readout numeral with a field, keeping the range suffix beside it', () => {
    renderEditing();
    expect(field()).toHaveValue(20);
    expect(screen.getByText('/ 100')).toBeInTheDocument();
  });

  it('commits every keystroke, so the bar and the descriptor track the typing', () => {
    const view = renderEditing();
    fireEvent.change(field(), { target: { value: '5' } });
    expect(value(view)).toBe(5);

    fireEvent.change(field(), { target: { value: '55' } });
    expect(value(view)).toBe(55);
    expect(descriptorLine('Vigor')).toHaveTextContent('Steady');
  });

  it('clamps a value typed over the max as it is typed', () => {
    const view = renderEditing();
    fireEvent.change(field(), { target: { value: '9999' } });
    expect(value(view)).toBe(100);
    expect(field()).toHaveValue(100);
  });

  it('clamps a value typed under the min of a stat whose floor is above zero', () => {
    const view = renderEditing(statFixture('Vigor', 33, { min: 10, max: 50, descriptors: BANDS }));
    fireEvent.change(field(), { target: { value: '3' } });
    expect(value(view)).toBe(10);
    expect(field()).toHaveValue(10);
  });

  it('holds the stat while the field is empty, and snaps the text back on blur', () => {
    const view = renderEditing();
    fireEvent.change(field(), { target: { value: '' } });
    expect(value(view)).toBe(20);
    expect(field()).toHaveValue(null);

    fireEvent.blur(field());
    expect(field()).toHaveValue(20);
  });

  it('follows the slider, which is still there for coarse adjustment', () => {
    const view = renderEditing();
    expect(screen.getByRole('slider')).toBeInTheDocument();

    act(() => { view.gameplay().setGlobalStats([banded(80)]); });
    expect(field()).toHaveValue(80);
  });

  it('offers no field or slider on a past turn', () => {
    const view = renderRightPanel({}, {
      turns: [
        { action: 'rest', narration: 'You rest.', turnId: 't1' },
        { action: 'run', narration: 'You run.', turnId: 't2' },
      ],
      stats: [banded(20)],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Stats' }));

    act(() => {
      const gameplay = view.gameplay();
      gameplay.setUserPage(1);
      gameplay.setDisplayedMessages(gameplay.fullMessageHistory.slice(0, 2));
    });

    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Stats' })).toBeDisabled();
  });
});

describe('RightPanel — the traits tab against an edited world', () => {
  /** A save whose frozen trait predates the author marking it switchable — the shape the bug lived in. */
  const renderTraits = (authoredToggle: boolean) => {
    const view = renderRightPanel({}, {
      turns: TURNS,
      world: { traits: [{ id: 't-brave', name: 'Brave', modifiers: [], playerToggle: authoredToggle }] },
      seed: (gameplay) => {
        gameplay.setGlobalTraits([{ id: 't-brave', name: 'Brave', modifiers: [] }]);
        gameplay.setActiveTab('traits');
      },
    });
    return view;
  };

  it('offers the switch a playthrough started before the trait was switchable', () => {
    const view = renderTraits(true);

    const box = screen.getByRole('checkbox', { name: 'Switch off Brave' });
    expect(box).toBeEnabled();

    fireEvent.click(box);
    expect(view.props.onToggleTrait).toHaveBeenCalledWith('t-brave', false, null, null);
  });

  it('offers no switch when the author has not marked it switchable', () => {
    // The other half: the control has to follow the world, not appear for every trait.
    renderTraits(false);
    expect(screen.queryByRole('checkbox')).toBeNull();
    // Scoped to the list itself, since the active-traits summary line names it too.
    expect(within(screen.getByRole('group', { name: 'Global' })).getByText(/Brave/)).toBeInTheDocument();
  });
});

describe('RightPanel — acquirable traits in the traits tab', () => {
  // Authored order is what puts related traits together, so an acquirable trait has to land in its authored
  // slot rather than after everything the player already holds.
  const AUTHORED = [
    { id: 't-first', name: 'Feral', modifiers: [], playerToggle: true },
    { id: 't-fixed', name: 'Cursed', modifiers: [] },
    { id: 't-mid', name: 'Wary', modifiers: [], playerToggle: true },
    { id: 't-last', name: 'Brave', modifiers: [], playerToggle: true },
  ];

  const HELD = [{ id: 't-last', name: 'Brave', modifiers: [], playerToggle: true }];
  const PAGED_TURNS = [
    { action: 'walk the dock', narration: 'The dock creaks.', turnId: 't1', choices: ['Keep walking'], traits: HELD },
    { action: 'walk on', narration: 'The dock holds.', turnId: 't2', choices: ['Keep walking'], traits: HELD },
  ];

  const renderPanel = (turns = TURNS) =>
    renderRightPanel({}, {
      turns,
      world: { traits: AUTHORED },
      seed: (gameplay) => {
        gameplay.setGlobalTraits([{ id: 't-last', name: 'Brave', modifiers: [], playerToggle: true }]);
        gameplay.setActiveTab('traits');
      },
    });

  const listedNames = () =>
    screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label') ?? '');
  /** The panel folds every switched-off trait — acquirables included — behind one collapsed block. */
  const openDisabled = () => fireEvent.click(screen.getByRole('button', { name: /^Disabled/ }));

  it('lists the traits the player never chose under the one they hold, in authored order', () => {
    renderPanel();
    expect(listedNames()).toEqual(['Switch off Brave']);

    openDisabled();
    expect(listedNames()).toEqual(['Switch off Brave', 'Switch on Feral', 'Switch on Wary']);
  });

  it('switches on a trait the player does not hold', () => {
    const view = renderPanel();
    openDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Switch on Feral' }));
    expect(view.props.onToggleTrait).toHaveBeenCalledWith('t-first', true, null, null);
  });

  it('leaves a trait the author never marked switchable out of the panel entirely', () => {
    renderPanel();
    expect(screen.queryByText(/Cursed/)).toBeNull();
  });

  it('shows only the traits held on a past turn, with the switches disabled', () => {
    const view = renderPanel(PAGED_TURNS);
    act(() => {
      const gameplay = view.gameplay();
      gameplay.setUserPage(1);
      gameplay.setDisplayedMessages(gameplay.fullMessageHistory.slice(0, 2));
    });
    expect(listedNames()).toEqual(['Switch off Brave']);
    expect(screen.getByRole('checkbox', { name: 'Switch off Brave' })).toBeDisabled();
  });
});

describe('MiddlePanel — paging repaints the narration', () => {
  // Both turns are the SAME markdown shape and length, so every mdast node lands at an identical source
  // position. Streamdown memoizes its element components on that position rather than on the text, so a
  // swap like this is the exact case that silently kept the previous turn's words on screen.
  const PAGED = [
    // Identical length as well as shape — the memo compares end column, so equal-length text is what
    // actually collides.
    { action: 'go left', narration: 'The lantern gutters once in the hall.', choices: ['Left'] },
    { action: 'go right', narration: 'The lantern steadies then dims again.', choices: ['Right'] },
  ];

  /** Page the panel to `page` the way GameViewer does: pin the page, then re-slice displayedMessages. */
  const goToPage = (view: PanelHarness<unknown>, page: number) => {
    act(() => {
      const gameplay = view.gameplay();
      gameplay.setUserPage(page >= PAGED.length ? null : page);
      gameplay.setDisplayedMessages(gameplay.fullMessageHistory.slice((page - 1) * 2, page * 2));
    });
  };

  const narrationText = () => screen.getByTestId('narration').textContent ?? '';

  it('shows the paged turn narration, not the one it was already displaying', () => {
    const view = renderMiddlePanel({}, { turns: PAGED, stats: STATS });
    expect(narrationText()).toContain('steadies');

    goToPage(view as PanelHarness<unknown>, 1);
    expect(narrationText()).toContain('gutters once');
    expect(narrationText()).not.toContain('steadies');

    goToPage(view as PanelHarness<unknown>, 2);
    expect(narrationText()).toContain('steadies');
    expect(narrationText()).not.toContain('gutters once');
  });

  it('keeps the narration and the choices on the same turn', () => {
    const view = renderMiddlePanel({}, { turns: PAGED, stats: STATS });
    goToPage(view as PanelHarness<unknown>, 1);

    expect(narrationText()).toContain('gutters once');
    expect(screen.getByRole('button', { name: 'Left' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Right' })).toBeNull();
  });
});

describe('MiddlePanel — the player\'s own action', () => {
  // The opening page has no action line, so each case plays one turn past it.
  const afterOpening = (action: string) => [{ narration: 'The ferry lands.' }, { action, narration: 'The dock creaks.' }];

  it('renders as markdown, like the narration it sits among', () => {
    renderMiddlePanel({}, { turns: afterOpening('I shout **stop** and _step back_') });

    // Streamdown renders bold as a marked span rather than a <strong>, so match on its own marker.
    const you = screen.getByTestId('action-line');
    expect(within(you).getByText('stop').closest('[data-streamdown="strong"]')).not.toBeNull();
    expect(within(you).getByText('step back').closest('em')).not.toBeNull();
  });

  it('keeps a typed line break', () => {
    renderMiddlePanel({}, { turns: afterOpening('I wait.\nThen I knock.') });

    const you = screen.getByTestId('action-line');
    expect(you.querySelector('br')).not.toBeNull();
  });
});

describe('MiddlePanel — the continue pseudo-choice', () => {
  const continueButton = () => screen.queryByRole('button', { name: CONTINUE_CHOICE });

  it('stages its own text in the action box instead of asking the AI for anything', () => {
    const view = renderMiddlePanel({}, { turns: TURNS });

    fireEvent.click(continueButton()!);
    expect(view.gameplay().playerInput).toBe(CONTINUE_CHOICE);
    // The whole point is that it costs no request — sending stays the player's move.
    expect(view.props.handleSendAction).not.toHaveBeenCalled();
    expect(view.props.handleRegenerateChoices).not.toHaveBeenCalled();
  });

  it('appends after a typed action on ctrl+click, the way a generated choice does', () => {
    const view = renderMiddlePanel({}, { turns: TURNS });
    act(() => { view.gameplay().setPlayerInput('I check the rope'); });

    fireEvent.click(continueButton()!, { ctrlKey: true });
    expect(view.gameplay().playerInput).toBe(`I check the rope. ${CONTINUE_CHOICE}`);
  });

  it('is offered on a turn that came back with no choices at all', () => {
    // The case it exists for: nothing to click and no idea what to type.
    renderMiddlePanel({}, { turns: [{ action: 'wait', narration: 'The dock creaks.', choices: [] }] });
    expect(continueButton()).toBeInTheDocument();
  });

  it('goes away when the player switches it off', () => {
    renderMiddlePanel({}, { turns: TURNS, settings: (s) => s.setContinueChoiceMode('off') });
    expect(continueButton()).toBeNull();
    expect(screen.getByRole('button', { name: 'Keep walking' })).toBeInTheDocument();
  });

  it('goes away with the rest of the choices when choices are switched off', () => {
    renderMiddlePanel({}, { turns: TURNS, settings: (s) => s.setChoicesEnabled(false) });
    expect(continueButton()).toBeNull();
  });

  it('stays on its own with choices switched off when set to Always', () => {
    // The whole point of the third setting: no choices request, but still a way to take a turn without typing.
    // No choices come back at all with the request off, so it's the only button the panel has.
    renderMiddlePanel({}, { turns: [{ ...TURNS[0], choices: [] }], settings: (s) => { s.setChoicesEnabled(false); s.setContinueChoiceMode('always'); } });
    expect(continueButton()).toBeInTheDocument();
  });

  it('is withheld before the opening scene has landed', () => {
    // Nothing has happened yet, so there is nothing to continue.
    renderMiddlePanel({}, { turns: [] });
    expect(continueButton()).toBeNull();
  });

  it('is withheld while a turn is still being generated', () => {
    // Staging an action mid-request would submit into a turn that hasn't landed.
    renderMiddlePanel({ disabled: true }, { turns: TURNS });
    expect(continueButton()).toBeNull();
  });

  it('shows on a past page only when it was the action that turn took', () => {
    // Each turn's `action` is what was sent *from the previous page*, so page 1 is the one answered
    // with the continue and page 2 is the one answered by typing.
    const PAST = [
      { action: 'walk the dock', narration: 'The tide comes in.', choices: ['Wait'] },
      { action: CONTINUE_CHOICE, narration: 'The dock creaks.', choices: ['Keep walking'] },
      { action: 'wait', narration: 'Gulls settle on the piling.', choices: ['Watch'] },
    ];
    const view = renderMiddlePanel({}, { turns: PAST });

    // Page 1's action was the continue — it reads back as the picked option.
    act(() => { view.gameplay().setUserPage(1); });
    expect(continueButton()).toBeInTheDocument();

    // Page 2's was a typed action, so a live-only affordance has no business appearing there.
    act(() => { view.gameplay().setUserPage(2); });
    expect(continueButton()).toBeNull();
  });
});

describe('placeholder names reach the panels resolved', () => {
  // A one-value placeholder is a Variable: it resolves from its own value with no roll, so the assertion is
  // deterministic without seeding a save's rolls. The chip is the real stored token, not a stand-in.
  const TOWN = { id: 'ph-town', name: 'Town', values: phValues(['Sedge']) };
  const CHIP = encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: 'p1' });

  it('renders a stat whose name holds a chip by its value, never the raw token', () => {
    const { container } = renderRightPanel({}, {
      turns: TURNS,
      stats: [statFixture(`${CHIP} Standing`, 50, { id: 'standing' })],
      world: { placeholders: [TOWN] },
    });

    // The panel reads the world through its own hook, so this is what catches it reaching past resolution.
    expect(screen.getByText('Sedge Standing')).toBeInTheDocument();
    expect(container.textContent).not.toContain('{{ph:');
  });

  it('renders a descriptor that holds a chip by its value under the stat bar', () => {
    const { container } = renderRightPanel({}, {
      turns: TURNS,
      stats: [statFixture('Standing', 20, {
        descriptors: [{ id: 'b-low', threshold: 30, description: `Shunned in ${CHIP}` }],
      })],
      world: { placeholders: [TOWN] },
    });

    expect(descriptorLine('Standing')).toHaveTextContent('Shunned in Sedge');
    expect(container.textContent).not.toContain('{{ph:');
  });

  it('renders a trait whose name holds a chip by its value', () => {
    const { container } = renderRightPanel({}, {
      turns: TURNS,
      stats: STATS,
      world: {
        placeholders: [TOWN],
        traits: [{ id: 't-native', name: `${CHIP} Native`, modifiers: [] }],
      },
      seed: (gameplay) => {
        gameplay.setGlobalTraits([{ id: 't-native', name: `${CHIP} Native`, modifiers: [] }]);
        gameplay.setActiveTab('traits'); // traits live behind their own tab, as in the app
      },
    });

    expect(within(screen.getByRole('group', { name: 'Global' })).getByText(/Sedge Native/)).toBeInTheDocument();
    expect(container.textContent).not.toContain('{{ph:');
  });

  // A pin has to reach the panels, not just the pre-game pickers: stat deltas are matched by resolved name,
  // so a stat bar showing the roll while the AI is told the pinned name would silently stop matching.
  it('renders a stat name under the pin an active trait imposes, not the rolled value', () => {
    const WILD = { id: 'ph-town', name: 'Town', values: phValues(['Sedge', 'Marrow']) };
    const PINNER = {
      id: 't-sworn', name: 'Sworn', modifiers: [],
      placeholderPins: [{ placeholderId: 'ph-town', value: 'Marrow' }],
    };
    const { container } = renderRightPanel({}, {
      turns: TURNS,
      stats: [statFixture(`${CHIP} Standing`, 50, { id: 'standing' })],
      world: { placeholders: [WILD], traits: [PINNER] },
      seed: (gameplay) => {
        gameplay.setPlaceholderRolls({ world: { 'ph-town': 'Sedge' }, unique: {} });
        gameplay.setGlobalTraits([PINNER]);
      },
    });

    expect(screen.getByText('Marrow Standing')).toBeInTheDocument();
    expect(container.textContent).not.toContain('Sedge');
  });

  // The self-pin display rule: a pinning trait's OWN text reads its own pin, while everything outside the
  // card (here the stat bar) follows the winning active pin. This is the confusion it exists to remove —
  // "Native of X" flipping to the other trait's town the moment that one was ticked.
  it("keeps each pinning trait's own text on its own pin while the stat bar follows the winner", () => {
    const WILD = { id: 'ph-town', name: 'Town', values: phValues(['Sedge', 'Marrow']) };
    const NATIVE = {
      id: 't-native', name: `Native of ${CHIP}`, modifiers: [],
      playerDescription: `Home is ${encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: 'p2' })}.`,
      placeholderPins: [{ placeholderId: 'ph-town', value: 'Sedge' }],
    };
    const SWORN = {
      id: 't-sworn', name: `Sworn to ${encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: 'p3' })}`,
      modifiers: [], order: 1,
      placeholderPins: [{ placeholderId: 'ph-town', value: 'Marrow' }],
    };
    const view = renderRightPanel({}, {
      turns: TURNS,
      stats: [statFixture(`${encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: 'p4' })} Standing`, 50, { id: 'standing' })],
      world: { placeholders: [WILD], traits: [NATIVE, SWORN] },
      seed: (gameplay) => {
        // Freeze the roll, as a real session would have: the toggle-off step below reads it.
        gameplay.setPlaceholderRolls({ world: { 'ph-town': 'Sedge' }, unique: {} });
        gameplay.setGlobalTraits([NATIVE, SWORN]);
      },
    });

    // Both active, Sworn later in authored order → the world's town is Marrow (the stat tab is the default)…
    expect(screen.getByText('Marrow Standing')).toBeInTheDocument();
    // …but on the Traits tab each card still names its own pin, name and description alike.
    act(() => { view.gameplay().setActiveTab('traits'); });
    const list = within(screen.getByRole('group', { name: 'Global' }));
    expect(list.getByText(/Native of Sedge/)).toBeInTheDocument();
    expect(list.getByText(/Home is Sedge\./)).toBeInTheDocument();
    expect(list.getByText(/Sworn to Marrow/)).toBeInTheDocument();

    // Switching both pinning traits off mid-game releases their pins: the stat bar falls back to the
    // frozen roll (Sedge here — sourced from the roll, since no pin is left active).
    act(() => { view.gameplay().setDisabledTraitIds(['t-sworn', 't-native']); view.gameplay().setActiveTab('stats'); });
    expect(screen.getByText('Sedge Standing')).toBeInTheDocument();
    // And back on brings the winning pin back — the roll underneath was never overwritten.
    act(() => { view.gameplay().setDisabledTraitIds([]); });
    expect(screen.getByText('Marrow Standing')).toBeInTheDocument();
  });

  // Gameplay stores the whole location object, so the copy it holds froze how the name read on arrival.
  // Reading it back out of the resolved world is what lets a pin switched on later move it.
  it('re-reads the current location, so a pin switched on after arrival moves its name', () => {
    const WILD = { id: 'ph-town', name: 'Town', values: phValues(['Sedge', 'Marrow']) };
    const tok = (p: string) => encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: p });
    const SWORN = {
      id: 't-sworn', name: 'Sworn', modifiers: [], playerToggle: true,
      placeholderPins: [{ placeholderId: 'ph-town', value: 'Marrow' }],
    };
    const HERE = { id: 'l1', name: `${tok('p5')} Square`, isStarting: true };

    const view = renderRightPanel({}, {
      turns: TURNS,
      stats: STATS,
      world: { placeholders: [WILD], traits: [SWORN], locations: [HERE] },
      seed: (gameplay) => {
        gameplay.setPlaceholderRolls({ world: { 'ph-town': 'Sedge' }, unique: {} });
        // Arrived before the trait was on — this is the stale copy the panel used to render.
        gameplay.setCurrentLocation({ ...HERE, name: 'Sedge Square' });
        gameplay.setGlobalTraits([SWORN]);
        gameplay.setActiveTab('location');
      },
    });

    expect(screen.getByText(/Current Location: Marrow Square/)).toBeInTheDocument();

    // Switch the pin off and it follows back to the roll, rather than to the arrival snapshot.
    act(() => { view.gameplay().setDisabledTraitIds(['t-sworn']); });
    expect(screen.getByText(/Current Location: Sedge Square/)).toBeInTheDocument();
  });
});

describe('pins from the location and the stat bands reach the panels', () => {
  const WILD = { id: 'ph-town', name: 'Town', values: phValues(['Sedge', 'Marrow']) };
  const CHIP = encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: 'p1' });
  const STANDING = statFixture(`${CHIP} Standing`, 50, { id: 'standing' });
  const ROLLS = { world: { 'ph-town': 'Sedge' }, unique: {} };

  it('holds a location’s pin while the player is there and releases it on the next location', () => {
    const FEN = { id: 'l-fen', name: 'Fen', placeholderPins: [{ placeholderId: 'ph-town', value: 'Marrow' }] };
    const ROAD = { id: 'l-road', name: 'Road' };
    const view = renderRightPanel({}, {
      turns: TURNS,
      stats: [STANDING],
      world: { placeholders: [WILD], locations: [FEN, ROAD] },
      seed: (gameplay) => {
        gameplay.setPlaceholderRolls(ROLLS);
        gameplay.setCurrentLocation(FEN);
      },
    });

    expect(screen.getByText('Marrow Standing')).toBeInTheDocument();

    act(() => { view.gameplay().setCurrentLocation(ROAD); });
    expect(screen.getByText('Sedge Standing')).toBeInTheDocument();
    // The pin masked the roll; it never wrote it.
    expect(view.gameplay().placeholderRolls.world?.['ph-town']).toBe('Sedge');
  });

  it('flips a descriptor’s pin on and off as the stat crosses the band’s threshold', () => {
    const vigor = (value: number) => statFixture('Vigor', value, {
      descriptors: [{ id: 'b-low', threshold: 30, description: 'Winded', placeholderPins: [{ placeholderId: 'ph-town', value: 'Marrow' }] }],
    });
    const view = renderRightPanel({}, {
      turns: TURNS,
      stats: [STANDING, vigor(20)],
      world: { placeholders: [WILD] },
      seed: (gameplay) => { gameplay.setPlaceholderRolls(ROLLS); },
    });

    expect(screen.getByText('Marrow Standing')).toBeInTheDocument();

    act(() => { view.gameplay().setGlobalStats([STANDING, vigor(80)]); });
    expect(screen.getByText('Sedge Standing')).toBeInTheDocument();
    expect(view.gameplay().placeholderRolls.world?.['ph-town']).toBe('Sedge');

    act(() => { view.gameplay().setGlobalStats([STANDING, vigor(10)]); });
    expect(screen.getByText('Marrow Standing')).toBeInTheDocument();
  });
});

describe('the action input grows in flow, not over the panel', () => {
  /** Fake the content height jsdom never computes, so the grow path has something to measure. */
  const withScrollHeight = (px: number, run: () => void) => {
    const proto = window.HTMLTextAreaElement.prototype;
    const original = Object.getOwnPropertyDescriptor(proto, 'scrollHeight');
    Object.defineProperty(proto, 'scrollHeight', { configurable: true, get: () => px });
    try { run(); } finally {
      if (original) Object.defineProperty(proto, 'scrollHeight', original);
      else delete (proto as unknown as Record<string, unknown>).scrollHeight;
    }
  };

  const focusAndType = (text: string) => {
    const box = screen.getByPlaceholderText(/Type your action/);
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: text } });
    return box;
  };

  it('lifts its wrapper to the grown height so the content above is pushed up', () => {
    renderMiddlePanel({}, { turns: TURNS, stats: STATS });
    const wrap = screen.getByTestId('action-input-wrap');
    expect(wrap.style.height).toBe('40px');

    // A multi-line action: the box grows, and the wrapper has to grow with it or the box just
    // overlays the narration and stays under the keyboard.
    withScrollHeight(120, () => { focusAndType('a\nb\nc'); });
    expect(wrap.style.height).toBe('120px');
  });

  it('caps the wrapper at the scroll ceiling instead of eating the panel', () => {
    renderMiddlePanel({}, { turns: TURNS, stats: STATS });
    withScrollHeight(900, () => { focusAndType('long'); });
    expect(screen.getByTestId('action-input-wrap').style.height).toBe('240px');
  });

  it('collapses back to one line on blur', () => {
    renderMiddlePanel({}, { turns: TURNS, stats: STATS });
    const wrap = screen.getByTestId('action-input-wrap');
    withScrollHeight(120, () => {
      const box = focusAndType('a\nb\nc');
      expect(wrap.style.height).toBe('120px');
      fireEvent.blur(box);
    });
    expect(wrap.style.height).toBe('40px');
  });
});

describe('a placeholder an entity carries resolves in play', () => {
  it('resolves a chip in a location at a placeholder that lives on an entity', () => {
    // A one-value placeholder is a Variable, so no roll is needed for the assertion to be deterministic.
    const EYES = { id: 'ph-eyes', name: 'Eyes', values: phValues(['amber']) };
    const chip = encodePlaceholderToken({ id: 'ph-eyes', mode: 'world', placementId: 'p9' });
    const HERE = { id: 'l1', name: `The ${chip} Room`, isStarting: true };
    const { container } = renderRightPanel({}, {
      turns: TURNS,
      stats: STATS,
      world: { entities: [{ id: 'molly', name: 'Molly', placeholders: [EYES] }], locations: [HERE] },
      seed: (gameplay) => {
        gameplay.setCurrentLocation(HERE);
        gameplay.setActiveTab('location');
      },
    });

    expect(screen.getByText(/Current Location: The amber Room/)).toBeInTheDocument();
    expect(container.textContent).not.toContain('{{ph:');
  });
});
