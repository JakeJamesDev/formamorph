// Storage is real (in-memory): SettingsProvider and the modal both read it on mount.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { ThemeProvider } from '@/components/theme-provider';
import { presetStoreCodec } from '@/lib/promptPresets';
import { buildStyledValues } from '@/lib/sectionStyle';
import { SettingsModal } from './SettingsModal';

vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('@/lib/embeddingWorkerClient', () => ({
  loadEmbeddingModel: () => Promise.resolve(),
  disposeEmbeddingModel: () => {},
  leaveEmbeddingModelRow: () => {},
}));

const SHIPPED = buildStyledValues(PROMPT_TEXT_DEFAULTS, 'markdown');
const MINE = {
  thinkingUserPrompt: 'Mine for Planning.', characterUserPrompt: 'Mine for Character.',
  storyboardUserPrompt: 'Mine for Storyboard.', diaryUserPrompt: 'Mine for Diary.', itemDescriptionUserPrompt: 'Mine for Item Descriptions.',
};

// Settings lists a prompt only while its feature is on.
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_characterDiaries', 'true');
});

describe('the planning, Diary and Item Descriptions user messages in Settings', () => {
  it.each([
    ['thinking', 'precall', 'thinkingUserPrompt', 'Recap', '<STORY RECAP>'],
    ['character', 'staged', 'characterUserPrompt', 'Character Identity', '<CHARACTER IDENTITY>'],
    ['storyboard', 'staged', 'storyboardUserPrompt', 'Intentions', '<CHARACTER INTENTIONS>'],
    ['diary', 'staged', 'diaryUserPrompt', 'Character Identity', '<CHARACTER IDENTITY>'],
    ['itemdescription', 'off', 'itemDescriptionUserPrompt', 'Item', '<ITEM>'],
  ] as const)('%s: shows its own text, and saves a chip from its bar to it alone', async (tab, mode, field, label, token) => {
    localStorage.setItem('FORMAMORPH_thinkingMode', mode);
    localStorage.setItem('FORMAMORPH_promptPresets', presetStoreCodec.serialize({
      activeId: 'mine', presets: [{ id: 'mine', name: 'Mine', values: { ...SHIPPED, ...MINE }, style: 'markdown' }],
    }));
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <SettingsProvider>
          <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" initialTab="prompts" initialPromptTab={tab} initialPromptSurface="user" />
        </SettingsProvider>
      </ThemeProvider>,
    );
    expect(await screen.findByText(MINE[field])).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: label }));
    const stored = presetStoreCodec.parse(localStorage.getItem('FORMAMORPH_promptPresets')!).presets[0].values;
    expect(stored[field]).toContain(token);
    expect({ ...stored, [field]: '' }).toEqual({ ...SHIPPED, ...MINE, [field]: '' });
  });
});
