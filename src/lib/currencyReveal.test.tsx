import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { clearCurrencyReveal, requestCurrencyReveal, useCurrencyReveal } from './currencyReveal';

describe('the Currency reveal', () => {
  it('reaches a list that is already mounted, again for the same Currency, until cleared', () => {
    const { result } = renderHook(() => useCurrencyReveal());
    act(() => requestCurrencyReveal('gold'));
    const first = result.current;
    expect(first).toEqual({ currencyId: 'gold' });
    act(() => requestCurrencyReveal('gold'));
    expect(result.current).not.toBe(first);
    act(() => clearCurrencyReveal());
    expect(result.current).toBeNull();
  });
});
