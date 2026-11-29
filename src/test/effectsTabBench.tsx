/** The Effects tab over its adapter, with the panel state the view holds for it. */
import { useState } from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import { useWorldEffectsAdapter } from '@/managers/useWorldEffectsAdapter';
import { renderListTab, type ListTabSelection } from '@/test/panelBench';
import type { EditorMode } from '@/lib/editorMode';
import type { World } from '@/types';
import type { EffectPanelTab } from '@/views/effectPanelTabs';

const useEffectsTab = (selection: ListTabSelection) => {
  const [tab, onTabChange] = useState<EffectPanelTab>('profile');
  return { adapter: useWorldEffectsAdapter({ ...selection, tab, onTabChange }) };
};

export const renderEffectsTab = (world: World, mode: EditorMode) => renderListTab(world, mode, useEffectsTab);

/** Open one tab of the Effect panel's own strip. These tabs switch on mouseDown, not click. */
export const openEffectFieldsTab = (name: string) => fireEvent.mouseDown(
  within(screen.getByRole('tablist', { name: 'Effect Fields' })).getByRole('tab', { name }),
);
