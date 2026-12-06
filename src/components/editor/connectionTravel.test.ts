import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/instance';
import { PANEL_TRAVEL_LABELS, panelTravelLabels } from './connectionTravel';

describe('panel Travel labels', () => {
  it('read in English as the fixed copy the help world index reads', async () => {
    await i18n.changeLanguage('en');
    expect(panelTravelLabels()).toEqual(PANEL_TRAVEL_LABELS);
  });
});
