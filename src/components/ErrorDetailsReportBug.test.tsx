import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'react-toastify';

vi.mock('@/components/theme-provider', () => ({ useTheme: () => ({ resolvedTheme: 'dark' }) }));
const flags = vi.hoisted(() => ({ community: true }));
vi.mock('@/lib/featureFlags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/featureFlags')>()),
  get COMMUNITY_ENABLED() { return flags.community; },
}));
// jsdom can't drive a real Lexical selection; the stub keeps the body a plain textarea whose value can be read.
vi.mock('@/components/prompt/PromptField', () => ({
  default: (props: { value: string; onChange: (v: string) => void; ariaLabel?: string }) => (
    <textarea id="feedbackBody" aria-label={props.ariaLabel} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
  ),
}));

import { ThemedToastContainer } from './ThemedToastContainer';
import { FeedbackDialog } from './menu/FeedbackDialog';
import AuthService from '@/services/AuthService';
import { closeErrorDetails, describeError, DetailedError, showErrorDetails, type ToastText } from '@/lib/errorDetails';
import { closeFeedback } from '@/lib/feedbackOpener';
import { saveFeedbackDraft } from '@/lib/feedbackDraft';
import { toastError } from '@/lib/linkToast';
import { toastFeedbackNotify } from '@/lib/feedbackToast';

const OPERATION = 'Image generation failed.';
const FENCED = '```\nImage generation failed.\n\nNode #4: missing\n```';
const titleValue = () => (document.getElementById('feedbackTitle') as HTMLInputElement).value;
const bodyValue = () => (document.getElementById('feedbackBody') as HTMLTextAreaElement).value;

beforeEach(() => {
  flags.community = true;
  AuthService.token = 'token';
  localStorage.clear();
});

afterEach(() => {
  act(() => {
    toast.dismiss();
    closeErrorDetails();
    closeFeedback();
  });
  cleanup();
  AuthService.token = null;
  vi.unstubAllGlobals();
});

async function openDetails(
  error: unknown = new DetailedError('ComfyUI rejected the workflow', 'Node #4: missing'),
  text: ToastText = OPERATION,
) {
  render(<ThemedToastContainer />);
  act(() => toastError(error, text));
  fireEvent.click(await screen.findByRole('button', { name: 'View Details →' }));
  return screen.findByRole('dialog', { name: 'Error Details' });
}

async function reportBug() {
  await openDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Report Bug' }));
  return screen.findByRole('dialog', { name: 'Send Feedback' });
}

describe('Report Bug in Error Details', () => {
  it('hands off to the bug report with the title and description filled in', async () => {
    await reportBug();

    expect(titleValue()).toBe('ComfyUI rejected the workflow');
    expect(bodyValue()).toBe(FENCED);
    expect(screen.queryByRole('dialog', { name: 'Error Details' })).toBeNull();
  });

  it('leaves the diagnostics block out of the description, and the sent report carries it once', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: {} }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await reportBug();
    expect(bodyValue()).not.toContain('Version:');

    fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.body).toBe(FENCED);
    expect(sent.diagnostics).toEqual(expect.objectContaining({ platform: 'Browser' }));
  });

  it('asks before it replaces an unsent draft, and the filled report becomes the draft a later opening shows', async () => {
    saveFeedbackDraft({ type: 'suggestion', title: 'Old idea', category: 'gameplay', body: 'Half written' });
    await openDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Report Bug' }));
    await screen.findByRole('alertdialog', { name: 'Replace Unsent Draft?' });
    expect(titleValue()).toBe('Old idea');
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    await screen.findByRole('dialog', { name: 'Send Feedback' });

    expect(titleValue()).toBe('ComfyUI rejected the workflow');
    expect(screen.getByRole('tab', { name: 'Bug' }).getAttribute('data-state')).toBe('active');
    expect(screen.queryByText(/This is your unsent draft/)).toBeNull();

    act(() => closeFeedback());
    cleanup();
    // The toast may be gone by now; the report itself keeps the details.
    render(<FeedbackDialog notify={toastFeedbackNotify} open onOpenChange={() => {}} />);
    expect(titleValue()).toBe('ComfyUI rejected the workflow');
    expect(bodyValue()).toBe(FENCED);
  });

  it('cuts details past the body limit and ends them with a note that Copy has the full text', async () => {
    await openDetails(new DetailedError('Too long', 'x'.repeat(5000)));
    fireEvent.click(screen.getByRole('button', { name: 'Report Bug' }));
    await screen.findByRole('dialog', { name: 'Send Feedback' });

    const body = bodyValue();
    expect(body.length).toBeLessThanOrEqual(4000);
    expect(body.length).toBeGreaterThan(3900);
    expect(body.startsWith('```\nImage generation failed.\n\nxxxx')).toBe(true);
    expect(body).toMatch(/x\n```\n\n\[The details are cut[^\]]*“Copy” in “Error Details” has the full text\.\]$/);
  });

  it('fences the details with more backticks than they hold, so markup in them shows as written', async () => {
    await openDetails(new DetailedError('Odd body', 'Response:\n# not a heading\n```js\nx\n```'));
    fireEvent.click(screen.getByRole('button', { name: 'Report Bug' }));
    await screen.findByRole('dialog', { name: 'Send Feedback' });

    expect(bodyValue()).toBe('````\nImage generation failed.\n\nResponse:\n# not a heading\n```js\nx\n```\n````');
  });

  it('titles a headline report with what failed, and names it only there', async () => {
    await openDetails(new DetailedError('ComfyUI rejected the workflow', 'Node #4: missing'), { headline: OPERATION });
    fireEvent.click(screen.getByRole('button', { name: 'Report Bug' }));
    await screen.findByRole('dialog', { name: 'Send Feedback' });
    expect(titleValue()).toBe(OPERATION);
    expect(bodyValue()).toBe('```\nComfyUI rejected the workflow\n\nNode #4: missing\n```');
  });

  it('names what failed only in the title when the error has no message of its own', async () => {
    await openDetails(new Error(''));
    fireEvent.click(screen.getByRole('button', { name: 'Report Bug' }));
    await screen.findByRole('dialog', { name: 'Send Feedback' });
    expect(titleValue()).toBe(OPERATION);
    expect(bodyValue()).not.toContain(OPERATION);
  });

  it('cuts a title past the title limit', async () => {
    await openDetails(new DetailedError('y'.repeat(200), 'details'));
    fireEvent.click(screen.getByRole('button', { name: 'Report Bug' }));
    await screen.findByRole('dialog', { name: 'Send Feedback' });

    expect(titleValue()).toHaveLength(120);
    expect(titleValue().endsWith('…')).toBe(true);
  });

  it('leaves Report Bug out for a noReport error, and brings it back for the next one', async () => {
    await openDetails(Object.assign(new DetailedError('Refused', 'Status: 429'), { noReport: true }));
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Report Bug' })).toBeNull();

    act(() => showErrorDetails(describeError(new DetailedError('Broken', 'Status: 500'), OPERATION)));
    expect(screen.getByRole('button', { name: 'Report Bug' })).toBeTruthy();
  });

  it('shows Copy only when the community flag is off', async () => {
    flags.community = false;
    await openDetails();

    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Report Bug' })).toBeNull();
  });
});
