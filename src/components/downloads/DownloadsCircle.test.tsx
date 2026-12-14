import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { sampleDownloads, type DownloadSample } from '@/lib/downloads/downloadSamples';
import { DownloadsCircleView } from './DownloadsCircle';

const NAMES = ['Character Mentions', 'Linked Images'];

function mount(sample: DownloadSample) {
  const source = sampleDownloads(sample);
  const onManage = vi.fn();
  render(<TooltipProvider><DownloadsCircleView source={source} place="menu" onManage={onManage} /></TooltipProvider>);
  return { source, onManage };
}
const circle = () => screen.queryByRole('button', { name: /^Downloads/ });
const toggle = () => fireEvent.click(circle()!);
const rows = () => within(screen.getByRole('dialog', { name: 'Downloads' })).getAllByRole('group').map((row) => row.getAttribute('aria-label'));
const row = (name: string) => within(screen.getByRole('group', { name }));
const ring = () => document.querySelector('[data-download-ring]');
const warning = () => document.querySelector('[data-download-failed]');

afterEach(() => { vi.useRealTimers(); });

describe('the downloads circle', () => {
  it.each(['absent', 'ready', 'unsupported'] as const)('is not there while the first item is %s', (sample) => {
    mount(sample);
    expect(circle()).toBeNull();
  });

  it.each([
    ['preparing', 'Downloads: preparing', ''],
    ['progress', 'Downloads: 41%', '41'],
    ['two', 'Downloads: 39%', '39'],
    ['failedBeside', 'Downloads: 31%, and a download failed', '31'],
  ] as const)('says the state of %s and fills its ring with it', (sample, name, percent) => {
    mount(sample);
    expect(circle()).toHaveAccessibleName(name);
    expect(ring()).toHaveAttribute('data-download-ring', percent);
  });

  it('lists what runs and what failed, and nothing else', () => {
    mount('two');
    toggle();
    expect(rows().sort()).toEqual(NAMES);
  });

  it('asks for the sizes when it opens, and not before', () => {
    const { source } = mount('progress');
    const refresh = vi.spyOn(source, 'refresh');
    expect(refresh).not.toHaveBeenCalled();
    toggle();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('lists only the one that runs', () => {
    mount('progress');
    toggle();
    expect(rows()).toEqual(['Character Mentions']);
  });

  it('keeps a row that ends, marked as done, and goes away with the popover after the last one', async () => {
    vi.useFakeTimers();
    mount('ending');
    toggle();
    const before = rows();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(rows()).toEqual(before);
    expect(row('Linked Images').getByText('Done')).toBeInTheDocument();
    expect(row('Linked Images').queryByRole('button')).toBeNull();
    expect(row('Character Mentions').getByRole('button')).toHaveTextContent('Cancel');
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(rows()).toEqual(before);
    expect(row('Character Mentions').getByText('Done')).toBeInTheDocument();
    expect(circle()).toHaveAccessibleName('Downloads');
    expect(ring()).toBeNull();
    toggle();
    expect(circle()).toBeNull();
  });

  it('cancels, offers Download in the same slot without a done mark, and starts again', () => {
    mount('progress');
    toggle();
    fireEvent.click(row('Character Mentions').getByRole('button', { name: 'Cancel Character Mentions Download' }));
    expect(rows()).toEqual(['Character Mentions']);
    expect(row('Character Mentions').queryByText('Done')).toBeNull();
    fireEvent.click(row('Character Mentions').getByRole('button', { name: 'Download Character Mentions' }));
    expect(circle()).toHaveAccessibleName('Downloads: preparing');
  });

  it('leaves the slot of a canceled update empty, because the present model is ready', () => {
    mount('update');
    toggle();
    fireEvent.click(row('Character Mentions').getByRole('button', { name: /^Cancel/ }));
    expect(row('Character Mentions').queryByRole('button')).toBeNull();
    expect(row('Character Mentions').queryByText('Done')).toBeNull();
  });

  it('keeps a failure until the popover was opened and closed, and shows a new one again', async () => {
    const { source } = mount('failed');
    expect(circle()).toHaveAccessibleName('Downloads: a download failed');
    expect(warning()).not.toBeNull();
    toggle();
    expect(row('Character Mentions').getByRole('button')).toHaveTextContent('Retry');
    expect(warning()).not.toBeNull();
    toggle();
    expect(circle()).toBeNull();
    expect(source.getItems()[0]).toMatchObject({ phase: 'failed', error: expect.any(String) });
  });

  it('retries from the popover', () => {
    mount('failed');
    toggle();
    fireEvent.click(row('Character Mentions').getByRole('button', { name: 'Retry Character Mentions Download' }));
    expect(circle()).toHaveAccessibleName('Downloads: preparing');
    expect(warning()).toBeNull();
  });

  it('still lists a seen failure while another download runs, with no dot', () => {
    mount('failedBeside');
    toggle();
    toggle();
    expect(circle()).toHaveAccessibleName('Downloads: 31%');
    expect(warning()).toBeNull();
    toggle();
    expect(row('Character Mentions').getByRole('button')).toHaveTextContent('Retry');
  });

  it('opens the full list and closes, which counts as seen', () => {
    const { onManage } = mount('failed');
    toggle();
    fireEvent.click(screen.getByRole('button', { name: 'Manage Downloads' }));
    expect(onManage).toHaveBeenCalledOnce();
    expect(circle()).toBeNull();
  });

  it('puts a download that starts while it is open after the rows already there', () => {
    const { source } = mount('two');
    act(() => source.cancel('characterMentions'));
    toggle();
    expect(rows()).toEqual(['Linked Images']);
    act(() => source.download('characterMentions'));
    expect(rows()).toEqual(['Linked Images', 'Character Mentions']);
  });
});
