import { useTranslation } from 'react-i18next';
import { Play, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useTtsEngine } from "@/contexts/GameplayContext";
import { useGameView } from "@/contexts/useGameViewSlice";
import { cn, formatMMSS } from "@/lib/utils";
import { useVolumeMute } from "@/lib/useVolumeMute";
import { Tip } from "@/components/ui/tooltip";
import { Meta } from "@/components/ui/typography";

// Seek-bar widget bound to the Web Audio TTS engine (not an <audio> element), so the same engine
// that streams sentences as they generate also drives play/pause and scrubbing — no hand-off.
export default function TtsPlaybackBar({ className }: { className?: string }) {
  const { t } = useTranslation('play');
  const { ttsVolume, setTtsVolume, toggleMute, VolumeIcon } = useVolumeMute();
  const { togglePlay, seek } = useTtsEngine();
  const position = useGameView('ttsPosition');
  const duration = useGameView('ttsDuration');
  const paused = useGameView('ttsPaused');

  return (
    <div className={cn("flex h-10 items-center gap-2 w-2/3", className)}>
      <Button variant="ghost" size="icon" onClick={togglePlay} className="shrink-0">
        {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
      </Button>
      <Slider
        value={[Math.min(position, duration)]}
        max={duration || 0}
        step={0.1}
        onValueChange={(v) => seek(v[0])}
        className="flex-grow"
      />
      <Meta className="whitespace-nowrap shrink-0">
        {formatMMSS(position)} / {formatMMSS(duration)}
      </Meta>
      <Tip tip={t(($) => $.play.tts.muteTip)}>
        <Button variant="ghost" size="icon" onClick={toggleMute} className="shrink-0">
          <VolumeIcon className="h-4 w-4" />
        </Button>
      </Tip>
      <Slider
        value={[ttsVolume]}
        max={1}
        step={0.05}
        onValueChange={(v) => setTtsVolume(v[0])}
        className="w-16 shrink-0"
      />
    </div>
  );
}
