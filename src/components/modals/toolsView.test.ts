import { describe, it, expect } from 'vitest';
import { TOOL_CATALOG } from '@/lib/tools/toolCatalog';
import { TOOL_EDIT_TABS, toolEditTabLabel, toolSummary } from './toolsView';

describe('TOOL_EDIT_TABS', () => {
  it("keeps the help prompt's fixed labels equal to the English the screens show", () => {
    for (const tab of TOOL_EDIT_TABS) expect(toolEditTabLabel(tab.value)).toBe(tab.label);
  });
});

describe('toolSummary', () => {
  it('reads the recall Tool as a search that returns a few matches, not a full description', () => {
    const recall = TOOL_CATALOG.find((t) => t.id === 'recall')!;
    expect(toolSummary(recall)).toBe(
      'Searches past turns and diaries by query and returns up to 5 matches',
    );
  });
});
