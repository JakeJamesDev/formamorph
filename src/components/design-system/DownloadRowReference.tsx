import { useMemo } from 'react';
import { DownloadsList } from '@/components/downloads/DownloadsList';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Meta } from '@/components/ui/typography';
import { sampleDownloads, type DownloadSample } from '@/lib/downloads/downloadSamples';

const STATES: readonly { sample: DownloadSample; caption: string }[] = [
  { sample: 'preparing', caption: 'The size is not known yet' },
  { sample: 'progress', caption: 'A first download' },
  { sample: 'installing', caption: 'A step after the transfer, which cannot be canceled' },
  { sample: 'stopped', caption: 'Stopped, and the next download continues' },
  { sample: 'outdated', caption: 'Older files that this version cannot use' },
  { sample: 'update', caption: 'A newer version downloads beside the one in use' },
  { sample: 'ready', caption: 'On the device' },
  { sample: 'failed', caption: 'A known error, with files that arrived' },
  { sample: 'longError', caption: 'An error longer than its line: hover, focus or press it' },
  { sample: 'unsupported', caption: 'A device that cannot use it' },
  { sample: 'unsupportedWithFiles', caption: 'A device that cannot use it, with files left' },
];

function Sample({ sample, caption }: { sample: DownloadSample; caption: string }) {
  const source = useMemo(() => sampleDownloads(sample), [sample]);
  return (
    <div className="grid gap-3" role="group" aria-label={caption}>
      <Meta as="p">{caption}</Meta>
      <DownloadsList source={source} />
    </div>
  );
}

/** The production list over made-up items. Nothing downloads, and each sample's buttons work. */
export function DownloadRowReference() {
  return (
    <Card role="region" aria-labelledby="download-row-title">
      <CardHeader>
        <CardTitle id="download-row-title">Download Row</CardTitle>
        <CardDescription>One download per row: what it is, its size, and two slots whose buttons never move.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-8">
        <Sample sample="absent" caption="Live sample: select Download, then Cancel or Delete" />
        {STATES.map((state) => <Sample key={state.sample} {...state} />)}
      </CardContent>
    </Card>
  );
}
