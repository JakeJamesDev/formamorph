import { namesAsStored } from '@/lib/turnParticipants';
import { useCallback } from 'react';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RightPanel } from './GamePanels';
import { GameBackdrop, GameLocationDialog, GameSoundtrack } from './GameViewLayers';
import { useGameData } from '@/contexts/GameDataContext';
import { useLibraryPersona } from '@/contexts/GameplayContext';
import { usePlayContext } from '@/contexts/GameActionsContext';
import { createPlayReads, type PlayState, type PlayWorld } from '@/lib/playReads';
import { useAmbientSoundFollow } from '@/lib/useViewedFollows';
import { renderInGame, type Gameplay, type TurnFixture } from '@/test/gamePanels';
import { stubMeasuredFlow } from '@/test/measuredFlow';
import type { Connection, GameLocation, World } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
// The canvas draws nothing in jsdom; the stand-in shows what the layer was told to draw.
vi.mock('./WeatherBackground', () => ({
  WeatherBackground: ({ kind, mask }: { kind: string | null; mask?: string }) => (
    <div data-testid="weather" data-kind={kind ?? 'none'} data-mask={mask ?? 'none'} />
  ),
}));
// The looping players: the music and then the ambience of the latest render.
const sounds = vi.hoisted(() => ({ srcs: [] as (string | null | undefined)[] }));
vi.mock('@/hooks/useLoopingAudio', () => ({ useLoopingAudio: (src: string | null | undefined) => { sounds.srcs.push(src); } }));

// A past page stays in the place where its turn happened, with that turn's exits and locks.

const png = (tag: string) => `data:image/png;base64,${btoa(tag)}`;
const ogg = (tag: string) => `data:audio/ogg;base64,${btoa(tag)}`;
const option = (id: string) => [{ all: [{ kind: 'option' as const, id, operator: '>' as const, value: 0 }] }];
const at = (x: number, y: number) => ({ canvasPosition: { x, y } });
const ambience = (tag: string) => ({ data: ogg(tag), type: 'audio/ogg', name: `${tag}.ogg` });

const MILL: GameLocation = {
  id: 'mill', name: 'Mill', enabledWhen: option('millOpen'), sheltered: true, images: [{ data: png('mill') }],
  ambientSound: ambience('millwheel'), ...at(0, 0),
};
const YARD: GameLocation = { id: 'yard', name: 'Yard', isStarting: true, images: [{ data: png('yard') }], ambientSound: ambience('hens'), ...at(220, 0) };
const PLACES: GameLocation[] = [
  MILL, YARD,
  { id: 'annex', name: 'Annex', enabledWhen: option('millOpen'), ...at(0, 110) },
  { id: 'cellar', name: 'Cellar', enabledWhen: option('cellar'), ...at(220, 110) },
  { id: 'shed', name: 'Shed', unlockedWhen: option('shed'), lockedText: 'Shut for now.', ...at(440, 0) },
  { id: 'tower', name: 'Tower', unlockedWhen: option('tower'), lockedText: 'Barred.', ...at(440, 110) },
];
const CONNECTIONS: Connection[] = PLACES.filter((p) => p.id !== 'mill').map((p) => ({ id: `c-${p.id}`, a: 'mill', b: p.id, aToB: {}, bToA: {} }));

const OPTION_IDS = ['millOpen', 'cellar', 'shed', 'tower'];
type Flags = Record<string, number>;
/** The Mill's turn: it is open, so is the Shed, and the Tower is barred and the Cellar off. */
const THEN: Flags = { millOpen: 1, cellar: 0, shed: 1, tower: 0 };
/** Now the Mill is off, the Shed shut, the Tower open and the Cellar on. */
const NOW: Flags = { millOpen: 0, cellar: 1, shed: 0, tower: 1 };

interface Stage {
  page: number;
  locations?: GameLocation[];
  connections?: Connection[];
  items?: { id: string; name: string }[];
  placeholders?: World['placeholders'];
  media?: World['worldOverview']['mediaList'];
  past?: Partial<TurnFixture>;
  latest?: Partial<TurnFixture>;
  now?: Flags;
  map?: boolean;
  weather?: World['worldOverview']['weather'];
}

const travels: string[] = [];
const noop = () => {};

const Soundtrack = () => {
  const data = useGameData();
  const play = usePlayContext();
  const { libraryPersona } = useLibraryPersona();
  // GameData holds every list the gates read under the same names; the view's other PlayWorld fields stay unread.
  const world = data as unknown as PlayWorld;
  const readsOf = useCallback((state: PlayState) => createPlayReads(state, world, {
    participants: () => namesAsStored,
    libraryPersona, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
    switches: { timeContext: false, aiClock: false, startWeatherSet: false }, gates: play.gates,
  }), [world, libraryPersona, play]);
  useAmbientSoundFollow(readsOf, world);
  return <GameSoundtrack bgmEnabled musicVolume={1} />;
};

function show({ page, locations = PLACES, connections = CONNECTIONS, items = [], placeholders, media, past, latest, now = NOW, map, weather: worldWeather }: Stage) {
  travels.length = 0;
  sounds.srcs.length = 0;
  const turns: TurnFixture[] = [
    { narration: 'Flour dust.', turnId: 't1', locationId: 'mill', weather: 'rain', worldOptionValues: THEN, ...past },
    { narration: 'Hens scratch.', turnId: 't2', locationId: 'yard', weather: 'rain', worldOptionValues: now, ...latest },
  ];
  const world = {
    locations, connections, items, placeholders: placeholders ?? [],
    entities: [{ id: 'ash', name: 'Ash', locations: ['mill', 'yard'] }],
    options: OPTION_IDS.map((id) => ({ id, name: id, type: 'number', min: 0, max: 1, default: 0 })),
    worldOverview: {
      name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [], mediaList: media ?? {}, weather: worldWeather,
    },
  } as unknown as Partial<World>; // Only the fields the readers take.
  renderInGame(map
    ? <GameLocationDialog isOpen onOpenChange={noop} changeLocation={noop} />
    : (
      <>
        <GameBackdrop locationBackground weatherBackground weatherForeground={false} backgroundOverlay={0}
          uiHidden={false} reducedMotion weatherOn weatherChange={null} devBackdrop={null} onNextDevBackdrop={noop} onFireWeather={noop} />
        <Soundtrack />
        <RightPanel onLocationClick={noop} onTravel={(to) => { travels.push(to.id); }} />
      </>
    ), {
    world, turns, page,
    seed: (g: Gameplay) => {
      g.setCurrentLocation(locations.find((l) => l.id === (latest?.locationId ?? 'yard'))!);
      g.setWeather('rain');
      g.setWorldOptionValues(now);
      g.setItemInstances(turns[1].itemInstances ?? []);
      if (turns[1].mediaOverrides) g.setMediaOverrides(turns[1].mediaOverrides);
      g.setMetEntities(['ash']);
      g.setActiveTab('location');
    },
  });
}

beforeEach(stubMeasuredFlow);
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const music = () => sounds.srcs.at(-2);
const ambienceHeard = () => sounds.srcs.at(-1);
const weather = () => screen.getByTestId('weather').dataset;
const drawn = (tag: string) => document.body.innerHTML.includes(png(tag));
// A box counts its characters in a badge; a part of the count is the one element that carries `data-part`.
const characterCounts = () => document.querySelectorAll('[data-part]');

const map = async () => within(await waitFor(() => {
  const el = document.querySelector<HTMLElement>('[data-local-map]');
  if (!el) throw new Error('no map yet');
  return el;
}));
// A past page draws its boxes as pictures, since none takes a click; each names its place and lock line.
const mapBox = async (name: string) => (await map()).findByLabelText(new RegExp(`^${name}(,|$)`));
const boxReason = async (name: string) => (await mapBox(name)).getAttribute('aria-label')!.split(', ')[1] ?? null;
const rows = () => screen.queryAllByRole('listitem').map((li) => li.querySelector('button')!);
const row = (name: string) => rows().find((b) => b.textContent?.startsWith(name));
const reasonOf = (el: Element) => el.getAttribute('aria-description');
const rowNames = () => ['Yard', 'Annex', 'Cellar', 'Shed', 'Tower'].filter((name) => row(name));
const tabNames = (name: string) => screen.getByRole('button', { name: new RegExp(`^(Current Location|Location): ${name}$`) });

describe('a past page in a place that is off now', () => {
  it.each([
    { name: 'a place that is off now', now: NOW },
    { name: 'a place that is still on (control)', now: { ...NOW, millOpen: 1 } },
  ])('shows $name on all five surfaces', async ({ now }) => {
    const media = { wet: { kind: 'mask', name: 'Wet', data: png('wet') } } as never;
    const masked = [{ ...MILL, images: [{ data: png('mill'), weatherMask: 'wet' }] }, ...PLACES.slice(1)];
    show({ page: 1, locations: masked, media, now });
    await waitFor(() => expect(drawn('mill')).toBe(true));
    expect(drawn('yard')).toBe(false);
    // Sheltered, so the weather draws only inside the Mill picture's Weather Mask.
    expect([weather().kind, weather().mask]).toEqual(['rain', png('wet')]);
    expect(ambienceHeard()).toBe(ogg('millwheel'));
    expect(tabNames('Mill')).toBeInTheDocument();
    cleanup();

    // Without a mask, the Mill's Sheltered flag alone stops the weather.
    show({ page: 1, now });
    await waitFor(() => expect(drawn('mill')).toBe(true));
    expect(weather().kind).toBe('none');
    cleanup();

    show({ page: 2, now });
    await waitFor(() => expect(drawn('yard')).toBe(true));
    expect(weather().kind).toBe('rain');
    expect(ambienceHeard()).toBe(ogg('hens'));
    expect(tabNames('Yard')).toBeInTheDocument();
  });

  it.each([
    { page: 1, tip: /Rain, sheltered$/ },
    { page: 2, tip: /Rain$/ },
  ])('names the weather of page $page in the clock tip after that page place', async ({ page, tip }) => {
    show({ page, weather: { allowed: ['clear', 'rain'] } });
    const clock = document.querySelector<HTMLElement>('.lucide-cloud-rain')!.closest('button')!;
    act(() => { clock.focus(); });
    expect((await screen.findAllByText(tip)).length).toBeGreaterThan(0);
  });

  it.each([
    { name: 'records no location', locationId: undefined },
    { name: 'records a place the world no longer has', locationId: 'gone' },
  ])('shows the current place where the turn $name', async ({ locationId }) => {
    show({ page: 1, past: { locationId } });
    await waitFor(() => expect(drawn('yard')).toBe(true));
    expect(ambienceHeard()).toBe(ogg('hens'));
    expect(tabNames('Yard')).toBeInTheDocument();
  });
});

describe('the Location tab of a past page', () => {
  it('lists the exits and locks of that turn, on the list and the Local Map', async () => {
    show({ page: 1 });
    expect(rowNames()).toEqual(['Yard', 'Annex', 'Shed', 'Tower']);
    expect(reasonOf(row('Shed')!)).toBeNull();
    expect(reasonOf(row('Tower')!)).toBe('Barred.');
    expect(await boxReason('Shed')).toBeNull();
    expect(await boxReason('Tower')).toBe('Barred.');
    expect(await mapBox('Annex')).toBeInTheDocument();
    expect((await map()).queryByLabelText(/^Cellar/)).toBeNull();
  });

  it('reads the lock of the latest turn on the latest page (control)', () => {
    show({ page: 2, latest: { locationId: 'mill' }, now: { ...NOW, millOpen: 1 } });
    expect(rowNames()).toEqual(['Yard', 'Annex', 'Cellar', 'Shed', 'Tower']);
    expect(reasonOf(row('Shed')!)).toBe('Shut for now.');
    expect(reasonOf(row('Tower')!)).toBeNull();
  });

  it('allows no travel from the map or the list, and shows no characters on the map', async () => {
    show({ page: 1 });
    fireEvent.click(await mapBox('Yard'));
    fireEvent.click(row('Yard')!);
    expect(travels).toEqual([]);
    expect(characterCounts()).toHaveLength(0);
    cleanup();

    // Control: the cast stands at the Mill, so the latest page needs a turn where the Mill is on.
    show({ page: 2, now: { ...NOW, millOpen: 1 } });
    await mapBox('Mill');
    await waitFor(() => expect(characterCounts().length).toBeGreaterThan(0));
  });
});

describe('a lock line that comes from a different lock by turn', () => {
  // The Shed stands below the Tower: THEN locks the Tower only, NOW locks the Shed only.
  const nested = PLACES.map((p) => (p.id === 'shed' ? { ...p, parentId: 'tower', lockedText: undefined } : p));

  it.each([
    { page: 1, reason: /^Barred\.$/ },
    { page: 2, reason: /^Requires: .*shed/ },
  ])('gives the reason of the turn on page $page', ({ page, reason }) => {
    show({ locations: nested, page, latest: { locationId: 'mill' }, now: { ...NOW, millOpen: 1 } });
    expect(reasonOf(row('Shed')!)).toMatch(reason);
  });
});

describe('a lock line that names something by a placeholder', () => {
  const rank = [{ id: 'rank', name: 'Rank', values: [{ id: 'v1', text: 'Brass' }] }];
  const locked = PLACES.map((p) => (p.id === 'shed'
    ? { ...p, lockedText: undefined, unlockedWhen: [{ all: [{ kind: 'item' as const, id: 'key', status: 'owned' as const, owner: { kind: 'you' as const } }] }] }
    : p));
  const stage = { locations: locked, items: [{ id: 'key', name: '{{ph:rank:world:p1}} Key' }], placeholders: rank as never };
  const line = 'Requires: you own Brass Key.';

  it.each([1, 2])('shows the resolved name on the tab and the Local Map of page %i', async (page) => {
    show({ ...stage, page, latest: { locationId: 'mill' }, now: { ...NOW, millOpen: 1 } });
    expect(reasonOf(row('Shed')!)).toBe(line);
    expect(await boxReason('Shed')).toBe(line);
  });

  it('shows the resolved name on the full map', async () => {
    show({ ...stage, page: 2, latest: { locationId: 'mill' }, now: { ...NOW, millOpen: 1 }, map: true });
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Locations|List/ }));
    expect(await screen.findByText(line)).toBeInTheDocument();
  });
});

describe('a script-set ambience on a past page', () => {
  const media = {
    buzz: { kind: 'sound', name: 'Buzz', data: ogg('buzz') }, hum: { kind: 'sound', name: 'Hum', data: ogg('hum') },
    tune: { kind: 'sound', name: 'Tune', data: ogg('tune') },
  } as never;

  it('does not play the current place override in another place, and keeps the music live', async () => {
    const latest = { mediaOverrides: { locations: { yard: { ambience: 'buzz' } }, music: 'tune' } };
    show({ page: 1, media, latest });
    await waitFor(() => expect(ambienceHeard()).toBe(ogg('millwheel')));
    expect(music()).toBe(ogg('tune'));
    cleanup();

    show({ page: 2, media, latest });
    await waitFor(() => expect(ambienceHeard()).toBe(ogg('buzz')));
  });

  it('plays on the page of its own turn and place', async () => {
    const past = { mediaOverrides: { locations: { mill: { ambience: 'hum' } } } };
    show({ page: 1, media, past });
    await waitFor(() => expect(ambienceHeard()).toBe(ogg('hum')));
    cleanup();

    show({ page: 2, media, past });
    await waitFor(() => expect(ambienceHeard()).toBe(ogg('hens')));
  });
});
