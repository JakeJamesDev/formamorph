import 'fake-indexeddb/auto';
import { useState } from 'react';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { blankItem } from '@/lib/items';
import { panelWorld, renderPanelBench } from '@/test/panelBench';
import { ItemRequirementsField } from './ItemRequirementsField';
import type { Item } from '@/types';

function Host({ initial }: { initial: Item }) {
  const [item, setItem] = useState(initial);
  return <ItemRequirementsField item={item} apply={(patch) => setItem({ ...item, ...patch })} />;
}

it('says an item with no Requirements is always equippable, once its last Requirement goes, with the detail in the ⓘ', async () => {
  const lamp: Item = { ...blankItem('lamp', 'Lamp'), equipRequires: [{ all: [{ kind: 'time', dayparts: ['night'] }] }] };
  renderPanelBench(panelWorld({}), 'simple', <Host initial={lamp} />);
  const field = await screen.findByRole('group', { name: 'Equip Requirements' });
  expect(field.textContent).not.toMatch(/Always equippable/);

  await userEvent.click(within(field).getByRole('button', { name: /^Delete requirement:/ }));
  expect(within(field).getByRole('button', { name: 'Add a requirement…' })).toHaveAccessibleDescription('Always equippable');
  expect(field.querySelector('p')).toBeNull();
  await userEvent.click(within(field).getByRole('button', { name: 'More about Equip Requirements' }));
  expect(await screen.findByText(/own effects never count/)).toBeInTheDocument();
});
