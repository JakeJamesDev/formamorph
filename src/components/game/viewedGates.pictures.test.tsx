import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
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
import type { Entity, ItemInstance, Stat, Trait, TraitRequirement, World } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
vi.mock('@/views/ModelViewer', () => ({ default: () => <div /> }));

// The Viewed Gates table: one world, two turns, and the answer each page owes, run against every picture reader.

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
  grit?: number;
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
}

const owns = (status: 'owned' | 'equipped' = 'owned'): TraitRequirement => ({ kind: 'item', id: 'key', status, owner: you });
const ashHurt: TraitRequirement = { kind: 'stat', id: 'health', operator: '<', value: 20, owner: entityOwner('ash'), ...raw };
const gatedHealth: Stat[] = [{ ...health, enabledWhen: WHEN_RAIN } as Stat];
const gatedGrit = { ...grit, enabledWhen: WHEN_RAIN } as Stat;
const boGrit: TraitRequirement = { kind: 'stat', id: 'grit', operator: '>', value: 50, owner: entityOwner('bo'), ...raw };
const boOath: TraitRequirement = { kind: 'trait', id: 'oath', name: 'Oath', owner: entityOwner('bo') };
const libraryBo = bo({ locations: [] });
/** Bo with no gate of their own, so only the stat's gate moves. */
const boUngated = bo({ stats: [gatedGrit], enabledWhen: undefined });

const CASES: Case[] = [
  { name: 'an owned item', rule: [owns()], past: { items: [key()] }, latest: {}, shows: [true, false] },
  { name: 'a worn item', rule: [owns('equipped')], past: { items: [key(true)] }, latest: { items: [key()] }, shows: [true, false] },
  { name: 'a player stat', rule: [{ kind: 'stat', id: 'vigor', operator: '>', value: 50, owner: you, ...raw }], past: {}, latest: { vigor: 10 }, shows: [true, false] },
  { name: 'an entity stat', rule: [ashHurt], past: { health: 10 }, latest: {}, shows: [true, false] },
  { name: 'the time of day', rule: [{ kind: 'time', dayparts: ['morning'] }], past: {}, latest: { gameTime: 11 }, shows: [true, false] },
  { name: 'the weather', rule: [{ kind: 'weather', kinds: ['rain'] }], past: { weather: 'rain' }, latest: {}, shows: [true, false] },
  { name: 'a World Option', rule: [{ kind: 'option', id: 'zeal', operator: '>', value: 5 }], past: { zeal: 9 }, latest: { zeal: 1 }, shows: [true, false] },
  {
    name: 'a stat switched off on the latest page', rule: [ashHurt], ashStats: gatedHealth,
    past: { health: 10, weather: 'rain' }, latest: { health: 10 }, shows: [true, false],
  },
  {
    name: 'a stat switched off on the past page', rule: [ashHurt], ashStats: gatedHealth,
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
    name: 'a gated stat of a library character, world with no gated stat', rule: [boGrit],
    past: { weather: 'rain', added: [boUngated] },
    latest: { added: [boUngated] }, shows: [true, false],
  },
  {
    name: 'a gated stat of a library character, world with a gated stat', rule: [boGrit], worldStats: [{ ...vigor, enabledWhen: WHEN_RAIN } as Stat],
    past: { added: [boUngated] },
    latest: { weather: 'rain', added: [boUngated] }, shows: [false, true],
  },
  {
    name: 'a gated stat of a character met in play, world with no gated stat', rule: [boGrit],
    past: { weather: 'rain', met: [boUngated] }, latest: { met: [boUngated] }, shows: [true, false],
  },
  {
    name: 'a gated stat of a character met in play, world with a gated stat', rule: [boGrit], worldStats: [{ ...vigor, enabledWhen: WHEN_RAIN } as Stat],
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
    entityStats: { ash: [{ ...health, value: turn.health ?? 90 }], bo: [{ ...grit, value: turn.grit ?? 90 }] },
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
  /** The card takes the current turn on every page. */
  current?: true;
  /** The picture is an Item Instance's, so a page with no recorded items has none. */
  ofItem?: true;
  show: (options: PanelHarnessOptions) => void;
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

afterEach(() => { cleanup(); localStorage.clear(); });

describe.each(READERS)('$name reads the turn its page holds', (reader) => {
  it.each(CASES)('$name', async (row) => {
    const answers: string[] = [];
    for (const [page, turn] of [[1, row.past], [2, row.latest]] as const) {
      reader.show(stageOf(row, page));
      const undrawn = reader.ofItem && turn.noItems;
      if (!undrawn) await waitFor(() => expect(answer(reader.pictures)).not.toBe('none'));
      answers.push(answer(reader.pictures));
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
      reader.show(options);
      await waitFor(() => expect(answer(reader.pictures) === 'none').toBe(page === 1));
      expect(document.body.innerHTML.includes(png('script'))).toBe(page === 1);
      cleanup();
    }
  });
});
