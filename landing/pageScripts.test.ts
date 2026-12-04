import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heroTurn } from '../scripts/lib/heroTurn.mjs';
import { TEMPLATE_FILE, readLandingCatalogs, renderEnglishLanding, renderLanding } from './generate.mjs';
import { TEST_MARK, markedCatalog, runLandingScripts, type Catalog } from './testHelpers';

const english = readLandingCatalogs() as Catalog;
const marked = markedCatalog(english);

const group = (node: Catalog, key: string) => node[key] as Catalog;
const texts = (node: Catalog) => Object.values(node) as string[];

/** The tour's steps in page order. */
const STEPS = ['play', 'inventory', 'library', 'create', 'setup', 'avatars'];

/** Everything the two scripts drew, read from the page. */
function drawn(html: string) {
  const { document, showStep } = runLandingScripts(html);
  const all = (selector: string, read = (node: Element) => node.textContent) => [...document.querySelectorAll(selector)].map(read);
  const label = (node: Element) => node.getAttribute('aria-label');
  const steps = all('[data-steps] .step', (node) => node).length;
  const notes = Array.from({ length: steps }, (_, index) => {
    showStep(index);
    return { labels: all('[data-frame] .hot', label), tips: all('[data-frame] .tip') };
  });
  const swatches = [...document.querySelectorAll<HTMLButtonElement>('[data-swatches] button')].map((button) => {
    button.click();
    return { label: label(button), name: document.querySelector('[data-palname]')?.textContent };
  });
  return {
    steps: [...document.querySelectorAll('[data-steps] .step')].map((step) => [...step.children].map((child) => child.textContent)),
    notes,
    swatches,
    action: all('.live .stage > .overlay:not(.narr):not(.choice)'),
    narration: all('.live .narr p'),
    choices: all('.live .choice'),
  };
}

describe.each([
  ['the English catalog', english],
  ['the test-only language', marked],
])('the generated page scripts with %s', (_, catalog) => {
  const page = drawn(renderLanding(readFileSync(TEMPLATE_FILE, 'utf8'), catalog));
  const landing = group(catalog, 'landing');
  const tour = group(landing, 'tour');
  const turn = group(group(landing, 'hero'), 'turn');

  it('draws each tour step and its hotspot notes from the catalog', () => {
    expect(page.steps).toEqual(STEPS.map((id) => {
      const step = group(tour, id);
      return [step.kicker, step.title, step.body];
    }));
    expect(page.notes).toEqual(STEPS.map((id) => {
      const notes = texts(group(group(tour, id), 'notes'));
      return { labels: notes, tips: notes };
    }));
  });

  it('names each palette and its button from the catalog', () => {
    const button = tour.themeButton as string;
    expect(page.swatches).toEqual(texts(group(tour, 'palettes')).map((name) => ({ label: button.replace('{{name}}', name), name })));
  });

  it('draws the hero turn from the catalog', () => {
    expect(page.action).toEqual([turn.action]);
    expect(page.narration).toEqual(texts(group(turn, 'narration')));
    expect(page.choices).toEqual(texts(group(turn, 'choices')));
  });
});

describe('the test-only language', () => {
  it('leaves no tour or hero text of the scripts unmarked', () => {
    const page = drawn(renderLanding(readFileSync(TEMPLATE_FILE, 'utf8'), marked));
    const all = [
      ...page.steps.flat(), ...page.notes.flatMap((step) => [...step.labels, ...step.tips]),
      ...page.swatches.flatMap((swatch) => [swatch.label, swatch.name]), ...page.action, ...page.narration, ...page.choices,
    ];
    expect(all.length).toBeGreaterThan(50);
    expect(all.filter((text) => !text?.startsWith(TEST_MARK))).toEqual([]);
  });
});

describe('the hero turn the capture reads', () => {
  it('is the turn the English page draws', () => {
    const page = drawn(renderEnglishLanding());
    const turn = heroTurn();
    expect([turn.action]).toEqual(page.action);
    expect(turn.narration.split('\n\n')).toEqual(page.narration);
    expect(turn.choices).toEqual(page.choices);
    expect(turn.stats.map((stat: { name: string }) => stat.name)).toEqual(['Faith', 'Renown']);
    expect(turn.newItem).toBe('Beer-Stained Barrow Map');
  });
});
