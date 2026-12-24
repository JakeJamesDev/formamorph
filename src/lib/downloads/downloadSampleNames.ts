/** DEV ONLY: the sample names of `downloadSamples.ts`. It imports nothing, so a browser spec can load it. */
/* eslint-disable no-restricted-syntax -- sample state ids and errors, never in a build */
export const DOWNLOAD_SAMPLES = [
  'absent', 'preparing', 'progress', 'installing', 'update', 'ready', 'failed', 'longError', 'unsupported', 'unsupportedWithFiles',
] as const;
/** Samples where two items matter, for the circle. `ending` runs both by itself, and the smaller one ends first. */
export const CIRCLE_SAMPLES = ['two', 'ending', 'failedBeside'] as const;
/** Samples of an item whose stopped download continues, and whose older files can need a replacement. */
export const ENGINE_SAMPLES = ['stopped', 'outdated'] as const;
/** The states of the Semantic Model line, for the setup window. */
export const SEMANTIC_SAMPLES = ['semanticPreparing', 'semanticProgress', 'semanticReady', 'semanticFailed', 'semanticOff'] as const;
const ALL_SAMPLES = [...DOWNLOAD_SAMPLES, ...CIRCLE_SAMPLES, ...ENGINE_SAMPLES, ...SEMANTIC_SAMPLES];
export type DownloadSample = (typeof ALL_SAMPLES)[number];

/** The sample a dev route names: `downloads=<sample>`, or `fixture=downloads-<sample>`. */
export function downloadSampleOf({ downloads, fixture }: { downloads?: string; fixture?: string }): DownloadSample | undefined {
  return ALL_SAMPLES.find((sample) => downloads === sample || fixture === `downloads-${sample}`);
}
