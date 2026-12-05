import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CorrectionsDialog } from '@/components/menu/CorrectionsDialog';
import AuthService from '@/services/AuthService';
import { serveCorrections } from '@/test/correctionsServer';

beforeEach(() => {
  AuthService.token = 'tok';
  const server = serveCorrections();
  server.state.role = { staff: true, languages: [] };
});

afterEach(() => {
  cleanup();
  AuthService.token = null;
  vi.unstubAllGlobals();
});

describe('the corrections dialog', () => {
  it('opens on the tab a request named while it was still closed', async () => {
    const { rerender } = render(<CorrectionsDialog open={false} onOpenChange={vi.fn()} initialTab="review" />);
    rerender(<CorrectionsDialog open onOpenChange={vi.fn()} initialTab="review" />);
    expect(await screen.findByRole('tab', { name: 'Review', selected: true })).toBeInTheDocument();
  });

  it('starts the next opening on the first tab after a close', async () => {
    const { rerender } = render(<CorrectionsDialog open onOpenChange={vi.fn()} initialTab="mine" />);
    expect(await screen.findByRole('tab', { name: 'My Corrections', selected: true })).toBeInTheDocument();
    rerender(<CorrectionsDialog open={false} onOpenChange={vi.fn()} />);
    rerender(<CorrectionsDialog open onOpenChange={vi.fn()} />);
    expect(await screen.findByRole('tab', { name: 'All Text', selected: true })).toBeInTheDocument();
  });
});
