// Storage is real (in-memory): SettingsProvider and the modal both read it on mount.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { SettingsProvider, type ThinkingMode } from '@/contexts/SettingsContext';
import { ThemeProvider } from '@/components/theme-provider';
import { presetStoreCodec, type PromptValues } from '@/lib/promptPresets';
import { buildStyledValues } from '@/lib/sectionStyle';
import { SettingsModal } from './SettingsModal';

vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('@/lib/embeddingWorkerClient', () => ({
  loadEmbeddingModel: () => Promise.resolve(),
  disposeEmbeddingModel: () => {},
  leaveEmbeddingModelRow: () => {},
}));

const SHIPPED = buildStyledValues(PROMPT_TEXT_DEFAULTS, 'markdown');
const SKIPPED = /^Not sent while Thinking is/;

/** Opens one of Narration's texts under `mode`, in a preset that holds `values` over the built-in text. */
async function open(mode: ThinkingMode, surface: 'user' | 'messages', values: Partial<PromptValues> = {}) {
  localStorage.setItem('FORMAMORPH_thinkingMode', mode);
  localStorage.setItem('FORMAMORPH_promptPresets', presetStoreCodec.serialize({
    activeId: 'mine', presets: [{ id: 'mine', name: 'Mine', values: { ...SHIPPED, ...values }, style: 'markdown' }],
  }));
  render(
    <ThemeProvider>
      <SettingsProvider>
        <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" initialTab="prompts" initialPromptTab="narration" initialPromptSurface={surface} />
      </SettingsProvider>
    </ThemeProvider>,
  );
  await screen.findAllByRole('button', { name: 'Undo' });
}

const PLAN_LABELS = ['Inline Plan Message', 'Turn Plan Message'];
const SKIPPED_LABELS = ['Direction Message', 'Since Last Turn Message', 'Effects Message'];
const ALL_LABELS = ['Recap Message', 'Now Message', 'Recall Message', ...SKIPPED_LABELS, 'Skills Message', ...PLAN_LABELS];

beforeEach(() => { localStorage.clear(); });

describe('the narration messages in Settings', () => {
  it.each([
    ['off', [], []],
    ['inline', ['Inline Plan Message'], SKIPPED_LABELS],
    ['precall', ['Turn Plan Message'], SKIPPED_LABELS],
    ['staged', ['Turn Plan Message'], SKIPPED_LABELS],
  ] as const)('under %s, show the plan message that mode sends and mark the ones it skips', async (mode, plans, skips) => {
    await open(mode, 'messages');
    expect(screen.getByText('Skills Message')).toBeInTheDocument();
    expect(PLAN_LABELS.filter((label) => screen.queryByText(label))).toEqual(plans);
    // A note belongs to the last label above it.
    const labels = ALL_LABELS.flatMap((label) => screen.queryAllByText(label));
    const marked = screen.queryAllByText(SKIPPED).map((note) =>
      labels.filter((label) => label.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1)?.textContent);
    expect(marked).toEqual(skips);
  });

  it('keeps the text of a plan message that a mode change hides', async () => {
    const text = 'Plan in one line.';
    const user = userEvent.setup();
    const think = async (name: string) => {
      await user.click(screen.getByRole('tab', { name: 'Output' }));
      await user.click(screen.getByRole('radio', { name }));
      await user.click(screen.getByRole('tab', { name: 'Prompts' }));
      await user.click(screen.getByRole('button', { name: 'Messages' }));
    };
    await open('inline', 'messages', { inlinePlanPrompt: text });
    expect(screen.getByText(text)).toBeInTheDocument();
    await think('Staged');
    expect(screen.queryByText(text)).toBeNull();
    await think('Inline');
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it.each([
    ['skillsMessagePrompt', 'Skills Message', 'inline'],
    ['inlinePlanPrompt', 'Inline Plan Message', 'inline'],
    ['turnPlanPrompt', 'Turn Plan Message', 'staged'],
  ] as const)('resets %s alone from the field named %s', async (key, label, mode) => {
    const edited = { skillsMessagePrompt: 'Mine: <SKILLS>', inlinePlanPrompt: 'Plan in one line.', turnPlanPrompt: 'Mine: <TURN PLAN>' };
    const user = userEvent.setup();
    await open(mode, 'messages', edited);
    await user.click(screen.getByRole('button', { name: `Reset ${label}` }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
    const stored = presetStoreCodec.parse(localStorage.getItem('FORMAMORPH_promptPresets')!).presets.find(({ id }) => id === 'mine')!.values;
    expect(stored).toMatchObject({ ...edited, [key]: SHIPPED[key] });
  });

  it('offers the Skills and Turn Plan chips in the user message', async () => {
    await open('off', 'user', { narrationUserPrompt: '<PLAYER ACTION>' });
    for (const name of ['Skills', 'Turn Plan']) expect(screen.getByRole('button', { name })).toBeEnabled();
  });

  it('marks the built-in user message as skipped while Thinking is Planning', async () => {
    await open('precall', 'user');
    expect(screen.getByText('Not sent while Thinking is Planning')).toBeInTheDocument();
  });

  it('does not mark a user message that holds the Turn Plan chip', async () => {
    await open('precall', 'user', { narrationUserPrompt: '<PLAYER ACTION>\n\n<TURN PLAN>' });
    expect(screen.queryByText(SKIPPED)).toBeNull();
  });
});
