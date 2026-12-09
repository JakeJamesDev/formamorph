import { useTranslation } from 'react-i18next';
import { Music, Volume1, Volume2, VolumeX } from 'lucide-react';
import { useSettings } from '@/contexts/SettingsContext';
import { DEFAULT_MUSIC_VOLUME } from '@/contexts/settingsDefaults';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { MusicOffIcon } from './MusicOffIcon';
import { RailActionButton } from './PanelRail';

/** The game view's music button: opens a popover with a mute button and the music volume slider. */
export function MusicVolumeControl({ placement }: { placement: 'header' | 'rail' }) {
  const { t } = useTranslation('play');
  const { bgmEnabled, setBgmEnabled, musicVolume, setMusicVolume } = useSettings();
  const audible = bgmEnabled && musicVolume > 0;
  const triggerLabel = t(($) => $.play.gameView.header.musicVolume);

  const toggleMute = () => {
    if (audible) {
      setBgmEnabled(false);
      return;
    }
    setBgmEnabled(true);
    if (musicVolume === 0) setMusicVolume(DEFAULT_MUSIC_VOLUME);
  };
  const SpeakerIcon = !audible ? VolumeX : musicVolume < 0.5 ? Volume1 : Volume2;
  const muteTip = audible ? t(($) => $.play.gameView.header.musicOff) : t(($) => $.play.gameView.header.musicOn);

  return (
    <Popover>
      <Tip tip={triggerLabel} side={placement === 'rail' ? 'right' : undefined}>
        <PopoverTrigger asChild>
          {placement === 'rail' ? (
            <RailActionButton
              aria-label={triggerLabel}
              icon={audible ? <Music className="h-5 w-5" /> : <MusicOffIcon className="h-5 w-5" />}
              label={t(($) => $.play.gameView.header.railMusic)}
            />
          ) : (
            <Button variant="ghost" size="icon" className="border-transparent" aria-label={triggerLabel}>
              {audible ? <Music className="h-5 w-5" /> : <MusicOffIcon className="h-5 w-5 text-muted-foreground" />}
            </Button>
          )}
        </PopoverTrigger>
      </Tip>
      <PopoverContent
        side={placement === 'rail' ? 'right' : 'bottom'}
        align={placement === 'rail' ? 'start' : 'end'}
        className="flex w-auto items-center gap-2 p-2"
      >
        <Tip tip={muteTip}>
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={muteTip} onClick={toggleMute}>
            <SpeakerIcon className="h-4 w-4" />
          </Button>
        </Tip>
        <Slider
          aria-label={triggerLabel}
          value={[musicVolume]}
          min={0}
          max={1}
          step={0.05}
          disabled={!bgmEnabled}
          onValueChange={(v) => setMusicVolume(v[0])}
          className="w-36"
        />
        <Meta className="w-9 shrink-0 text-right tabular-nums">{Math.round(musicVolume * 100)}%</Meta>
      </PopoverContent>
    </Popover>
  );
}
