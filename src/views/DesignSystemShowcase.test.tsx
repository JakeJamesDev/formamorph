import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DesignSystemShowcase } from './DesignSystemShowcase';
import { settingsCopy } from '@/components/modals/settingsCopy';
import { NAV_RAIL_REFERENCE_STORAGE_KEY } from '@/components/design-system/NavRailReference';
import { seedSampleTierNames } from '@/test/tierNames';
import { loadEmbeddingModel, disposeEmbeddingModel } from '@/lib/embeddingWorkerClient';

vi.mock('@/lib/embeddingWorkerClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/embeddingWorkerClient')>()),
  loadEmbeddingModel: vi.fn(() => Promise.resolve()),
  disposeEmbeddingModel: vi.fn(() => Promise.resolve()),
}));

const renderShowcase = () => render(
  <ThemeProvider storageKey="design-system-test-theme">
    <TooltipProvider>
      <DesignSystemShowcase />
    </TooltipProvider>
  </ThemeProvider>,
);

beforeEach(() => {
  seedSampleTierNames();
  localStorage.clear();
  document.documentElement.classList.remove('light', 'dark');
});

afterEach(() => vi.restoreAllMocks());

describe('settings design reference', () => {
  it('resolves a system-dark preview before the root theme effect runs', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(prefers-color-scheme: dark)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList);

    renderShowcase();

    expect(screen.getByText('The lanterns wake along the harbor.').parentElement)
      .toHaveAttribute('data-reference-theme', 'dark');
  });

  it('renders the production Display and Output sections in order', () => {
    renderShowcase();

    const headings = (name: string) => within(screen.getByRole('region', { name }))
      .getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent).filter((text) => text !== name);
    expect(headings('Display Reference')).toEqual(['Appearance', 'Scene', 'Weather', 'Narration', 'Accessibility', 'Inspection']);
    expect(headings('Output Reference')).toEqual(
      ['Turn Extras', 'Reasoning', 'Tools', 'Memory', 'Time', 'Lore', 'Characters', 'Choices', 'Attachments', 'Performance'],
    );
  });

  it('switches between the Simple and Advanced row sets', async () => {
    const user = userEvent.setup();
    renderShowcase();

    const modeSelect = screen.getByRole('combobox', { name: 'Settings Mode' });
    expect(modeSelect).toHaveTextContent('Advanced');
    await user.click(screen.getByRole('checkbox', { name: settingsCopy().markdownFormatting.label }));
    await user.click(modeSelect);
    await user.click(screen.getByRole('option', { name: /^Simple/ }));
    expect(screen.queryByRole('checkbox', { name: settingsCopy().markdownFormatting.label })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Memory' })).toBeNull();
    expect(modeSelect).toHaveAccessibleDescription('Hidden settings differ from their defaults');

    await user.click(modeSelect);
    await user.click(screen.getByRole('option', { name: /^Advanced/ }));
    expect(screen.getByRole('checkbox', { name: settingsCopy().markdownFormatting.label })).not.toBeChecked();
    expect(screen.getByRole('heading', { name: 'Memory' })).toBeInTheDocument();
  });

  it('changes production controls without writing settings or the theme', async () => {
    const user = userEvent.setup();
    renderShowcase();
    const root = document.documentElement;
    const rootClasses = root.className;
    const rootPalette = root.getAttribute('data-theme');

    const music = screen.getByRole('checkbox', { name: settingsCopy().backgroundMusic.label });
    await user.click(music);
    expect(music).not.toBeChecked();

    const palette = screen.getByRole('combobox', { name: settingsCopy().themeColor.label });
    await user.click(palette);
    await user.click(await screen.findByRole('option', { name: 'Purple' }));
    expect(palette).toHaveTextContent('Purple');

    const output = screen.getByRole('region', { name: 'Output Reference' });
    const planning = within(output).getByRole('radio', { name: /^Planning/ });
    await user.click(planning);
    expect(planning).toHaveAttribute('data-state', 'on');

    const display = screen.getByRole('region', { name: 'Display Reference' });
    await user.click(within(display).getByRole('radio', { name: /^Dark/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Settings saves the Dark theme at this step.');

    const sample = screen.getByText('The lanterns wake along the harbor.').parentElement;
    expect(sample).toHaveAttribute('data-reference-theme', 'dark');
    expect(sample).toHaveAttribute('data-theme', 'purple');

    expect(localStorage).toHaveLength(0);
    expect(root.className).toBe(rootClasses);
    expect(root.getAttribute('data-theme')).toBe(rootPalette);
  });

  it('turns on semantic features without loading the embedding model', async () => {
    const user = userEvent.setup();
    renderShowcase();

    // Memory Priority and Semantic Lore use the model by default. With both off, each box below is the only use.
    screen.getByRole('slider', { name: settingsCopy().memoryPriority.label }).focus();
    await user.keyboard('{End}');
    await user.click(screen.getByRole('checkbox', { name: settingsCopy().semanticLore.label }));
    const status = screen.getByRole('status');
    for (const label of [settingsCopy().semanticLore.label, settingsCopy().sceneRecall.label]) {
      await user.click(screen.getByRole('checkbox', { name: label }));
      expect(status).toHaveTextContent('The reference skipped the embedding model download.');
      await user.click(screen.getByRole('checkbox', { name: label }));
      expect(status).toHaveTextContent('The reference skipped the embedding model unload.');
    }

    expect(loadEmbeddingModel).not.toHaveBeenCalled();
    expect(disposeEmbeddingModel).not.toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
  });

  it('opens the nested Display dialogs against local settings', async () => {
    const user = userEvent.setup();
    renderShowcase();

    await user.click(screen.getAllByRole('button', { name: /customize/i })[0]);
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: /choose reveal animation/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /preview theme/i }));
    expect(await screen.findByText(/Starts from your current .* theme/)).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
  });

  it('keeps the Live Sample in its own block', () => {
    renderShowcase();

    const sample = screen.getByRole('region', { name: 'Live Sample' });
    expect(within(sample).getByText('The lanterns wake along the harbor.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Display Reference' }))
      .queryByText('The lanterns wake along the harbor.')).toBeNull();
  });

  it('labels a Default and a Selected example in the control states reference', () => {
    renderShowcase();

    const states = screen.getByRole('region', { name: 'Control States' });

    expect(within(states).getByRole('textbox', { name: 'Model Name' })).toHaveValue('Silver Siren 12B');

    const paragraphLimit = within(states).getByRole('radiogroup', { name: 'Paragraph Limit' });
    const selected = within(paragraphLimit).getAllByRole('radio', { checked: true });
    expect(selected).toHaveLength(1);
    expect(within(paragraphLimit).getByRole('radio', { name: /^Auto/ })).toHaveAttribute('data-state', 'on');
  });

  it('shows the two-ended slider, which keeps its value in the reference', async () => {
    renderShowcase();

    const priority = within(screen.getByRole('region', { name: 'Control States' })).getByRole('slider', { name: 'Diary Priority' });
    expect(priority).toHaveAttribute('aria-valuetext', 'Newest 3, Most Relevant 2');
    priority.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(priority).toHaveAttribute('aria-valuetext', 'Newest 2, Most Relevant 3');
    expect(localStorage.getItem('FORMAMORPH_diaryPriority')).toBeNull();
  });
});

describe('markdown editing reference', () => {
  it('opens the production editor with realistic local content and rendered preview', async () => {
    const user = userEvent.setup();
    renderShowcase();

    await user.click(screen.getByRole('tab', { name: 'Markdown' }));

    expect(screen.getByRole('heading', { name: 'Markdown Editing Reference' })).toBeInTheDocument();
    expect(screen.getByLabelText('Bold')).toBeInTheDocument();
    expect(screen.getByLabelText('Heading level')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'World Introduction' }))
      .toHaveTextContent('The Night Glass');

    await user.click(screen.getByRole('tab', { name: 'Preview' }));

    expect(screen.getByRole('heading', { name: 'The Night Glass' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'old observatory' })).toBeInTheDocument();
    expect(screen.getByLabelText('Bold')).toBeDisabled();
    expect(localStorage).toHaveLength(0);
  });
});

describe('community card reference', () => {
  it('registers the production card reference in the showcase', async () => {
    const user = userEvent.setup();
    renderShowcase();

    await user.click(screen.getByRole('tab', { name: 'Community Cards' }));

    expect(screen.getByRole('heading', { name: 'Community Creation Cards' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Unlike — 286 likes/ })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('find bar reference', () => {
  it('registers the production Find bar in the showcase', async () => {
    const user = userEvent.setup();
    renderShowcase();

    await user.click(screen.getByRole('tab', { name: 'Find' }));

    expect(screen.getByRole('heading', { name: 'Find Bar Reference' })).toBeInTheDocument();
    expect(screen.getByRole('search', { name: 'Find and replace in world' })).toBeInTheDocument();
  });
});

describe('code templates reference', () => {
  it('registers the production Code Templates dialog in the showcase', async () => {
    const user = userEvent.setup();
    renderShowcase();

    await user.click(screen.getByRole('tab', { name: 'Code Templates' }));

    expect(screen.getByRole('heading', { name: 'Code Templates' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Code Templates' })).toBeInTheDocument();
  });
});

describe('main menu context menu reference', () => {
  it('registers the production tile menu in the showcase', async () => {
    const user = userEvent.setup();
    renderShowcase();

    await user.click(screen.getByRole('tab', { name: 'Context Menu' }));

    expect(screen.getByRole('heading', { name: 'Grouped Context Actions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sample entity/i })).toBeInTheDocument();
  });
});

describe('narration turn reference', () => {
  it('registers the production Turn Card, Scene Plate, and choice rows in the showcase', async () => {
    const user = userEvent.setup();
    renderShowcase();

    await user.click(screen.getByRole('tab', { name: 'Narration Turn' }));

    const latest = screen.getByRole('region', { name: 'Latest Page' });
    expect(within(latest).getByRole('button', { name: 'Zoom image' })).toBeInTheDocument();
    expect(within(latest).getByRole('button', { name: 'Regenerate Narration' })).toBeInTheDocument();
    expect(within(latest).getByTestId('choice-rows')).toBeInTheDocument();
  });
});

describe('rich list references', () => {
  it('registers the production-backed World Editor and Save/Load lists', async () => {
    const user = userEvent.setup();
    renderShowcase();

    await user.click(screen.getByRole('tab', { name: 'Rich Lists' }));

    expect(screen.getByRole('heading', { name: 'World Editor List' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Save and Load List' })).toBeInTheDocument();
  });
});

describe('breadcrumb picker reference', () => {
  it('shows the collapsed breadcrumb, the shared pick, and the empty and no-match lines', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Breadcrumb Picker' }));

    await user.click(screen.getByRole('combobox', { name: 'Default' }));
    expect(await screen.findByText('Lineage › … › Storms')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Search…'), 'zzz');
    expect(screen.getByText('No matches')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('combobox', { name: 'Picked' }));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getAllByRole('option')).toHaveLength(4);
    expect(listbox.querySelectorAll('[data-state="checked"]')).toHaveLength(2);
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('combobox', { name: 'Empty' }));
    expect(await screen.findByText('Nothing to pick')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('combobox', { name: 'Disabled Row' }));
    const disabledRow = await screen.findByRole('option', { name: /Fatigue/ });
    expect(disabledRow).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');

    expect(screen.getByRole('combobox', { name: 'Unavailable' })).toBeDisabled();
  });
});

describe('filter row reference', () => {
  it('shows the staff and user rows with the Filters button at its default', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Filter Row' }));

    const staff = screen.getByRole('region', { name: 'Staff Queue' });
    expect(within(staff).getByLabelText('Filter by status')).toBeInTheDocument();
    expect(within(staff).getByLabelText('Sort by')).toBeInTheDocument();
    expect(within(staff).getByRole('button', { name: 'More Filters' })).toBeInTheDocument();

    const userTab = screen.getByRole('region', { name: 'User Tab' });
    expect(within(userTab).getByLabelText('Which threads')).toBeInTheDocument();
    expect(within(userTab).getByRole('button', { name: 'Report a Bug' })).toBeInTheDocument();
    await user.click(within(userTab).getByRole('button', { name: 'More Filters' }));
    expect(within(userTab).getByRole('button', { name: 'Reset Filters' })).toBeDisabled();
  });
});

describe('preset header reference', () => {
  it('registers the production header, badge and Reset and Compare pair in the showcase', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Preset Header' }));

    expect(screen.getByRole('region', { name: 'Preset Header Reference' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Editable, Wide' })).getByRole('button', { name: 'Duplicate' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Editable, Narrow' })).getByRole('button', { name: 'Preset Actions' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Missing Model' })).getByText(/^Reachable, but no/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Single Prompt' })).getByRole('button', { name: 'Compare Narration Prompt' })).toBeInTheDocument();
  });
});

describe('supporter flair reference', () => {
  it('shows badges, names, and ringed Profile Images in both themes beside the staff badges', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Supporter Flair' }));

    for (const theme of ['Light Theme', 'Dark Theme']) {
      const panel = screen.getByRole('region', { name: theme });
      expect(within(panel).getAllByText('Supporter').length).toBeGreaterThan(0);
      expect(within(panel).getAllByText('Supporter+').length).toBeGreaterThan(0);
      for (const staff of ['Mod', 'Dev', 'Admin']) expect(within(panel).getAllByText(staff).length).toBeGreaterThan(0);
      expect(panel.querySelectorAll('[class*="ring-supporter"]').length).toBeGreaterThan(0);
    }
  });
});

describe('sections bar reference', () => {
  it('draws the editor registry as a Sections bar, and follows the mode switch', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Sections Bar' }));

    const region = screen.getByRole('region', { name: 'Sections Bar' });
    const sections = () => within(region).getByRole('button', { name: /^Sections/ });
    const bar = () => within(region).getByRole('tablist', { name: 'Editor Sections' });
    await user.click(sections());
    expect(within(bar()).getAllByRole('tab')).toHaveLength(15);
    // Lines split the groups; no group name is drawn.
    expect(bar().querySelectorAll('[data-sections-separator]')).toHaveLength(4);
    expect(within(bar()).queryByText('Content')).toBeNull();
    await user.click(within(bar()).getByRole('tab', { name: 'Traits' }));
    expect(sections()).toHaveTextContent('Traits');
    expect(within(region).getByText('The trait tree beside the selected trait\'s details.')).toBeInTheDocument();

    await user.click(within(region).getByRole('radio', { name: 'Simple' }));
    await user.click(sections());
    expect(within(bar()).getAllByRole('tab')).toHaveLength(11);
    expect(localStorage).toHaveLength(0);
  });
});

describe('nav rail reference', () => {
  it('draws the editor registry as the rail, collapses under its own key, and follows No Room and Disabled', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Nav Rail' }));

    const region = screen.getByRole('region', { name: 'Nav Rail' });
    const rail = within(region).getByRole('tablist', { name: 'Sample Editor Sections' });
    expect(within(rail).getAllByRole('tab')).toHaveLength(15);
    await user.click(within(rail).getByRole('tab', { name: 'Traits' }));
    expect(within(region).getByText('The trait tree beside the selected trait\'s details.')).toBeInTheDocument();

    await user.click(within(region).getByRole('button', { name: 'Collapse' }));
    expect(within(region).getByRole('button', { name: 'Expand' })).toBeEnabled();
    expect(Object.keys(localStorage)).toEqual([NAV_RAIL_REFERENCE_STORAGE_KEY]);
    await user.click(within(region).getByRole('button', { name: 'Expand' }));

    await user.click(within(region).getByRole('checkbox', { name: 'No Room' }));
    expect(within(region).getByRole('button', { name: 'Expand' })).toBeDisabled();

    await user.click(within(region).getByRole('checkbox', { name: 'Disabled' }));
    within(rail).getAllByRole('tab').forEach((tab) => expect(tab).toBeDisabled());
    expect(within(rail).getByRole('tab', { selected: true })).toHaveAccessibleName('Traits');
  });
});

describe('history controls reference', () => {
  it('shows the desktop pill and the mobile icon over one sample history, touching no storage', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'History Controls' }));

    const region = screen.getByRole('region', { name: 'History Controls' });
    const pill = within(region).getByRole('group', { name: 'History' });
    expect(within(pill).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Undo', 'Redo', 'History']);
    expect(within(within(region).getByRole('region', { name: 'Mobile sample' })).getAllByRole('button', { name: 'History' })).toHaveLength(1);

    await user.click(within(pill).getByRole('button', { name: 'History' }));
    expect(within(region).getByRole('dialog', { name: 'History' })).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
  });
});

describe('chip options reference', () => {
  it('opens the production dialog on each sample and writes no storage', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Chip Options' }));
    expect(screen.getByRole('region', { name: 'Chip Options Reference' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open Entities Chip' }));
    const entities = await screen.findByRole('dialog', { name: 'Chip Options' });
    expect(within(entities).getByText('What the AI Reads')).toBeInTheDocument();
    for (const row of ['Only With', 'Include', 'Stat Detail']) {
      expect(within(entities).getByRole('group', { name: row })).toBeInTheDocument();
    }
    const onlyWithStats = within(within(entities).getByRole('group', { name: 'Only With' })).getByRole('checkbox', { name: 'Stats' });
    expect(onlyWithStats).not.toBeChecked();
    await user.click(onlyWithStats);
    expect(onlyWithStats).toBeChecked();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Open Placeholder Chip' }));
    const placeholder = await screen.findByRole('dialog', { name: 'Chip Options' });
    expect(within(placeholder).queryByText('What the AI Reads')).toBeNull();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('checkbox', { name: 'Editable' }));
    await user.click(screen.getByRole('button', { name: 'Open Stats Chip' }));
    const readOnly = await screen.findByRole('dialog', { name: 'Chip Options' });
    within(within(readOnly).getByRole('group', { name: 'Stat Detail' })).getAllByRole('checkbox')
      .forEach((box) => expect(box).toBeDisabled());
    expect(localStorage).toHaveLength(0);
  });
});

describe('code hover card reference', () => {
  it('shows the card and the Find All Uses list in both themes, writing no storage', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Code Hover Card' }));

    const region = screen.getByRole('region', { name: 'Code Hover Card Reference' });
    for (const theme of ['Light Theme', 'Dark Theme']) {
      expect(within(within(region).getByRole('region', { name: theme })).getByRole('region', { name: 'Stat' })).toHaveTextContent('stats.Fatigue');
    }
    expect(localStorage).toHaveLength(0);
  });
});

describe('surface app bar reference', () => {
  it('draws the bar in order with a sample world name and its controls, touching no storage', async () => {
    const user = userEvent.setup();
    renderShowcase();
    await user.click(screen.getByRole('tab', { name: 'Surface App Bar' }));

    const region = screen.getByRole('region', { name: 'Surface App Bar' });
    const order = [
      within(region).getByRole('button', { name: 'Back' }),
      within(region).getByRole('heading', { name: 'World Editor' }),
      within(region).getByText('Sedge Landing'),
      within(region).getByRole('textbox', { name: 'Search World' }),
      within(region).getByRole('combobox', { name: 'Sample editor mode' }),
      within(region).getByRole('button', { name: 'Test Bench' }),
      within(region).getByRole('button', { name: 'Save' }),
      within(region).getByRole('button', { name: 'Save options' }),
    ];
    order.slice(1).forEach((el, i) => {
      expect(order[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    // The Save face's own stacked labels are not save-state text.
    expect(within(region).queryByText(/^(Saved|Unsaved changes)$/, { ignore: '[data-save-face] *' })).toBeNull();
    expect(within(region).queryByRole('radiogroup')).toBeNull();

    await user.click(within(region).getByRole('button', { name: 'Save' }));
    expect(within(region).getByText('Last action: Save.')).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Saving…' })).toBeInTheDocument();
    expect(await within(region).findByRole('button', { name: 'Saved' })).toBeInTheDocument();

    await user.click(within(region).getByRole('checkbox', { name: 'Fail Saves' }));
    await user.click(within(region).getByRole('button', { name: 'Make a Change' }));
    await user.click(within(region).getByRole('button', { name: 'Save' }));
    expect(await within(region).findByRole('button', { name: 'Failed' })).toBeEnabled();

    await user.click(within(region).getByRole('button', { name: 'Save options' }));
    await user.click(await screen.findByRole('button', { name: 'Export World' }));
    expect(within(region).getByText('Last action: Export World.')).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
  });
});
