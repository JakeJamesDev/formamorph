import { describe, it, expect, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { buildAiContext, type AiContextData } from '@/lib/testBench/aiContext';
import { buildLens, EMPTY_LENS, lensLocationOptions, lensPersonaOptions, type LensState } from '@/lib/testBench/lens';
import { buildOpening, EMPTY_OPENING, primeOpeningRolls } from '@/lib/testBench/opening';
import { groupFindings, runRules, RULES, type FindingGroup, type RuleWorld } from '@/lib/testBench/rules';
import { partitionFindings, withDismissed, withSeen, EMPTY_BENCH_STATE } from '@/lib/testBench/seenState';
import { EMPTY_SKILL_BENCH } from '@/lib/testBench/skillBench';
import { buildTriggerReport } from '@/lib/testBench/triggers';
import type { Entity, WorldOverview } from '@/types';
import type { BenchTab } from '@/lib/testBench/benchTabs';
import type {
  IssuesProps, LensBarProps, OpeningProps, PlacementControl, TestBenchProps, TriggersProps,
} from '@/lib/testBench/benchProps';
import { TestBench, TestBenchButton } from './TestBench';
import { editorPromptRun } from '@/lib/editorScriptPrompts';
import { TooltipProvider } from '@/components/ui/tooltip';

import { phValues } from '@/test/placeholderValues';
// The panel renders whatever the rule pass produced, so the fixture goes through the real engine rather
// than hand-built groups — a row shape the rules can't actually emit would prove nothing. The base world
// is structurally sound and described (a starting location, every entity placed with both descriptions,
// a prompt and a readme) so only the authored defects fire.
const world = (entities: Entity[]): RuleWorld => ({
  worldOverview: {
    name: 'Sedge Landing', description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.',
  } as WorldOverview,
  stats: [],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }],
  entities: entities.map((e) => ({
    locations: ['harbor'], playerDescription: 'Seen around.', aiDescription: 'A fen regular.', ...e,
  })),
  traits: [], statUpdates: [], dictionaries: [], placeholders: [],
});

const defective = world([
  { id: 'e1', name: 'Maren', aliases: ['the visitor', 'Maren'] },
  { id: 'e2', name: 'Old Tobb', aliases: ['the fishmonger'] },
]);

/** Per-bundle overrides — a test names only the chrome prop or bundle slice it is about. */
interface BenchOver {
  tab?: BenchTab;
  onTabChange?: (tab: BenchTab) => void;
  onClose?: () => void;
  onFixRule?: (ruleId: string) => void;
  issues?: Partial<IssuesProps>;
  lens?: Partial<LensBarProps>;
  triggers?: Partial<TriggersProps>;
  aiContext?: AiContextData;
  opening?: Partial<OpeningProps>;
}

/** Everything the panel needs, in the component's own bundle shape. */
const benchProps = (groups: FindingGroup[], over: BenchOver = {}): TestBenchProps => ({
  tab: over.tab ?? 'issues',
  onTabChange: over.onTabChange ?? vi.fn(),
  onClose: over.onClose ?? vi.fn(),
  onFixRule: over.onFixRule ?? vi.fn(),
  issues: {
    groups,
    dismissedGroups: [],
    ruleCount: RULES.length,
    newCount: 0,
    advancedOnlyCount: 0,
    advanced: true,
    scriptCount: 0,
    codePrompts: null,
    codeCheckStatus: 'idle',
    fixingRuleId: null,
    publishBytes: null,
    checking: false,
    failed: false,
    onCheckAgain: vi.fn(),
    onOpenItem: vi.fn(),
    onDismissRule: vi.fn(),
    onRestoreRule: vi.fn(),
    onMarkAllSeen: vi.fn(),
    onCheckScripts: vi.fn(),
    sources: { sourceCount: 0, status: 'idle', missing: [], onCheckSources: vi.fn(), onRepair: vi.fn() },
    ...over.issues,
  },
  lens: {
    lens: buildLens(defective, EMPTY_LENS),
    personaOptions: [],
    noneLabel: 'None',
    locationOptions: lensLocationOptions(defective),
    statOverrides: [],
    onPersonaChange: vi.fn(),
    onLocationChange: vi.fn(),
    worldOptions: [],
    onOptionChange: vi.fn(),
    openingPick: { pick: null, groups: [], setPick: vi.fn() },
    ...over.lens,
  },
  triggers: {
    text: '',
    onTextChange: vi.fn(),
    history: '',
    onHistoryChange: vi.fn(),
    report: buildTriggerReport({ entities: [], dictionaries: [], placeholders: [] }, ''),
    matchingFindings: [],
    semanticStatus: 'unavailable',
    semanticOn: false,
    onSemanticChange: vi.fn(),
    ...over.triggers,
  },
  aiContext: over.aiContext ?? buildAiContext(defective, buildLens(defective, EMPTY_LENS)),
  opening: { data: EMPTY_OPENING, onReroll: vi.fn(), onStartChange: vi.fn(), onOpeningChange: vi.fn(), ...over.opening },
  skills: {
    data: EMPTY_SKILL_BENCH, prompts: null, onUserChange: vi.fn(), onSkillChange: vi.fn(), onTargetChange: vi.fn(), onOutcomeChange: vi.fn(), onUse: vi.fn(), onStartOver: vi.fn(),
  },
});

const renderBench = (from: RuleWorld, over: BenchOver = {}, placementControl?: PlacementControl) => {
  const props = benchProps(groupFindings(runRules(from)), over);
  render(<TestBench {...props} placementControl={placementControl} />, { wrapper: TooltipProvider });
  return props;
};

describe('TestBench panel', () => {
  it('lists findings under their severity headings', () => {
    renderBench(defective);
    expect(screen.getByText('Warnings')).toBeInTheDocument();
    expect(screen.getByText('Info')).toBeInTheDocument();
    expect(screen.getByText(/2 aliases begin with an article/)).toBeInTheDocument();
  });

  it('sends every item a row names to the editor tab that owns it', async () => {
    const { issues } = renderBench(defective);
    await userEvent.click(screen.getByRole('button', { name: 'Old Tobb' }));
    expect(issues.onOpenItem).toHaveBeenCalledWith('entities', 'e2');
  });

  it('carries each chip’s full name as its tooltip — the chip truncates, the tip must not', async () => {
    renderBench(defective);

    await userEvent.hover(screen.getByRole('button', { name: 'Old Tobb' }));

    expect(await screen.findByText('Old Tobb', { selector: 'div' })).toBeVisible();
  });

  it('says it is checking, never clean, before the first pass lands', () => {
    renderBench(world([{ id: 'e1', name: 'Maren', aliases: ['Wren'] }]), { issues: { checking: true } });
    expect(screen.getByText('Checking…')).toBeInTheDocument();
    expect(screen.queryByText('No Problems Found')).toBeNull();
  });

  it('reports a clean world as verified, with the number of rules that ran', () => {
    renderBench(world([{ id: 'e1', name: 'Maren', aliases: ['Wren'] }]));
    expect(screen.getByText('No Problems Found')).toBeInTheDocument();
    expect(screen.getByText(`${RULES.length} rules checked`)).toBeInTheDocument();
  });

  it('offers the placement it is not in, whichever one that is', async () => {
    const onToggle = vi.fn();
    renderBench(defective, {}, { placement: 'embedded', onToggle });
    const popOut = screen.getByRole('button', { name: 'Pop Out' });
    // The icon points where the Bench would go, so the two placements can't read alike at a glance.
    expect(popOut.querySelector('svg')).toHaveClass('lucide-panel-right');
    await userEvent.click(popOut);
    expect(onToggle).toHaveBeenCalledTimes(1);

    cleanup();
    renderBench(defective, {}, { placement: 'docked', onToggle });
    const embed = screen.getByRole('button', { name: 'Embed in Editor' });
    expect(embed.querySelector('svg')).toHaveClass('lucide-panel-left');
    expect(screen.queryByRole('button', { name: 'Pop Out' })).toBeNull();
  });

  it('offers no placement at all where there is nowhere else to be', () => {
    // The mobile sheet: one full panel, no second place to put it.
    renderBench(defective);
    expect(screen.queryByRole('button', { name: 'Pop Out' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Embed in Editor' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Close Test Bench' })).toBeInTheDocument();
  });

  it('offers all four instruments as live tabs', () => {
    renderBench(defective);
    for (const label of [/Issues/, 'Triggers', 'AI Context', 'Opening']) {
      expect(screen.getByRole('tab', { name: label })).toBeEnabled();
    }
  });

  it('shows the AI Context instrument its cost, its blocks and the travel caveat', () => {
    const lens = buildLens(defective, { personaId: null, pickedTraitId: null, locationId: 'harbor' });
    renderBench(defective, { tab: 'aiContext', lens: { lens }, aiContext: buildAiContext(defective, lens) });
    expect(screen.getByText(/A turn from here ≈ ~\d/)).toBeInTheDocument();
    expect(screen.getByText('Entities Here')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More about Destinations' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More about Turn Tokens' })).toBeInTheDocument();
  });

  it('asks the AI Context instrument for a location when the lens stands nowhere', () => {
    renderBench(defective, { tab: 'aiContext' });
    expect(screen.getByText(/Pick a location in the “at” list/)).toBeInTheDocument();
  });

  it('stands on the instrument it was handed', () => {
    // The strip is controlled, so the panel on screen follows the prop rather than its own click state.
    renderBench(defective);
    expect(screen.getByRole('tab', { name: /Issues/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('renders an error group ahead of the rest', () => {
    renderBench({ ...world([]), locations: [{ id: 'l1', name: 'The Long Pier' }] });
    expect(screen.getByText('Errors')).toBeInTheDocument();
    expect(screen.getByText(/No location is a starting location/)).toBeInTheDocument();
  });

  it('opens a finding item on its own tab when it overrides the rule’s section', async () => {
    // A broken chip's rule lives on the Placeholders tab, but the item carrying it is an entity.
    const { issues } = renderBench(
      world([{ id: 'e1', name: 'Maren', aiDescription: 'A {{ph:gone:world:pl1}} of the fen.' }]),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Maren' }));
    expect(issues.onOpenItem).toHaveBeenCalledWith('entities', 'e1');
  });

  it('closes from the bench header', async () => {
    const { onClose } = renderBench(world([]));
    await userEvent.click(screen.getByRole('button', { name: 'Close Test Bench' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('TestBench lens bar', () => {
  // A world with a playable character: an exclusive group of two origins, one of which pins a Wildcard.
  const lensWorld: RuleWorld = {
    ...world([]),
    locations: [
      { id: 'harbor', name: 'Harbor Steps', isStarting: true },
      { id: 'market', name: 'The Long Market' },
    ],
    traitGroups: [{ id: 'g-origin', name: 'Origin', parentId: null, maxPicks: 1 }],
    traits: [
      {
        id: 't-sedge', name: 'Sedge-Born', groupId: 'g-origin', modifiers: [], order: 0,
        placeholderPins: [{ placeholderId: 'ph-hair', value: 'copper' }],
      },
      { id: 't-reach', name: 'Reach-Born', groupId: 'g-origin', modifiers: [], order: 1 },
    ],
    placeholders: [{ id: 'ph-hair', name: 'Hair Color', values: phValues(['ash', 'copper']) }],
    entities: [{ id: 'e-wren', name: 'Wren', persona: true }, { id: 'e-sable', name: 'Sable', persona: true }],
  };

  // On a lens tab: Issues is the one instrument that reads nothing from the lens, so the bar isn't there.
  const renderLens = (state: LensState, over: Partial<LensBarProps> = {}) => renderBench(lensWorld, {
    tab: 'triggers',
    lens: {
      lens: buildLens(lensWorld, state),
      personaOptions: lensPersonaOptions(lensWorld),
      locationOptions: lensLocationOptions(lensWorld),
      ...over,
    },
  });

  const pcSelector = () => screen.getByRole('combobox', { name: 'Testing as' });
  const locationSelector = () => screen.getByRole('combobox', { name: 'Testing at' });

  it('shows the selection on both selectors', () => {
    renderLens({ personaId: 'e-wren', locationId: 'market' });
    expect(pcSelector()).toHaveTextContent('Wren');
    expect(locationSelector()).toHaveTextContent('The Long Market');
  });

  it('says who and where it is testing as when nothing is picked', () => {
    renderLens(EMPTY_LENS);
    expect(pcSelector()).toHaveTextContent('None');
    expect(locationSelector()).toHaveTextContent('Nowhere');
  });

  it('offers the world’s personas and no traits', async () => {
    renderLens(EMPTY_LENS);
    await userEvent.click(pcSelector());
    expect(screen.getByRole('option', { name: 'Wren' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Sable' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Sedge-Born' })).toBeNull();
  });

  it('reports a pick as the id of the thing picked', async () => {
    const { lens } = renderLens(EMPTY_LENS);
    await userEvent.click(pcSelector());
    await userEvent.click(screen.getByRole('option', { name: 'Sable' }));
    expect(lens.onPersonaChange).toHaveBeenCalledWith('e-sable');
  });

  it('clears back to None', async () => {
    const { lens } = renderLens({ personaId: 'e-wren', locationId: null });
    await userEvent.click(pcSelector());
    await userEvent.click(screen.getByRole('option', { name: 'None' }));
    expect(lens.onPersonaChange).toHaveBeenCalledWith(null);
  });

  it('has no persona to offer in a world with none', () => {
    renderBench(defective, {
      tab: 'triggers',
      lens: { personaOptions: [], locationOptions: lensLocationOptions(defective) },
    });
    expect(pcSelector()).toBeDisabled();
  });

  it('keeps the setup when switching between the instruments that read it', () => {
    const props = benchProps(groupFindings(runRules(lensWorld)), {
      tab: 'triggers',
      lens: {
        lens: buildLens(lensWorld, { personaId: 'e-wren', locationId: 'market' }),
        personaOptions: lensPersonaOptions(lensWorld),
        locationOptions: lensLocationOptions(lensWorld),
      },
    });
    const { rerender } = render(<TestBench {...props} />);
    rerender(<TestBench {...props} tab="opening" />);
    expect(screen.getByRole('tab', { name: 'Opening' })).toHaveAttribute('aria-selected', 'true');
    expect(pcSelector()).toHaveTextContent('Wren');
    rerender(<TestBench {...props} tab="aiContext" />);
    expect(locationSelector()).toHaveTextContent('The Long Market');
  });

  it('is absent from Issues, the one instrument that reads nothing from it', () => {
    const props = benchProps(groupFindings(runRules(lensWorld)), {
      tab: 'triggers',
      lens: {
        lens: buildLens(lensWorld, { personaId: null, pickedTraitId: 't-sedge', locationId: 'market' }),
        personaOptions: lensPersonaOptions(lensWorld),
        locationOptions: lensLocationOptions(lensWorld),
      },
    });
    const { rerender } = render(<TestBench {...props} />);
    expect(pcSelector()).toBeInTheDocument();
    rerender(<TestBench {...props} tab="issues" />);
    expect(screen.queryByRole('combobox', { name: 'Testing as' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Testing at' })).toBeNull();
  });

  it('shows only Testing as on Opening, which starts at its own Starting Location', () => {
    const props = benchProps(groupFindings(runRules(lensWorld)), {
      tab: 'opening',
      lens: {
        lens: buildLens(lensWorld, { personaId: 'e-wren', locationId: 'market' }),
        personaOptions: lensPersonaOptions(lensWorld),
        locationOptions: lensLocationOptions(lensWorld),
      },
    });
    render(<TestBench {...props} />);
    expect(pcSelector()).toHaveTextContent('Wren');
    expect(screen.queryByRole('combobox', { name: 'Testing at' })).toBeNull();
  });

  it.each(['triggers', 'aiContext'] as const)('keeps Testing at on %s, which reads the location', (tab) => {
    const props = benchProps(groupFindings(runRules(lensWorld)), {
      tab,
      lens: {
        lens: buildLens(lensWorld, { personaId: null, pickedTraitId: 't-sedge', locationId: 'market' }),
        personaOptions: lensPersonaOptions(lensWorld),
        locationOptions: lensLocationOptions(lensWorld),
      },
    });
    render(<TestBench {...props} />);
    expect(pcSelector()).toBeInTheDocument();
    expect(locationSelector()).toHaveTextContent('The Long Market');
  });

  /** The bench as `pinned` would show it, with the PC pinning through `placeholderId`. */
  const renderPinned = (placeholderId: string, value: string) => {
    const pinned: RuleWorld = {
      ...lensWorld,
      traits: [{ ...lensWorld.traits[0], placeholderPins: [{ placeholderId, value }] }],
    };
    renderBench(pinned, {
      tab: 'triggers',
      lens: {
        lens: buildLens(pinned, { personaId: null, pickedTraitId: 't-sedge', locationId: null }),
        personaOptions: lensPersonaOptions(pinned),
        locationOptions: lensLocationOptions(pinned),
      },
    });
  };

  it('says so when the PC pins a placeholder the world no longer has', () => {
    renderPinned('ph-gone', 'teal');
    expect(screen.getByText(/“Trait: .+” pins a placeholder that doesn’t exist, so “teal” is never applied/))
      .toBeInTheDocument();
  });

  // Pinning off-list is the feature — play applies it verbatim, so the lens reads the same as playing it.
  it('is silent about a pin naming a value the placeholder does not offer', () => {
    renderPinned('ph-hair', 'teal');
    expect(screen.queryByText(/pins a placeholder/i)).toBeNull();
  });

  it('is silent about pins the world honors', () => {
    renderLens({ personaId: null, pickedTraitId: 't-sedge', locationId: null });
    expect(screen.queryByText(/pins a placeholder/i)).toBeNull();
  });

  it('names the stats the PC switches away from the world’s defaults', () => {
    renderLens({ personaId: null, pickedTraitId: 't-sedge', locationId: null }, {
      statOverrides: [{ stat: 'Tide Sense', enabled: true }],
    });
    expect(screen.getByText('Adds Tide Sense')).toBeInTheDocument();
  });
});

describe('TestBench script check', () => {
  const CHECK = { name: 'Check Scripts' };

  it('shows a running check’s prompt as the inline prompt line, and answers it with the pick', async () => {
    const prompts = editorPromptRun();
    const answer = prompts.host.prompt({ kind: 'ask', question: 'Which door?', options: ['Left', 'Right'], multiple: false });
    renderBench(world([]), { issues: { scriptCount: 1, codeCheckStatus: 'running', codePrompts: prompts.store } });
    expect(screen.getByTestId('script-prompt')).toHaveTextContent('Which door?');
    await userEvent.click(screen.getByRole('button', { name: 'Right' }));
    await expect(answer).resolves.toBe(1);
  });

  it('answers input, a long ask and a multiple ask of a running check through the same line', async () => {
    const prompts = editorPromptRun();
    const name = prompts.host.prompt({ kind: 'input', question: 'Your name?' });
    renderBench(world([]), { issues: { scriptCount: 1, codeCheckStatus: 'running', codePrompts: prompts.store } });
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Your name?' }), 'Ada{Enter}');
    await expect(name).resolves.toBe('Ada');

    let road!: Promise<number | number[] | null>;
    act(() => { road = prompts.host.prompt({ kind: 'ask', question: 'Which road?', options: ['A', 'B', 'C', 'D', 'E'], multiple: false }); });
    await user.click(screen.getByRole('combobox', { name: 'Which road?' }));
    await user.click(await screen.findByRole('option', { name: 'B' }));
    await user.click(screen.getByRole('button', { name: 'OK' }));
    await expect(road).resolves.toBe(1);

    let packed!: Promise<number | number[] | null>;
    act(() => { packed = prompts.host.prompt({ kind: 'ask', question: 'Pack what?', options: ['Rope', 'Lamp'], multiple: true }); });
    await user.click(screen.getByRole('button', { name: 'Rope' }));
    await user.click(screen.getByRole('button', { name: 'Lamp' }));
    await user.click(screen.getByRole('button', { name: 'OK' }));
    await expect(packed).resolves.toEqual([0, 1]);
  });

  it('offers nothing to run in a world whose stats carry no code', () => {
    renderBench(world([]), { issues: { scriptCount: 0 } });
    expect(screen.queryByRole('button', { name: /Check Scripts|Check Again/ })).toBeNull();
  });

  it('runs the check on demand and never on its own', async () => {
    const { issues } = renderBench(world([]), { issues: { scriptCount: 2 } });
    expect(screen.getByText('2 scripts, checked only when you ask')).toBeInTheDocument();
    // Rendering alone must not have run anything — a VM per stat is exactly what the badge can't afford.
    expect(issues.onCheckScripts).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', CHECK));
    expect(issues.onCheckScripts).toHaveBeenCalledTimes(1);
  });

  it('closes the button while a run is in flight', () => {
    renderBench(world([]), { issues: { scriptCount: 2, codeCheckStatus: 'running' } });
    expect(screen.getByRole('button', { name: /Running/ })).toBeDisabled();
  });

  it('says what it checked once a run has finished, and offers another', () => {
    renderBench(world([]), { issues: { scriptCount: 1 } });
    expect(screen.getByText('1 script, checked only when you ask')).toBeInTheDocument();
    cleanup();
    renderBench(world([]), { issues: { scriptCount: 1, codeCheckStatus: 'done' } });
    expect(screen.getByText('Checked 1 script')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check Again' })).toBeEnabled();
  });

  it('offers nothing to run in Simple mode, which would fold every verdict away', () => {
    // Scripts are an Advanced-only field, so its failures are among the rows Simple hides — a button whose
    // whole result disappears into the fold is a button that reads as broken.
    renderBench(world([]), { issues: { scriptCount: 2, advanced: false } });
    expect(screen.queryByRole('button', { name: /Check Scripts|Check Again/ })).toBeNull();
    expect(screen.queryByText(/scripts, checked only when you ask/)).toBeNull();
  });
});

describe('TestBench publish size', () => {
  const MB = 1024 * 1024;
  const meter = () => screen.getByRole('meter', { name: 'Publish Size' });

  it('reads the size against the world limit', () => {
    renderBench(world([]), { issues: { publishBytes: 12.4 * MB } });
    expect(screen.getByText('12.4 MB of 100 MB')).toBeInTheDocument();
    expect(meter()).toHaveAttribute('aria-valuetext', '12.4 MB of 100 MB');
  });

  it.each([
    [59.9, 'green'],
    [60, 'amber'],
    [89.9, 'amber'],
    [90, 'red'],
  ])('bands %s MB as %s', (megabytes, band) => {
    renderBench(world([]), { issues: { publishBytes: megabytes * MB } });
    expect(meter()).toHaveAttribute('data-band', band);
  });

  it('stops the fill at full for a world over the limit', () => {
    renderBench(world([]), { issues: { publishBytes: 150 * MB } });
    expect(screen.getByText('150 MB of 100 MB')).toBeInTheDocument();
    expect(meter()).toHaveAttribute('aria-valuenow', String(100 * MB));
    expect(meter().firstElementChild).toHaveStyle({ width: '100%' });
  });

  it('shows the bar in a clean world too, above the verdict', () => {
    renderBench(world([{ id: 'e1', name: 'Maren' }]), { issues: { publishBytes: MB } });
    const verdict = screen.getByText('No Problems Found');
    expect(meter().compareDocumentPosition(verdict) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('explains what is measured behind its tip', async () => {
    renderBench(world([]), { issues: { publishBytes: MB } });
    await userEvent.click(screen.getByRole('button', { name: 'More about Publish Size' }));
    expect(await screen.findByText(/linked image/i)).toBeInTheDocument();
    expect(screen.getByText(/Export World/)).toBeInTheDocument();
  });

  it('shows no bar before the first measure', () => {
    renderBench(world([]), { issues: { publishBytes: null } });
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.queryByText('Publish Size')).toBeNull();
  });
});

describe('TestBench quick fixes', () => {
  it('hands the row’s rule to the editor when Fix is pressed', async () => {
    const { onFixRule } = renderBench(world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }]));
    await userEvent.click(screen.getByRole('button', { name: 'Fix' }));
    expect(onFixRule).toHaveBeenCalledWith('alias-leading-article');
  });

  it('says Fix All once the row stands for more than one finding', () => {
    renderBench(defective);
    // Two articled aliases collapse into one row, so the button repairs both at once.
    expect(screen.getByRole('button', { name: 'Fix All' })).toBeInTheDocument();
  });

  it('offers no Fix on a row whose repair is a judgment call', () => {
    // No location is flagged as starting: which one should be is the author's decision, so the row is Open only.
    renderBench({ ...world([]), locations: [{ id: 'l1', name: 'The Long Pier' }] });
    expect(screen.getByText(/No location is a starting location/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Fix/ })).toBeNull();
  });
});

describe('TestBench newness', () => {
  // The panel is handed marked findings, so the fixture goes through the real seen-state seam rather than
  // hand-set flags — a marking the store can't actually produce would prove nothing.
  const marked = (from: RuleWorld, state = EMPTY_BENCH_STATE): Partial<IssuesProps> => {
    const { live, dismissed } = partitionFindings(runRules(from), state);
    const groups = groupFindings(live, (f) => f.isNew);
    return {
      groups,
      dismissedGroups: groupFindings(dismissed),
      newCount: groups.filter((g) => g.newCount > 0).length,
    };
  };
  const renderMarked = (from: RuleWorld, state = EMPTY_BENCH_STATE) => {
    const props = benchProps([], { issues: marked(from, state) });
    render(<TestBench {...props} />);
    return props;
  };
  /** The rows on screen, in the order they are rendered. */
  const rowOrder = () => screen.getAllByRole('button', { name: /^Dismiss: / })
    .map((b) => b.getAttribute('aria-label')?.replace('Dismiss: ', ''));

  const articled = world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }]);

  it('marks a row nobody has been shown yet', () => {
    renderMarked(articled);
    expect(screen.getByText('New')).toBeInTheDocument();
  });

  it('goes quiet once the row has been seen', () => {
    renderMarked(articled, withSeen(EMPTY_BENCH_STATE, runRules(articled)));
    expect(screen.queryByText('New')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark All Seen' })).toBeNull();
    // The finding is still listed — seen means known, not gone.
    expect(screen.getByText(/begins with an article/)).toBeInTheDocument();
  });

  it('marks a known row again once a second instance of the same rule arrives', () => {
    const seen = withSeen(EMPTY_BENCH_STATE, runRules(articled));
    const both = world([
      { id: 'e1', name: 'Maren', aliases: ['the visitor'] },
      { id: 'e2', name: 'Old Tobb', aliases: ['the fishmonger'] },
    ]);
    renderMarked(both, seen);
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByText('1 new')).toBeInTheDocument();
  });

  it('sorts a new row above a known one of the same severity', () => {
    // Both warnings. The articled alias fires first in catalog order, so only newness can reorder them.
    const two = {
      ...articled,
      entities: [{ id: 'e1', name: 'Maren', aliases: ['the visitor'], locations: ['harbor'] }, { id: 'e2', name: 'Old Tobb', locations: [] }],
    };
    renderMarked(two, withSeen(EMPTY_BENCH_STATE, runRules(articled)));
    expect(rowOrder()?.[0]).toMatch(/placed in no location/);
  });

  it('marks the whole list seen on request', async () => {
    const { issues } = renderMarked(articled);
    await userEvent.click(screen.getByRole('button', { name: 'Mark All Seen' }));
    expect(issues.onMarkAllSeen).toHaveBeenCalled();
  });
});

describe('TestBench Simple-mode fold', () => {
  const FOLD = { name: '2 findings need Advanced mode' };

  it('folds the count away with no row to act on, and says where the way in is', async () => {
    // Nothing else on the list, so every affordance the fold could offer would be its own.
    render(<TestBench {...benchProps([], { issues: { advancedOnlyCount: 2 } })} />);
    const fold = screen.getByRole('button', FOLD);
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    expect(screen.getByText(/switch to Advanced beside the World Editor title/)).toBeInTheDocument();
    // Expanding names no item and offers no repair — one click must not rewrite a field never seen.
    expect(screen.queryByRole('button', { name: /^Fix/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Open|^Dismiss: / })).toBeNull();
  });

  it('says nothing at all in Advanced mode, where nothing is folded', () => {
    renderBench(world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }]), {
      issues: { advancedOnlyCount: 0 },
    });
    expect(screen.queryByText(/need Advanced mode|needs Advanced mode/)).toBeNull();
    expect(screen.getByText(/begins with an article/)).toBeInTheDocument();
  });

  it('never calls a world clean while it is hiding findings', () => {
    const props = benchProps([], { issues: { advancedOnlyCount: 3 } });
    render(<TestBench {...props} />);
    expect(screen.queryByText('No Problems Found')).toBeNull();
    expect(screen.getByRole('button', { name: '3 findings need Advanced mode' })).toBeInTheDocument();
  });

  it('counts a lone folded row in the singular', () => {
    renderBench(world([]), { issues: { advancedOnlyCount: 1 } });
    expect(screen.getByRole('button', { name: '1 finding needs Advanced mode' })).toBeInTheDocument();
  });
});

describe('TestBench dismissal', () => {
  const articled = world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }]);

  it('hands the row’s rule over when dismissed', async () => {
    const { issues } = renderBench(articled);
    await userEvent.click(screen.getByRole('button', { name: /^Dismiss: / }));
    expect(issues.onDismissRule).toHaveBeenCalledWith('alias-leading-article');
  });

  it('keeps a muted row out of the list but reachable', async () => {
    const state = withDismissed(EMPTY_BENCH_STATE, runRules(articled));
    const { live, dismissed } = partitionFindings(runRules(articled), state);
    const props = benchProps(groupFindings(live), { issues: { dismissedGroups: groupFindings(dismissed) } });
    render(<TestBench {...props} />);
    expect(screen.getByText('No Problems Found')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '1 dismissed' }));
    await userEvent.click(screen.getByRole('button', { name: /^Restore: / }));
    expect(props.issues.onRestoreRule).toHaveBeenCalledWith('alias-leading-article');
  });

  it('says nothing about dismissals when there are none', () => {
    renderBench(articled);
    expect(screen.queryByText(/dismissed/)).toBeNull();
  });
});

describe('TestBench Opening instrument', () => {
  // A world with one banded stat starting exactly on a band edge, and one rolled Wildcard — enough to watch
  // the slider re-band and the reroll land. The view-model goes through the real builder, deterministic pick.
  const openingWorld: RuleWorld = {
    ...world([]),
    worldOverview: {
      name: 'Sedge Landing', description: '', systemPrompt: 'Coin: {{ph:ph-coin:world:pl-c1}}.',
    } as WorldOverview,
    stats: [{
      id: 's-nerve', name: 'Nerve', type: 'number', description: '', min: 0, max: 100, value: 25, regen: 0,
      descriptors: [
        { id: 'd1', threshold: 25, description: 'Shaky' },
        { id: 'd2', threshold: 100, description: 'Iron' },
      ],
    }],
    placeholders: [{ id: 'ph-coin', name: 'Coin Bird', values: phValues(['gull', 'wren']) }],
  };
  const openingData = () => buildOpening(
    openingWorld,
    buildLens(openingWorld, EMPTY_LENS),
    primeOpeningRolls(openingWorld, {}, (values) => values[0].text),
  );
  const renderOpening = () =>
    renderBench(openingWorld, { tab: 'opening', opening: { data: openingData() } });

  it('shows the fresh game: cost, start, stats with their band, and the rolls', () => {
    renderOpening();
    expect(screen.getByText(/Turn one with no persona ≈ ~\d/)).toBeInTheDocument();
    expect(screen.getByText(/Starts at Harbor Steps/)).toBeInTheDocument();
    expect(screen.getByText('Nerve')).toBeInTheDocument();
    expect(screen.getByText('Shaky')).toBeInTheDocument();
    expect(screen.getByText('Coin Bird')).toBeInTheDocument();
    expect(screen.getByText('gull')).toBeInTheDocument();
  });


  it('lists a closed start as disabled with its reason, and leaves it out of the count', async () => {
    const closed: RuleWorld = {
      ...openingWorld,
      locations: [
        ...openingWorld.locations ?? [],
        { id: 'vault', name: 'Vault', isStarting: true, unlockedWhen: [{ all: [{ kind: 'time', dayparts: ['night'] }] }] },
      ],
    };
    const data = buildOpening(closed, buildLens(closed, EMPTY_LENS), {});
    renderBench(closed, { tab: 'opening', opening: { data } });
    expect(screen.getByText('A new game can start in 1 location')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('combobox', { name: 'Starting Location' }));
    const vault = screen.getByRole('option', { name: 'Vault' });
    expect(vault).toHaveAttribute('aria-disabled', 'true');
    expect(vault).toHaveTextContent(data.starts.find((s) => s.id === 'vault')!.closed!);
    expect(data.starts.find((s) => s.id === 'vault')!.closed).toMatch(/^Requires: .*[Nn]ight/);
    expect(screen.getByRole('option', { name: 'Harbor Steps' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('re-bands live as the slider scrubs, without touching the world', async () => {
    // The instrument has no world-writing prop at all — scrubbing is structurally unable to edit anything.
    renderOpening();
    const thumb = screen.getByRole('slider', { name: 'Scrub Nerve' });
    thumb.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByText('Iron')).toBeInTheDocument();
    expect(screen.getByText('26/100')).toBeInTheDocument();
    expect(screen.queryByText('Shaky')).toBeNull();
  });

  it('lists an entity’s own stats under its name, banded and scrubbable like the player’s', async () => {
    const withMaren: RuleWorld = {
      ...openingWorld,
      entities: [{
        id: 'e1', name: 'Maren', locations: ['harbor'],
        stats: [{
          id: 's-trust', name: 'Trust', type: 'number', description: '', min: 5, max: 100, value: 20, regen: 2,
          descriptors: [{ id: 'b1', threshold: 25, description: 'Wary' }, { id: 'b2', threshold: 100, description: 'Warm' }],
        }, {
          id: 's-doubt', name: 'Doubt', type: 'number', description: '', min: 0, max: 10, value: 0, regen: 0, descriptors: [],
          enabledWhen: [{ all: [{ kind: 'opening', openings: [] }] }],
        }],
      }],
    };
    const data = buildOpening(withMaren, buildLens(withMaren, EMPTY_LENS), {});
    renderBench(withMaren, { tab: 'opening', opening: { data } });
    expect(screen.getByText('Maren')).toBeInTheDocument();
    expect(screen.getByText('Trust')).toBeInTheDocument();
    expect(screen.getByText('Wary')).toBeInTheDocument();
    expect(screen.getByText('Min 5 · Regen +2')).toBeInTheDocument();
    expect(screen.getByText('Off at game start: Doubt')).toBeInTheDocument();
    // The player's row says the zeros too, so an absent field is never mistaken for a hidden one.
    expect(screen.getByText('Min 0 · Regen 0')).toBeInTheDocument();
    screen.getByRole('slider', { name: 'Scrub Trust' }).focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(screen.getByText('Warm')).toBeInTheDocument();
    expect(screen.getByText('Shaky')).toBeInTheDocument();
  });

  it('opens the assembled first prompt on request', async () => {
    renderOpening();
    await userEvent.click(screen.getByRole('button', { name: /System Prompt/ }));
    expect(screen.getByText(/Coin: gull\./)).toBeInTheDocument();
  });

  it('hands the reroll to the editor', async () => {
    const { opening } = renderOpening();
    await userEvent.click(screen.getByRole('button', { name: /Reroll/ }));
    expect(opening.onReroll).toHaveBeenCalledTimes(1);
  });

  const pooledWorld: RuleWorld = {
    ...openingWorld,
    worldOverview: {
      ...openingWorld.worldOverview,
      openings: [
        { id: 'o-wake', text: 'You wake on the steps.', kind: 'action' },
        { id: 'o-rain', text: 'Rain drums on the steps.', kind: 'narration' },
      ],
    },
  };
  const pooledData = (openingKey?: string) => buildOpening(
    pooledWorld, buildLens(pooledWorld, EMPTY_LENS), {}, { openingKey },
  );

  it('lists the opening pool and hands a pick to the editor', async () => {
    const data = pooledData();
    const { opening } = renderBench(pooledWorld, { tab: 'opening', opening: { data } });
    expect(screen.getByRole('button', { name: /You wake on the steps\..*50%/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: /Rain drums on the steps\./ }));
    expect(opening.onOpeningChange).toHaveBeenCalledWith(data.pool[1].key);
  });

  it('shows an Opening Narration as page one, with no prompt', () => {
    const data = pooledData(pooledData().pool[1].key);
    renderBench(pooledWorld, { tab: 'opening', opening: { data } });
    expect(screen.getByText('Page One')).toBeInTheDocument();
    expect(screen.getByText(/turn one sends no narration request/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /System Prompt/ })).toBeNull();
  });

  it('says a pool with no drawable opening starts on the default Opening Action', () => {
    const none: RuleWorld = { ...pooledWorld, worldOverview: { ...pooledWorld.worldOverview, openings: [], openingWeights: undefined } };
    renderBench(none, { tab: 'opening', opening: { data: buildOpening(none, buildLens(none, EMPTY_LENS), {}) } });
    expect(screen.getByText(/No opening here can be drawn/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /System Prompt/ })).toBeInTheDocument();
  });

  const personaWorld: RuleWorld = {
    ...pooledWorld,
    locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true, openings: [{ id: 'o-gull', text: 'Gulls wheel.', kind: 'narration' }] }],
    entities: [{
      id: 'e-wren', name: 'Wren', persona: true,
      openings: [{ id: 'o-self', text: 'You are Wren.', kind: 'narration', self: true }],
    }],
  };
  const personaData = (personaId?: string) => buildOpening(
    personaWorld, buildLens(personaWorld, { personaId: personaId ?? null, locationId: null }), {},
  );


  it('names the picked persona in the preview line', () => {
    renderBench(personaWorld, { tab: 'opening', opening: { data: personaData('e-wren') } });
    expect(screen.getByText(/^Turn one as Wren/)).toBeInTheDocument();
  });

  it('says no persona in the preview line under None', () => {
    renderBench(personaWorld, { tab: 'opening', opening: { data: personaData() } });
    expect(screen.getByText(/^Turn one with no persona/)).toBeInTheDocument();
  });


  it('marks a location’s row with its location', () => {
    renderBench(personaWorld, { tab: 'opening', opening: { data: personaData() } });
    expect(screen.getByRole('button', { name: /Harbor Steps.*Gulls wheel\./ })).toBeInTheDocument();
  });

  it('marks a persona’s row as Self', () => {
    renderBench(personaWorld, { tab: 'opening', opening: { data: personaData('e-wren') } });
    expect(screen.getByRole('button', { name: /Wren.*Narration \(Self\).*You are Wren\./ })).toBeInTheDocument();
  });

  it('leaves the persona pick to the lens bar', () => {
    renderBench(personaWorld, { tab: 'opening', opening: { data: personaData() } });
    expect(screen.queryByRole('combobox', { name: 'Persona' })).toBeNull();
  });

  it('says a world with no locations has nowhere to start', () => {
    const homeless: RuleWorld = { ...openingWorld, locations: [] };
    renderBench(homeless, {
      tab: 'opening',
      opening: { data: buildOpening(homeless, buildLens(homeless, EMPTY_LENS), {}) },
    });
    expect(screen.getByText(/nowhere to start/)).toBeInTheDocument();
  });
});

describe('TestBenchButton', () => {
  it('shows what is new, prominently', () => {
    render(<TestBenchButton count={7} newCount={3} open={false} onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Test Bench, 3 new findings' })).toBeInTheDocument();
    expect(screen.getByText('3')).toHaveClass('bg-warning');
  });

  it('drops to a muted total once nothing is new', () => {
    render(<TestBenchButton count={7} newCount={0} open={false} onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Test Bench, 7 findings' })).toBeInTheDocument();
    expect(screen.getByText('7')).toHaveClass('bg-muted');
  });

  it('counts a lone finding in the singular', () => {
    render(<TestBenchButton count={1} newCount={1} open={false} onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Test Bench, 1 new finding' })).toBeInTheDocument();
  });

  it('stays quiet at zero', () => {
    render(<TestBenchButton count={0} newCount={0} open={false} onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Test Bench' })).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('reads as pressed while the Bench is open', () => {
    render(<TestBenchButton count={0} newCount={0} open onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Test Bench' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('caps a runaway count so the icon button cannot grow', () => {
    render(<TestBenchButton count={140} newCount={0} open={false} onClick={vi.fn()} />);
    expect(screen.getByText('99+')).toBeInTheDocument();
  });

  it('puts a described dot in the count’s place when the check failed', () => {
    render(<TestBenchButton count={4} newCount={2} failed open={false} onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Test Bench, 2 new findings' });
    expect(button).toHaveAccessibleDescription('Couldn’t check this world for issues');
    expect(screen.queryByText('2')).toBeNull();
    expect(button.querySelector('.bg-destructive')).not.toBeNull();
  });
});

describe('the Issues list after a failed check', () => {
  it('shows the error line and Check Again on top, never Checking or a clean world', async () => {
    const onCheckAgain = vi.fn();
    renderBench(world([{ id: 'e1', name: 'Maren', aliases: ['Wren'] }]), { issues: { failed: true, onCheckAgain } });
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t check this world for issues');
    expect(screen.queryByText('Checking…')).toBeNull();
    expect(screen.queryByText('No Problems Found')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Check Again' }));
    expect(onCheckAgain).toHaveBeenCalledOnce();
  });

  it('keeps listing the rows raised outside the pass under the error line', () => {
    renderBench(defective, { issues: { failed: true } });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Old Tobb' })).toBeInTheDocument();
  });
});

describe('the failure row', () => {
  const failureRow = () => screen.getByRole('button', { name: 'Copy Details' }).parentElement!;

  it('offers Check Again beside Copy Details when a check timed out', async () => {
    const onCheckAgain = vi.fn();
    const props = benchProps(groupFindings(runRules(defective, new Set([RULES[0].id]))), { issues: { onCheckAgain } });
    render(<TestBench {...props} />, { wrapper: TooltipProvider });
    expect(screen.queryByRole('alert')).toBeNull();

    await userEvent.click(within(failureRow()).getByRole('button', { name: 'Check Again' }));
    expect(onCheckAgain).toHaveBeenCalledOnce();
  });

  it('offers no Check Again when every check in it failed with an error', () => {
    const throwing = { ...defective, worldOverview: { ...defective.worldOverview, name: `__benchThrow:${RULES[0].id}` } };
    renderBench(throwing);
    expect(within(failureRow()).queryByRole('button', { name: 'Check Again' })).toBeNull();
  });
});
