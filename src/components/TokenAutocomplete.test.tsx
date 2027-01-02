import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { TokenAutocomplete } from './TokenAutocomplete';

const options = ['Dragon', 'Castle', 'Caverns'];

describe('TokenAutocomplete', () => {
  it('renders existing values as chips and shows the placeholder only when empty', () => {
    const { rerender } = render(
      <TokenAutocomplete values={[]} onChange={() => {}} options={options} placeholder="tag…" />,
    );
    expect(screen.getByPlaceholderText('tag…')).toBeInTheDocument();

    rerender(
      <TokenAutocomplete
        values={['Dragon']}
        onChange={() => {}}
        options={options}
        placeholder="tag…"
      />,
    );
    expect(screen.getByText('Dragon')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('tag…')).not.toBeInTheDocument();
  });

  it('filters options into suggestions as you type, excluding already-selected ones', async () => {
    const user = userEvent.setup();
    render(
      <TokenAutocomplete
        values={['Castle']}
        onChange={() => {}}
        options={options}
        placeholder="tag…"
      />,
    );
    await user.type(screen.getByRole('textbox'), 'ca');
    expect(screen.getByRole('button', { name: 'Caverns' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Castle' })).not.toBeInTheDocument();
  });

  it('closes the list on blur, and leaves no timer to fire after an unmount', () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(<TokenAutocomplete values={[]} onChange={() => {}} options={options} openOnFocus />);
      const input = screen.getByRole('textbox');
      fireEvent.focus(input);
      expect(screen.getByRole('button', { name: 'Dragon' })).toBeInTheDocument();
      fireEvent.blur(input);
      expect(screen.queryByRole('button', { name: 'Dragon' })).not.toBeInTheDocument();
      unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('adds a clicked suggestion via onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TokenAutocomplete values={[]} onChange={onChange} options={options} placeholder="tag…" />);
    await user.type(screen.getByRole('textbox'), 'dra');
    await user.click(screen.getByRole('button', { name: 'Dragon' }));
    expect(onChange).toHaveBeenCalledWith(['Dragon']);
  });

  it('adds free text that is not in options on Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TokenAutocomplete values={[]} onChange={onChange} options={options} placeholder="tag…" />);
    await user.type(screen.getByRole('textbox'), 'wyvern{Enter}');
    expect(onChange).toHaveBeenCalledWith(['wyvern']);
  });

  it('keeps a typed comma literal instead of committing a chip', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TokenAutocomplete values={[]} onChange={onChange} options={options} placeholder="tag…" />);
    await user.type(screen.getByRole('textbox'), 'wyvern, winged{Enter}');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(['wyvern, winged']);
  });

  it('adds one chip per line from a multi-line paste', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TokenAutocomplete values={[]} onChange={onChange} options={options} placeholder="tag…" />);
    await user.click(screen.getByRole('textbox'));
    await user.paste('red\nblue\ngreen');
    expect(onChange).toHaveBeenCalledWith(['red', 'blue', 'green']);
  });

  it('leaves a single-line paste in the buffer, commas intact', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TokenAutocomplete values={[]} onChange={onChange} options={options} placeholder="tag…" />);
    await user.click(screen.getByRole('textbox'));
    await user.paste('red, blue');
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith(['red, blue']);
  });

  it('removes a chip when its X is clicked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TokenAutocomplete values={['Dragon', 'Castle']} onChange={onChange} options={options} />);
    await user.click(screen.getByRole('button', { name: 'Remove Dragon' }));
    expect(onChange).toHaveBeenCalledWith(['Castle']);
  });

  it('removes the last chip on Backspace in an empty input', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TokenAutocomplete values={['Dragon', 'Castle']} onChange={onChange} options={options} />);
    await user.click(screen.getByRole('textbox'));
    await user.keyboard('{Backspace}');
    expect(onChange).toHaveBeenCalledWith(['Dragon']);
  });

  it('accepts the highlighted suggestion on Tab, like Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TokenAutocomplete values={[]} onChange={onChange} options={options} placeholder="tag…" />);
    await user.type(screen.getByRole('textbox'), 'dra');
    await user.tab();
    expect(onChange).toHaveBeenCalledWith(['Dragon']);
    expect(screen.getByRole('textbox')).toHaveFocus(); // still here for the next chip
  });

  it('lets Tab pass through an untyped field, so tabbing across the form deposits nothing', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <>
        <TokenAutocomplete single openOnFocus values={[]} onChange={onChange} options={options} />
        <button>next field</button>
      </>,
    );
    await user.click(screen.getByRole('textbox')); // list opens on focus, nothing typed
    await user.tab();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'next field' })).toHaveFocus();
  });

  it('does not show suggestions on focus by default (only after typing)', async () => {
    const user = userEvent.setup();
    render(<TokenAutocomplete values={[]} onChange={() => {}} options={options} placeholder="tag…" />);
    await user.click(screen.getByRole('textbox'));
    expect(screen.queryByRole('button', { name: 'Dragon' })).not.toBeInTheDocument();
  });

  it('with openOnFocus, shows all unselected options the moment the field is focused', async () => {
    const user = userEvent.setup();
    render(
      <TokenAutocomplete values={['Castle']} onChange={() => {}} options={options} openOnFocus placeholder="tag…" />,
    );
    await user.click(screen.getByRole('textbox'));
    expect(screen.getByRole('button', { name: 'Dragon' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Caverns' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Castle' })).not.toBeInTheDocument(); // already selected
  });

  it('ranks suggestions by input (popularity) order with preserveOrder, alphabetically without', async () => {
    const user = userEvent.setup();
    const ranked = ['blue', 'black', 'blonde']; // popularity order, deliberately non-alphabetical
    const names = () => screen.getAllByRole('button').map((b) => b.textContent);

    const { unmount } = render(
      <TokenAutocomplete values={[]} onChange={() => {}} options={ranked} preserveOrder placeholder="tag…" />,
    );
    await user.type(screen.getByRole('textbox'), 'bl');
    expect(names()).toEqual(['blue', 'black', 'blonde']); // input order kept
    unmount();

    render(<TokenAutocomplete values={[]} onChange={() => {}} options={ranked} placeholder="tag…" />);
    await user.type(screen.getByRole('textbox'), 'bl');
    expect(names()).toEqual(['black', 'blonde', 'blue']); // default: alphabetical
  });

  it('edits a chip in place on double-click when editable (order kept)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <TokenAutocomplete values={['blue', 'red']} onChange={onChange} options={[]} reorderable editable placeholder="tag…" />,
    );
    await user.dblClick(screen.getByText('blue'));
    const input = screen.getByLabelText('Edit blue');
    await user.clear(input);
    await user.type(input, 'green{Enter}');
    expect(onChange).toHaveBeenCalledWith(['green', 'red']); // replaced in place
  });

  it('offers autocomplete while editing an editable chip', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <TokenAutocomplete values={['blue']} onChange={onChange} options={['blonde hair', 'blue eyes']} reorderable editable preserveOrder placeholder="tag…" />,
    );
    await user.dblClick(screen.getByText('blue'));
    const input = screen.getByLabelText('Edit blue');
    await user.clear(input);
    await user.type(input, 'blo');
    await user.click(screen.getByText('blonde hair'));
    expect(onChange).toHaveBeenCalledWith(['blonde hair']);
  });

  describe('single mode', () => {
    it('shows the value in the input (no chip) and replaces it when a suggestion is picked', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(<TokenAutocomplete single openOnFocus values={['Castle']} onChange={onChange} options={options} />);
      // The value is the input text, not a removable chip.
      expect(screen.getByRole('textbox')).toHaveValue('Castle');
      expect(screen.queryByRole('button', { name: 'Remove Castle' })).not.toBeInTheDocument();
      // A committed value opens the full list so you can switch; picking one replaces (not appends).
      await user.click(screen.getByRole('textbox'));
      await user.click(screen.getByRole('button', { name: 'Dragon' }));
      expect(onChange).toHaveBeenCalledWith(['Dragon']);
    });

    it('passes free text straight through and clears to an empty array', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      const { rerender } = render(
        <TokenAutocomplete single values={[]} onChange={onChange} options={options} placeholder="euler" />,
      );
      await user.type(screen.getByRole('textbox'), 'z');
      expect(onChange).toHaveBeenLastCalledWith(['z']);
      rerender(<TokenAutocomplete single values={['z']} onChange={onChange} options={options} placeholder="euler" />);
      await user.clear(screen.getByRole('textbox'));
      expect(onChange).toHaveBeenLastCalledWith([]);
    });

    /** The field over a value it holds itself, as a real caller does. */
    function Held({ start = '', from = options }: { start?: string; from?: string[] }) {
      const [value, setValue] = useState(start);
      return (
        <>
          <TokenAutocomplete single openOnFocus values={value ? [value] : []} onChange={(v) => setValue(v[0] ?? '')} options={from} />
          <button>next field</button>
        </>
      );
    }

    it.each([['Enter', '{Enter}'], ['Tab', '{Tab}']])('keeps a typed value that is in the list on %s', async (_key, press) => {
      const user = userEvent.setup();
      render(<Held />);
      // The full match brings the whole list back, with Castle first.
      await user.type(screen.getByRole('textbox'), 'Dragon');
      expect(screen.getByRole('button', { name: 'Castle' })).toBeInTheDocument();
      await user.keyboard(press);
      expect(screen.getByRole('textbox')).toHaveValue('Dragon');
    });

    it('tabs past a field that already holds a value from the list', async () => {
      const user = userEvent.setup();
      render(<Held start="Dragon" />);
      await user.click(screen.getByRole('textbox'));
      await user.tab();
      expect(screen.getByRole('textbox')).toHaveValue('Dragon');
      expect(screen.getByRole('button', { name: 'next field' })).toHaveFocus();
    });

    it('takes the list spelling of a value typed in another case', async () => {
      const user = userEvent.setup();
      render(<Held />);
      await user.type(screen.getByRole('textbox'), 'dragon{Enter}');
      expect(screen.getByRole('textbox')).toHaveValue('Dragon');
    });

    it('keeps a typed value that sorts past the end of the shown list', async () => {
      const user = userEvent.setup();
      const many = Array.from({ length: 60 }, (_, i) => `Town ${String(i).padStart(2, '0')}`);
      render(<Held from={many} />);
      await user.type(screen.getByRole('textbox'), 'Town 59');
      expect(screen.queryByRole('button', { name: 'Town 59' })).not.toBeInTheDocument();
      await user.keyboard('{Enter}');
      expect(screen.getByRole('textbox')).toHaveValue('Town 59');
    });

    it('moves from the held value with the arrow keys', async () => {
      const user = userEvent.setup();
      render(<Held start="Castle" />);
      await user.click(screen.getByRole('textbox'));
      await user.keyboard('{ArrowDown}{Enter}');
      expect(screen.getByRole('textbox')).toHaveValue('Caverns');
    });
  });

  it('closes only its list on Escape, then lets the dialog around it close', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Settings</DialogTitle>
          <TokenAutocomplete values={[]} onChange={() => {}} options={options} openOnFocus ariaLabel="Tag" />
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole('textbox', { name: 'Tag' }));
    expect(screen.getByRole('button', { name: 'Dragon' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Dragon' })).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
