import { useEffect, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TutorialNote } from './TutorialPopover';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

/** A dialog whose note arrives after it opened, as the Settings note does. */
function SettingsWithNote() {
  const [open, setOpen] = useState(true);
  const [toggle, setToggle] = useState<HTMLElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogTitle>Settings</DialogTitle>
        <DialogDescription>Choose a mode.</DialogDescription>
        <button type="button" ref={setToggle}>Simple</button>
        <TutorialNote open title="Simple vs. Advanced" footer={<button type="button">Got It</button>} anchor={toggle} />
      </DialogContent>
    </Dialog>
  );
}

describe('Escape with a tutorial note on screen', () => {
  it('closes the dialog under the note', async () => {
    render(<SettingsWithNote />);
    await screen.findByRole('dialog', { name: 'Simple vs. Advanced' });
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull(), { timeout: 200 });
  });

  it('reaches a screen that has no dialog, unhandled', async () => {
    const heard = vi.fn((event: KeyboardEvent) => event.defaultPrevented);
    function Screen() {
      const [toggle, setToggle] = useState<HTMLElement | null>(null);
      useEffect(() => {
        document.addEventListener('keydown', heard);
        return () => document.removeEventListener('keydown', heard);
      }, []);
      return (
        <>
          <button type="button" ref={setToggle}>Simple</button>
          <TutorialNote open title="Simple vs. Advanced" footer={<button type="button">Got It</button>} anchor={toggle} />
        </>
      );
    }
    render(<Screen />);
    await screen.findByRole('dialog', { name: 'Simple vs. Advanced' });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(heard).toHaveReturnedWith(false);
    expect(screen.getByRole('dialog', { name: 'Simple vs. Advanced' })).toBeTruthy();
  });
});
