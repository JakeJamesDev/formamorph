import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LeftPanel, RightPanel } from './GamePanels';
import { GameBackdrop, GameLocationDialog } from './GameViewLayers';
import { MarkdownRenderer } from './MarkdownRenderer';
import { MentionCardsHost } from './MentionCardsHost';
import { MentionTurn, cardTriggers } from './MentionCards';
import { EntityModal } from '@/components/modals/EntityModal';
import { remarkMentionLinks } from '@/lib/coref/mentionLinks';
import { useLocationBackdrop } from '@/lib/useLocationBackdrop';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { ITEM_ICON_NONE } from '@/lib/itemIcons';
import { INITIAL_SOURCE_TURN_ID } from '@/lib/runtimeCharacters';
import { renderInGame, statFixture, type Gameplay, type PanelHarnessOptions, type TurnFixture } from '@/test/gamePanels';
import type { Entity, ItemInstance, Skill, Stat, Trait, TraitRequirement, World } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
vi.mock('@/views/ModelViewer', () => ({ default: () => <div /> }));

// The Viewed Gates table: one world, two turns, and the answer each page owes, run against every reader that shows it.

const png = (tag: string) => `data:image/png;base64,${btoa(tag)}`;
const picture = (tag: string) => ({ ruled: png(`${tag} ruled`), plain: png(`${tag} plain`) });
const BACKDROP = picture('backdrop');
const MAP = picture('map');
const PORTRAIT = picture('portrait');
const WORN = picture('worn');
const CARRIED = picture('carried');

const you = { kind: 'you' } as const;
const entityOwner = (id: string) => ({ kind: 'entity' as const, id });
const raw = { unit: 'raw' as const };

const instance = (id: string, itemId: string, where: ItemInstance['where'], equipped = false): ItemInstance => ({
  id, item: { kind: 'item', itemId }, where, quantity: 1, visibility: 'visible',
  ...(equipped ? { equipped: { slotId: 'hand', order: 1 } } : {}),
});
/** The two display instances every turn holds: the lamp Ash wears and the one the player carries. */
const DISPLAY = [instance('worn', 'worn-lamp', { kind: 'entity', id: 'ash' }, true), instance('carried', 'carried-lamp', { kind: 'you' })];
const key = (equipped = false) => instance('key', 'key', { kind: 'you' }, equipped);

const vigor = statFixture('Vigor', 90);
const health = statFixture('Health', 90);
const grit = statFixture('Grit', 90);
const WHEN_RAIN = [{ all: [{ kind: 'weather' as const, kinds: ['rain' as const] }] }];
const oath: Trait = { id: 'oath', name: 'Oath', modifiers: [] };

/** A character who is on only in rain, holding a trait and a stat of their own. */
const bo = (extra: Partial<Entity> = {}): Entity => ({
  id: 'bo', name: 'Bo', locations: ['yard'], enabledWhen: WHEN_RAIN, traits: [oath], stats: [grit], ...extra,
});

interface Turn {
  items?: ItemInstance[];
  /** No recorded Item Instances at all, as a save older than items. */
  noItems?: boolean;
  vigor?: number;
  health?: number;
  gameTime?: number;
  weather?: TurnFixture['weather'];
  zeal?: number;
  oath?: boolean;
  /** Library characters the player added. */
  added?: Entity[];
  /** Characters play discovered. */
  met?: Entity[];
}

interface Case {
  name: string;
  rule: TraitRequirement[];
  past: Turn;
  latest: Turn;
  /** Whether the ruled picture shows on the past page, then on the latest one. */
  shows: [boolean, boolean];
  /** Ash's own stats, when a case gates one. */
  ashStats?: Stat[];
  worldStats?: Stat[];
  cast?: Entity[];
  /** Adds a second location that is on only in rain, to strand whoever is only there. */
  attic?: true;
  /** The gated stat the rule reads, whose row the panels show exactly while it holds. */
  statRow?: { ownerId: 'ash' | 'bo'; name: string };
}

const owns = (status: 'owned' | 'equipped' = 'owned'): TraitRequirement => ({ kind: 'item', id: 'key', status, owner: you });
const ashHurt: TraitRequirement = { kind: 'stat', id: 'health', operator: '<', value: 20, owner: entityOwner('ash'), ...raw };
const gatedHealth: Stat[] = [{ ...health, enabledWhen: WHEN_RAIN } as Stat];
const gatedGrit = { ...grit, enabledWhen: WHEN_RAIN } as Stat;
const boGrit: TraitRequirement = { kind: 'stat', id: 'grit', operator: '>', value: 50, owner: entityOwner('bo'), ...raw };
const boOath: TraitRequirement = { kind: 'trait', id: 'oath', name: 'Oath', owner: entityOwner('bo') };
const libraryBo = bo({ locations: [] });
/** Bo under a name that holds a placeholder, which reads "Captain Bo". */
const captainBo = bo({ name: '{{ph:rank:world:p1}} Bo', placeholders: [{ id: 'rank', name: 'Rank', values: [{ id: 'v1', text: 'Captain' }] }] });
/** Bo with no gate of their own, so only the stat's gate moves. */
const boUngated = bo({ stats: [gatedGrit], enabledWhen: undefined });

const ASH_ROW = { ownerId: 'ash' as const, name: 'Health' };
const BO_ROW = { ownerId: 'bo' as const, name: 'Grit' };

const CASES: Case[] = [
  { name: 'an owned item', rule: [owns()], past: { items: [key()] }, latest: {}, shows: [true, false] },
  { name: 'a worn item', rule: [owns('equipped')], past: { items: [key(true)] }, latest: { items: [key()] }, shows: [true, false] },
  { name: 'a player stat', rule: [{ kind: 'stat', id: 'vigor', operator: '>', value: 50, owner: you, ...raw }], past: {}, latest: { vigor: 10 }, shows: [true, false] },
  { name: 'an entity stat', rule: [ashHurt], past: { health: 10 }, latest: {}, shows: [true, false] },
  { name: 'the time of day', rule: [{ kind: 'time', dayparts: ['morning'] }], past: {}, latest: { gameTime: 11 }, shows: [true, false] },
  { name: 'the weather', rule: [{ kind: 'weather', kinds: ['rain'] }], past: { weather: 'rain' }, latest: {}, shows: [true, false] },
  { name: 'a World Option', rule: [{ kind: 'option', id: 'zeal', operator: '>', value: 5 }], past: { zeal: 9 }, latest: { zeal: 1 }, shows: [true, false] },
  {
    name: 'a stat switched off on the latest page', statRow: ASH_ROW, rule: [ashHurt], ashStats: gatedHealth,
    past: { health: 10, weather: 'rain' }, latest: { health: 10 }, shows: [true, false],
  },
  {
    name: 'a stat switched off on the past page', statRow: ASH_ROW, rule: [ashHurt], ashStats: gatedHealth,
    past: { health: 10 }, latest: { health: 10, weather: 'rain' }, shows: [false, true],
  },
  { name: 'a trait of a character on then, off now', rule: [boOath], cast: [bo()], past: { weather: 'rain', oath: true }, latest: { oath: true }, shows: [true, false] },
  { name: 'a trait of a character off then, on now', rule: [boOath], cast: [bo()], past: { oath: true }, latest: { weather: 'rain', oath: true }, shows: [false, true] },
  {
    name: 'a trait of a library character on then, off now', rule: [boOath],
    past: { weather: 'rain', oath: true, added: [libraryBo] }, latest: { oath: true, added: [libraryBo] }, shows: [true, false],
  },
  {
    name: 'a trait of a library character off then, on now', rule: [boOath],
    past: { oath: true, added: [libraryBo] }, latest: { weather: 'rain', oath: true, added: [libraryBo] }, shows: [false, true],
  },
  {
    name: 'a trait of a character there then, stranded now', rule: [boOath], cast: [bo({ enabledWhen: undefined, locations: ['attic'] })],
    attic: true, past: { weather: 'rain', oath: true }, latest: { oath: true }, shows: [true, false],
  },
  {
    name: 'a gated stat of a library character, world with no gated stat', statRow: BO_ROW, rule: [boGrit],
    past: { weather: 'rain', added: [boUngated] },
    latest: { added: [boUngated] }, shows: [true, false],
  },
  {
    name: 'a gated stat of a library character, world with a gated stat', statRow: BO_ROW, rule: [boGrit], worldStats: [{ ...vigor, enabledWhen: WHEN_RAIN } as Stat],
    past: { added: [boUngated] },
    latest: { weather: 'rain', added: [boUngated] }, shows: [false, true],
  },
  {
    name: 'a gated stat of a character met in play, world with no gated stat', statRow: BO_ROW, rule: [boGrit],
    past: { weather: 'rain', met: [boUngated] }, latest: { met: [boUngated] }, shows: [true, false],
  },
  {
    name: 'a gated stat of a character met in play, world with a gated stat', statRow: BO_ROW, rule: [boGrit], worldStats: [{ ...vigor, enabledWhen: WHEN_RAIN } as Stat],
    past: { met: [boUngated] }, latest: { weather: 'rain', met: [boUngated] }, shows: [false, true],
  },
  {
    name: 'a trait of a library character deleted since', rule: [boOath],
    past: { weather: 'rain', oath: true, added: [libraryBo] }, latest: { weather: 'rain', oath: true }, shows: [true, false],
  },
  { name: 'a page with no recorded items', rule: [owns()], past: { noItems: true }, latest: { items: [key()] }, shows: [false, true] },
];

const discovered = ({ added = [], met = [] }: Turn) => [
  ...added.map((entity) => ({ entity, sourceTurnId: INITIAL_SOURCE_TURN_ID })),
  ...met.map((entity) => ({ entity, sourceTurnId: 't1' })),
];

function stageOf({ rule, past, latest, ashStats, worldStats, cast = [], attic }: Case, page: number): PanelHarnessOptions {
  const ruled = ({ ruled: data, plain }: { ruled: string; plain: string }) => [{ data, requires: [{ all: rule }] }, { data: plain }];
  const ash: Entity = { id: 'ash', name: 'Ash', locations: ['yard'], stats: ashStats ?? [health], images: ruled(PORTRAIT) };
  const world = {
    locations: [
      { id: 'yard', name: 'Gate Yard', isStarting: true, images: ruled(BACKDROP) },
      ...(attic ? [{ id: 'attic', name: 'Attic', enabledWhen: WHEN_RAIN }] : []),
    ],
    entities: [ash, ...cast],
    stats: worldStats ?? [vigor],
    items: [
      { id: 'key', name: 'Key' }, { id: 'worn-lamp', name: 'Lantern', icon: ITEM_ICON_NONE, images: ruled(WORN) },
      { id: 'carried-lamp', name: 'Candle', icon: ITEM_ICON_NONE, images: ruled(CARRIED) },
    ],
    slots: [{ id: 'hand', name: 'Hand' }],
    options: [{ id: 'zeal', name: 'Zeal', type: 'number', min: 0, max: 10, default: 0 }],
    worldOverview: {
      name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [],
      mapBackground: { images: ruled(MAP), frame: { x: 0, y: 0, width: 400, height: 400 }, opacity: 1 },
    },
  } as unknown as Partial<World>; // Only the fields the readers take.

  const valuesOf = (turn: Turn): Omit<TurnFixture, 'narration'> => ({
    locationId: 'yard',
    scene: [{ name: 'Ash', revealed: true }],
    stats: [{ ...vigor, value: turn.vigor ?? 90 }],
    entityStats: { ash: [{ ...health, value: turn.health ?? 90 }], bo: [{ ...grit, value: 90 }] },
    ...(turn.noItems ? {} : { itemInstances: [...DISPLAY, ...(turn.items ?? [])] }),
    gameTime: turn.gameTime ?? 0,
    ...(turn.weather ? { weather: turn.weather } : {}),
    worldOptionValues: { zeal: turn.zeal ?? 0 },
    ownedTraits: turn.oath ? { bo: { chosen: ['oath'], disabled: [] } } : {},
    discoveredEntities: discovered(turn),
  });
  const turns: TurnFixture[] = [
    { narration: 'Ash waits.', turnId: 't1', ...valuesOf(past) },
    { narration: 'Ash waits.', turnId: 't2', ...valuesOf(latest) },
  ];
  const live = valuesOf(latest);
  return {
    world, turns, page, stats: live.stats,
    settings: (s) => s.setCharacterMentions(true),
    seed: (g: Gameplay) => {
      g.setStartHour(8);
      g.setCurrentLocation(world.locations![0]);
      g.setEntityStats(live.entityStats!);
      g.setItemInstances(live.itemInstances ?? []);
      g.setGameTime(live.gameTime!);
      g.setWeather(live.weather ?? 'clear');
      g.setWorldOptionValues(live.worldOptionValues!);
      g.setOwnedTraits(live.ownedTraits!);
      g.setDiscoveredEntities(live.discoveredEntities!);
      g.setVisibleEntities(live.scene!);
      g.setMetEntities(['ash']);
      g.setActiveTab('inventory');
    },
  };
}

/** Which of a picture's two images the screen holds; `none` while neither is there. */
function answer(pictures: { ruled: string; plain: string }): 'ruled' | 'plain' | 'none' {
  const shown = document.body.innerHTML;
  if (shown.includes(pictures.ruled)) return 'ruled';
  return shown.includes(pictures.plain) ? 'plain' : 'none';
}

const noop = () => {};

interface Reader {
  name: string;
  pictures: { ruled: string; plain: string };
  /** The cases whose answer this reader can show; absent, all of them. */
  reads?: (row: Case) => boolean;
  /** What the screen holds; absent, which of `pictures` is drawn. */
  answer?: (row: Case) => ReturnType<typeof answer>;
  /** The card takes the current turn on every page. */
  current?: true;
  /** The picture is an Item Instance's, so a page with no recorded items has none. */
  ofItem?: true;
  show: (options: PanelHarnessOptions, row: Case) => void;
}

const READERS: Reader[] = [
  {
    name: 'the location backdrop', pictures: BACKDROP,
    show: (options) => {
      renderInGame(<GameBackdrop locationBackground weatherBackground={false} weatherForeground={false} backgroundOverlay={0}
        uiHidden={false} reducedMotion weatherOn={false} weatherChange={null} devBackdrop={null} onNextDevBackdrop={noop} onFireWeather={noop} />, options);
    },
  },
  {
    name: 'the Map Background', pictures: MAP,
    show: (options) => {
      renderInGame(<GameLocationDialog isOpen onOpenChange={noop} changeLocation={noop} />, options);
      fireEvent.mouseDown(screen.getByRole('tab', { name: /Map/ }));
    },
  },
  { name: 'the entity gallery', pictures: PORTRAIT, show: (options) => { renderInGame(<LeftPanel onEntityClick={noop} />, options); } },
  {
    name: 'a worn item', pictures: WORN, ofItem: true,
    show: (options) => {
      const ash = (options.world!.entities as Entity[])[0];
      renderInGame(<EntityModal entity={ash} isOpen onOpenChange={noop} />, options);
    },
  },
  { name: 'an Inventory item', pictures: CARRIED, ofItem: true, show: (options) => { renderInGame(<RightPanel onLocationClick={noop} onTravel={noop} />, options); } },
  {
    name: 'a mention card', pictures: PORTRAIT, current: true,
    show: (options) => {
      const text = 'Ash waits.';
      renderInGame(
        <MentionCardsHost>
          <MentionTurn turnId="t2">
            <MarkdownRenderer text={text} {...cardTriggers(undefined, [remarkMentionLinks, { source: { text, mentions: [{ start: 0, end: 3, entityId: 'ash' }] } }])} />
          </MentionTurn>
        </MentionCardsHost>,
        options,
      );
      fireEvent.click(screen.getByText('Ash', { selector: '[data-mention]' }));
    },
  },
];

const rightPanel = (options: PanelHarnessOptions) => renderInGame(<RightPanel onLocationClick={noop} onTravel={noop} />, options);

/** `options` with `traits` held by the player on every turn, and the panel on `tab`. */
function onTab(options: PanelHarnessOptions, tab: 'traits' | 'stats', traits: Trait[] = []): PanelHarnessOptions {
  const seed = options.seed!;
  return {
    ...options,
    world: { ...options.world, traits },
    turns: options.turns!.map((turn) => ({ ...turn, traits })),
    seed: (g) => { seed(g); g.setGlobalTraits(traits); g.setActiveTab(tab); },
  };
}

/** A player trait gated by the case's rule; its lock line is the Traits tab's answer. */
const probe = (rule: TraitRequirement[]): Trait => ({ id: 'probe', name: 'Probe', modifiers: [], playerToggle: true, requires: [{ all: rule }] });
const lockLine = () => screen.queryByText(/^(Requires:|Unlocked by:|Locked$)/)?.textContent ?? '';

const TRAITS_TAB: Reader = {
  name: 'the Traits tab', pictures: PORTRAIT,
  answer: () => {
    if (lockLine().startsWith('Unlocked by')) return 'ruled';
    return lockLine() ? 'plain' : 'none';
  },
  show: (options, row) => { rightPanel(onTab(options, 'traits', [probe(row.rule)])); },
};

/** `options` with `name` in every scene, so the entity picker lists them. */
function withInScene(options: PanelHarnessOptions, id: string, name: string): PanelHarnessOptions {
  const seed = options.seed!;
  const scene = [{ name: 'Ash', revealed: true }, ...(name === 'Ash' ? [] : [{ name, revealed: true }])];
  return {
    ...options,
    turns: options.turns!.map((turn) => ({ ...turn, scene, entities: scene.map((c) => c.name) })),
    seed: (g) => { seed(g); g.setVisibleEntities(scene); g.setMetEntities(['ash', id]); g.setSelectedEntityId(id); },
  };
}

const STAT_ROWS: Reader = {
  name: 'the stat rows', pictures: PORTRAIT, reads: (row) => !!row.statRow,
  answer: ({ statRow }) => (screen.queryByText(statRow!.name) ? 'ruled' : 'plain'),
  show: (options, { statRow }) => {
    const name = statRow!.ownerId === 'ash' ? 'Ash' : 'Bo';
    rightPanel(withInScene(onTab(options, 'stats'), statRow!.ownerId, name));
  },
};

/** The Custom Persona entity, which holds the player's Skills. */
const PLAYER: Entity = { id: 'you', name: 'You', customPersona: true, skills: ['probe'] };
const skill = (id: string, name: string, requires?: TraitRequirement): Skill => ({
  id, name, description: '', target: 'self', rows: [], ...(requires && { requires: [{ all: [requires] }] }),
});

/** `options` on the Skills tab, with `skills` in the world and the player holding `probe`. */
function onSkills(options: PanelHarnessOptions, skills: Skill[]): PanelHarnessOptions {
  const seed = options.seed!;
  return {
    ...options,
    world: { ...options.world, skills, entities: [...(options.world!.entities as Entity[]), PLAYER] },
    seed: (g) => { seed(g); g.setActiveTab('skills'); },
  };
}

/** The listed rows' text in the Skills region `name`, without the Use button's. */
const skillLines = (name: string) => within(screen.getByRole('region', { name })).queryAllByRole('listitem')
  .map((item) => item.textContent!.replace(/Use$/, ''));

const SKILLS_LIST: Reader = {
  name: 'the Skills list', pictures: PORTRAIT,
  answer: () => {
    const [line] = skillLines('Your Skills');
    if (!line) return 'none';
    return line === 'Probe' ? 'ruled' : 'plain';
  },
  show: (options, row) => {
    rightPanel(onSkills(options, [{ ...skill('probe', 'Probe'), requires: [{ all: row.rule }] }]));
  },
};

READERS.push(TRAITS_TAB, STAT_ROWS, SKILLS_LIST);

afterEach(() => { cleanup(); localStorage.clear(); });

describe.each(READERS)('$name reads the turn its page holds', (reader) => {
  it.each(CASES.filter(reader.reads ?? (() => true)))('$name', async (row) => {
    const answers: string[] = [];
    for (const [page, turn] of [[1, row.past], [2, row.latest]] as const) {
      reader.show(stageOf(row, page), row);
      const read = () => reader.answer?.(row) ?? answer(reader.pictures);
      const undrawn = reader.ofItem && turn.noItems;
      if (!undrawn) await waitFor(() => expect(read()).not.toBe('none'));
      answers.push(read());
      cleanup();
    }
    const owed = row.shows.map((ruled, i) => {
      if (reader.ofItem && [row.past, row.latest][i].noItems) return 'none';
      return ruled ? 'ruled' : 'plain';
    });
    expect(answers).toEqual(reader.current ? [owed[1], owed[1]] : owed);
  });
});

describe('what follows or beats the ruled picture on a past page', () => {
  const rained: Case = CASES.find((row) => row.name === 'the weather')!;
  const MASK = { ruled: png('mask ruled'), plain: png('mask plain') };

  it('the Weather Mask follows the backdrop picture', async () => {
    for (const [page, mask] of [[1, MASK.ruled], [2, MASK.plain]] as const) {
      const options = stageOf(rained, page);
      options.world!.worldOverview!.mediaList = {
        wet: { kind: 'mask', name: 'Wet', data: MASK.ruled }, dry: { kind: 'mask', name: 'Dry', data: MASK.plain },
      } as never;
      const [wet, dry] = options.world!.locations![0].images!;
      wet.weatherMask = 'wet';
      dry.weatherMask = 'dry';
      const held: (string | undefined)[] = [];
      const Probe = () => { held.push(useLocationBackdrop(useResolvedWorld().currentLocation).mask); return null; };
      renderInGame(<Probe />, options);
      await waitFor(() => expect(held.at(-1)).toBe(mask));
      cleanup();
    }
  });

  it.each([
    { name: 'the entity gallery', reader: READERS[2], overrides: { entities: { ash: { image: 'script' } } } },
    { name: 'the location backdrop', reader: READERS[0], overrides: { locations: { yard: { image: 'script' } } } },
    { name: 'a worn item', reader: READERS[3], overrides: { items: { worn: 'script' } } },
    { name: 'an Inventory item', reader: READERS[4], overrides: { items: { carried: 'script' } } },
  ])("a script's picture wins in $name", async ({ reader, overrides }) => {
    // Only the past turn holds the script's picture; the latest page is the control.
    for (const page of [1, 2]) {
      const options = stageOf(rained, page);
      options.world!.worldOverview!.mediaList = { script: { kind: 'image', name: 'Script', data: png('script') } } as never;
      options.turns![0].mediaOverrides = overrides as never;
      reader.show(options, rained);
      await waitFor(() => expect(answer(reader.pictures) === 'none').toBe(page === 1));
      expect(document.body.innerHTML.includes(png('script'))).toBe(page === 1);
      cleanup();
    }
  });
});

describe('the Traits tab on a past page', () => {
  const vow = (requires: TraitRequirement): Trait => ({ id: 'vow', name: 'Vow', modifiers: [], requires: [{ all: [requires] }] });
  const vigorHigh: TraitRequirement = { kind: 'stat', id: 'vigor', operator: '>', value: 50, owner: you, ...raw };
  const cyOath: TraitRequirement = { kind: 'trait', id: 'seal', name: 'Seal', owner: entityOwner('cy') };
  /** Page 1 of a playthrough whose characters hold their traits, with `id` picked. */
  const stageHeld = (row: Case, page: number, id: string, name: string, chosen: Record<string, string[]>) => {
    const options = withInScene(onTab(stageOf(row, page), 'traits'), id, name);
    const ownedTraits = Object.fromEntries(Object.entries(chosen).map(([owner, ids]) => [owner, { chosen: ids, disabled: [] }]));
    const seed = options.seed!;
    return { ...options, turns: options.turns!.map((turn) => ({ ...turn, ownedTraits })), seed: (g: Gameplay) => { seed(g); g.setOwnedTraits(ownedTraits); } };
  };
  const card = () => screen.getByRole('group', { name: 'Bo' });

  it('keeps the locks on the own rows of a character who was off then', () => {
    const row: Case = {
      name: '', rule: [], shows: [true, true], cast: [bo({ traits: [vow(vigorHigh)] })],
      past: { vigor: 10 }, latest: { weather: 'rain' },
    };
    rightPanel(stageHeld(row, 1, 'bo', 'Bo', { bo: ['vow'] }));
    expect(within(card()).getByText(/^Requires:/)).toBeInTheDocument();
  });

  it('does not let one who was off then read another who was off then', () => {
    const cy: Entity = { id: 'cy', name: 'Cy', locations: ['yard'], enabledWhen: WHEN_RAIN, traits: [{ id: 'seal', name: 'Seal', modifiers: [] }] };
    const row: Case = {
      name: '', rule: [], shows: [true, true], cast: [bo({ traits: [vow(cyOath)] }), cy], past: {}, latest: { weather: 'rain' },
    };
    rightPanel(stageHeld(row, 1, 'bo', 'Bo', { bo: ['vow'], cy: ['seal'] }));
    expect(within(card()).getByText(/^Requires:/)).toBeInTheDocument();
  });

  it('names the trait of a character off today on a stat breakdown line', () => {
    const drill: Trait = { id: 'drill', name: 'Drill', modifiers: [{ id: 'r1', kind: 'stat', statId: 'vigor', facet: 'max', amount: 5 }] };
    const row: Case = { name: '', rule: [], shows: [true, true], cast: [bo({ traits: [drill] })], past: { weather: 'rain' }, latest: {} };
    rightPanel(onTab(stageHeld(row, 1, 'bo', 'Bo', { bo: ['drill'] }), 'stats'));
    fireEvent.click(screen.getByText('Vigor'));
    expect(within(screen.getByRole('group', { name: /Vigor/ })).getByText('Drill')).toBeInTheDocument();
  });

  it('leaves the trait of a character off then out of the player\'s stat breakdown, and lists it once they are on', () => {
    const drill: Trait = { id: 'drill', name: 'Drill', modifiers: [{ id: 'r1', kind: 'stat', statId: 'vigor', facet: 'max', amount: 5 }] };
    const row: Case = { name: '', rule: [], shows: [true, true], cast: [bo({ traits: [drill] })], past: {}, latest: { weather: 'rain' } };
    const drillLines = [1, 2].map((page) => {
      rightPanel(onTab(stageHeld(row, page, 'bo', 'Bo', { bo: ['drill'] }), 'stats'));
      fireEvent.click(screen.getByText('Vigor'));
      const lines = within(screen.getByRole('group', { name: /Vigor/ })).queryAllByText('Drill').length;
      cleanup();
      return lines;
    });
    expect(drillLines).toEqual([0, 1]);
  });

  it('lists no character who is off today, whoever was on then', () => {
    const row: Case = { name: '', rule: [], shows: [true, true], cast: [bo()], past: { weather: 'rain' }, latest: {} };
    rightPanel(stageHeld(row, 1, 'bo', 'Bo', { bo: ['oath'] }));
    expect(screen.queryByRole('group', { name: 'Bo' })).toBeNull();
  });

  it.each([
    {
      name: 'a character off today, by a name that holds a placeholder', turn: { weather: 'rain' as const, oath: true }, latest: { oath: true },
      cast: [captainBo],
      line: 'Unlocked by: Captain Bo has Oath.',
    },
    {
      name: 'a library character deleted since', turn: { weather: 'rain' as const, oath: true, added: [libraryBo] },
      latest: { weather: 'rain' as const, oath: true }, cast: [], line: 'Unlocked by: Bo has Oath.',
    },
  ])('names $name in a lock line', ({ turn, latest, cast, line }) => {
    const row: Case = { name: '', rule: [boOath], shows: [true, false], cast, past: turn, latest };
    TRAITS_TAB.show(stageOf(row, 1), row);
    expect(lockLine()).toBe(line);
  });
});

describe('the Skills list on a past page', () => {
  const boOathGrant: Trait = { ...oath, modifiers: [{ id: 'g1', kind: 'skill', skillId: 'granted' }] };
  /** Page 1, on the Skills tab, with Bo listed beside Ash. */
  const show = (row: Case, skills: Skill[], ashSkills: string[], picked: 'bo' | 'ash' = 'bo') => {
    const listed = withInScene(stageOf(row, 1), 'bo', 'Bo');
    const seed = listed.seed!;
    const options = { ...listed, seed: (g: Gameplay) => { seed(g); g.setSelectedEntityId(picked); } };
    const entities = (options.world!.entities as Entity[]).map((entity) => (entity.id === 'ash' ? { ...entity, skills: ashSkills } : entity));
    rightPanel(onSkills({ ...options, world: { ...options.world, entities } }, skills));
  };

  it('lets a character who was off then read their own trait, and no one else read it (D8)', () => {
    const row: Case = {
      name: '', rule: [], shows: [true, true], cast: [bo({ traits: [boOathGrant], skills: ['own'] })],
      past: { oath: true }, latest: { weather: 'rain', oath: true },
    };
    const skills = [skill('probe', 'Probe', boOath), skill('own', 'Own', boOath), skill('theirs', 'Theirs', boOath), skill('granted', 'Granted')];
    show(row, skills, ['theirs']);
    expect(skillLines('Your Skills')).toEqual(['ProbeRequires: Bo has Oath.']);
    // The trait grant of one who was off then still lists.
    expect(skillLines('Bo Skills')).toEqual(['Own', 'Granted']);
    cleanup();
    show(row, skills, ['theirs'], 'ash');
    expect(skillLines('Ash Skills')).toEqual(['TheirsRequires: Bo has Oath.']);
  });

  const unnamedOnBoth = 'a missing entity has Oath.';

  it.each([
    { name: 'off then and on today', latest: { weather: 'rain' as const, oath: true }, said: 'Captain Bo has Oath.' },
    { name: 'off on both', latest: { oath: true }, said: unnamedOnBoth },
  ])('names one $name on a Skill and a trait lock line only as far as today does', ({ latest, said }) => {
    const row: Case = { name: '', rule: [boOath], shows: [false, false], cast: [captainBo], past: { oath: true }, latest };
    rightPanel(onSkills(stageOf(row, 1), [skill('probe', 'Probe', boOath)]));
    expect(skillLines('Your Skills')).toEqual([`ProbeRequires: ${said}`]);
    cleanup();
    TRAITS_TAB.show(stageOf(row, 1), row);
    expect(lockLine()).toBe(`Requires: ${said}`);
  });

  // The editor stores no name on a Condition, so the words come from the character as they are today.
  const unstored = (kind: 'trait' | 'group', id: string, not?: true): TraitRequirement => ({ kind, id, owner: entityOwner('bo'), ...(not && { not }) });
  const RANK = [{ id: 'rank', name: 'Rank', values: [{ id: 'v1', text: 'Captain' }] }];

  it.each([
    { name: 'a trait', who: bo(), req: unstored('trait', 'oath'), tab: 'Requires: Bo has Oath.', reason: 'Requires: Bo has Oath.' },
    { name: 'a trait they must not have', who: bo(), req: unstored('trait', 'oath', true), tab: "Requires: Bo doesn't have Oath.", reason: "Requires: Bo doesn't have Oath." },
    {
      name: 'a trait whose name holds a placeholder', who: bo({ placeholders: RANK, traits: [{ ...oath, name: '{{ph:rank:world:p1}} Oath' }] }),
      req: unstored('trait', 'oath'), tab: 'Requires: Bo has Captain Oath.', reason: 'Requires: Bo has Captain Oath.',
    },
    {
      name: 'a trait group', who: bo({ traits: [{ ...oath, groupId: 'vows' }], traitGroups: [{ id: 'vows', name: 'Vows', parentId: null }] } as Partial<Entity>),
      req: unstored('group', 'vows'), tab: 'Requires: Bo has a trait in Vows.', reason: 'Requires: Bo has a trait in Vows.',
    },
    { name: 'a stat', who: bo(), req: { ...boGrit, operator: '<' } as TraitRequirement, tab: "Requires: Bo's Grit is below 50.", reason: "Requires: Bo's Grit is below 50." },
    { name: 'a Hidden trait, unnamed', who: bo({ traits: [{ ...oath, mode: 'hidden' }] }), req: unstored('trait', 'oath'), tab: 'Locked', reason: 'Requirements not met' },
  ])('reads $name of a character off then and on today, and keeps the lock (D12)', ({ who, req, tab, reason }) => {
    // On page 2 the character is on without the trait, which is the wording to match.
    const row: Case = { name: '', rule: [req], shows: [false, false], cast: [who], past: {}, latest: { weather: 'rain', oath: 'not' in req } };
    for (const page of [1, 2]) {
      TRAITS_TAB.show(stageOf(row, page), row);
      expect(lockLine()).toBe(tab);
      cleanup();
      rightPanel(onSkills(stageOf(row, page), [skill('probe', 'Probe', req)]));
      expect(skillLines('Your Skills')).toEqual([`Probe${reason}`]);
      cleanup();
    }
  });

  it('names a character off today by a name that holds a placeholder', () => {
    const row: Case = { name: '', rule: [], shows: [true, false], cast: [captainBo], past: { weather: 'rain' }, latest: { oath: true } };
    rightPanel(onSkills(stageOf(row, 1), [skill('probe', 'Probe', boOath)]));
    expect(skillLines('Your Skills')).toEqual(['ProbeRequires: Captain Bo has Oath.']);
  });

  it('names a persona who was off then on a playing-as lock line', () => {
    const asBo: TraitRequirement = { kind: 'playingAs', id: 'bo' };
    const row: Case = { name: '', rule: [asBo], shows: [false, false], cast: [{ ...captainBo, persona: true }], past: {}, latest: { weather: 'rain' } };
    TRAITS_TAB.show(stageOf(row, 1), row);
    expect(lockLine()).toContain('Captain Bo');
  });

  it('lets a character with no traits, off then, read themselves by name (D8)', () => {
    const boKey: TraitRequirement = { kind: 'item', id: 'key', status: 'owned', owner: entityOwner('bo') };
    const held = instance('bo-key', 'key', entityOwner('bo'));
    const row: Case = {
      name: '', rule: [], shows: [true, true], cast: [bo({ traits: [], skills: ['own'] })],
      past: { items: [held] }, latest: { weather: 'rain' },
    };
    show(row, [skill('own', 'Own', boKey), skill('theirs', 'Theirs', boKey)], ['theirs']);
    expect(skillLines('Bo Skills')).toEqual(['Own']);
    cleanup();
    show(row, [skill('own', 'Own', boKey), skill('theirs', 'Theirs', boKey)], ['theirs'], 'ash');
    expect(skillLines('Ash Skills')).toEqual(['TheirsRequires: Bo owns Key.']);
  });
});
