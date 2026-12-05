import { describe, expect, it } from 'vitest';
import { SETTINGS_ENDPOINT_TABS, SETTINGS_TABS, settingsEndpointTabLabel, settingsTabLabel } from './settingsTabs';

// The fixed English label feeds the surface labels and the help prompt; the catalog name is what the player reads.
describe('settings tab names', () => {
  it.each(SETTINGS_TABS.map((tab) => [tab.value, tab.label] as const))('%s reads its fixed label in English', (value, label) => {
    expect(settingsTabLabel(value)).toBe(label);
  });

  it.each(SETTINGS_ENDPOINT_TABS.map((tab) => [tab.value, tab.label] as const))('%s reads its fixed label in English', (value, label) => {
    expect(settingsEndpointTabLabel(value)).toBe(label);
  });
});
