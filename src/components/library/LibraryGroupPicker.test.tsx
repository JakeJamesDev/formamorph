import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { LibraryGroupPicker } from './LibraryGroupPicker';

const renderCreate = () => render(
  <LibraryGroupPicker
    name="Lantern Walks"
    groups={[{ id: 'g1', name: 'Favorites', members: [], settings: {} }]}
    initialPanel="create"
    onSelect={() => {}}
    onCreate={() => {}}
    onClose={() => {}}
    restoreFocus={() => {}}
  />,
);

describe('LibraryGroupPicker text', () => {
  it('asks for a group name in English, then in the picked language', async () => {
    renderCreate();
    fireEvent.submit(screen.getByRole('textbox', { name: 'Group Name' }).closest('form')!);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a group name.');
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    expect(screen.getByRole('alert')).toHaveTextContent('Ëñţéŕ á ĝŕöûþ ñáḿé.');
  });

  it('names a taken group name in the picked language', async () => {
    renderCreate();
    await userEvent.setup().type(screen.getByRole('textbox', { name: 'Group Name' }), 'favorites');
    expect(screen.getByRole('alert')).toHaveTextContent('A group already has this name.');
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    expect(screen.getByRole('alert')).toHaveTextContent('Á ĝŕöûþ áļŕéáðý ĥáš ţĥíš ñáḿé.');
  });
});
