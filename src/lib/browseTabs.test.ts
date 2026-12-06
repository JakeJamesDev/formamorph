import { describe, expect, it } from 'vitest';
import { BROWSE_TABS, BROWSE_TAB_LABELS, FIXED_BROWSE_TAB_LABELS } from './browseTabs';

describe('the browse tab names', () => {
  // The help prompt reads the fixed English copy (Q7); the browser reads the catalog. In English they say the same.
  it.each(BROWSE_TABS.map((tab) => [tab]))('the %s tab reads the same on screen and in the prompt', (tab) => {
    expect({ ...BROWSE_TAB_LABELS[tab] }).toEqual(FIXED_BROWSE_TAB_LABELS[tab]);
  });
});
