import { useCallback, useMemo } from 'react';
import { usePlayContext } from '@/contexts/GameActionsContext';
import { useGameView } from '@/contexts/useGameViewSlice';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import type { InventoryOp } from '@/lib/inventory';
import type { InventoryPanelSettle } from './useInventoryPanel';

/**
 * The live game's half of the Inventory panel: its writes go through the Action List Runner, read when they run.
 * Undefined until the game's runner exists; outside a game the panel's operations land alone.
 */
export function useInventorySettle(): InventoryPanelSettle | undefined {
  const play = usePlayContext();
  const bodies = usePlaythroughSlice('bodies');
  const modifierPicks = useGameView('bodyPicks');
  const listBusy = useGameView('listBusy');
  const act = useCallback<InventoryPanelSettle['act']>((facts) => play.read().listRunner?.act(facts) ?? 'refused', [play]);
  const runUnlisted = useCallback((ops: InventoryOp[]) => {
    const { listRunner, listLanding } = play.read();
    listRunner?.runUnlisted(() => {
      const { inventory } = listLanding;
      const instances = inventory.instances();
      return inventory.commit(inventory.apply(instances, ops), instances);
    });
  }, [play]);
  return useMemo(
    () => (listBusy === null ? undefined : { modifierPicks, basePicks: bodies.base, act, runUnlisted, busy: listBusy }),
    [modifierPicks, bodies.base, act, runUnlisted, listBusy],
  );
}
