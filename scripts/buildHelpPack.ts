// Writes src/lib/formaquestion/helpPack.json, the help pack the Discord bot reads at a release tag.
// Run with `npm run build:help-pack`, which rebuilds the section vectors first.
import { readFileSync, writeFileSync } from 'node:fs';
import { startI18n } from '@/i18n/instance';
import game from '@/i18n/locales/en/game.json';
import shared from '@/i18n/locales/en/shared.json';
import { bundledDocsIndex } from '@/lib/docs/bundledDocsIndex';
import { buildHelpPack, helpPackJson } from '@/lib/formaquestion/helpPack';
import type { SectionVectorsFile } from '@/lib/formaquestion/sectionVectors';

const OUT = 'src/lib/formaquestion/helpPack.json';

// The default mascot names its layers in the UI Language; the pack is English.
startI18n({ english: { shared, game }, namespaces: ['shared', 'game'], load: () => undefined });

const pack = buildHelpPack({
  index: bundledDocsIndex(),
  vectors: JSON.parse(readFileSync('src/lib/formaquestion/sectionVectors.json', 'utf8')) as SectionVectorsFile,
  changelog: readFileSync('docs/Changelog.md', 'utf8'),
  appVersion: (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version,
});
writeFileSync(OUT, helpPackJson(pack));
console.log(`${OUT}: ${pack.appVersion}, ${pack.sections.length} sections, ${pack.changelog.length} releases`);
