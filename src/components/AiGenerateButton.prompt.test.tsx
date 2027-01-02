import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import type { AiCall } from '@/lib/aiRequest/aiRequestSpec';
import { EditorModeContext, type EditorMode } from '@/lib/editorMode';
import { HELPER_PROMPT_KEYS } from '@/lib/helperPrompts';
import AiGenerateButton from './AiGenerateButton';

/** The arrow beside the generate buttons: its menu, its dialog, and what the next click then sends. */

const requestAiText = vi.hoisted(() => vi.fn());
vi.mock('@/lib/aiRequest/aiText', () => ({ requestAiText }));

let settings: ReturnType<typeof useSettings>;
const Probe = () => { settings = useSettings(); return null; };

/** What each click sent, oldest first. */
const calls = () => requestAiText.mock.calls.map(([, call]) => call as AiCall);

type Mode = 'playerDesc' | 'aiDesc' | 'summary' | 'tags';

function Field({ mode, kind }: { mode: Mode; kind: 'character' | 'location' }) {
  const [text, setText] = useState('');
  return <><output>{text}</output><AiGenerateButton mode={mode} kind={kind} source="Wren keeps the ferry." onChange={setText} /></>;
}

function open({ editor = 'advanced', mode = 'playerDesc', kind = 'character', inDialog = false }: {
  editor?: EditorMode; mode?: Mode; kind?: 'character' | 'location'; inDialog?: boolean;
} = {}) {
  render(
    <SettingsProvider>
      <Probe />
      <EditorModeContext.Provider value={{ mode: editor, advanced: editor === 'advanced', setMode: () => {} }}>
        {inDialog
          ? <Dialog open><DialogContent><DialogTitle>Edit Entity</DialogTitle><Field mode={mode} kind={kind} /></DialogContent></Dialog>
          : <Field mode={mode} kind={kind} />}
      </EditorModeContext.Provider>
    </SettingsProvider>,
  );
}

const face = () => screen.getByRole('button', { name: 'Generate player-facing description', hidden: true });
const arrow = () => screen.getByRole('button', { name: 'Player-Facing Description Prompt', hidden: true });
const openMenu = async () => { fireEvent.click(arrow()); return screen.findByRole('menu'); };
const openPage = async (item: 'Edit Prompt' | 'Options') => {
  fireEvent.click(within(await openMenu()).getByRole('menuitem', { name: item }));
  return screen.findByRole('dialog', { name: 'Player-Facing Description Prompt' });
};

beforeEach(() => {
  localStorage.clear();
  requestAiText.mockReset().mockResolvedValue('A quiet ferry keeper.');
  localStorage.setItem('FORMAMORPH_promptPresets', JSON.stringify({
    activeId: 'mine', presets: [{ id: 'mine', name: 'Mine', style: 'markdown', values: PROMPT_TEXT_DEFAULTS }],
  }));
});

describe('the arrow of a generate button', () => {
  it('opens a menu whose rows each open their own page of one dialog', async () => {
    open();
    let dialog = await openPage('Options');
    expect(within(dialog).getByRole('tab', { name: 'Options' })).toHaveAttribute('aria-selected', 'true');
    expect(await within(dialog).findByText('Max Output')).toBeVisible();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    dialog = await openPage('Edit Prompt');
    expect(within(dialog).getByRole('tab', { name: 'Prompt' })).toHaveAttribute('aria-selected', 'true');
  });

  it('moves through the menu with the arrow keys, and Escape closes the menu alone', async () => {
    open({ inDialog: true });
    arrow().focus();
    const menu = await openMenu();
    const [edit, options] = within(menu).getAllByRole('menuitem');
    await waitFor(() => expect(edit).toHaveFocus());
    expect(fireEvent.keyDown(edit, { key: 'ArrowDown' }), 'the key also scrolls the page').toBe(false);
    expect(options).toHaveFocus();
    fireEvent.keyDown(options, { key: 'ArrowDown' });
    expect(edit).toHaveFocus();
    fireEvent.keyDown(edit, { key: 'ArrowUp' });
    expect(options).toHaveFocus();
    fireEvent.keyDown(options, { key: 'Home' });
    expect(edit).toHaveFocus();
    fireEvent.keyDown(edit, { key: 'End' });
    expect(options).toHaveFocus();
    fireEvent.keyDown(edit, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(arrow()).toHaveFocus());
    expect(screen.getByRole('dialog', { name: 'Edit Entity' })).toBeVisible();
  });

  it('gives focus back to the arrow when the dialog closes', async () => {
    open();
    const dialog = await openPage('Edit Prompt');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(arrow()).toHaveFocus());
  });

  it('gives focus back to the arrow when the menu closes after an earlier pick', async () => {
    open();
    fireEvent.keyDown(await openPage('Edit Prompt'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.keyDown(await openMenu(), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(arrow()).toHaveFocus());
  });

  it('keeps clicks in the dialog from the field around the button', async () => {
    const onClick = vi.fn();
    render(<SettingsProvider><div onClick={onClick}><Field mode="playerDesc" kind="character" /></div></SettingsProvider>);
    const dialog = await openPage('Edit Prompt');
    onClick.mockClear();
    fireEvent.click(within(dialog).getByText('Saved in the preset Mine'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('shows in Advanced mode only, and never on image tags', () => {
    const only = (name: string) => expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([name]);
    open({ editor: 'simple' });
    only('Generate player-facing description');
    cleanup();
    open({ mode: 'tags' });
    only('Generate image tags');
  });
});

describe('the saved prompt', () => {
  it.each(['advanced', 'simple'] as const)('goes out with the next click in %s mode, its chips filled in for the subject', async (editor) => {
    open({ editor, kind: 'location' });
    act(() => settings.setPlayerDescriptionPrompt('Sing about <SUBJECT>.'));
    fireEvent.click(face());
    await waitFor(() => expect(screen.getByText('A quiet ferry keeper.')).toBeVisible());
    expect(calls()).toEqual([expect.objectContaining({
      requestType: 'playerDescription', systemPrompt: 'Sing about this place.', messages: [{ role: 'user', content: 'Wren keeps the ferry.' }],
    })]);
  });

  it('sends nothing while it is empty, and the arrow still opens the dialog', async () => {
    open();
    act(() => settings.setPlayerDescriptionPrompt(''));
    expect(face()).toHaveAttribute('aria-disabled', 'true');
    expect(face()).toHaveAccessibleDescription('The prompt for this button is empty');
    fireEvent.click(face());
    expect(calls()).toEqual([]);
    await openPage('Edit Prompt');
  });

  it('leaves the image tag button on the image tag prompt', async () => {
    open({ mode: 'tags' });
    act(() => settings.setImageTagPrompt('List tags.'));
    fireEvent.click(screen.getByRole('button', { name: 'Generate image tags' }));
    await waitFor(() => expect(calls()).toEqual([expect.objectContaining({ requestType: 'imageTags', systemPrompt: 'List tags.' })]));
  });

  it('shows its chips by name in the Compare window', async () => {
    open();
    act(() => settings.setPlayerDescriptionPrompt('Sing about <SUBJECT>.'));
    const dialog = await openPage('Edit Prompt');
    fireEvent.click(await within(dialog).findByRole('button', { name: /^Compare/ }));
    const compare = await screen.findByRole('dialog', { name: /vs\. Default/ });
    await waitFor(() => expect(within(compare).getAllByText('Subject Details').length).toBeGreaterThan(0));
    expect(compare).not.toHaveTextContent('<SUBJECT');
  });

  it('counts a space as text', () => {
    open();
    act(() => settings.setPlayerDescriptionPrompt(' '));
    expect(face()).not.toHaveAttribute('aria-disabled');
    fireEvent.click(face());
    expect(calls()).toHaveLength(1);
  });

  it('points at Advanced mode while it is empty in Simple mode', () => {
    open({ editor: 'simple' });
    act(() => settings.setPlayerDescriptionPrompt(''));
    expect(face()).toHaveAccessibleDescription(/Advanced mode/);
    fireEvent.click(face());
    expect(calls()).toEqual([]);
  });

  it('is saved to the active preset by an edit in the dialog, and the next click sends it', async () => {
    open();
    act(() => settings.setPlayerDescriptionPrompt('Sing.'));
    const dialog = await openPage('Edit Prompt');
    fireEvent.click(await within(dialog).findByRole('button', { name: /^Reset/ }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
    const stored = () => (JSON.parse(localStorage.getItem('FORMAMORPH_promptPresets')!) as { presets: { values: Record<string, string> }[] }).presets[0].values;
    await waitFor(() => expect(stored().playerDescriptionPrompt).toBe(PROMPT_TEXT_DEFAULTS.playerDescriptionPrompt));
    fireEvent.click(face());
    expect(calls()[0].systemPrompt).toMatch(/note about this character into the description a player reads/);
  });
});

describe('each button', () => {
  it.each([
    ['summary', 'descriptionSummary', 'Generate summary', 'AI-Facing Summary Prompt', []],
    ['playerDesc', 'playerDescription', 'Generate player-facing description', 'Player-Facing Description Prompt', ['Subject', 'Subject Details']],
    ['aiDesc', 'aiDescription', 'Generate AI-facing description', 'AI-Facing Description Prompt', ['Subject', 'Subject Details']],
  ] as const)('%s opens, changes and sends its own prompt, with its own chips', async (mode, requestType, name, title, chips) => {
    open({ mode });
    act(() => {
      settings.setDescriptionSummaryPrompt('Sing descriptionSummary.');
      settings.setPlayerDescriptionPrompt('Sing playerDescription.');
      settings.setAiDescriptionPrompt('Sing aiDescription.');
    });
    fireEvent.click(screen.getByRole('button', { name }));
    expect(calls()).toEqual([expect.objectContaining({ requestType, systemPrompt: `Sing ${requestType}.` })]);

    fireEvent.click(screen.getByRole('button', { name: title }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit Prompt' }));
    const dialog = await screen.findByRole('dialog', { name: title });
    expect(await within(dialog).findByRole('textbox', { name: title })).toHaveTextContent(`Sing ${requestType}.`);
    expect(['Subject', 'Subject Details', 'Narration'].filter((chip) => within(dialog).queryByRole('button', { name: chip }))).toEqual(chips);
    fireEvent.click(within(dialog).getByRole('button', { name: /^Reset/ }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
    const changed = () => Object.values(HELPER_PROMPT_KEYS).filter((key) => settings[key] === PROMPT_TEXT_DEFAULTS[key]);
    await waitFor(() => expect(changed()).toEqual([HELPER_PROMPT_KEYS[requestType]]));
  });

  it.each([['character', 'Sing about this character.'], ['location', 'Sing about this place.']] as const)('previews the chips for its own subject, a %s', async (kind, text) => {
    open({ kind });
    act(() => settings.setPlayerDescriptionPrompt('Sing about <SUBJECT>.'));
    const dialog = await openPage('Edit Prompt');
    fireEvent.mouseDown(await within(dialog).findByRole('tab', { name: 'Preview' }), { button: 0 });
    await waitFor(() => expect(within(dialog).getByRole('tabpanel', { name: 'Preview' })).toHaveTextContent(text));
  });
});

describe('the Options page', () => {
  it('saves a change for its own prompt, and Reset takes it back', async () => {
    open();
    const dialog = await openPage('Edit Prompt');
    fireEvent.mouseDown(within(dialog).getByRole('tab', { name: 'Options' }), { button: 0 });
    const reset = await within(dialog).findByRole('button', { name: /^Reset/ });
    expect(reset).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Max Output' }));
    await waitFor(() => expect(settings.promptMaxOutput).toEqual({ playerDescription: { custom: true, value: 400 } }));
    expect(reset).toBeEnabled();
    fireEvent.click(reset);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(settings.promptMaxOutput.playerDescription?.custom ?? false).toBe(false));
  });

  it('routes its own prompt to the endpoint the author picks', async () => {
    open();
    const dialog = await openPage('Options');
    const user = userEvent.setup();
    const [endpoint] = await within(dialog).findAllByRole('combobox');
    expect(endpoint).toHaveTextContent(/^Use Active Endpoint/);
    await user.click(endpoint);
    const picked = (await screen.findAllByRole('option')).find((option) => !/^Use Active Endpoint/.test(option.textContent ?? ''))!;
    const name = picked.textContent!;
    await user.click(picked);
    expect(endpoint).toHaveTextContent(name);
    expect(Object.keys(settings.promptEndpoints)).toEqual(['playerDescription']);
  });

  it('saves a repetition penalty for its own prompt', async () => {
    open();
    const dialog = await openPage('Options');
    const box = await within(dialog).findByRole('checkbox', { name: 'Custom Repetition Penalty' });
    fireEvent.click(box);
    await waitFor(() => expect(box).toBeChecked());
    const before = settings.promptSamplers.playerDescription!.repetitionPenalty!.value;
    const sliders = within(dialog).getAllByRole('slider');
    fireEvent.keyDown(sliders[sliders.length - 1], { key: 'ArrowRight' });
    await waitFor(() => expect(settings.promptSamplers.playerDescription!.repetitionPenalty!.value).toBeGreaterThan(before));
    expect(Object.keys(settings.promptSamplers)).toEqual(['playerDescription']);
  });

  it('shows no read-only notice under a preset of your own', async () => {
    open();
    const dialog = await openPage('Options');
    expect(await within(dialog).findByText('Max Output')).toBeVisible();
    expect(within(dialog).queryByText('Read-Only')).toBeNull();
  });

  it('offers no Reset under a built-in preset', async () => {
    open();
    act(() => settings.selectPreset('default'));
    const dialog = await openPage('Options');
    expect(await within(dialog).findByText('Max Output')).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: /^Reset/ })).toBeNull();
  });
});

describe('a built-in preset', () => {
  it('locks the text, and Duplicate opens the copy for editing', async () => {
    open();
    act(() => settings.selectPreset('default'));
    const dialog = await openPage('Edit Prompt');
    const editor = () => within(dialog).getByRole('textbox', { name: 'Player-Facing Description Prompt' });
    await waitFor(() => expect(editor()).toHaveAttribute('contenteditable', 'false'));
    expect(within(dialog).queryByRole('button', { name: /^Reset/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: /Duplicate/ }));
    await waitFor(() => expect(editor()).toHaveAttribute('contenteditable', 'true'));
    expect(settings.activePresetIsBuiltIn).toBe(false);
  });
});

it('keeps the arrow on while a request runs', async () => {
  let answer = (_text: string) => {};
  requestAiText.mockReturnValue(new Promise<string>((resolve) => { answer = resolve; }));
  open();
  const before = [face(), arrow()];
  fireEvent.click(face());
  await waitFor(() => expect(face()).toBeDisabled());
  expect([face(), arrow()]).toEqual(before);
  const dialog = await openPage('Options');
  expect(dialog).toBeVisible();
  await act(async () => answer('Done.'));
  expect(face()).toBeEnabled();
});
