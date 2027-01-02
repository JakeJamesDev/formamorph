import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { useState, type ComponentProps } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import { CodeArea } from './CodeArea';
import type { CodeSurface } from '@/lib/codeSurface';
import { scriptSurface, STAT_CODE_SURFACE, STAT_FIELDS, WORLD_SCRIPT_SURFACE } from '@/lib/statCodeSurface';
import { TooltipProvider } from '@/components/ui/tooltip';
import { passTime, setupClockUser, skipUntil, startFakeClock } from '@/test/fakeClock';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { SCRIPT_SURFACE as SCRIPT } from '@/test/scriptSurface';
import { phValues } from '@/test/placeholderValues';
import type { Dictionary, Entity, Placeholder, Trait } from '@/types';
import { allPlaceholders, placeholderOwners } from '@/lib/placeholderHomes';
import { codeDictionaries } from '@/lib/statCodePlaceholders';
import { entityTraitNames, worldTraitPlaces } from '@/lib/statCodeTraits';
import type { VariableTreeNames } from '@/lib/statCodeVariableTree';

/** The field is controlled by its parent everywhere it's used, so the harness owns the value too —
 *  testing it uncontrolled would exercise a wiring nothing ships. */
function Harness({ slots = false, preview = false, initial = '', statNames, names, surface = STAT_CODE_SURFACE, extra }: {
  slots?: boolean; preview?: boolean; initial?: string; statNames?: string[]; names?: VariableTreeNames; surface?: CodeSurface;
  extra?: Partial<ComponentProps<typeof CodeArea>>;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CodeArea
        value={value}
        onChange={setValue}
        ariaLabel="Stat code"
        surface={surface}
        statNames={statNames}
        {...names}
        {...extra}
        slots={slots}
        preview={preview ? <p>what this makes</p> : undefined}
      />
      {/* What the parent was told, which is the only thing the rest of the app ever sees. */}
      <output data-testid="owned">{value}</output>
    </>
  );
}

/** Every field carrying the label — the editor, its plain stand-in while the chunk loads, and (in full
 *  screen) the window named after it. */
const labeled = () => screen.getAllByLabelText('Stat code') as HTMLElement[];
const fields = () => labeled().filter(element => element.getAttribute('role') === 'textbox');

/** The editor arrives on its own chunk, so every test starts by waiting for it to land. */
async function editor(): Promise<HTMLElement> {
  await skipUntil(() => expect(fields()[0]?.closest('.cm-editor')).toBeTruthy());
  return fields()[0];
}

const owned = () => screen.getByTestId('owned').textContent;

/** Types text one character at a time, confirming each landed in the parent's value before the next.
 *  Under CI load CodeMirror can drop a keystroke dispatched while it is mid-update, and a burst of
 *  keys then fails far from the cause with a character missing from the middle of the word. `expected`
 *  maps what has been typed so far to the value the parent should hold (default: the typed text is
 *  the whole value, i.e. typing into an empty field). */
async function type(
  user: ReturnType<typeof setupClockUser>,
  text: string,
  expected: (typed: string) => string = (typed) => typed,
) {
  for (let i = 0; i < text.length; i++) {
    await user.keyboard(text[i]);
    const want = expected(text.slice(0, i + 1));
    await waitFor(() => expect(owned()).toBe(want));
  }
}

/** CodeMirror debounces the completion query typing kicks off (`activateOnTypingDelay`, 100ms) and ignores
 *  keys aimed at a list that has only just opened (`interactionDelay`, 75ms). Both are measured from the
 *  event rather than from the test, so clearing the longer of the two is enough on any machine — a slow
 *  run pushes the event later too. This is the beat a real author takes; nothing here polls for it. */
const settle = () => passTime(150);

beforeEach(startFakeClock);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A name level's row, by its name alone: the row's own name also carries its trail. */
const nameRow = (name: string) => screen.getAllByRole('option').find((option) => within(option).queryByText(name));

/** Opens the Variable menu and clicks down the named rows, the last one a field. */
async function pick(user: ReturnType<typeof setupClockUser>, ...rows: string[]) {
  await user.click(screen.getByLabelText('Variable'));
  for (const row of rows) {
    // A plain row by its name, else a name level's row; the last lookup fails with the row's name.
    await user.click(screen.queryByRole('button', { name: row }) ?? nameRow(row) ?? screen.getByRole('button', { name: row }));
  }
}

const ph = (id: string, name: string, over: Partial<Placeholder> = {}): Placeholder =>
  ({ id, name, values: phValues(['one']), ...over });
const trait = (id: string, name: string): Trait => ({ id, name, modifiers: [] });

/** A world with a name in each list. Iron Will and Mira sit in a group or folder, Mira holds a grouped trait, and
 *  both entities are personas. */
// The tests read only the fields the editor's name lists take, so the fixtures leave the rest out.
const nameWorld = {
  traits: [trait('t-brave', 'Brave'), { ...trait('t-iron', 'Iron Will'), groupId: 'tg-virtues' }],
  traitGroups: [{ id: 'tg-virtues', name: 'Virtues', parentId: null }],
  placeholders: [ph('mood', 'Mood')],
  entityGroups: [{ id: 'g-crew', name: 'Crew', parentId: null }],
  entities: [
    {
      id: 'mira', name: 'Mira', persona: true, groupId: 'g-crew',
      traits: [{ ...trait('t-scar', 'Scarred'), groupId: 'tg-wounds' }, trait('t-keen', 'Keen')],
      traitGroups: [{ id: 'tg-wounds', name: 'Wounds', parentId: null }],
      placeholders: [ph('m-eye', 'Eye Color')],
    },
    { id: 'tom', name: 'Old Tom', persona: true, traits: [trait('t-grim', 'Grim')], placeholders: [ph('t-hat', 'Hat')] },
  ] as unknown as Entity[],
  dictionaries: [{ id: 'lore', name: 'Lore', entries: [], placeholders: [ph('era', 'Era')] }] as unknown as Dictionary[],
};

/** The names as the stat box hands them to the editor. */
function worldNames(): VariableTreeNames {
  const list = allPlaceholders(nameWorld);
  return {
    statNames: ['Health', 'Max Mana'],
    traits: worldTraitPlaces(nameWorld, list),
    entities: entityTraitNames(nameWorld, list),
    placeholders: { list, owners: placeholderOwners(nameWorld), dictionaries: codeDictionaries(nameWorld.dictionaries, list) },
  };
}

/** The Variable menu's current level, by its label. */
const level = (label: string) => screen.queryByRole('group', { name: label });

describe('CodeArea', () => {
  // The editor chunk's first load is a cold module transform that grows with suite load; pay it once here,
  // not inside whichever test's `editor()` wait happens to run first.
  beforeAll(() => import('@/components/prompt/codeSession'));
  // The split preference is shared and persisted, so one test's toggle would otherwise decide the next.
  beforeEach(() => localStorage.clear());

  it('hands typing straight to the parent that owns the text', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return 1;');

    expect(owned()).toBe('return 1;');
  });

  it('steps back and forward through the edit history from the toolbar', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'alpha');
    expect(owned()).toBe('alpha');

    await user.click(screen.getByLabelText('Undo'));
    expect(owned()).toBe('');
    await user.click(screen.getByLabelText('Redo'));
    expect(owned()).toBe('alpha');
  });

  it('disables undo and redo when there is nothing to step back to', async () => {
    render(<Harness />);
    await editor();
    expect(screen.getByLabelText('Undo')).toBeDisabled();
    expect(screen.getByLabelText('Redo')).toBeDisabled();
  });

  it('stops offering redo once typing resumes', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'alpha');
    await user.click(screen.getByLabelText('Undo'));
    expect(screen.getByLabelText('Redo')).toBeEnabled();

    await user.click(await editor());
    await type(user, 'x');
    expect(screen.getByLabelText('Redo')).toBeDisabled();
  });

  it('inserts a variable at the caret, not at the end', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return  + 1;');
    // Put the caret back in the gap the snippet belongs in.
    await user.keyboard('{ArrowLeft>5/}');

    await pick(user, 'This Stat', 'value');

    expect(owned()).toBe('return self.value + 1;');
  });

  it('leaves the part of a slot the author should rename selected, ready to type over', async () => {
    const user = setupClockUser();
    render(<Harness slots />);
    await editor();
    await user.click(screen.getByLabelText('Slot'));
    await user.click(screen.getByText('Number'));
    expect(owned()).toBe('{{name:number=0}}');

    // `name` is what varies, so typing replaces it rather than adding to it.
    await type(user, 'hunger', (typed) => `{{${typed}:number=0}}`);
    expect(owned()).toBe('{{hunger:number=0}}');
  });

  it('makes an insert one undo step, separate from the typing around it', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return ');
    await pick(user, 'This Stat', 'value');
    expect(owned()).toBe('return self.value');
    await type(user, ';', () => 'return self.value;');

    await user.click(screen.getByLabelText('Undo'));
    expect(owned()).toBe('return self.value');
    await user.click(screen.getByLabelText('Undo'));
    expect(owned()).toBe('return ');
  });

  it('offers slot inserts only where slots mean something', async () => {
    const { unmount } = render(<Harness />);
    await editor();
    expect(screen.queryByLabelText('Slot')).toBeNull();
    unmount();

    render(<Harness slots />);
    await editor();
    expect(screen.getByLabelText('Slot')).toBeInTheDocument();
  });

  it('colours JavaScript rather than showing it flat', async () => {
    render(<Harness initial='const x = "hi";' />);
    const field = await editor();
    await waitFor(() => expect(field.querySelector('.tok-keyword')).toBeTruthy());
    expect(field.querySelector('.tok-string')?.textContent).toBe('"hi"');
  });

  it('marks template slots apart from the code around them', async () => {
    render(<Harness slots initial="return {{amount:number=1}};" />);
    const field = await editor();
    await waitFor(() => expect(field.querySelector('.tok-slot')).toBeTruthy());
    expect(field.querySelector('.tok-slot')?.textContent).toBe('{{amount:number=1}}');
  });

  // The field is a flex child of a height-pinned dialog. With the on-screen keyboard eating most of
  // `--app-h` there is almost no height to share out, and a zero minimum collapses the field to nothing.
  it('keeps a height floor so the keyboard cannot crush it to nothing', async () => {
    render(<Harness />);
    const host = (await editor()).closest('.cm-editor')?.parentElement as HTMLElement;
    expect(host.className).not.toMatch(/\bmin-h-0\b/);
    expect(host.className).toMatch(/\bmin-h-\[/);
  });

  it('hands the one editor to the overlay, history and all, and takes it back', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return 1;');
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByLabelText('Edit full screen'));
    const overlay = screen.getByRole('dialog');
    // One editor, moved — not a second copy left sharing the value with the first.
    expect(fields()).toHaveLength(1);
    expect(overlay).toContainElement(fields()[0]);

    // The history came with it: undo inside full screen steps back the typing done outside it.
    await user.click(within(overlay).getByLabelText('Undo'));
    expect(owned()).toBe('');
    await user.click(within(overlay).getByLabelText('Redo'));
    expect(owned()).toBe('return 1;');

    await user.click(within(overlay).getByLabelText('Exit full screen'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // And back again, still able to step back what was typed before the trip.
    await user.click(screen.getByLabelText('Undo'));
    expect(owned()).toBe('');
  });

  it('numbers the lines in both views, and spends the second gutter column only in full screen', async () => {
    const user = setupClockUser();
    render(<Harness />);
    const field = await editor();
    const inline = field.closest('.cm-editor')!;
    // A line number is worth its width anywhere — an error's line number has to mean something. The
    // margin of lint marks is not: inline, a problem is read by hovering its squiggle.
    expect(inline.querySelector('.cm-lineNumbers')).toBeTruthy();
    expect(inline.querySelector('.cm-gutter-lint')).toBeNull();

    await user.click(screen.getByLabelText('Edit full screen'));
    await waitFor(() => expect(
      fields()[0].closest('.cm-editor')?.querySelector('.cm-gutter-lint'),
    ).toBeTruthy());
    expect(fields()[0].closest('.cm-editor')?.querySelector('.cm-lineNumbers')).toBeTruthy();
  });

  it('puts the lint marks outside the line numbers, where a digit more cannot shift them', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await editor();
    await user.click(screen.getByLabelText('Edit full screen'));

    await waitFor(() => expect(
      fields()[0].closest('.cm-editor')?.querySelector('.cm-gutter-lint'),
    ).toBeTruthy());
    const columns = [...fields()[0].closest('.cm-editor')!.querySelectorAll('.cm-gutters > .cm-gutter')]
      .map(column => (column.classList.contains('cm-gutter-lint') ? 'lint' : column.classList.contains('cm-gutter-fixes') ? 'fixes' : 'numbers'));
    expect(columns).toEqual(['lint', 'fixes', 'numbers']);
  });

  // Whether the rule actually reaches the bottom is a layout fact, and jsdom has no layout — that part
  // is browser-verified. What can be guarded here is which element draws it: the gutter is only ever as
  // tall as the code it holds, so a rule on its right border stops mid-box.
  it('draws the rule beside the gutter on the code area, which fills the box', async () => {
    render(<Harness initial="return 1;" />);
    const field = await editor();
    expect(getComputedStyle(field).borderLeftStyle).toBe('solid');
  });

  it('positions the completion popup against the window, so no box it sits in can clip it', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return cloc');

    await waitFor(() => expect(document.querySelector('.cm-tooltip-autocomplete')).toBeTruthy());
    const tooltip = document.querySelector('.cm-tooltip-autocomplete') as HTMLElement;
    expect(tooltip.style.position).toBe('fixed');
    // Parented outside the field, so the field's own `overflow-hidden` never reaches it.
    expect(tooltip.closest('.cm-editor')).toBeNull();
  });

  it('grows the Edit | Preview pair only when there is something to preview', async () => {
    const { unmount } = render(<Harness />);
    await editor();
    expect(screen.queryByRole('tab', { name: 'Preview' })).toBeNull();
    unmount();

    render(<Harness preview />);
    await editor();
    expect(screen.getByRole('tab', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Preview' })).toBeInTheDocument();
    expect(screen.queryByText('what this makes')).toBeNull();
  });

  it('shows the preview on its tab', async () => {
    const user = setupClockUser();
    render(<Harness preview />);
    await editor();
    await user.click(screen.getByRole('tab', { name: 'Preview' }));
    expect(screen.getByText('what this makes')).toBeInTheDocument();
  });

  // The tab primitive unmounts the pane it isn't showing, taking the box the editor lives in with it.
  it('still holds the editor after a trip to the preview and back', async () => {
    const user = setupClockUser();
    render(<Harness preview />);
    await user.click(await editor());
    await type(user, 'return 1;');

    await user.click(screen.getByRole('tab', { name: 'Preview' }));
    await user.click(screen.getByRole('tab', { name: 'Edit' }));

    const back = await editor();
    expect(back.textContent).toContain('return 1;');
    // Still a live editor, not a leftover rendering of the text.
    await user.click(back);
    await user.keyboard('2');
    await waitFor(() => expect(owned()).toHaveLength('return 1;2'.length));
    expect(owned()).toContain('return 1;');
  });

  // VS Code types an indent where the caret stands rather than shifting the line under it, and that is
  // the muscle memory an author brings to a code field.
  it('types an indent at the caret rather than shoving the whole line sideways', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return 1;');
    await user.keyboard('{ArrowLeft>2/}');
    await user.tab();
    expect(owned()).toBe('return   1;');
  });

  it('lets Escape hand the next Tab back for moving on', async () => {
    const user = setupClockUser();
    render(<Harness />);
    const field = await editor();
    await user.click(field);
    await type(user, 'return 1;');
    await settle();

    await user.keyboard('{Escape}');
    await user.tab();
    expect(owned()).toBe('return 1;');
    // Left, not merely declined to indent — a Tab that did nothing would be its own trap.
    expect(document.activeElement).not.toBe(field);
  });

  it('replaces a selection inside one line, the way typing would', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return abc;');
    // `bc;` selected — a partial selection, so Tab is a keystroke like any other.
    await user.keyboard('{Shift>}{ArrowLeft}{ArrowLeft}{ArrowLeft}{/Shift}');
    await user.tab();
    expect(owned()).toBe('return a  ');
  });

  it('shifts every line of a selection that spans more than one', async () => {
    const user = setupClockUser();
    render(<Harness initial={'return 1;\nreturn 2;'} />);
    await user.click(await editor());
    await user.keyboard('{Control>}a{/Control}');
    await user.tab();
    expect(owned()).toBe('  return 1;\n  return 2;');

    await user.tab({ shift: true });
    expect(owned()).toBe('return 1;\nreturn 2;');
  });

  // A whole line selected is a block indent even though it is only one line — otherwise selecting a line
  // and pressing Tab would delete it.
  it('shifts a whole selected line instead of typing over it', async () => {
    const user = setupClockUser();
    render(<Harness initial="return 1;" />);
    await user.click(await editor());
    await user.keyboard('{Control>}a{/Control}');
    await user.tab();
    expect(owned()).toBe('  return 1;');
  });

  // One keypress to start a nested line: the depth comes from the code around it, not from a fixed unit.
  it('takes a blank line to the depth its surroundings ask for', async () => {
    const user = setupClockUser();
    render(<Harness initial={'function f() {\n  if (x) {\n'} />);
    await user.click(await editor());
    await user.keyboard('{Control>}{End}{/Control}');
    await user.tab();
    // Two blocks deep, so four spaces — an indent unit added blindly would have given two.
    expect(owned()).toBe('function f() {\n  if (x) {\n    ');
  });

  it('carries the pair into full screen as a split, and back to one pane on request', async () => {
    const user = setupClockUser();
    render(<Harness preview />);
    await editor();
    await user.click(screen.getByLabelText('Edit full screen'));

    // Wide enough to halve, so the split is what opens — both panes readable without a tab click.
    const overlay = screen.getByRole('dialog');
    expect(overlay).toHaveTextContent('what this makes');
    expect(within(overlay).queryByRole('tab', { name: 'Preview' })).toBeNull();

    await user.click(within(overlay).getByLabelText('Show one pane at a time'));
    expect(within(overlay).getByRole('tab', { name: 'Preview' })).toBeInTheDocument();
    expect(within(overlay).queryByText('what this makes')).toBeNull();
  });

  /** The popup CodeMirror raises for completions, once it has one to raise. */
  const popup = () => document.querySelector('.cm-tooltip-autocomplete') as HTMLElement | null;

  it('offers the sandbox’s own names as they are typed, and applies the one picked', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return cloc');

    await waitFor(() => expect(popup()).toBeTruthy());
    // The matched prefix is its own span, so the entry is found by what it reads as, not by one text node.
    const option = within(popup()!).getAllByRole('option')
      .find(entry => entry.textContent?.startsWith('clock'));
    await user.click(option!);

    expect(owned()).toBe('return clock');
  });

  it('offers the owner’s stats after owner.stats. and the world’s after stats., from the box’s own lists', async () => {
    const user = setupClockUser();
    const owner = { kind: 'entity', entity: { id: 'e', name: 'Ash', persona: false, traits: [], stats: ['Trust', 'Fury'] } } as const;
    render(<Harness statNames={['Health', 'Stamina']} extra={{ owner }} />);
    await user.click(await editor());
    await type(user, 'return owner.stats.');
    await waitFor(() => expect(popup()).toBeTruthy());
    await waitFor(() => expect(within(popup()!).getByText('Fury')).toBeInTheDocument());
    expect(within(popup()!).queryByText('Stamina')).toBeNull();

    await user.clear(await editor());
    await type(user, 'return stats.');
    await waitFor(() => expect(within(popup()!).getByText('Stamina')).toBeInTheDocument());
    expect(within(popup()!).queryByText('Fury')).toBeNull();
  });

  it('offers the world’s stat names inside a string literal', async () => {
    const user = setupClockUser();
    render(<Harness statNames={['Health', 'Stamina']} />);
    await user.click(await editor());
    await type(user, 'return "');

    await waitFor(() => expect(popup()).toBeTruthy());
    await waitFor(() => expect(within(popup()!).getByText('Stamina')).toBeInTheDocument());
  });

  // Story 5 of the parent spec: Escape is the way out of the field, and the popup must not spend it.
  it('closes the popup on Escape, and still hands the next Tab back after a second one', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return cloc');
    await waitFor(() => expect(popup()).toBeTruthy());

    await user.keyboard('{Escape}');
    await waitFor(() => expect(popup()).toBeNull());
    // That Escape went to the list, so this Tab still indents — the field is not yet being left.
    await user.tab();
    expect(owned()).toBe('return cloc  ');

    await user.keyboard('{Escape}');
    await user.tab();
    expect(owned()).toBe('return cloc  ');
  });

  function InDialog() {
    const [open, setOpen] = useState(true);
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Template</DialogTitle>
          <Harness />
        </DialogContent>
      </Dialog>
    );
  }

  // A dialog takes Escape on the document in the capture phase, ahead of the editor's own keymap.
  it('closes the popup inside a dialog without closing the dialog, and the next Escape closes it', async () => {
    const user = setupClockUser();
    render(<InDialog />);
    await user.click(await editor());
    await type(user, 'return cloc');
    await waitFor(() => expect(popup()).toBeTruthy());

    await user.keyboard('{Escape}');
    await waitFor(() => expect(popup()).toBeNull());
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes only the popup on an Escape right after a keystroke, while the list is looked up again', async () => {
    const user = setupClockUser();
    render(<InDialog />);
    await user.click(await editor());
    await type(user, 'return clo');
    await waitFor(() => expect(popup()).toBeTruthy());
    await settle();

    await user.keyboard('c{Escape}');
    await waitFor(() => expect(popup()).toBeNull());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(owned()).toBe('return cloc');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('takes the highlighted completion on Tab, the way every editor does', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return cloc');
    await waitFor(() => expect(popup()).toBeTruthy());
    await settle();

    await user.tab();
    expect(owned()).toBe('return clock');
  });

  it('still takes the highlighted completion on Enter', async () => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return cloc');
    await waitFor(() => expect(popup()).toBeTruthy());
    await settle();

    await user.keyboard('{Enter}');
    expect(owned()).toBe('return clock');
  });

  // The popup hangs off `<body>`, and a dialog's scroll lock preventDefaults any scroll whose target is
  // outside the dialog — which is every option in the list. Stopping it short of the document is what
  // leaves the list scrollable, by wheel on a desktop and by drag on a touch screen.
  it.each(['wheel', 'touchmove'])('keeps a %s over the completion list from reaching the scroll lock', async (kind) => {
    const user = setupClockUser();
    render(<Harness />);
    await user.click(await editor());
    await type(user, 'return cloc');
    await waitFor(() => expect(popup()).toBeTruthy());

    const reachedDocument = vi.fn();
    document.addEventListener(kind, reachedDocument);
    try {
      popup()!.dispatchEvent(kind === 'wheel'
        ? new WheelEvent('wheel', { bubbles: true, deltaY: 60 })
        : new Event('touchmove', { bubbles: true }));
      expect(reachedDocument).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener(kind, reachedDocument);
    }
  });

  it('underlines a name the sandbox does not provide', async () => {
    render(<Harness initial="return elapsedHrs;" />);
    const field = await editor();
    await waitFor(() => expect(field.querySelector('.cm-lintRange-error')?.textContent).toBe('elapsedHrs'));
  });

  it('marks a warning as a warning, leaving the names it recognizes unflagged', async () => {
    render(<Harness initial="const total = clock.elapsedHours * 2;" />);
    const field = await editor();
    await waitFor(() => expect(field.querySelector('.cm-lintRange-warning')).toBeTruthy());
    expect(field.querySelector('.cm-lintRange-error')).toBeNull();
  });

  // Two fields, so "nothing is underlined" is a finding rather than the linter not having run yet: the
  // flawed one going red is the proof that the pass happened, and the sound one is still clean after it.
  it('leaves code the sandbox can run entirely unmarked', async () => {
    render(
      <>
        <Harness initial="return clock.elapsedHours;" />
        <Harness initial="return nope;" />
      </>,
    );
    await skipUntil(() => expect(fields()).toHaveLength(2));
    const [sound, flawed] = fields();
    await waitFor(() => expect(flawed.querySelector('.cm-lintRange-error')).toBeTruthy());
    expect(sound.querySelectorAll('[class*="cm-lintRange"]')).toHaveLength(0);
  });

  it('re-lints a stat name when the world’s names change, with no edit to the code', async () => {
    const { rerender } = render(<Harness initial="return stats.Helth.value;" statNames={['Health']} />);
    const field = await editor();
    const marks = () => [...field.querySelectorAll('.cm-lintRange-error')].map(mark => mark.textContent);
    await waitFor(() => expect(marks()).toEqual(['Helth']));
    rerender(<Harness initial="return stats.Helth.value;" statNames={['Health', 'Helth']} />);
    await waitFor(() => expect(marks()).toEqual([]));
  });

  const record = (name: string) => [{ id: name, name }];
  it.each([
    ['items', 'return items.Torchz;', 'Torchz'],
    ['currencies', 'return currencies.Torchz;', 'Torchz'],
    ['effects', 'return effects.Torchz;', 'Torchz'],
    ['skills', 'return skills.Torchz;', 'Torchz'],
    ['locations', 'return locations.Torchz;', 'Torchz'],
    ['bodies', 'persona.body = "Torchz";', '"Torchz"'],
    ['equipSlots', 'return persona.items[0].slot === "Torchz";', '"Torchz"'],
  ] as const)('re-lints when the world’s %s change, with no edit to the code', async (key, code, marked) => {
    const list = (name: string) => (key === 'locations' ? [name] : record(name));
    const before = { [key]: list('Torch') };
    const after = { [key]: list('Torchz') };
    const { rerender } = render(<Harness initial={code} surface={WORLD_SCRIPT_SURFACE} extra={before} />);
    const field = await editor();
    const marks = () => [...field.querySelectorAll('[class*="cm-lintRange-"]')].map(mark => mark.textContent);
    await waitFor(() => expect(marks()).toEqual([marked]));
    rerender(<Harness initial={code} surface={WORLD_SCRIPT_SURFACE} extra={after} />);
    await waitFor(() => expect(marks()).toEqual([]));
  });

  describe('the stat code Variable menu', () => {
    it('drills Stats to a stat’s field and inserts its whole path, then closes', async () => {
      const user = setupClockUser();
      render(<Harness statNames={['Health', 'Max Mana']} />);
      await user.click(await editor());
      await type(user, 'return ');

      await pick(user, 'Stats', 'Health', 'value');
      expect(owned()).toBe('return stats.Health.value');
      expect(level('Health')).toBeNull();

      // The caret sits after the path, back in the editor.
      await type(user, ';', () => 'return stats.Health.value;');
      await pick(user, 'Stats', 'Max Mana', 'max');
      expect(owned()).toBe('return stats.Health.value;stats["Max Mana"].max');
    });

    it('lists the world’s stats under Stats and the owner’s under Owner in an owned box', async () => {
      const user = setupClockUser();
      const owner = { kind: 'entity', entity: { id: 'e', name: 'Ash', persona: false, traits: [], stats: ['Trust'] } } as const;
      render(<Harness statNames={['Health']} extra={{ owner }} />);
      await user.click(await editor());
      await type(user, 'return ');

      await pick(user, 'Owner', 'Stats', 'Trust', 'value');
      expect(owned()).toBe('return owner.stats.Trust.value');
      await type(user, ';', () => 'return owner.stats.Trust.value;');
      await pick(user, 'Stats', 'Health', 'value');
      expect(owned()).toBe('return owner.stats.Trust.value;stats.Health.value');
    });

    it('has no Owner group in a world stat’s box', async () => {
      const user = setupClockUser();
      render(<Harness statNames={['Health']} />);
      await user.click(await editor());
      await user.click(screen.getByLabelText('Variable'));
      expect(screen.queryByRole('button', { name: 'Owner' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Stats' })).toBeInTheDocument();
    });

    it('has no group for self in a world script’s box, where self is empty', async () => {
      const user = setupClockUser();
      render(<Harness statNames={['Health']} surface={WORLD_SCRIPT_SURFACE} />);
      await user.click(await editor());
      await user.click(screen.getByLabelText('Variable'));
      expect(screen.queryByRole('button', { name: 'This Stat' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Stats' })).toBeInTheDocument();
    });

    it('goes back one level from the Back row', async () => {
      const user = setupClockUser();
      render(<Harness statNames={['Health']} />);
      await editor();
      await pick(user, 'Stats', 'Health');
      expect(level('Health')).toBeInTheDocument();

      // The Back row names the level it leaves.
      await user.click(screen.getByRole('button', { name: 'Health' }));
      expect(level('Stats')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Stats' }));
      expect(level('Variable')).toBeInTheDocument();
    });

    it('opens at the top level every time', async () => {
      const user = setupClockUser();
      render(<Harness statNames={['Health']} />);
      await editor();
      await pick(user, 'Stats', 'Health');
      await user.keyboard('{Escape}');
      expect(level('Health')).toBeNull();

      await user.click(screen.getByLabelText('Variable'));
      expect(level('Variable')).toBeInTheDocument();
    });

    it('moves with the arrows, drills and inserts with Enter, and goes back with Backspace and Left', async () => {
      const user = setupClockUser();
      render(<Harness statNames={['Health']} />);
      await user.click(await editor());
      await user.click(screen.getByLabelText('Variable'));
      expect(screen.getByRole('button', { name: 'This Stat' })).toHaveFocus();

      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('button', { name: 'Stats' })).toHaveFocus();
      await user.keyboard('{ArrowUp}{ArrowUp}');
      expect(screen.getByRole('button', { name: 'discover' })).toHaveFocus();
      await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
      // A name level opens on its search box, its first row active.
      expect(level('Stats')).toBeInTheDocument();
      expect(screen.getByRole('combobox')).toHaveFocus();
      await user.keyboard('{Enter}');
      // Each other level opens on its Back row, which names the level.
      expect(screen.getByRole('button', { name: 'Health' })).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(within(level('Health')!).getByRole('button', { name: 'id' })).toHaveFocus();

      await user.keyboard('{Backspace}');
      expect(level('Stats')).toBeInTheDocument();
      expect(screen.getByRole('combobox')).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(level('Variable')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'This Stat' })).toHaveFocus();

      await user.keyboard('{ArrowDown}{Enter}{Enter}{ArrowDown}{Enter}');
      expect(owned()).toBe('stats.Health.id');
      expect(level('Health')).toBeNull();
    });

    it('closes on Escape without inserting', async () => {
      const user = setupClockUser();
      render(<Harness statNames={['Health']} />);
      await editor();
      await user.click(screen.getByLabelText('Variable'));
      await user.keyboard('{Enter}');
      expect(level('This Stat')).toBeInTheDocument();

      await user.keyboard('{Escape}');
      expect(level('This Stat')).toBeNull();
      expect(owned()).toBe('');
    });

    it('describes a field in its tooltip and keeps the field name as its name', async () => {
      const user = setupClockUser();
      render(<TooltipProvider><Harness /></TooltipProvider>);
      await editor();
      await pick(user, 'This Stat');

      await user.hover(screen.getByRole('button', { name: 'regen' }));
      const regen = STAT_FIELDS.find((entry) => entry.name === 'regen')!;
      await waitFor(() => expect(screen.getByText(`${regen.info}. Writable.`, { selector: 'div' })).toBeVisible());
    });

    it('shows each field’s type, marks a read-only field, and gives a method its function type', async () => {
      const user = setupClockUser();
      render(<Harness names={worldNames()} surface={scriptSurface(WORLD_SCRIPT_SURFACE, 'before')} />);
      await editor();
      const row = (name: string) => screen.getByRole('button', { name });
      const mark = (name: string) => within(row(name)).queryByRole('img', { name: 'Read-Only' });

      await pick(user, 'Stats', 'Health');
      expect(row('value')).toHaveTextContent(/^value\s*number$/);
      expect(mark('value')).toBeNull();
      expect(row('id')).toHaveTextContent(/^id\s*string$/);
      expect(mark('id')).toBeInTheDocument();

      await user.keyboard('{Escape}');
      await pick(user, 'Entities', 'Mira');
      expect(row('diary')).toHaveTextContent('(line) => void');
      expect(mark('diary')).toBeNull();
      expect(mark('name')).toBeInTheDocument();
    });

    it('adds a cut type to the head of its row’s tooltip, whole', async () => {
      const user = setupClockUser();
      const detail = '(nameOrId, description, options) => void';
      const variables = () => [{ kind: 'field' as const, label: 'move', detail, info: 'Moves it.', insert: 'move()' }];
      // jsdom lays nothing out, so the row's type is given the overflow a narrow menu gives it.
      const spies = [
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(400),
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(120),
      ];
      try {
        render(<TooltipProvider><Harness surface={SCRIPT} extra={{ variables }} /></TooltipProvider>);
        await editor();
        await user.click(screen.getByLabelText('Variable'));

        await user.hover(screen.getByRole('button', { name: 'move' }));
        // The tip keeps its line break, so the match does too.
        const tip = () => screen.getByText(`${detail}\nMoves it.`, { selector: 'div', normalizer: (text) => text });
        await waitFor(() => expect(tip()).toBeVisible());
      } finally {
        spies.forEach((spy) => spy.mockRestore());
      }
    });

    it('keeps an empty group, with its one marker row disabled', async () => {
      const user = setupClockUser();
      render(<Harness statNames={['Health']} />);
      await editor();
      await pick(user, 'Traits');

      expect(screen.getByRole('button', { name: 'No traits in this world' })).toBeDisabled();
      // Focus lands on Back, the one row that can take it.
      expect(screen.getByRole('button', { name: 'Traits' })).toHaveFocus();
    });

    it('leaves a template’s type-over name selected', async () => {
      const user = setupClockUser();
      render(<Harness slots statNames={['Health']} />);
      await editor();
      await pick(user, 'Stats', 'Name', 'value');
      expect(owned()).toBe('stats["Name"].value');

      await type(user, 'Mood', (typed) => `stats["${typed}"].value`);
    });

    describe('at a name level', () => {
      const rowNames = () => screen.queryAllByRole('option').map((option) => option.textContent);

      it.each([
        [['Stats'], 'Search stats', ['Health', 'Max Mana']],
        // In Traits-tab order, a group's traits first, as the template slot picker lists them.
        [['Traits'], 'Search traits', ['Iron WillVirtues', 'BraveWorld']],
        [['Entities'], 'Search entities', ['MiraCrew', 'Old Tom']],
        [['Placeholders'], 'Search placeholders', ['Mood']],
        [['Dictionaries'], 'Search dictionaries', ['Lore']],
        [['Entities', 'Mira', 'Traits'], 'Search traits', ['ScarredWounds', 'Keen']],
        [['Entities', 'Mira', 'Placeholders'], 'Search placeholders', ['Eye Color']],
        [['Persona', 'Traits'], 'Search traits', ['ScarredMira › Wounds', 'KeenMira', 'GrimOld Tom']],
        [['Persona', 'Placeholders'], 'Search placeholders', ['Eye ColorMira', 'HatOld Tom']],
      ])('%j shows a focused search box over its names and their trails', async (path, placeholder, rows) => {
        const user = setupClockUser();
        render(<Harness names={worldNames()} />);
        await editor();
        await pick(user, ...path);

        expect(screen.getByRole('combobox')).toHaveFocus();
        expect(screen.getByRole('combobox')).toHaveAttribute('placeholder', placeholder);
        // The Back row still leads the level.
        expect(screen.getByRole('button', { name: path[path.length - 1] })).toBeInTheDocument();
        expect(rowNames()).toEqual(rows);
      });

      it('filters by name and by trail, and says so when nothing matches', async () => {
        const user = setupClockUser();
        render(<Harness names={worldNames()} />);
        await editor();
        await pick(user, 'Entities');

        await user.keyboard('crew');
        expect(rowNames()).toEqual(['MiraCrew']);
        await user.clear(screen.getByRole('combobox'));
        await user.keyboard('tom');
        expect(rowNames()).toEqual(['Old Tom']);
        await user.keyboard('z');
        expect(rowNames()).toEqual([]);
        expect(screen.getByText('No matches')).toBeInTheDocument();
      });

      it('edits a search with Backspace and Left, and goes back once it is empty', async () => {
        const user = setupClockUser();
        render(<Harness names={worldNames()} />);
        await editor();
        await pick(user, 'Stats');
        const search = screen.getByRole('combobox');

        await user.keyboard('He{ArrowLeft}');
        expect(level('Stats')).toBeInTheDocument();
        await user.keyboard('{ArrowRight}{Backspace}');
        expect(search).toHaveValue('H');
        await user.keyboard('{Backspace}');
        expect(search).toHaveValue('');
        expect(level('Stats')).toBeInTheDocument();

        await user.keyboard('{Backspace}');
        expect(level('Variable')).toBeInTheDocument();

        await user.keyboard('{ArrowDown}{Enter}');
        expect(level('Stats')).toBeInTheDocument();
        await user.keyboard('{ArrowLeft}');
        expect(level('Variable')).toBeInTheDocument();
      });

      it('drills into the active row with Enter and inserts its field', async () => {
        const user = setupClockUser();
        render(<Harness names={worldNames()} />);
        await user.click(await editor());
        await pick(user, 'Stats');

        await user.keyboard('mana{Enter}');
        expect(level('Max Mana')).toBeInTheDocument();
        await user.keyboard('{ArrowDown}{Enter}');
        expect(owned()).toBe('stats["Max Mana"].id');
      });

      it('moves between the Back row and the search box with the arrows', async () => {
        const user = setupClockUser();
        render(<Harness names={worldNames()} />);
        await editor();
        await pick(user, 'Stats');

        await user.keyboard('{Shift>}{Tab}{/Shift}');
        expect(screen.getByRole('button', { name: 'Stats' })).toHaveFocus();
        await user.keyboard('{ArrowDown}');
        expect(screen.getByRole('combobox')).toHaveFocus();
        // In the search box the arrows move the list's active row.
        await user.keyboard('{ArrowDown}');
        expect(screen.getByRole('combobox')).toHaveFocus();
        expect(nameRow('Max Mana')).toHaveAttribute('aria-selected', 'true');
      });

      it('closes on Escape from the search box', async () => {
        const user = setupClockUser();
        render(<Harness names={worldNames()} />);
        await editor();
        await pick(user, 'Stats');
        await user.keyboard('He');

        await user.keyboard('{Escape}');
        expect(level('Stats')).toBeNull();
        expect(owned()).toBe('');
      });
    });
  });

  describe('the names a script’s timing adds to the Variable menu', () => {
    it.each([
      ['output', 'Narration', 'sentence', 'narration.sentence'],
      ['before', 'Player', 'tell', 'player.tell("")'],
      ['switch', 'Switched Trait', 'enabled', 'trait.enabled'],
    ] as const)('lists the %s timing’s %s group and inserts its %s field', async (timing, group, field, insert) => {
      const user = setupClockUser();
      render(<Harness names={worldNames()} surface={scriptSurface(STAT_CODE_SURFACE, timing)} />);
      await user.click(await editor());
      await pick(user, group, field);
      expect(owned()).toBe(insert);
    });

    it('lists none of them on a surface with no timing', async () => {
      const user = setupClockUser();
      render(<Harness names={worldNames()} />);
      await editor();
      await user.click(screen.getByLabelText('Variable'));
      for (const group of ['Narration', 'Player', 'Switched Trait']) {
        expect(screen.queryByRole('button', { name: group })).toBeNull();
      }
    });
  });

  describe('on a surface other than stat code', () => {
    it('drills that surface’s own tree in the Variable menu, and none of stat code’s', async () => {
      const user = setupClockUser();
      const variables = () => [{
        kind: 'group' as const, label: 'Arguments',
        children: [{ kind: 'field' as const, label: 'name', detail: 'string', info: 'Who.', insert: 'args.name' }],
      }];
      render(<Harness surface={SCRIPT} extra={{ variables }} />);
      await user.click(await editor());

      await user.click(screen.getByLabelText('Variable'));
      expect(screen.queryByText('This Stat')).toBeNull();
      await user.click(screen.getByText('Arguments'));
      await user.click(screen.getByText('name'));

      expect(owned()).toBe('args.name');
    });

    it('lists a menu given beside stat maps first, with the stat tree after it', async () => {
      const user = setupClockUser();
      const variables = () => [{
        kind: 'group' as const, label: 'Arguments',
        children: [{ kind: 'field' as const, label: 'name', detail: 'string', info: 'Who.', insert: 'args.name' }],
      }];
      render(<Harness names={worldNames()} surface={scriptSurface(WORLD_SCRIPT_SURFACE, 'after')} extra={{ variables }} />);
      await user.click(await editor());

      await user.click(screen.getByLabelText('Variable'));
      const rows = screen.getAllByRole('button').map((button) => button.textContent ?? '');
      expect(rows.findIndex((text) => text.startsWith('Arguments'))).toBeGreaterThanOrEqual(0);
      expect(rows.findIndex((text) => text.startsWith('Arguments'))).toBeLessThan(rows.findIndex((text) => text.startsWith('Clock')));
      expect(screen.queryByRole('button', { name: 'This Stat' })).toBeNull();
      await user.click(screen.getByText('Arguments'));
      await user.click(screen.getByText('name'));
      expect(owned()).toBe('args.name');
    });

    it('shows no Variable menu when the surface gives no tree', async () => {
      render(<Harness surface={SCRIPT} />);
      await editor();
      expect(screen.queryByLabelText('Variable')).toBeNull();
    });

    it('reads names against that surface, and re-reads them when the surface changes', async () => {
      const { rerender } = render(<Harness initial="return args.name + self.value;" surface={SCRIPT} />);
      const field = await editor();
      const marks = () => [...field.querySelectorAll('.cm-lintRange-error')].map(mark => mark.textContent);
      await waitFor(() => expect(marks()).toEqual(['self']));

      const widened = { ...SCRIPT, globals: [...SCRIPT.globals, { name: 'self', detail: 'object', info: 'Test.' }] };
      rerender(<Harness initial="return args.name + self.value;" surface={widened} />);
      await waitFor(() => expect(marks()).toEqual([]));
    });
  });

  it('puts history and the view control together on the right, after what gets inserted', async () => {
    render(<Harness slots />);
    await editor();
    const labels = [...document.querySelectorAll('button[aria-label]')]
      .map(button => button.getAttribute('aria-label'));
    // Matches PromptField's chrome: inserts lead, then undo/redo, then full screen last.
    expect(labels).toEqual(['Slot', 'Variable', 'Undo', 'Redo', 'Edit full screen']);
  });
});
