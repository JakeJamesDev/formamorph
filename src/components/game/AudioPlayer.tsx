import { useEffect, useRef, useState } from "react";
import { Play, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn, formatMMSS } from "@/lib/utils";
import { useVolumeMute } from "@/lib/useVolumeMute";
import { Tip } from "@/components/ui/tooltip";
import { Meta } from "@/components/ui/typography";
import { useTranslation } from 'react-i18next';

// Compact, on-theme player replacing the native <audio controls> so it matches the app's
// Button/Slider styling. `src` is a URL / data URL (e.g. uploaded background music or entity
// sound). `autoPlay` starts playback on mount.
export default function AudioPlayer({ src, autoPlay = false, className, onError }: {
  src?: string;
  autoPlay?: boolean;
  className?: string;
  /** The audio element's error event: the file failed to load or decode. */
  onError?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const { t } = useTranslation('game');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const { ttsVolume, setTtsVolume, toggleMute, VolumeIcon } = useVolumeMute();

  // Keep the element's volume in sync with the persisted setting.
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = ttsVolume;
  }, [ttsVolume]);

  const url = src ?? "";

  // Auto-play on mount/new clip when requested (browsers may block; that's fine).
  useEffect(() => {
    if (autoPlay) audioRef.current?.play().catch((e) => console.log("Auto-play prevented:", e));
  }, [url, autoPlay]);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  };

  const seek = (value: number[]) => {
    const el = audioRef.current;
    if (el) el.currentTime = value[0];
    setCurrentTime(value[0]);
  };

  return (
    <div className={cn("flex h-10 items-center gap-2 w-2/3", className)}>
      <audio
        ref={audioRef}
        src={url}
        onError={onError}
        onLoadedMetadata={(e) => {
          e.currentTarget.volume = ttsVolume;
          setDuration(e.currentTarget.duration);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
      />
      <Button variant="ghost" size="icon" onClick={toggle} className="shrink-0">
        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>
      <Slider
        value={[currentTime]}
        max={duration || 0}
        step={0.1}
        onValueChange={seek}
        className="flex-grow"
      />
      <Meta className="whitespace-nowrap shrink-0">
        {formatMMSS(currentTime)} / {formatMMSS(duration)}
      </Meta>
      <Tip tip={t(($) => $.game.audioPlayer.muteTip)}>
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
