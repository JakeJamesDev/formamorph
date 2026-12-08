import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SizedLabel } from './sized-label';

afterEach(() => vi.restoreAllMocks());

describe('SizedLabel', () => {
  it('draws one sizer per label when two labels read the same', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(<SizedLabel labels={['Recargar', 'Recargar', 'Guardar y recargar']}>Recargar</SizedLabel>);
    expect([...container.querySelectorAll('[data-label]')].map((node) => node.getAttribute('data-label')))
      .toEqual(['Recargar', 'Recargar', 'Guardar y recargar']);
    expect(error).not.toHaveBeenCalled();
  });
});
