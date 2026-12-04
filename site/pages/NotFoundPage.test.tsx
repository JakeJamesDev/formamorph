import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { NotFoundPage } from './NotFoundPage';

describe('NotFoundPage', () => {
  it('reads its title from the site catalog, in English and in the test-only language', async () => {
    render(<NotFoundPage />);
    expect(screen.getByRole('heading', { name: 'Page Not Found' })).toBeInTheDocument();

    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    expect(screen.getByRole('heading', { name: 'Þáĝé Ñöţ Ƒöûñð' })).toBeInTheDocument();
  });
});
