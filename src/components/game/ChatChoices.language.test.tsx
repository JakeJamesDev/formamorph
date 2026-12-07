import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { accentText } from '../../../electron/generatedLanguage.cjs';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { ChatChoices } from './ChatChoices';
import { ChoiceRows } from './ChoiceRows';

// The streamed reveal is covered in ChoiceRows.reveal.test.tsx, which renders under Settings.
const common = { choices: ['Open the gate'], showContinue: true, disabled: false, isSelected: () => false, choicePress: () => ({}), actions: [] };

describe('the Continue choice in another UI Language', () => {
  it('shows its label in the UI Language in a bubble', async () => {
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    render(<ChatChoices {...common} />);
    expect(screen.getByRole('button', { name: accentText('[Continue the Story]') })).toBeInTheDocument();
    expect(screen.getByTestId('chat-choices')).not.toHaveTextContent('Continue the Story');
  });

  it('shows its label in the UI Language in a row', async () => {
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    render(<ChoiceRows {...common} continueSelected={false} />);
    expect(screen.getByRole('button', { name: accentText('[Continue the Story]') })).toBeInTheDocument();
    expect(screen.getByTestId('choice-rows')).not.toHaveTextContent('Continue the Story');
  });
});
