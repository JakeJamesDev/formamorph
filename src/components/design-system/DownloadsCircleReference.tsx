import { useMemo } from 'react';
import { MoreHorizontal, Settings } from 'lucide-react';
import { DownloadRing } from '@/components/downloads/DownloadRing';
import { DownloadsCircleView } from '@/components/downloads/DownloadsCircle';
import { DownloadsList } from '@/components/downloads/DownloadsList';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Meta } from '@/components/ui/typography';
import { useDownloadActivity } from '@/lib/downloads/downloadsApp';
import { sampleDownloads, type DownloadSample } from '@/lib/downloads/downloadSamples';
import type { Downloads } from '@/lib/downloads/downloads';

const STATES: readonly { sample: DownloadSample; caption: string }[] = [
  { sample: 'preparing', caption: 'The size is not known yet' },
  { sample: 'two', caption: 'Two downloads, one ring' },
  { sample: 'failedBeside', caption: 'One failed while another runs' },
  { sample: 'failed', caption: 'A failure the player has not seen' },
];

/** The ⋯ button of a mobile game, with the ring and no circle. */
function MoreActionsSample({ source }: { source: Downloads }) {
  const activity = useDownloadActivity(source);
  return (
    <Button tabIndex={-1} className="pointer-events-none relative h-10 w-10 rounded-full p-0">
      <MoreHorizontal className="h-5 w-5" />
      {activity.shown && <DownloadRing inside warns activity={activity} />}
    </Button>
  );
}

/** The three places, over one source: the main menu, a desktop game, and the ⋯ button of a mobile game. */
function Places({ source }: { source: Downloads }) {
  const onManage = () => {};
  return (
    <div className="flex flex-wrap items-center gap-6" data-circle-places="">
      <div className="relative ml-16">
        <DownloadsCircleView source={source} place="menu" onManage={onManage} />
        <Button aria-hidden tabIndex={-1} variant="secondary" className="pointer-events-none h-12 w-12 rounded-full p-0 shadow-lg"><Settings className="!h-6 !w-6" /></Button>
      </div>
      <div className="relative ml-12">
        <DownloadsCircleView source={source} place="game" onManage={onManage} />
        <Button aria-hidden tabIndex={-1} className="pointer-events-none h-10 w-10 rounded-full p-0"><Settings className="h-5 w-5" /></Button>
      </div>
      <div aria-hidden><MoreActionsSample source={source} /></div>
    </div>
  );
}

function Sample({ sample, caption, withList }: { sample: DownloadSample; caption: string; withList?: boolean }) {
  const source = useMemo(() => sampleDownloads(sample), [sample]);
  return (
    <div className="grid gap-3" role="group" aria-label={caption}>
      <Meta as="p">{caption}</Meta>
      <Places source={source} />
      {withList && <DownloadsList source={source} />}
    </div>
  );
}

/** The production circle over made-up items, in each of its places. Nothing downloads. */
export function DownloadsCircleReference() {
  return (
    <Card role="region" aria-labelledby="downloads-circle-title">
      <CardHeader>
        <CardTitle id="downloads-circle-title">Downloads Circle</CardTitle>
        <CardDescription>It comes and goes beside other buttons, and none of them moves.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-8">
        <Sample withList sample="absent" caption="Live sample: select Download, then select the circle" />
        {STATES.map((state) => <Sample key={state.sample} {...state} />)}
      </CardContent>
    </Card>
  );
}
