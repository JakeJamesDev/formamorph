import { expect } from 'vitest';
import { within } from '@testing-library/react';

/** Asserts a row draws the divider header: muted at full opacity, short, a small uppercase label and a rule,
 *  led by `icon`'s glyph. */
export function expectDividerRow(row: HTMLElement, name: string, icon: string) {
  expect(row).toHaveClass('text-muted-foreground', 'py-1');
  expect(row).not.toHaveClass('min-h-14');
  const label = within(row).getByText(name).closest('.uppercase');
  expect(label).toHaveClass('text-meta', 'font-semibold', 'tracking-wider');
  expect(label).not.toHaveClass('flex-grow', 'font-medium');
  expect(row.querySelector('[data-row-rule]')).toHaveClass('bg-border', 'flex-grow');
  expect(row.querySelector(`svg.lucide-${icon}`)).not.toBeNull();
  expect(row.querySelector('svg.lucide-folder-open')).toBeNull();
  // The grip slot leads; a chevron follows it.
  expect(row.firstElementChild?.getAttribute('aria-label') ?? '').not.toMatch(/^(Expand|Collapse) /);
}
