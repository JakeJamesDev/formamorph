import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { toast } from 'react-toastify';
import { ExportPresetDialog, ImportPresetDialog } from './PresetShareDialogs';
import { buildSharedPreset, serializeSharedCode } from '@/lib/promptPresetShare';
import type { PresetOverview, PromptValues } from '@/lib/promptPresets';
import type { Tool } from '@/types';

const SCRIPT_TOOL_WARNING = 'This preset adds a Script Tool and turns it on. Its script runs code when the AI calls it. Read the script in the “Tools” tab.';

vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const APP = '2.1.0';
const values = { systemPrompt: 'X' } as unknown as PromptValues;
const dice: Tool = {
  id: 'u-dice', name: 'roll_dice', description: 'Purpose: dice.', params: [],
  handler: { kind: 'script', code: 'return 4;' }, emptyResult: '', offeredTo: ['narration'],
};

function openWith(overview?: PresetOverview) {
  render(<ImportPresetDialog open onOpenChange={() => {}} currentAppVersion={APP} existingUserNames={[]} userTools={[]} onImport={() => {}} />);
  const code = serializeSharedCode(buildSharedPreset({ name: 'Gift', style: 'markdown', values, overview }, APP));
  fireEvent.change(screen.getByPlaceholderText('FMPRESET1:…'), { target: { value: code } });
}

describe('ExportPresetDialog: copy', () => {
  const shared = buildSharedPreset({ name: 'Gift', style: 'markdown', values }, APP);
  const unhandled = vi.fn();
  beforeEach(() => { vi.clearAllMocks(); process.on('unhandledRejection', unhandled); });
  afterEach(() => { process.off('unhandledRejection', unhandled); vi.unstubAllGlobals(); });

  const copyWith = (writeText: () => Promise<void>) => {
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<ExportPresetDialog open onOpenChange={() => {}} shared={shared} />);
    fireEvent.click(screen.getByRole('button', { name: /copy/i }));
  };

  it('shows a failure toast and leaves no unhandled rejection when the write is refused', async () => {
    copyWith(() => Promise.reject(new Error('denied')));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't copy the share code"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(toast.success).not.toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('shows the success toast when the write works', async () => {
    copyWith(() => Promise.resolve());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Share code copied'));
  });
});

describe('ImportPresetDialog: Overview preview', () => {
  it('shows author, rendered description, tags, and models before import', () => {
    openWith({ author: 'Ann Author', description: 'Tuned for **small** models.', tags: ['dialogue'], models: ['Cydonia-24B'] });
    const w = within(screen.getByLabelText('Overview'));
    expect(w.getByText('Ann Author')).toBeTruthy();
    expect(w.getByText('small').getAttribute('data-streamdown')).toBe('strong');
    expect(w.queryByText(/\*\*/)).toBeNull();
    expect(w.getByText('dialogue')).toBeTruthy();
    expect(w.getByText('Cydonia-24B')).toBeTruthy();
    expect(screen.getByDisplayValue('Gift')).toBeTruthy();
  });

  it('shows only the fields that have content', () => {
    openWith({ author: '', description: '', tags: [], models: ['Nemo'] });
    const labels = screen.getAllByRole('term').map((t) => t.textContent);
    expect(labels).toEqual(['Models']);
  });

  it('shows no Overview for a payload without one', () => {
    openWith();
    expect(screen.queryAllByRole('term')).toHaveLength(0);
    expect(screen.getByDisplayValue('Gift')).toBeTruthy();
  });
});

describe('ImportPresetDialog: embedded Script Tools', () => {
  const paste = (userTools: Tool[]) => {
    render(<ImportPresetDialog open onOpenChange={() => {}} currentAppVersion={APP} existingUserNames={[]} userTools={userTools} onImport={() => {}} />);
    const code = serializeSharedCode(buildSharedPreset({ name: 'Gift', style: 'markdown', values, enabledTools: { 'u-dice': true }, tools: [dice] }, APP));
    fireEvent.change(screen.getByPlaceholderText('FMPRESET1:…'), { target: { value: code } });
  };

  it('warns before import when the preset will add a Script Tool', () => {
    paste([]);
    expect(screen.getByText(SCRIPT_TOOL_WARNING, { exact: false })).toBeTruthy();
  });

  it('does not warn when the name matches a local Tool, since nothing is added', () => {
    paste([{ ...dice, id: 'mine', handler: { kind: 'template', body: '4' } }]);
    expect(screen.queryByText(SCRIPT_TOOL_WARNING, { exact: false })).toBeNull();
    expect(screen.getByDisplayValue('Gift')).toBeTruthy();
  });
});

describe('ImportPresetDialog: tuning choice', () => {
  const onImport = vi.fn();
  const open = (tuning: Partial<Parameters<typeof buildSharedPreset>[0]> = {}) => {
    render(<ImportPresetDialog open onOpenChange={() => {}} currentAppVersion={APP} existingUserNames={[{ id: 'held', name: 'Mine' }]} userTools={[]} onImport={onImport} />);
    const code = serializeSharedCode(buildSharedPreset({ name: 'Gift', style: 'markdown', values, ...tuning }, APP));
    fireEvent.change(screen.getByPlaceholderText('FMPRESET1:…'), { target: { value: code } });
  };
  const rename = (name: string) => fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } });
  const tuningBox = () => screen.queryByRole('checkbox', { name: /tuning/i });
  const overwriteBox = () => screen.getByRole('checkbox', { name: /already exists/i });
  beforeEach(() => vi.clearAllMocks());

  it('offers a new preset the tuning of a file that holds only a reasoning budget', () => {
    open({ reasoningBudget: { narration: 20 } });
    expect(tuningBox()?.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/Include the preset's tuning.*Uncheck to use the default tuning\./)).toBeTruthy();
  });

  it('labels an overwrite as a replacement of the named preset when the file has tuning', () => {
    open({ verbatim: { narration: 2 } });
    rename('mine');
    fireEvent.click(overwriteBox());
    expect(screen.getByText(/^Replace the tuning of “Mine”.*Uncheck to keep its current tuning\./)).toBeTruthy();
    fireEvent.click(tuningBox()!);
    fireEvent.click(screen.getByRole('button', { name: 'Overwrite' }));
    expect(onImport).toHaveBeenCalledWith(expect.anything(), { includeTuning: false, name: 'mine', overwriteId: 'held' });
  });

  it('shows the choice for a file with no tuning only while Overwrite is checked', () => {
    open();
    rename('Mine');
    expect(tuningBox()).toBeNull();
    fireEvent.click(overwriteBox());
    expect(tuningBox()?.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/^This file has no tuning\. Reset the tuning of “Mine” to the defaults\./)).toBeTruthy();
    fireEvent.click(overwriteBox());
    expect(tuningBox()).toBeNull();
  });
});
