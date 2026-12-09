// @vitest-environment jsdom
import { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const start = vi.hoisted(() => ({ bgmEnabled: true, musicVolume: 0.5 }));
const saved = vi.hoisted(() => ({ bgmEnabled: true, musicVolume: 0.5 }));
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => {
    const [bgmEnabled, setBgm] = useState(start.bgmEnabled);
    const [musicVolume, setVolume] = useState(start.musicVolume);
    return {
      bgmEnabled, musicVolume,
      setBgmEnabled: (v: boolean) => { saved.bgmEnabled = v; setBgm(v); },
      setMusicVolume: (v: number) => { saved.musicVolume = v; setVolume(v); },
    };
  },
}));

import { MusicVolumeControl } from './MusicVolumeControl';

afterEach(cleanup);

function open(settings: { bgmEnabled: boolean; musicVolume: number }) {
  Object.assign(start, settings);
  Object.assign(saved, settings);
  render(<MusicVolumeControl placement="header" />);
  fireEvent.click(screen.getByRole('button', { name: 'Music Volume' }));
}

describe('MusicVolumeControl', () => {
  it('turns music off and back on with the mute button, keeping the volume', () => {
    open({ bgmEnabled: true, musicVolume: 0.5 });
    fireEvent.click(screen.getByRole('button', { name: 'Turn Music Off' }));
    expect(saved).toEqual({ bgmEnabled: false, musicVolume: 0.5 });
    fireEvent.click(screen.getByRole('button', { name: 'Turn Music On' }));
    expect(saved).toEqual({ bgmEnabled: true, musicVolume: 0.5 });
  });

  it('unmutes a zero volume to an audible level', () => {
    open({ bgmEnabled: true, musicVolume: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Turn Music On' }));
    expect(saved.bgmEnabled).toBe(true);
    expect(saved.musicVolume).toBeGreaterThan(0);
  });

  it('changes the volume while music is on', () => {
    open({ bgmEnabled: true, musicVolume: 0.5 });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Music Volume' }), { key: 'ArrowRight' });
    expect(saved).toEqual({ bgmEnabled: true, musicVolume: 0.55 });
    expect(screen.getByText('55%')).toBeTruthy();
  });

  it('locks the slider while music is off', () => {
    open({ bgmEnabled: false, musicVolume: 0.5 });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Music Volume' }), { key: 'ArrowRight' });
    expect(saved).toEqual({ bgmEnabled: false, musicVolume: 0.5 });
  });
});
