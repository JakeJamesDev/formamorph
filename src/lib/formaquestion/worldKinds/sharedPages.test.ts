// The World details and Equipment pages, exact text, from filled and empty worlds.
import { describe, expect, it } from 'vitest';
import editorCatalog from '@/i18n/locales/en/editor.json';
import gameCatalog from '@/i18n/locales/en/game.json';
import type { WorldOverview } from '@/types';
import type { WorldItemKind } from '../helpWorldSource';
import { buildWorldIndex } from '../worldIndex';
import { UNNAMED_BODY_LABEL, UNNAMED_CURRENCY_LABEL } from './equipmentFields';
import { NOT_SET_WORD, START_PERSONA_WORDS, WORLD_DETAILS_TABS } from './worldDetailsFields';
import type { WorldIndexInput } from './worldLists';

const overview = (patch: Partial<WorldOverview> = {}): WorldOverview =>
  ({ name: 'Sedge', description: '', author: 'A Writer', thumbnail: null, bgm: null, systemPrompt: '', tags: [], ...patch });

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput =>
  ({ worldOverview: overview(), locations: [], entities: [], stats: [], traits: [], dictionaries: [], ...patch });

const pageOf = (input: WorldIndexInput, worldKind: WorldItemKind): string =>
  buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind, id: worldKind, name: '' }).map((section) => section.markdown).join('\n\n');

describe('the World details page', () => {
  it('holds each detail under the tab that edits it, and no prompt or author', () => {
    const input = world({
      worldOverview: overview({
        description: 'A fen town.', tags: ['fen', 'mystery'], readme: 'Keep a lamp lit.', introReadme: 'You arrive at dusk.',
        systemPrompt: 'Narrate the fen.', promptOverrides: { systemPrompt: 'Speak in fog.' },
        weather: { allowed: ['clear', 'rain'], defaultWeather: 'rain' }, startPersona: { source: 'world', entityId: 'mara' }, defaultTime: 'dawn',
        openings: [{ id: 'o1', name: 'Gate', text: 'The gate is shut.', kind: 'narration' }],
      }),
      entities: [{ id: 'mara', name: 'Mara', persona: true }],
    });
    expect(pageOf(input, 'details')).toBe([
      '# World Details\n\nWorld',
      '### Details\nWorld Name: Sedge · Tags: fen, mystery · Starting Persona: Mara · Allowed Weather: Clear or Rain · Default Weather: Rain',
      '**Player-Facing Description:** A fen town.',
      '**Introduction Readme:** You arrive at dusk.',
      '**Gameplay Readme:** Keep a lamp lit.',
      '### Openings\nDefault Time: Dawn',
      '**Gate** · Narration · Time: World Default · Weather: World Default · Weight: 1\nThe gate is shut.',
    ].join('\n\n'));
  });

  it('reads the unset choices as the editor shows them', () => {
    expect(pageOf(world({ worldOverview: overview({ name: '' }) }), 'details')).toBe(
      '# World Details\n\nWorld\n\n### Details\nStarting Persona: Player\'s Default · Allowed Weather: Clear\n\n### Openings\nDefault Time: Not Set',
    );
  });

  it.each([
    ['none, with no Custom Persona', { source: 'none' as const }, {}, 'None'],
    ['none, with a Custom Persona', { source: 'none' as const }, { customPersona: true }, 'Own Self'],
    ['a pick that is not a persona', { source: 'world' as const, entityId: 'mara' }, {}, "Player's Default"],
  ])('names the starting persona: %s', (_, startPersona, mark, shown) => {
    const input = world({ worldOverview: overview({ startPersona }), entities: [{ id: 'mara', name: 'Own Self', ...mark }] });
    expect(pageOf(input, 'details')).toContain(`Starting Persona: ${shown} ·`);
  });

  it("uses the editor's words and tab names", () => {
    const { worldOverviewManager, openingsPanel } = editorCatalog;
    expect(START_PERSONA_WORDS).toEqual({
      player: worldOverviewManager.playersDefault, custom: worldOverviewManager.customPersona, none: worldOverviewManager.none, unnamed: worldOverviewManager.unnamed,
    });
    expect(NOT_SET_WORD).toBe(openingsPanel.notSet);
    expect(WORLD_DETAILS_TABS.map(({ label }) => label)).toEqual([gameCatalog.editorTabs.overview.details, gameCatalog.editorTabs.worldEditor.openings]);
  });
});

describe('the Equipment page', () => {
  const equipped = world({
    slots: [{ id: 'head', name: 'Head' }, { id: 'hand', name: 'Hand' }],
    bodies: [
      { id: 'b1', name: 'Human', entries: [{ slotId: 'head', boxes: [] }, { slotId: 'hand', capacity: 2, boxes: [] }], backdrop: { kind: 'humanoid' }, aspect: 1 },
      { id: 'b2', name: '', entries: [], backdrop: { kind: 'plain' }, aspect: 1 },
    ],
    stats: [{ id: 'gold', name: 'Money', type: 'number', min: 0, max: 100, regen: 0, description: '', descriptors: [] }],
    currencies: [
      { id: 'c1', name: 'Crowns', backing: { kind: 'stat', statId: 'gold' } },
      { id: 'c2', name: 'Shells', backing: { kind: 'items', items: [{ itemId: 'shell', worth: 1 }, { itemId: 'pearl', worth: 50 }] } },
      { id: 'c3', name: '', backing: { kind: 'name' } },
    ],
    items: [
      { id: 'shell', name: 'Shell', modifiers: [], equipRequires: [] },
      { id: 'pearl', name: 'Pearl', modifiers: [], equipRequires: [] },
      { id: 'hat', name: 'Hat', modifiers: [], equipRequires: [], slotRule: { mode: 'all', slotIds: ['head'] } },
    ],
    placements: [
      { id: 'p1', where: { kind: 'you' }, quantity: 1, equipped: true, source: { kind: 'item', itemId: 'hat' } },
      { id: 'p2', where: { kind: 'you' }, quantity: 3, hidden: true, source: { kind: 'item', itemId: 'shell' } },
    ],
  });

  it('holds every slot, Body with its capacity, Currency with its backing, and the starting items of the player', () => {
    expect(pageOf(equipped, 'equipment')).toBe([
      '# Equipment',
      '**Slots:**\n- Head\n- Hand',
      '**Bodies:**\n- Human (Default): Head ×1, Hand ×2\n- Unnamed Body: no slots',
      '**Currencies:**\n- Crowns (Default): held by the stat Money\n- Shells: held as items: Shell worth 1, Pearl worth 50\n- Currency: a name only, nothing holds it',
      '**Starting Items:**\n- Hat: 1 (Equipped)\n- Shell: 3 (Hidden)',
    ].join('\n\n'));
  });

  it('reads none for each empty list', () => {
    expect(pageOf(world(), 'equipment')).toBe('# Equipment\n\n**Slots:** none\n\n**Bodies:** none\n\n**Currencies:** none\n\n**Starting Items:** none');
  });

  it("names a row with no name as the editor does", () => {
    expect(UNNAMED_BODY_LABEL).toBe(gameCatalog.bodies.unnamedBody);
    expect(UNNAMED_CURRENCY_LABEL).toBe(editorCatalog.currenciesEditor.unnamed);
  });
});
