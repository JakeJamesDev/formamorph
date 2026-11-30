import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Hint, Meta } from '@/components/ui/typography';
import { CollapsingTabsList } from '@/components/ui/collapsing-tabs-list';
import { EffectIcon, ItemIcon, LocationIcon, StatIcon, TraitIcon } from '@/lib/elementIcons';
import { bodySlots, parseBodies } from '@/lib/bodies';
import { useDevRoute } from '@/lib/devRouter';
import { useTheme } from '@/components/theme-provider';
import { InventoryTab } from '@/components/game/InventoryTab';
import { PanelOwnerCard, PanelSubheader } from '@/components/game/PanelOwnerCard';
import { StatRow } from '@/components/game/StatRow';
import { TraitsTab } from '@/components/game/TraitsTab';
import { EffectsTab, type EffectsOwner } from '@/components/game/modifiers/EffectsTab';
import { BodySourceLine } from '@/components/game/modifiers/SourceLines';
import { ChangeList } from '@/components/game/modifiers/ChangeList';
import type {
  BodySourceView, ChangeView, ModifierCalloutView, StatBreakdownView, TraitSourceView,
} from '@/components/game/modifiers/types';
import type { OwnerId } from '@/lib/scope';
import type { Body, Item, ItemInstance, PlayerStat, Slot, Trait, TraitGroup, TraitsPanelView } from '@/types';
import { MODIFIER_DISPLAY_STATES, type ModifierDisplayState } from './modifierDisplayStates';

const STATE_LABELS: Record<ModifierDisplayState, string> = {
  breakdown: 'Stat Breakdown',
  traitSources: 'Trait Sources',
  bodySource: 'Body Source',
  effects: 'Effects Tab',
  effectsEmpty: 'No Effects',
  calloutItem: 'Item Callout',
  calloutScript: 'Script Callout',
};

const TAB_OF: Record<ModifierDisplayState, string> = {
  breakdown: 'stats', traitSources: 'traits', bodySource: 'inventory', effects: 'effects', effectsEmpty: 'effects',
  calloutItem: 'stats', calloutScript: 'stats',
};
const STATE_OF_TAB: Record<string, ModifierDisplayState> = { stats: 'breakdown', traits: 'traitSources', effects: 'effects', inventory: 'bodySource' };
const STATUS_TABS = [
  { value: 'stats', icon: StatIcon, label: 'Stats' },
  { value: 'traits', icon: TraitIcon, label: 'Traits' },
  { value: 'effects', icon: EffectIcon, label: 'Effects' },
  { value: 'inventory', icon: ItemIcon, label: 'Inventory' },
  { value: 'location', icon: LocationIcon, label: 'Location' },
];

const held = { kind: 'held' } as const;
const left = (hoursLeft: number) => ({ kind: 'timed', hoursLeft }) as const;
const permanent = { kind: 'permanent' } as const;
const from = (name: string | null) => ({ name });
const HIDDEN = { name: null, hidden: true };

const stat = (id: string, name: string, value: number, max: number): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max, regen: 0, descriptors: [], value });

/** One holder's fixture: its stats, each stat's breakdown, and its traits. */
interface Holder {
  ownerName: string | null;
  stats: { stat: PlayerStat; breakdown: StatBreakdownView }[];
}

const PLAYER: Holder = {
  ownerName: null,
  stats: [
    { stat: stat('health', 'Health', 62, 110), breakdown: { base: 62, facets: {
      max: [{ key: 'ring', source: from('Ring of Vigor'), amount: 10, time: held }],
      regen: [
        { key: 'poison-1', source: from('Poison'), amount: -1, time: left(70 / 60) },
        { key: 'poison-2', source: from('Poison'), amount: -1, time: left(2.5) },
      ],
    } } },
    { stat: stat('strength', 'Strength', 14, 20), breakdown: { base: 9, facets: { value: [
      { key: 'sword', source: from('Greatsword'), amount: 2, time: held },
      { key: 'might', source: from('Potion of Might'), amount: 5, time: left(7 + 40 / 60) },
      { key: 'hex', source: HIDDEN, amount: -3, time: left(3) },
      // A hidden Item Instance goes by the log's name.
      { key: 'hidden-item', source: from('An item'), amount: 1, time: held },
    ] } } },
    { stat: stat('morale', 'Morale', 40, 50), breakdown: { base: 40, facets: {} } },
  ],
};

const MIRA: Holder = {
  ownerName: 'Mira',
  stats: [
    { stat: stat('health', 'Health', 30, 40), breakdown: { base: 25, facets: {
      value: [{ key: 'dawn', source: from('Blessing of Dawn'), amount: 5, time: permanent }],
      regen: [{ key: 'snake', source: from('Snakebite'), amount: -2, time: left(50 / 60) }],
    } } },
    { stat: stat('stamina', 'Stamina', 22, 30), breakdown: { base: 22, facets: {} } },
    { stat: stat('morale', 'Morale', 17, 50), breakdown: { base: 17, facets: {} } },
  ],
};

const OPEN_BREAKDOWN: Record<string, string> = { player: 'strength', mira: 'health' };
const CALLOUTS: Partial<Record<ModifierDisplayState, Record<string, { statId: string; view: ModifierCalloutView }>>> = {
  calloutItem: {
    player: { statId: 'health', view: { key: 'tonic', source: from('Healing Tonic'), change: '+12 Health' } },
    mira: { statId: 'stamina', view: { key: 'draught', source: from('Courier’s Draught'), change: '+8 Stamina' } },
  },
  calloutScript: {
    // The script's owner names the change; a world-level script names none.
    player: { statId: 'morale', view: { key: 'coin', source: from('Lucky Coin'), change: '+5 Morale' } },
    mira: { statId: 'morale', view: { key: 'world', source: from(null), change: '-3 Morale' } },
  },
};

const trait = (id: string, name: string, groupId: string, over: Partial<Trait> = {}): Trait =>
  ({ id, name, groupId, modifiers: [], ...over });
const TRAIT_GROUPS: Record<string, TraitGroup[]> = {
  player: [{ id: 'heritage', name: 'Heritage', parentId: null }],
  mira: [{ id: 'mira', name: 'Mira', parentId: null }],
};
const TRAITS: Record<string, Trait[]> = {
  player: [
    trait('lycan', 'Lycanthropy', 'heritage', {
      playerDescription: 'Your blood answers the moon.',
      modifiers: [{ id: 'r0', kind: 'stat', statId: 'strength', facet: 'max', amount: 2 }],
    }),
    trait('night', 'Night Vision', 'heritage', { playerDescription: 'You see clearly in the dark.' }),
    trait('stubborn', 'Stubborn', 'heritage', { playerDescription: 'You hold your ground.', playerToggle: true }),
  ],
  mira: [trait('warded', 'Warded', 'mira', { playerDescription: 'A faint light turns blows aside.' })],
};
const TRAIT_SOURCES: Record<string, Record<string, TraitSourceView[]>> = {
  player: {
    lycan: [
      { key: 'pelt', source: from('Wolf Pelt'), time: held },
      { key: 'curse', source: from('Moonlit Curse'), time: left(6) },
    ],
    night: [{ key: 'curse', source: from('Moonlit Curse'), time: left(6) }],
  },
  mira: { warded: [{ key: 'dawn', source: from('Blessing of Dawn'), time: permanent }] },
};
const TRAIT_STATS = [{ id: 'strength', name: 'Strength' }, { id: 'health', name: 'Health' }];
const EXPANDED: Record<string, string> = { player: '/lycan', mira: 'mira/warded' };

const SLOTS: Slot[] = [{ id: 'hand', name: 'Main Hand' }, { id: 'off-hand', name: 'Off Hand' }];
const BODIES: Body[] = parseBodies([{
  id: 'wolf', name: 'Wolf Form', backdrop: { kind: 'humanoid' }, aspect: 0.5,
  entries: [
    { slotId: 'hand', boxes: [{ x: 0.02, y: 0.3725, w: 0.26, h: 0.26 }] },
    { slotId: 'off-hand', boxes: [{ x: 0.72, y: 0.3725, w: 0.26, h: 0.26 }] },
  ],
}]);
const BODY_SLOTS = bodySlots(BODIES[0], SLOTS);
const ITEMS: Item[] = [{ id: 'pelt', name: 'Wolf Pelt', modifiers: [], equipRequires: [], stackable: false, slotRule: { mode: 'either', slotIds: ['hand'] } }];
const INSTANCES: ItemInstance[] = [
  { id: 'p', item: { kind: 'item', itemId: 'pelt' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible', equipped: { slotId: 'hand', order: 1 } },
];
const BODY_SOURCE: Record<string, BodySourceView> = {
  player: { bodyName: 'Wolf Form', source: from('Moonlit Curse'), time: left(6) },
  mira: { bodyName: 'Stone Form', source: HIDDEN, time: left(2) },
};

const EFFECTS: Record<string, EffectsOwner> = {
  // Each row matches the breakdowns, trait sources and Body line above; the Hex is Hidden, so it is not listed.
  // Mira's first row starts open and the player's start closed, so the frame shows both.
  player: { key: 'player', ownerName: null, rows: [
    { key: 'poison', name: 'Poison', description: 'Venom in your blood drains your health.', time: left(70 / 60), copies: 2,
      changes: [{ key: 'regen', kind: 'stat', statName: 'Health', facet: 'regen', amount: -2 }] },
    { key: 'curse', name: 'Moonlit Curse', description: 'The moon pulls at your shape until the curse runs out.', time: left(6), copies: 1,
      changes: [
        { key: 'lycan', kind: 'trait', traitName: 'Lycanthropy' },
        { key: 'night', kind: 'trait', traitName: 'Night Vision' },
        { key: 'body', kind: 'body', bodyName: 'Wolf Form' },
      ] },
  ] },
  mira: { key: 'mira', ownerName: 'Mira', defaultExpanded: ['dawn'], rows: [
    { key: 'dawn', name: 'Blessing of Dawn', description: 'The dawn priests’ blessing.', time: permanent, copies: 1,
      changes: [{ key: 'health', kind: 'stat', statName: 'Health', facet: 'value', amount: 5 }, { key: 'warded', kind: 'trait', traitName: 'Warded' }] },
    { key: 'snake', name: 'Snakebite', description: 'A bite that slows healing.', time: left(50 / 60), copies: 1,
      changes: [{ key: 'regen', kind: 'stat', statName: 'Health', facet: 'regen', amount: -2 }] },
  ] },
};

const NO_TRAIT_VIEW = (expanded: string): TraitsPanelView => ({
  query: '', keys: null, open: new Set(), openDisabled: new Set(), expanded: new Set([expanded]),
});

/** One side panel with the status tab strip over the chosen tab. */
function Panel({ state, label, onState, children }: { state: ModifierDisplayState; label: string; onState: (next: ModifierDisplayState) => void; children: ReactNode }) {
  const go = (tab: string) => { const next = STATE_OF_TAB[tab]; if (next) onState(next); };
  return (
    <section aria-label={label} className="flex h-[36rem] w-full max-w-[20rem] flex-col gap-2 rounded-lg border border-border bg-card p-2">
      <Tabs value={TAB_OF[state]} onValueChange={go}>
        <CollapsingTabsList aria-label="Status" value={TAB_OF[state]} tabs={STATUS_TABS} />
      </Tabs>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

function HolderPanel({ id, holder, state, onState }: { id: 'player' | 'mira'; holder: Holder; state: ModifierDisplayState; onState: (next: ModifierDisplayState) => void }) {
  const [traitView, setTraitView] = useState<TraitsPanelView>(() => NO_TRAIT_VIEW(EXPANDED[id]));
  const label = holder.ownerName ?? 'You';
  const tab = TAB_OF[state];
  const callout = CALLOUTS[state]?.[id];
  return (
    <Panel state={state} label={`${label} panel`} onState={onState}>
      {tab === 'stats' && (
        <PanelOwnerCard name={label} entity you={false}>
          {holder.stats.map(({ stat: s, breakdown }) => (
            <StatRow
              key={`${state}-${s.id}`}
              stat={s} change={0} barDelta={0} draining={false} page={0} isViewingPast={false} snap fading={false}
              editable={false} reserveDescriptorLine={false} onCommitValue={() => undefined}
              breakdown={{ view: breakdown, defaultOpen: state === 'breakdown' && OPEN_BREAKDOWN[id] === s.id }}
              callout={callout?.statId === s.id ? { view: callout.view, hold: true } : undefined}
            />
          ))}
        </PanelOwnerCard>
      )}
      {tab === 'traits' && (
        <TraitsTab
          traits={TRAITS[id]}
          groups={TRAIT_GROUPS[id]}
          entityNodes={id === 'mira' ? new Map([['mira', { name: 'Mira' }]]) : undefined}
          stats={TRAIT_STATS}
          isOff={(traitId: string) => traitId === 'stubborn'}
          readOnly={false}
          onToggleTrait={() => undefined}
          resolveTraitText={(_trait: Trait, text: string) => text}
          view={traitView}
          setView={setTraitView}
          sourcesOf={(traitId: string, _owner: OwnerId) => TRAIT_SOURCES[id][traitId] ?? []}
        />
      )}
      {tab === 'inventory' && id === 'mira' && (
        // An entity shows no figure: its Equipped list sits under the Body line, headed as the player's is.
        <PanelOwnerCard name={label} entity>
          <BodySourceLine view={BODY_SOURCE.mira} />
          <PanelSubheader>Equipped</PanelSubheader>
          <p className="px-1 py-1 text-label">Gargoyle Charm <Meta>Neck</Meta></p>
        </PanelOwnerCard>
      )}
      {tab === 'inventory' && id === 'player' && (
        <InventoryTab
          ownerName={holder.ownerName}
          instances={INSTANCES}
          lying={[]}
          items={ITEMS}
          body={BODIES[0]}
          bodySource={BODY_SOURCE[id]}
          slots={BODY_SLOTS}
          worldSlots={SLOTS}
          present={[]}
          locationId="room"
          locationName="Sample Room"
          disabled={false}
          resolveText={(text) => text}
          onOps={() => undefined}
        />
      )}
      {tab === 'effects' && <EffectsTab owners={[state === 'effectsEmpty' ? { ...EFFECTS[id], rows: [] } : EFFECTS[id]]} />}
    </Panel>
  );
}

/** One Option's changes on many characters, as the Enter World screen lists them. */
const GROUPED_CHANGES: ChangeView[] = [
  ...['Roxanne', 'Coco', 'Clementine', 'Mira', 'Sol', 'Dawn', 'Ivy', 'Fern', 'Opal'].map((owner): ChangeView => (
    { key: `aff-${owner}`, kind: 'stat', statName: 'Affection', facet: 'value', amount: 70, owner })),
  { key: 'aff-wren', kind: 'stat', statName: 'Affection', facet: 'value', amount: 40, owner: 'Wren' },
];

const routedState = (tab: string | undefined): ModifierDisplayState | null =>
  ((MODIFIER_DISPLAY_STATES as readonly string[]).includes(tab ?? '') ? tab as ModifierDisplayState : null);

/** The player's and an entity's side panel on fixture data, in one chosen state. `#dev?modal=modifierDisplay&tab=<state>` opens a state. */
export function ModifierDisplayReference() {
  const route = useDevRoute();
  const { theme, setTheme } = useTheme();
  const fromRoute = route?.modal === 'modifierDisplay' ? routedState(route.tab) : null;
  const [state, setState] = useState<ModifierDisplayState>(fromRoute ?? 'breakdown');
  useEffect(() => { if (fromRoute) setState(fromRoute); }, [fromRoute]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Modifier Display</CardTitle>
        <CardDescription>Shows what acts on the player and an entity, on sample data.</CardDescription>
        <Hint as="ul" className="list-disc space-y-1 pl-5">
          <li>Hover over a stat, or select it, for its breakdown: Base, then each source with its time left and amount. Max, Min and Regen show only when something changes them.</li>
          <li>The breakdown floats and lets the mouse through, so moving down the list opens each row in turn. Selecting a row keeps its breakdown open.</li>
          <li>An expanded trait lists what grants it under <strong>From</strong>, then what it changes.</li>
          <li>The Body line names the Body, what set it and its time left.</li>
          <li><strong>Effects</strong> lists named Effects. Expand one for what it changes.</li>
          <li>A callout over the touched row names what just applied, then fades.</li>
          <li>The same change on several characters is one line that names them. Past six names, <strong>+N more</strong> shows the rest.</li>
        </Hint>
        <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label="States">
          {MODIFIER_DISPLAY_STATES.map((s) => (
            <Button key={s} size="sm" variant={s === state ? 'default' : 'outline'} aria-pressed={s === state} onClick={() => setState(s)}>
              {STATE_LABELS[s]}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>Switch Theme</Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap items-start gap-4">
        <HolderPanel key={`player-${state}`} id="player" holder={PLAYER} state={state} onState={setState} />
        <HolderPanel key={`mira-${state}`} id="mira" holder={MIRA} state={state} onState={setState} />
        <section aria-label="Grouped Changes" className="w-72 rounded-md border p-3">
          <p className="mb-1 text-label font-medium">Pokémon Master</p>
          <ChangeList label="Pokémon Master changes" changes={GROUPED_CHANGES} />
        </section>
      </CardContent>
    </Card>
  );
}
