/** The Skills tab over its adapter, with the panel state the view holds for it. */
import { useState } from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import { useWorldSkillsAdapter } from '@/managers/useWorldSkillsAdapter';
import { useTreeCollapseStore } from '@/components/treeCollapse';
import { renderListTab, type ListTabSelection } from '@/test/panelBench';
import type { EditorMode } from '@/lib/editorMode';
import type { World } from '@/types';
import type { SkillPanelTab } from '@/views/skillPanelTabs';

const useSkillsTab = (selection: ListTabSelection) => {
  const [tab, onTabChange] = useState<SkillPanelTab>('profile');
  const collapse = useTreeCollapseStore().stateFor('skills');
  return { adapter: useWorldSkillsAdapter({ ...selection, collapse, tab, onTabChange }) };
};

export const renderSkillsTab = (world: World, mode: EditorMode) => renderListTab(world, mode, useSkillsTab);

/** The Skills tree's rows, found by their grips. */
export const skillTreeRows = (): HTMLElement[] =>
  screen.queryAllByLabelText('Drag to reorder or nest').map((grip) => grip.parentElement as HTMLElement);

export const skillTreeRow = (name: string) => skillTreeRows().find((row) => within(row).queryByText(name, { exact: true }));

export const selectSkillRow = (name: string) => fireEvent.click(within(skillTreeRow(name)!).getByText(name, { exact: true }));

/** Open one tab of the Skill panel's own strip. These tabs switch on mouseDown, not click. */
export const openSkillFieldsTab = (name: string) => fireEvent.mouseDown(
  within(screen.getByRole('tablist', { name: 'Skill Fields' })).getByRole('tab', { name }),
);
