import type { ComponentProps } from 'react';
import { EntityModal } from '@/components/modals/EntityModal';
import { useInventorySettle } from './useInventorySettle';

/** The entity modal with the live game's inventory settle, read here so a settle change renders only the modal. */
export function SettledEntityModal(props: Omit<ComponentProps<typeof EntityModal>, 'inventorySettle'>) {
  return <EntityModal {...props} inventorySettle={useInventorySettle()} />;
}
