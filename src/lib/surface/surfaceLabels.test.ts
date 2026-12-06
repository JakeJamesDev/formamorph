import { describe, expect, it } from 'vitest';
import { SURFACE_EXCLUSIONS, SURFACE_IDS } from '@/lib/docs/surfaceMap';
import { UNREPORTED_SURFACES } from './surfaceReportChecks';
import { SURFACE_LABELS, surfaceLabel } from './surfaceLabels';
import { readFileSync } from 'node:fs';

/** The ids that can reach a help request: players see them, and a component reports them. */
const REPORTING_IDS = SURFACE_IDS.filter((id) => SURFACE_EXCLUSIONS[id] === undefined && UNREPORTED_SURFACES[id] === undefined);

/** The labels the labels file writes itself, as `['id', 'Label']` pairs; the rest come from their screens' constants. */
// The test imports the module too, so the test selection already ties the two.
const labelsSource = readFileSync('src/lib/surface/surfaceLabels.ts', 'utf8');
const OWN_LABELS = [...labelsSource.matchAll(/\[\s*'([\w.]+)',\s*(['"])((?:(?!\2).)*)\2\s*\]/g)].map((match) => match[3]);

/** Own labels with no screen text to equal: a generic noun for a dynamic title, or a title the screen builds or lacks. */
const NO_CATALOG_TWIN = new Set([
  'Main Menu', 'Replace Source', 'Replace Which Image', 'Mention Reading', 'Formamorph AI Levels', 'Formamorph AI Card', 'Stranger',
  'Image Setup', "What's New", 'Event', 'Privacy Policy', 'Deletion Canceled', 'Like Prompt', 'Formaquestion', 'Formaquestion Settings',
  'Merge Offer', 'Merge Progress', 'Merge Result', 'Event Start', 'Event End',
]);

describe('surface labels', () => {
  it('labels every surface id that can report', () => {
    expect(REPORTING_IDS.filter((id) => !SURFACE_LABELS[id])).toEqual([]);
  });

  it('labels only ids that exist', () => {
    expect(Object.keys(SURFACE_LABELS).filter((id) => !(SURFACE_IDS as readonly string[]).includes(id))).toEqual([]);
  });

  it('keeps each label equal to the English text its screen shows (Q7)', () => {
    const catalog = new Set<string>();
    const collect = (node: unknown): void => {
      if (typeof node === 'string') catalog.add(node);
      else if (node && typeof node === 'object') Object.values(node).forEach(collect);
    };
    Object.values(import.meta.glob('/src/i18n/locales/en/*.json', { eager: true, import: 'default' })).forEach(collect);
    expect(OWN_LABELS.length).toBeGreaterThan(80);
    const unmatched = [...new Set(OWN_LABELS)].filter((label) => !catalog.has(label) && !NO_CATALOG_TWIN.has(label)).sort();
    expect(unmatched).toEqual([]);
  });

  it('reads the label as the tab shows it, not from the id', () => {
    expect(surfaceLabel('settings.display')).toBe('Display');
    expect(surfaceLabel('settingsEndpoints.tagPrompt')).toBe('Tag Prompt');
    expect(surfaceLabel('designSystemGroupPicker.picker')).toBe('Add To Group');
    expect(surfaceLabel('settingsPrompts.statupdates')).toBe('Stat Updates');
  });
});
