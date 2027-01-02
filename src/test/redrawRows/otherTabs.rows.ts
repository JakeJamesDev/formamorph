import { act, fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';
import { newBody } from '@/lib/bodyLayout';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { blankTool } from '@/lib/tools/toolDraft';
import { blankOption } from '@/lib/worldOptions';
import { passTime } from '@/test/fakeClock';
import { mediaFixtureWorld } from '@/test/mediaFixture';
import type { Layout, RedrawRow } from '@/test/redraws';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** World Details, Dictionaries, Placeholders, Media, Scripts, Tools, Openings and Options: edits and delete confirms. */

// The second Placeholder is the first one's own, so a delete of the first asks.
const OWNED = encodePlaceholderToken({ id: 'pb', mode: 'world', placementId: 'v-pb' });
const WORLD = benchEditorWorld({
  dictionaries: [{ id: 'a', name: 'First Book', enabled: true, entries: [] }],
  placeholders: [
    { id: 'pa', name: 'First Placeholder', values: [{ id: 'v', text: OWNED }] },
    { id: 'pb', name: 'Owned Placeholder', ownerId: 'pa', values: [{ id: 'w', text: 'ash' }] },
  ],
  scripts: [{ id: 'a', name: 'First Script', timing: 'after', code: 'return 1;' }],
  tools: [{ ...blankTool('ta'), name: 'first_tool' }],
  options: [blankOption('choice', 'oa', 'First Option', () => 'oa-c')],
  locations: [{ id: 'first', name: 'First Place', isStarting: true, openings: [{ id: 'op', name: 'First Opening', text: '', kind: 'action' }] }],
  entities: [],
  // Only the slices these rows read; the loader fills in the rest.
} as unknown as Partial<World>);

const open = async (tab: RegExp, name?: string) => {
  openEditorTab(tab);
  await passTime(2000);
  if (name) fireEvent.click(screen.getAllByText(name)[0]);
  await passTime(2000);
};

interface Tab {
  label: string;
  tab: RegExp;
  name?: string;
  world?: World;
  edit?: boolean;
  /** Opens the item on a tab whose rows are not picked by name. */
  pick?: () => void;
  /** A write to a list the tab does not show. Bodies when absent. */
  write?: (game: Parameters<RedrawRow['act']>[1]) => void;
  /** A field of the open item, and the parts a letter typed in it draws again. */
  typing?: { field: () => HTMLElement; redraws: (layout: Layout) => readonly string[] };
}

const value = (text: string) => () => screen.getByDisplayValue(new RegExp(`^${text}`));

// The bench scans every list, `linking host` reads the overview stamp and the lists, and the pill reads the History.
const SHOWN = ['bench run', 'linking host', 'history pill'];
/** An open tab's own parts. Mobile's pushed detail covers the toolbar. */
const panel = (part: string, layout: Layout) => [`${part} list`, `${part} detail`, ...(layout === 'desktop' ? [`${part} toolbar`] : [])];

const TABS: Tab[] = [
  { label: 'Overview', tab: /Overview/, typing: { field: () => document.getElementById('worldName')!, redraws: (layout) => [...SHOWN, 'overview form', 'world details', ...(layout === 'desktop' ? ['app bar'] : [])] } },
  { label: 'Dictionary', tab: /Dictionary/, name: 'First Book', typing: { field: value('First Book'), redraws: (layout) => [...SHOWN, 'dictionary actions', ...panel('dictionary', layout)] } },
  { label: 'Placeholders', tab: /Placeholders/, name: 'First Placeholder', typing: { field: value('First Placeholder'), redraws: (layout) => [
    ...SHOWN, 'layout host', 'mode switch', 'palette', 'scripts run', 'placeholder footer', ...panel('placeholder', layout),
    ...(layout === 'desktop' ? ['find bar'] : []),
  ] } },
  // Bodies hold pictures the Media list shows, so its write goes to skill folders.
  {
    label: 'Media', tab: /^Media/, world: mediaFixtureWorld() as World,
    pick: () => { fireEvent.click(document.querySelector('[data-media-card]')!); },
    // The name is a draft until the field blurs, so a letter draws nothing outside it.
    typing: { field: () => screen.getByRole('textbox', { name: /name/i }), redraws: () => [] },
    write: (game) => game.addSkillGroup({ id: 'sg', name: 'Skill Folder', parentId: null, order: 0 }),
  },
  { label: 'Scripts', tab: /Scripts/, name: 'First Script', typing: { field: value('First Script'), redraws: (layout) => ['bench run', 'history pill', 'script footer', ...panel('script', layout)] } },
  // A Tool's fields open with its footer's Edit.
  // A Tool's script box suggests Bodies, so its write goes to item folders.
  {
    label: 'Tools', tab: /Tools/, name: 'first_tool', edit: true, typing: { field: value('first_tool'), redraws: () => ['tool list', 'tool detail'] },
    write: (game) => game.addItemGroup({ id: 'ig', name: 'Item Folder', parentId: null, order: 0 }),
  },
  // `entity pick` belongs to the Locations tab's files and reads the locations that hold the Opening.
  { label: 'Openings', tab: /Openings/, name: 'First Place', typing: { field: value('First Opening'), redraws: (layout) => [...SHOWN, 'entity pick', ...panel('opening', layout)] } },
  { label: 'Options', tab: /Options/, name: 'First Option', typing: { field: value('First Option'), redraws: (layout) => [...SHOWN, ...panel('option', layout)] } },
];

const type = async (field: () => HTMLElement, text: string) => {
  fireEvent.change(field(), { target: { value: text } });
  await passTime(100);
};

const BOTH: readonly Layout[] = ['desktop', 'mobile'];

export const rows: RedrawRow[] = BOTH.flatMap((layout): RedrawRow[] => [
  ...TABS.map(({ label, tab, name, world = WORLD, write = (game) => game.setBodies([newBody('b', 'Tall')]) }): RedrawRow => ({
    change: `Write a list the ${label} tab does not show`,
    layouts: [layout],
    world,
    mode: 'advanced',
    // These draw nothing and read the dirty flag or scan every list.
    redraws: ['history pill', 'save status', 'bench run', 'auto save', 'history host', 'leave'],
    prepare: () => open(tab, name),
    act: async (_layout, game) => {
      act(() => { write(game); });
      await passTime(100);
    },
  })),
  // The first letter flips the dirty flag, so the row counts the letter after it.
  ...TABS.flatMap(({ label, tab, name, pick, edit, world = WORLD, typing }): RedrawRow[] => (typing ? [{
    change: `Type another letter on the ${label} tab`,
    layouts: [layout],
    world,
    mode: 'advanced',
    redraws: typing.redraws(layout),
    prepare: async () => {
      await open(tab, name);
      pick?.();
      if (edit) fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      await passTime(2000);
      await type(typing.field, `${(typing.field() as HTMLInputElement).value}x`);
      await passTime(2000);
    },
    act: () => type(typing.field, `${(typing.field() as HTMLInputElement).value}y`),
  }] : [])),
  // The confirm is its own part and reads the item when it opens, so the list behind it does not run.
  ...['Dictionary', 'Placeholders'].map((label): RedrawRow => ({
    change: `Ask to delete a ${label} row`,
    layouts: [layout],
    world: WORLD,
    mode: 'advanced',
    redraws: [],
    prepare: () => open(new RegExp(label)),
    act: async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^Delete/ })[0]);
      await passTime(100);
      expect(screen.getByRole('alertdialog')).toBeTruthy();
    },
  })),
]);
