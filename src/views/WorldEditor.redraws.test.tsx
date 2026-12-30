import { fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { asMobile, benchEditorWorld, openEditorTab, renderOnHeldClock } from '@/test/worldEditorBench';
import { passTime } from '@/test/fakeClock';
import { commitsOf, countedParts, innerCommitsOf, resetRedraws, runsOf, type Layout, type RedrawRow } from '@/test/redraws';
import { reloadTourProgress } from '@/lib/authoringTour/progress';
import { markTutorialSeen, TUTORIALS } from '@/lib/tutorials';

/** One change redraws only the parts that show it, on both layouts. Rows live in `src/test/redrawRows/`, one file per area. */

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

vi.mock('@/services/ModelStorageService', () => ({ default: { getModelMetadata: vi.fn().mockResolvedValue([]) } }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));

/** Each part of the shell, counted at its own function. `shell` is the layout; `mode gate` and `bench run` sit
 *  above it. A tab's list and detail are counted when that tab is split. */
vi.mock('@/views/worldEditor/ModeGate', async (real) => (await import('@/test/redraws')).countedModule(await real(), { ModeGate: 'mode gate' }));
vi.mock('@/views/worldEditor/BenchRun', async (real) => (await import('@/test/redraws')).countedModule(await real(), { BenchRun: 'bench run' }));
vi.mock('@/views/worldEditor/EditorShell', async (real) => (await import('@/test/redraws')).countedModule(await real(), { EditorShell: 'shell' }));
vi.mock('@/views/worldEditor/AppBar', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  AppBar: 'app bar',
  MobileHeader: 'mobile header',
}));
vi.mock('@/views/worldEditor/chromeParts', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  ModeSwitch: 'mode switch',
  HistoryPart: 'history part',
  BenchButton: 'bench button',
  SaveStatusButton: 'save status',
  FindButton: 'find button',
  FloatingFind: 'floating find',
  SectionRail: 'section rail',
  SectionsBarPart: 'sections bar',
}));
vi.mock('@/components/editor/HistoryPill', async (real) => (await import('@/test/redraws')).countedModule(await real(), { HistoryPill: 'history pill' }));
vi.mock('@/views/worldEditor/DetailPalette', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  DetailPalette: 'palette',
}));
vi.mock('@/views/worldEditor/detailParts', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  DetailFooterPart: 'detail footer',
  DetailPanel: 'detail panel',
}));
vi.mock('@/views/worldEditor/listParts', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  ListPane: 'list pane',
  DesktopFooter: 'desktop footer',
  MobileTabs: 'mobile list holder',
  MobileFooter: 'mobile footer',
}));
vi.mock('@/views/worldEditor/TourHost', async (real) => (await import('@/test/redraws')).countedModule(await real(), { TourHost: 'tour run' }));
vi.mock('@/views/worldEditor/BenchPanelPart', async (real) => (await import('@/test/redraws')).countedModule(await real(), { BenchPanel: 'bench panel' }));
vi.mock('@/views/worldEditor/benchParts', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  BenchDock: 'bench dock',
  BenchDrawer: 'bench drawer',
}));
vi.mock('@/views/worldEditor/TourViews', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  TourBarPart: 'tour bar',
  TourNotes: 'tour notes',
  InPlayPanel: 'in game panel',
  InPlaySheet: 'in game sheet',
}));
vi.mock('@/views/worldEditor/dialogParts', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  AddFromLibraryDialogs: 'add from library',
  ReplaceSourceDialogs: 'replace source',
}));
vi.mock('@/views/worldEditor/LinkingHost', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  LinkingDialogs: 'link dialogs',
  LinkingHost: 'linking host',
}));
vi.mock('@/views/worldEditor/HistoryHost', async (real) => (await import('@/test/redraws')).countedModule(await real(), { HistoryHost: 'history host' }));
vi.mock('@/views/worldEditor/HistoryPlaceRun', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  HistoryPlaceRun: 'history place',
}));
vi.mock('@/views/worldEditor/ShapeHost', async (real) => (await import('@/test/redraws')).countedModule(await real(), { ShapeHost: 'layout host' }));
vi.mock('@/views/worldEditor/TabRuns', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  SurfaceRun: 'surface run',
  ViewPrefsRun: 'view prefs run',
  JsonWorkerRun: 'json worker run',
}));
vi.mock('@/views/worldEditor/tabs/scripts/ScriptsRun', async (real) => (await import('@/test/redraws')).countedModule(await real(), { ScriptsRun: 'scripts run' }));
vi.mock('@/views/worldEditor/tabs/SelectionRun', async (real) => (await import('@/test/redraws')).countedModule(await real(), { SelectionRun: 'selection run' }));
vi.mock('@/views/worldEditor/tabs/locations/EntityPickPart', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  EntityPickPart: 'entity pick',
}));
vi.mock('@/views/worldEditor/tabs/media/MediaRuns', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  ImportMediaRun: 'import media run',
  OptimizeImagesRun: 'optimize images run',
}));
vi.mock('@/views/worldEditor/EditorRuns', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  AutoSaveRun: 'auto save',
  WorldExportDialogs: 'export dialogs',
  ExitPrompt: 'exit prompt',
  ChangedElsewhere: 'changed elsewhere',
  LeaveRun: 'leave',
}));
vi.mock('@/views/worldEditor/EditorRoutes', async (real) => (await import('@/test/redraws')).countedModule(await real(), { EditorRoutes: 'routes' }));
vi.mock('@/components/editor/FindBarPart', async (real) => (await import('@/test/redraws')).countedModule(await real(), { FindBarPart: 'find bar' }));

vi.mock('@/views/worldEditor/tabs/entities/EntitiesTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  EntityToolbar: 'entity toolbar',
  EntityList: 'entity list',
  EntityDetail: 'entity detail',
  EntityActions: 'entity actions',
}));
vi.mock('@/views/worldEditor/tabs/effects/EffectsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  EffectToolbar: 'effect toolbar',
  EffectList: 'effect list',
  EffectDetail: 'effect detail',
}));
vi.mock('@/views/worldEditor/tabs/skills/SkillsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  SkillToolbar: 'skill toolbar',
  SkillList: 'skill list',
  SkillDetail: 'skill detail',
}));
vi.mock('@/views/worldEditor/tabs/dictionary/DictionaryTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  DictionaryToolbar: 'dictionary toolbar',
  DictionaryList: 'dictionary list',
  DictionaryDetail: 'dictionary detail',
  DictionaryActions: 'dictionary actions',
}));
vi.mock('@/views/worldEditor/tabs/placeholders/PlaceholdersTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  PlaceholderToolbar: 'placeholder toolbar',
  PlaceholderList: 'placeholder list',
  PlaceholderDetail: 'placeholder detail',
  PlaceholderFooter: 'placeholder footer',
}));
vi.mock('@/managers/WorldOverviewManager', async (real) => {
  const actual = await real<typeof import('@/managers/WorldOverviewManager')>();
  return { ...actual, default: (await import('@/test/redraws')).counted('overview form', actual.default) };
});
vi.mock('@/managers/WorldDetailsManager', async (real) => {
  const actual = await real<typeof import('@/managers/WorldDetailsManager')>();
  return { ...actual, default: (await import('@/test/redraws')).counted('world details', actual.default) };
});
vi.mock('@/views/worldEditor/tabs/tools/ToolsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  ToolToolbar: 'tool toolbar',
  ToolList: 'tool list',
  ToolDetail: 'tool detail',
}));
vi.mock('@/views/worldEditor/tabs/options/OptionsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  OptionToolbar: 'option toolbar',
  OptionList: 'option list',
  OptionDetail: 'option detail',
}));
vi.mock('@/views/worldEditor/tabs/openings/OpeningsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  OpeningToolbar: 'opening toolbar',
  OpeningList: 'opening list',
  OpeningDetail: 'opening detail',
}));
vi.mock('@/views/worldEditor/tabs/stats/StatsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  StatToolbar: 'stat toolbar',
  StatList: 'stat list',
  StatDetail: 'stat detail',
  StatFooter: 'stat footer',
}));
vi.mock('@/views/worldEditor/tabs/traits/TraitsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  TraitToolbar: 'trait toolbar',
  TraitList: 'trait list',
  TraitDetail: 'trait detail',
  TraitFooter: 'trait footer',
}));
vi.mock('@/views/worldEditor/tabs/items/ItemsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  ItemToolbar: 'item toolbar',
  ItemList: 'item list',
  ItemDetail: 'item detail',
}));
vi.mock('@/views/worldEditor/tabs/locations/LocationsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  LocationToolbar: 'location toolbar',
  LocationList: 'location list',
  LocationDetail: 'location detail',
}));
vi.mock('@/views/worldEditor/tabs/media/MediaTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  MediaToolbar: 'media toolbar',
  MediaList: 'media list',
  MediaDetail: 'media detail',
  MediaActions: 'media actions',
}));
vi.mock('@/views/worldEditor/tabs/scripts/ScriptsTab', async (real) => (await import('@/test/redraws')).countedModule(await real(), {
  ScriptToolbar: 'script toolbar',
  ScriptList: 'script list',
  ScriptDetail: 'script detail',
  ScriptFooter: 'script footer',
}));

const rows = Object.values(import.meta.glob<{ rows: RedrawRow[] }>('../test/redrawRows/*.rows.ts', { eager: true }))
  .flatMap((file) => file.rows);

const WORLD = benchEditorWorld({});

beforeEach(() => {
  localStorage.clear();
  reloadTourProgress();
  TUTORIALS.forEach((tutorial) => markTutorialSeen(tutorial.id));
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each<Layout>(['desktop', 'mobile'])('redraws on %s', (layout) => {
  let restoreViewport: (() => void) | undefined;
  beforeEach(() => { if (layout === 'mobile') restoreViewport = asMobile(); });
  afterEach(() => { restoreViewport?.(); restoreViewport = undefined; });

  it.each(rows.filter((row) => !row.layouts || row.layouts.includes(layout)))('$change', async (row) => {
    const view = renderOnHeldClock(row.world ?? WORLD, row.mode ?? 'simple');
    await passTime(2000);
    await row.prepare?.(layout);
    // A part that lost its counter would pass every row.
    expect(runsOf('shell')).toBeGreaterThan(0);
    resetRedraws();
    await row.act(layout, view.ctx());
    for (const part of new Set([...countedParts(), ...row.redraws])) {
      const message = `${part}, ${layout}, ${row.change}`;
      if (row.redraws.includes(part)) expect(commitsOf(part), message).toBe(row.thrice?.includes(part) ? 3 : row.twice?.includes(part) ? 2 : 1);
      else expect(runsOf(part), message).toBe(0);
    }
    for (const part of row.still ?? []) expect(innerCommitsOf(part), `inside ${part}, ${layout}, ${row.change}`).toBe(0);
  });

  // The open tab reads the links, so its list and footer run too.
  it('Open the link picker leaves Add From Library alone', async () => {
    renderOnHeldClock(WORLD, 'simple');
    await passTime(2000);
    openEditorTab(/Entities/);
    fireEvent.click(screen.getByText('Odd Wick'));
    await passTime(2000);
    fireEvent.click(screen.getByRole('button', { name: 'More library actions' }));
    resetRedraws();
    fireEvent.click(screen.getByRole('button', { name: 'Link to Library Item…' }));
    await passTime(100);
    expect(runsOf('link dialogs')).toBeGreaterThan(0);
    expect(runsOf('add from library'), layout).toBe(0);
  });

  // The Bench reads the selection when it opens, and is not subscribed to it.
  it('Select a location without running the Bench', async () => {
    renderOnHeldClock(WORLD, 'simple');
    await passTime(2000);
    openEditorTab(/Locations/);
    await passTime(2000);
    resetRedraws();
    fireEvent.click(screen.getByText('Harbor Steps'));
    await passTime(1000);
    // The part that draws the detail proves the click landed.
    expect(commitsOf(layout === 'desktop' ? 'location detail' : 'mobile list holder'), layout).toBeGreaterThan(0);
    for (const part of ['bench run', 'bench button', 'bench panel', 'bench dock', 'bench drawer']) {
      expect(runsOf(part), `${part}, ${layout}`).toBe(0);
    }
  });

  // A tab switch renews values the Bench reads, so its run part runs. A row lists parts that commit once.
  it('Switch to another tab leaves the layout and the app bar alone', async () => {
    renderOnHeldClock(WORLD, 'simple');
    await passTime(2000);
    resetRedraws();
    openEditorTab(/Stats/);
    await passTime(100);
    expect(runsOf('routes')).toBeGreaterThan(0);
    for (const part of ['shell', 'mode gate', 'app bar', 'mobile header', 'history pill', 'save status', 'add from library', 'exit prompt']) {
      expect(runsOf(part), `${part}, ${layout}`).toBe(0);
    }
  });
});
