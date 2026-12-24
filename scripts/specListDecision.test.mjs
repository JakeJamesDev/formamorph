// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { listingInputs } from './specListDecision.mjs';

describe('listingInputs', () => {
  it('picks the specs, their helpers and the source a spec can import', () => {
    const changed = ['e2e/settings-downloads.spec.ts', 'e2e/overflow/routes.ts', 'src/lib/downloads/downloadSamples.ts', 'src/lib/embeddingModelPin.json', 'playwright.config.ts'];
    expect(listingInputs(changed)).toEqual(changed);
  });

  it('leaves out unit tests, docs and code no spec imports', () => {
    const changed = ['src/lib/foo.test.ts', 'src/views/MainMenu.test.tsx', 'src/test/setup.ts', 'e2e/README.md', 'docs/Changelog.md', 'electron/llmEngine.cjs'];
    expect(listingInputs(changed)).toEqual([]);
  });
});
