import { movePlayer } from '@/lib/playerMove';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { landedWeatherChange, type WeatherChange } from '@/lib/weather';
import type { GameLocation } from '@/types';
import { playReadsFrom } from './playReadsFrom';
import type { PlayContext } from './playContext';
import type { RunControl } from './runControl';

export interface ChangeLocationOptions {
  reportWeather?: boolean;
  /** The caller adds followers after the move, then keeps their rows itself. */
  followersLater?: boolean;
}

/** Moves the player to `to` and reports the weather change, over the store as it stands now. */
export const changeLocationOver = (
  deps: { playStore: PlaythroughStore; play: PlayContext; run: Pick<RunControl, 'runningTurn'>; reportWeather: (change: WeatherChange | null) => void },
  to: GameLocation,
  options: ChangeLocationOptions = {},
): void => {
  const { playStore, play, run } = deps;
  if (options.reportWeather !== false) {
    deps.reportWeather(landedWeatherChange({
      before: playStore.get('weather'), after: playStore.get('weather'), from: playStore.get('currentLocation'), to,
      isOpeningTurn: !playStore.get('isGameStarted'), nightfall: false,
    }));
  }
  movePlayer(playStore, () => playReadsFrom(playStore.snapshot(), play, run), to, !options.followersLater);
};
