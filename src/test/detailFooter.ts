import { screen, within } from '@testing-library/react';

const footers = () => [...document.querySelectorAll<HTMLElement>('[data-detail-footer]')];

/** The names of the frozen footer's buttons, left to right. */
export const footerButtons = () => footers().flatMap((footer) => within(footer).queryAllByRole('button').map((b) => b.textContent!.trim()));

/** One frozen footer button, by name. */
export const footerButton = (name: string) => {
  const found = screen.getAllByRole('button', { name }).find((b) => b.closest('[data-detail-footer]'));
  if (!found) throw new Error(`No footer button "${name}"`);
  return found;
};
