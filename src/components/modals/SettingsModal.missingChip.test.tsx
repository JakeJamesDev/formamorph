// Storage is real (in-memory): SettingsProvider and the modal both read it on mount.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { ThemeProvider } from '@/components/theme-provider';
import { DEFAULT_PRESET_ID, presetStoreCodec, type PromptValues } from '@/lib/promptPresets';
import { buildStyledValues } from '@/lib/sectionStyle';
import { SettingsModal } from './SettingsModal';

vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('@/lib/embeddingWorkerClient', () => ({
  loadEmbeddingModel: () => Promise.resolve(),
  disposeEmbeddingModel: () => {},
}));

const PROMPTS_KEY = 'FORMAMORPH_promptPresets';
const SHIPPED = buildStyledValues(PROMPT_TEXT_DEFAULTS, 'markdown');
const WITHOUT_CHIP = SHIPPED.itemPickPrompt.replace('<REPLY FORMAT>', '');

const stored = () => presetStoreCodec.parse(localStorage.getItem(PROMPTS_KEY)!).presets[0].values;

/** Opens a prompt of a preset that holds `values` over the built-in text. */
async function open(tab: string, surface: 'system' | 'user', values: Partial<PromptValues>, activeId = 'mine') {
  localStorage.setItem(PROMPTS_KEY, presetStoreCodec.serialize({
    activeId, presets: [{ id: 'mine', name: 'Mine', values: { ...SHIPPED, ...values }, style: 'markdown' }],
  }));
  render(
    <ThemeProvider>
      <SettingsProvider>
        <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" initialTab="prompts" initialPromptTab={tab} initialPromptSurface={surface} />
      </SettingsProvider>
    </ThemeProvider>,
  );
  await screen.findByRole('button', { name: 'Undo' });
}

const addButton = () => screen.queryByRole('button', { name: 'Add Reply Format' });

beforeEach(() => { localStorage.clear(); });

describe('the missing Reply Format warning', () => {
  it('shows after the chip is deleted, adds it back in place, and one Undo takes it out again', async () => {
    await open('itempick', 'system', {});
    expect(addButton()).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Remove Reply Format' }));
    await waitFor(() => expect(addButton()).toBeInTheDocument());
    expect(stored().itemPickPrompt).toBe(WITHOUT_CHIP);

    fireEvent.click(addButton()!);
    await waitFor(() => expect(addButton()).toBeNull());
    expect(stored().itemPickPrompt).toBe(SHIPPED.itemPickPrompt);

    fireEvent.mouseDown(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(addButton()).toBeInTheDocument());
    expect(stored().itemPickPrompt).toBe(WITHOUT_CHIP);
  });

  it('adds the chip from the Preview tab', async () => {
    await open('itempick', 'system', { itemPickPrompt: `<WORLD DESCRIPTION>\n\n${WITHOUT_CHIP}` });
    const preview = screen.getByRole('tab', { name: 'Preview' });
    fireEvent.mouseDown(preview);
    fireEvent.click(preview);
    expect(await screen.findByTestId('prompt-preview')).toBeInTheDocument();
    fireEvent.click(addButton()!);
    await waitFor(() => expect(addButton()).toBeNull());
    expect(stored().itemPickPrompt).toBe(`<WORLD DESCRIPTION>\n\n${SHIPPED.itemPickPrompt}`);
  });

  it('adds the chip once for two fast clicks', async () => {
    await open('itempick', 'system', { itemPickPrompt: WITHOUT_CHIP });
    const button = addButton()!;
    act(() => { button.click(); button.click(); });
    await waitFor(() => expect(addButton()).toBeNull());
    expect(stored().itemPickPrompt).toBe(SHIPPED.itemPickPrompt);
  });

  it('hides when the chip is added from the bar above the editor', async () => {
    await open('itempick', 'system', { itemPickPrompt: 'Mine' });
    fireEvent.click(screen.getByRole('button', { name: 'Reply Format' }));
    await waitFor(() => expect(addButton()).toBeNull());
    expect(stored().itemPickPrompt).toContain('<REPLY FORMAT>');
  });

  it.each([
    ['statpick', 'system', 'statPickPrompt'],
    ['inventory', 'user', 'inventoryUserPrompt'],
    ['skilluses', 'user', 'skillUsesUserPrompt'],
    ['timepassed', 'user', 'timePassedUserPrompt'],
    ['weather', 'user', 'weatherUserPrompt'],
    ['entitylocation', 'user', 'entityLocationUserPrompt'],
  ] as const)('shows on the %s %s text that lacks the chip', async (tab, surface, key) => {
    await open(tab, surface, { [key]: 'Mine' });
    expect(addButton()).toBeInTheDocument();
  });

  it('does not show on a system prompt whose chip is in the message', async () => {
    await open('inventory', 'system', { inventoryUserPrompt: 'What changed?' });
    expect(addButton()).toBeNull();
  });

  it('does not show for a prompt that is empty and off', async () => {
    await open('inventory', 'user', { inventoryPrompt: '', inventoryUserPrompt: 'What changed?' });
    expect(addButton()).toBeNull();
  });

  it('does not show for a built-in preset', async () => {
    await open('itempick', 'system', { itemPickPrompt: 'Mine' }, DEFAULT_PRESET_ID);
    expect(addButton()).toBeNull();
  });
});

describe('the missing Skills warning', () => {
  const addSkills = () => screen.queryByRole('button', { name: 'Add Skills' });

  it('shows on a Skill Updates prompt without the chip, and adds it back in place', async () => {
    await open('skilluses', 'system', { skillUsesPrompt: SHIPPED.skillUsesPrompt.replace('<SKILLS>', '') });
    fireEvent.click(addSkills()!);
    await waitFor(() => expect(addSkills()).toBeNull());
    expect(stored().skillUsesPrompt).toBe(SHIPPED.skillUsesPrompt);
  });

  it('does not show on a prompt that is empty and off', async () => {
    await open('skilluses', 'system', { skillUsesPrompt: '' });
    expect(addSkills()).toBeNull();
  });
});
