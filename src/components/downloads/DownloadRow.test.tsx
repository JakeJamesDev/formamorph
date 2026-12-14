import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TooltipProvider } from '@/components/ui/tooltip';
import { i18n } from '@/i18n/instance';
import { DOWNLOAD_SAMPLES, sampleDownloads, type DownloadSample } from '@/lib/downloads/downloadSamples';
import type { Downloads } from '@/lib/downloads/downloads';
import { DownloadsList } from './DownloadsList';

const toasts = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('@/lib/linkToast', () => toasts);

function mount(source: Downloads) {
  render(<TooltipProvider><DownloadsList source={source} /></TooltipProvider>);
  return source;
}
const open = (sample: DownloadSample) => mount(sampleDownloads(sample));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const actions = () => screen.queryAllByRole('button').map((b) => b.getAttribute('aria-label'));

beforeEach(() => { toasts.toastError.mockReset(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('the downloads list', () => {
  it('shows what Character Mentions does and its download size, with nothing to delete', () => {
    open('absent');
    expect(screen.getByText('Links each name and pronoun in the narration to its entity')).toBeInTheDocument();
    expect(screen.getByText('147 MB download')).toBeInTheDocument();
    expect(button('Download Character Mentions')).toHaveTextContent('Download');
    expect(button('Delete Character Mentions')).toBeDisabled();
  });

  it('goes from Download through progress to ready', async () => {
    vi.useFakeTimers();
    open('absent');
    fireEvent.click(button('Download Character Mentions'));
    expect(screen.getByText('Preparing…')).toBeInTheDocument();
    expect(button('Cancel Character Mentions Download')).toHaveTextContent('Cancel');
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole('progressbar', { name: 'Character Mentions Download' })).toBeInTheDocument();
    expect(screen.getByText('14 / 147 MB')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText('147 MB on this device')).toBeInTheDocument();
    expect(actions()).toEqual(['Delete Character Mentions', 'Delete Linked Images']);
  });

  it('cancels without a question', () => {
    open('progress');
    fireEvent.click(button('Cancel Character Mentions Download'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(button('Download Character Mentions')).toBeEnabled();
  });

  it('shows the error with Retry, and Delete for the files that arrived', () => {
    open('failed');
    expect(screen.getByText('Download failed: A downloaded file did not match its checksum')).toBeInTheDocument();
    expect(button('Retry Character Mentions Download')).toHaveTextContent('Retry');
    expect(button('Delete Character Mentions')).toBeEnabled();
  });

  it('asks before Delete, naming Character Mentions and the space', async () => {
    const user = userEvent.setup();
    const source = open('ready');
    const remove = vi.spyOn(source, 'remove');
    await user.click(button('Delete Character Mentions'));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Character Mentions?' });
    expect(dialog).toHaveTextContent('This turns off Character Mentions and frees 147 MB. You can download it again at any time.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(remove).not.toHaveBeenCalled();
    await user.click(button('Delete Character Mentions'));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(remove).toHaveBeenCalledExactlyOnceWith('characterMentions');
    await waitFor(() => expect(button('Download Character Mentions')).toBeEnabled());
  });

  it('names no setting when Delete turns none off', async () => {
    const user = userEvent.setup();
    open('ready');
    await user.click(button('Delete Linked Images'));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Linked Images?' });
    expect(dialog).toHaveTextContent('This frees 38 MB. Your worlds and saves');
    expect(dialog).not.toHaveTextContent('turns off');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Nothing on this device')).toBeInTheDocument();
    expect(button('Delete Linked Images')).toBeDisabled();
  });

  it('reports a delete that fails', async () => {
    const user = userEvent.setup();
    const source = sampleDownloads('ready');
    const error = new Error('The cache is busy');
    vi.spyOn(source, 'remove').mockRejectedValue(error);
    mount(source);
    await user.click(button('Delete Character Mentions'));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(toasts.toastError).toHaveBeenCalledWith(error, { headline: 'Could not delete Character Mentions' }));
    expect(screen.getByText('147 MB on this device')).toBeInTheDocument();
  });

  it('gives the reason on a device that cannot use it, with Download off and Delete on for files', () => {
    open('unsupportedWithFiles');
    expect(screen.getByText('Works only when “AI Language” is English')).toBeInTheDocument();
    expect(button('Download Character Mentions')).toBeDisabled();
    expect(button('Delete Character Mentions')).toBeEnabled();
  });

  it('keeps the size of the model in use while an update downloads', () => {
    open('update');
    expect(screen.getByText('120 / 520 MB')).toBeInTheDocument();
    expect(screen.getByText('147 MB on this device')).toBeInTheDocument();
  });

  it.each([['update', true], ['progress', false]] as const)('says for %s that a new version downloads: %s', (sample, says) => {
    open(sample);
    expect(screen.getByRole('progressbar', { name: 'Character Mentions Download' })).toBeInTheDocument();
    expect(screen.queryByText('Updating to a new version') !== null).toBe(says);
  });

  it('holds the same room in every state', () => {
    const held = (sample: DownloadSample) => {
      const { container, unmount } = render(<TooltipProvider><DownloadsList source={sampleDownloads(sample)} /></TooltipProvider>);
      const text = [...container.querySelectorAll('[data-text]')].map((node) => node.getAttribute('data-text'));
      unmount();
      return text;
    };
    const absent = held('absent');
    expect(absent).toEqual(expect.arrayContaining([
      'Links each name and pronoun in the narration to its entity', 'Works only when “AI Language” is English',
      'Download failed: A downloaded file did not match its checksum', 'Download', 'Cancel', 'Retry',
    ]));
    for (const sample of DOWNLOAD_SAMPLES) expect(held(sample), sample).toEqual(absent);
  });

  it('follows the UI Language', async () => {
    open('absent');
    await act(() => i18n.changeLanguage('qps'));
    expect(screen.queryByText('147 MB download')).toBeNull();
  });
});
