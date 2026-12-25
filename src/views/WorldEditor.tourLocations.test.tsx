import { describe, it, expect, vi, beforeEach, onTestFinished } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { benchEditorWorld, renderWorldEditorBench } from '@/test/worldEditorBench';
import { AUTHORING_TOUR_SAVE_NOTE_ID, markTutorialSeen, resetTutorials } from '@/lib/tutorials';
import { reloadTourProgress, writeTourRecord } from '@/lib/authoringTour/progress';
import { TOUR_STEPS, replayTourSteps } from '@/lib/authoringTour/steps';
import { connectionLegs } from '@/lib/locationGraph';
import WorldStorageService from '../services/WorldStorageService';
import type { World } from '@/types';
import { entityImages } from '@/lib/entityImages';

/**
 * The Authoring Tour's Locations steps, driven through the real editor: the add steps and the tour items
 * they record, each field step with its In Game slice, and the recovery after a tour location is deleted.
 */

vi.mock('@/lib/authoringTour/tourImages', () => ({
  loadTourImage: async (name: string) => `data:image/webp;base64,${name}`,
}));

vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn(),
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

const storeWorld = vi.mocked(WorldStorageService.storeWorld);

/** A New World overview over the harness's one starting location, which the tour must never adopt. */
const WORLD: World = benchEditorWorld({
  worldOverview: {
    name: 'New World', description: 'A blank world ready for editing', author: '', thumbnail: null, bgm: null,
    systemPrompt: '', tags: [],
  },
  // A New World overview carries no readme or openings, which the overview type calls required.
} as unknown as Partial<World>);

/** The world as the last save stored it, the way the editor opens it again. */
const lastSaved = (): World => ({
  ...WORLD,
  // The stored record types its payload's slices as `unknown`; the editor wrote them as a World.
  ...(storeWorld.mock.calls.at(-1)![0].data as unknown as Partial<World>),
});

const TOTAL = TOUR_STEPS.length;
const indexOf = (id: string) => TOUR_STEPS.findIndex((s) => s.id === id);

const tourBar = () => screen.getByRole('region', { name: 'Authoring Tour' });
const stepNumber = () => Number(/(\d+) \//.exec(within(tourBar()).getByText(/^Authoring Tour/).textContent!)![1]);
/** The step note on screen, found by its counter. */
const stepNote = () => screen.getAllByRole('dialog').find((d) => within(d).queryByText(`${stepNumber()} / ${TOTAL}`))!;
const noteButton = (name: string) => within(stepNote()).queryByRole('button', { name });
const addButton = () => screen.getByRole('button', { name: 'Add to Locations' });

const inPlay = () => screen.getByRole('region', { name: 'In Game' });
const playerSees = () => within(inPlay()).getByRole('region', { name: 'Player Sees' });
const reader = (prompt: string) => within(inPlay()).queryByRole('region', { name: `${prompt} Reads` });
const marks = (el: HTMLElement) => Array.from(el.querySelectorAll('mark')).map((m) => m.textContent);

const row = (name: string) => screen.getAllByText(name)
  .map((el) => el.closest<HTMLElement>('[class*="cursor-pointer"]'))
  .find(Boolean)!;

const openTour = async () => {
  const view = renderWorldEditorBench(WORLD, 'simple', { newWorld: true });
  const offer = await screen.findByRole('dialog', { name: 'Take the Authoring Tour?' });
  fireEvent.click(within(offer).getByRole('button', { name: 'Start Tour' }));
  await screen.findByRole('dialog', { name: TOUR_STEPS[0].title });
  return view;
};

/**
 * Reopens the world as an author who took every step before `stepId` left it: each earlier Add and Use
 * Example taken, and the tour record pointing at `stepId`.
 */
const resumeAt = async (stepId: string) => {
  const { world, items } = await replayTourSteps(WORLD, indexOf(stepId));
  writeTourRecord(WORLD.id, { step: stepId, items });
  const view = renderWorldEditorBench({ ...WORLD, ...world }, 'simple');
  await screen.findByRole('dialog', { name: TOUR_STEPS[indexOf(stepId)].title });
  return view;
};

/** Presses Next and waits for the next step's note. */
const next = async () => {
  const at = stepNumber();
  fireEvent.click(noteButton('Next')!);
  await waitFor(() => expect(stepNumber()).toBe(at + 1));
  await screen.findByRole('dialog', { name: TOUR_STEPS[at].title });
};

/** Walks the tour to `id` the way an author in a hurry does: Add on an add step, then Use Example, then Next. */
const walkTo = async (id: string) => {
  while (TOUR_STEPS[stepNumber() - 1].id !== id) {
    if (TOUR_STEPS[stepNumber() - 1].add) fireEvent.click(addButton());
    // The one step with no example asks for the author's own click.
    if (TOUR_STEPS[stepNumber() - 1].id === 'location-starting') {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Starting Location' }));
    }
    const example = await waitFor(() => noteButton('Use Example') ?? noteButton('Next')!);
    if (example.textContent === 'Use Example') {
      fireEvent.click(example);
      // A picture example loads its file first.
      await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    }
    await next();
  }
};

beforeEach(() => {
  localStorage.clear();
  resetTutorials();
  markTutorialSeen(AUTHORING_TOUR_SAVE_NOTE_ID);
  reloadTourProgress();
  vi.clearAllMocks();
});

describe('Authoring Tour — Locations steps', () => {
  it('runs the seven steps after Overview in order, saving each one', async () => {
    const { ctx } = await openTour();
    await walkTo('add-location');
    expect(stepNote()).toHaveAccessibleName('Add a Location');
    const saved = storeWorld.mock.calls.length;

    await walkTo(TOUR_STEPS[indexOf('location-connection') + 1].id);
    expect(storeWorld.mock.calls.length - saved).toBe(9);
    expect(TOUR_STEPS.slice(indexOf('add-location'), indexOf('location-connection') + 1).map((s) => s.id)).toEqual([
      'add-location', 'location-name', 'location-player-description', 'location-ai-description', 'location-image',
      'location-starting', 'add-second-location', 'second-location-name', 'location-connection',
    ]);

    const [tidewell, lantern] = ctx().locations.filter((l) => l.id !== 'harbor');
    expect(tidewell).toMatchObject({
      name: 'The Tidewell', isStarting: true,
      playerDescription: 'A ring of worn stone around a pool that rises and falls with the sea.',
      aiDescription: expect.stringMatching(/^A round stone basin in the village square\./),
    });
    expect(lantern).toMatchObject({
      name: 'The Salt Lantern',
      playerDescription: 'The village inn, warm and smelling of peat smoke and fried fish.',
      aiDescription: expect.stringMatching(/^A two-story inn on the harbor\./),
    });
    // Both legs of the new two-way Connection carry the example hint.
    expect(ctx().connections).toEqual([expect.objectContaining({ aToB: { hint: 'down the lane past the net sheds' }, bToA: { hint: 'down the lane past the net sheds' } })]);
    const [link] = ctx().connections;
    expect([link.a, link.b].sort()).toEqual([tidewell.id, lantern.id].sort());
    // The last save holds the whole Locations slice.
    expect(storeWorld.mock.calls.at(-1)![0]).toMatchObject({
      data: { connections: [expect.objectContaining({ aToB: { hint: 'down the lane past the net sheds' } })] },
    });
  });
});

describe('Authoring Tour — add steps', () => {
  it('waits for a new location, then records and selects it', async () => {
    const { ctx } = await resumeAt('add-location');
    // The harness world's own location was there before the step, so it is not the tour's.
    expect(noteButton('Next')).toBeDisabled();
    expect(noteButton('Use Example')).toBeNull();

    fireEvent.click(addButton());
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    const added = ctx().locations.find((l) => l.id !== 'harbor')!;
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name' })).toHaveTextContent('New Location'));

    await next();
    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(ctx().locations.find((l) => l.id === added.id)?.name).toBe('The Tidewell'));
    expect(ctx().locations.find((l) => l.id === 'harbor')?.name).toBe('Harbor Steps');
  });

  it('keeps Next disabled on the name Add gives until the author changes it', async () => {
    const { ctx } = await resumeAt('add-location');
    fireEvent.click(addButton());
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    await next();
    const added = () => ctx().locations.find((l) => l.id !== 'harbor')!;
    expect(added().name).toBe('New Location');
    expect(noteButton('Next')).toBeDisabled();

    ctx().updateLocation({ ...added(), name: 'Kelp Yard' });
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    ctx().updateLocation({ ...added(), name: '' });
    await waitFor(() => expect(noteButton('Next')).toBeDisabled());
    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
  });

  it('asks only for the + press on the second add step, before and after the press', async () => {
    const { ctx } = await resumeAt('add-second-location');
    expect(noteButton('Next')).toBeDisabled();
    expect(noteButton('Use Example')).toBeNull();

    fireEvent.click(addButton());
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    expect(noteButton('Use Example')).toBeNull();
    expect(ctx().locations.at(-1)).toMatchObject({ name: 'New Location', playerDescription: '', aiDescription: '' });
  });

  it('Second Location Name waits for a chosen name, and its example fills the whole place', async () => {
    const { ctx } = await resumeAt('second-location-name');
    expect(noteButton('Next')).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveTextContent('New Location');

    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    expect(ctx().locations.at(-1)).toMatchObject({
      name: 'The Salt Lantern',
      playerDescription: 'The village inn, warm and smelling of peat smoke and fried fish.',
      aiDescription: expect.stringMatching(/^A two-story inn on the harbor\./),
    });
    const [lantern] = ctx().locations.at(-1)?.images ?? [];
    expect(ctx().worldOverview.mediaList?.[(lantern as { mediaId: string }).mediaId])
      .toMatchObject({ name: 'The Salt Lantern 1', data: 'data:image/webp;base64,saltLantern' });
    // The first tour location keeps its own text.
    expect(ctx().locations.filter((l) => l.name === 'The Tidewell')).toHaveLength(1);
    // In Game stands at the new place.
    expect(within(playerSees()).getByRole('button', { name: 'Current Location: The Salt Lantern' })).toBeInTheDocument();
    expect(marks(reader('Narration Prompt')!)).toEqual(['The Salt Lantern']);
  });

  it('Back to Tour selects the step’s location again', async () => {
    await resumeAt('location-name');
    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name' })).toHaveTextContent('The Tidewell'));

    fireEvent.click(row('Harbor Steps'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name' })).toHaveTextContent('Harbor Steps'));
    fireEvent.click(within(tourBar()).getByRole('button', { name: 'Back to Tour' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name' })).toHaveTextContent('The Tidewell'));
  });

  it('shows the Connection step on the Connections tab, and Use Example opens the new row', async () => {
    const { ctx } = await resumeAt('location-connection');
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Connections', selected: true })).toBeInTheDocument());
    expect(screen.queryByRole('button', { expanded: true, name: /^The Tidewell, / })).not.toBeInTheDocument();
    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(ctx().connections).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'The Tidewell, Both Ways' })).toHaveAttribute('aria-expanded', 'true'));
    expect(screen.getByLabelText('Travel Hint to The Tidewell')).toHaveTextContent('down the lane past the net sheds');
  });

  it('makes the add step current again when its location is deleted', async () => {
    const { ctx } = await resumeAt('location-connection');

    fireEvent.click(within(row('The Tidewell')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(stepNumber()).toBe(indexOf('add-location') + 1));
    expect(stepNote()).toHaveAccessibleName('Add a Location');
    expect(noteButton('Next')).toBeDisabled();

    fireEvent.click(addButton());
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    const replacement = ctx().locations.find((l) => l.id !== 'harbor' && l.name === 'New Location')!;
    await next();
    // The steps after it read the new location.
    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(ctx().locations.find((l) => l.id === replacement.id)?.name).toBe('The Tidewell'));
  });

  it('makes the second add step current when the second location is deleted, and keeps the first', async () => {
    const { ctx } = await resumeAt('location-connection');
    const first = ctx().locations.find((l) => l.name === 'The Tidewell')!;

    fireEvent.click(within(row('The Salt Lantern')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(stepNumber()).toBe(indexOf('add-second-location') + 1));
    fireEvent.click(addButton());
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    await next();
    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    await next();
    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(ctx().connections).toHaveLength(1));
    expect([ctx().connections[0].a, ctx().connections[0].b]).toContain(first.id);
  });

  it('resumes a Locations step with its location selected', async () => {
    const first = await resumeAt('location-player-description');
    await walkTo('location-ai-description');
    first.unmount();

    renderWorldEditorBench(lastSaved(), 'simple');
    await screen.findByRole('dialog', { name: 'AI-Facing Description' });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name' })).toHaveTextContent('The Tidewell'));
  });

  it('reopens at the add step when the saved world no longer holds the tour location', async () => {
    const first = await resumeAt('location-player-description');
    await walkTo('location-ai-description');
    first.unmount();

    const saved = lastSaved();
    renderWorldEditorBench({ ...saved, locations: saved.locations.filter((l) => l.name !== 'The Tidewell') }, 'simple');
    await screen.findByRole('dialog', { name: 'Add a Location' });
    expect(stepNumber()).toBe(indexOf('add-location') + 1);
    expect(noteButton('Next')).toBeDisabled();
  });
});

describe('Authoring Tour — completion', () => {
  it('completes Starting Location only when the tour’s own location starts a game', async () => {
    await resumeAt('location-starting');
    // The harness world's location already starts a game. The tour's own location does not yet.
    expect(noteButton('Next')).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Starting Location' }));
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
  });

  it('completes the Connection step on a Connection between the tour locations, hint or not', async () => {
    const { ctx } = await resumeAt('location-connection');
    expect(noteButton('Next')).toBeDisabled();
    const [tidewell] = ctx().locations.filter((l) => l.name === 'The Tidewell');
    const lantern = ctx().locations.find((l) => l.name === 'The Salt Lantern')!;

    // A Connection to a location outside the tour does not count.
    ctx().addConnection({ id: 'other', a: lantern.id, b: 'harbor', aToB: {}, bToA: {} });
    await waitFor(() => expect(ctx().connections).toHaveLength(1));
    expect(noteButton('Next')).toBeDisabled();

    ctx().addConnection({ id: 'tour', a: tidewell.id, b: lantern.id, aToB: {} });
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
  });
});

describe('In Game — Locations', () => {
  it('Background Image: opens the Media tab, and the picture sits behind the Location tab', async () => {
    // A browser takes time to decode a picture, and the backdrop shows it only after that.
    HTMLImageElement.prototype.decode = () => new Promise((resolve) => setTimeout(resolve, 200));
    onTestFinished(() => { delete (HTMLImageElement.prototype as Partial<HTMLImageElement>).decode; });
    const { ctx } = await resumeAt('location-image');
    // The location panel's own Media tab, apart from the editor's tab of the same name.
    expect(within(screen.getByRole('tablist', { name: 'Location Fields' })).getByRole('tab', { name: 'Media' })).toHaveAttribute('aria-selected', 'true');
    expect(noteButton('Next')).toBeDisabled();
    expect(within(playerSees()).queryByTestId('location-backdrop-image')).toBeNull();

    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(noteButton('Next')).toBeEnabled());
    expect(entityImages(ctx().locations.at(-1), ctx().worldOverview.mediaList)[0])
      .toEqual({ data: 'data:image/webp;base64,tidewell', name: 'The Tidewell 1' });
    expect(ctx().locations.at(-1)?.images?.[0]).toHaveProperty('mediaId');
    expect(await within(playerSees()).findByTestId('location-backdrop-image'))
      .toHaveStyle({ backgroundImage: 'url(data:image/webp;base64,tidewell)' });
    // The location block stays, with nothing of the picture in it.
    expect(reader('Narration Prompt')!.textContent).toContain('- **name:** The Tidewell');
    expect(marks(reader('Narration Prompt')!)).toEqual([]);
    expect(within(reader('Narration Prompt')!).getByText('The AI never reads the Background Image')).toBeInTheDocument();
  });

  it('Name: shows the Location tab and the location block with the name marked', async () => {
    await resumeAt('location-name');
    fireEvent.click(noteButton('Use Example')!);

    await waitFor(() => expect(within(playerSees()).getByRole('button', { name: 'Current Location: The Tidewell' }))
      .toBeInTheDocument());
    expect(marks(reader('Narration Prompt')!)).toEqual(['The Tidewell']);
    expect(reader('Narration Prompt')!.textContent).toContain('- **name:** The Tidewell');
  });

  it('Player-Facing Description: shows it in the Location tab, and the AI never reads it', async () => {
    await resumeAt('location-player-description');
    fireEvent.click(noteButton('Use Example')!);

    await waitFor(() => expect(within(playerSees())
      .getByText('A ring of worn stone around a pool that rises and falls with the sea.')).toBeInTheDocument());
    // The location block stays, without the description.
    const narration = reader('Narration Prompt')!;
    expect(narration.textContent).toContain('- **name:** The Tidewell');
    expect(narration.textContent).not.toContain('A ring of worn stone');
    expect(marks(narration)).toEqual([]);
    expect(within(narration).getByText('The AI never reads the Player-Facing Description')).toBeInTheDocument();
  });

  it('AI-Facing Description: the Location tab stays with a caption, and the location block marks it', async () => {
    await resumeAt('location-ai-description');
    expect(within(playerSees()).getByRole('button', { name: 'Current Location: The Tidewell' })).toBeInTheDocument();
    expect(within(playerSees()).getByText('Players never see the AI-Facing Description')).toBeInTheDocument();

    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(marks(reader('Narration Prompt')!)).toHaveLength(1));
    expect(marks(reader('Narration Prompt')!)[0]).toMatch(/^A round stone basin in the village square\./);
    expect(within(playerSees()).queryByText('A round stone basin', { exact: false })).toBeNull();
  });

  it('Starting Location: offers no example, and says where a new game starts under the Location tab', async () => {
    const { ctx } = await resumeAt('location-starting');
    expect(noteButton('Use Example')).toBeNull();
    expect(noteButton('Next')).toBeDisabled();
    expect(within(playerSees()).getByRole('button', { name: 'Current Location: The Tidewell' })).toBeInTheDocument();
    expect(within(playerSees()).getByText('A new game starts at another location')).toBeInTheDocument();
    expect(reader('Narration Prompt')!.textContent).toContain('- **name:** The Tidewell');
    expect(within(reader('Narration Prompt')!).getByText('The AI never reads the Starting Location')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Starting Location' }));
    await waitFor(() => expect(within(playerSees()).getByText('A new game starts here')).toBeInTheDocument());
    expect(noteButton('Next')).toBeEnabled();
    expect(ctx().locations.find((l) => l.name === 'The Tidewell')?.isStarting).toBe(true);
  });

  it('Connection: shows Connected Locations and the destinations list with the hint marked', async () => {
    await resumeAt('location-connection');
    fireEvent.click(noteButton('Use Example')!);

    await waitFor(() => expect(within(playerSees()).getByText('Connected Locations:')).toBeInTheDocument());
    expect(within(playerSees()).getByRole('listitem')).toHaveTextContent('The Salt Lantern');
    const change = reader('Player Move: Action Prompt')!;
    expect(change.textContent).toContain('- **The Salt Lantern:** A two-story inn on the harbor.');
    expect(change.textContent).toContain('— via down the lane past the net sheds');
    expect(marks(change)).toEqual(['down the lane past the net sheds']);
    // Narration never reads the destinations list.
    expect(reader('Narration Prompt')).toBeNull();
  });

  it('Connection: stands where the Connection leaves from, and follows a change of direction', async () => {
    const { ctx } = await resumeAt('location-connection');
    fireEvent.click(noteButton('Use Example')!);
    await waitFor(() => expect(ctx().connections).toHaveLength(1));
    const [tidewell, lantern] = ['The Tidewell', 'The Salt Lantern'].map((n) => ctx().locations.find((l) => l.name === n)!.id);
    // The step selects the second location, so the only direction control on screen runs from there.
    const setDirection = async (name: 'To There' | 'To Here', from: string, to: string) => {
      fireEvent.click(screen.getByRole('radio', { name }));
      await waitFor(() => expect(connectionLegs(ctx().connections[0]).map((l) => [l.from, l.to])).toEqual([[from, to]]));
    };

    /** Player Sees and the Player Move: Action reader both stand at `here` and list `there`, hint marked. */
    const expectStandsAt = async (here: string, there: string) => {
      await waitFor(() => expect(within(playerSees()).getByRole('button', { name: `Current Location: ${here}` }))
        .toBeInTheDocument());
      expect(within(playerSees()).getByRole('listitem')).toHaveTextContent(there);
      const change = reader('Player Move: Action Prompt')!;
      expect(change.textContent).toContain(`- **${there}:**`);
      expect(change.textContent).not.toContain(`- **${here}:**`);
      expect(marks(change)).toEqual(['down the lane past the net sheds']);
    };

    // Both Ways: the first tour location.
    await expectStandsAt('The Tidewell', 'The Salt Lantern');
    // One-way, second → first: the second tour location, the only end with somewhere to go.
    await setDirection('To There', lantern, tidewell);
    await expectStandsAt('The Salt Lantern', 'The Tidewell');
    // One-way, first → second: the first tour location again.
    await setDirection('To Here', tidewell, lantern);
    await expectStandsAt('The Tidewell', 'The Salt Lantern');
  });
});
