import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TraitDropRefusalNotice } from './TraitTree';

describe('TraitDropRefusalNotice', () => {
  it('names the entity that already has a trait a refused link points at', () => {
    render(<TraitDropRefusalNotice refusal={{ reason: 'duplicate', name: 'Paladin', owner: 'Albus' }} placeholders={[]} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Albus already has Paladin.');
  });

  it('names the one entity that keeps a linked Blueprint in Blueprints', () => {
    render(<TraitDropRefusalNotice refusal={{ reason: 'blueprint-linked', name: 'Paladin', owners: ['Albus'] }} placeholders={[]} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Paladin stays in Blueprints, because Albus links to it or to something in it. Remove those links first.',
    );
  });

  it('lists every entity that keeps a linked Blueprint in Blueprints', () => {
    render(<TraitDropRefusalNotice refusal={{ reason: 'blueprint-linked', name: 'Classes', owners: ['Albus', 'Bo', 'Cy'] }} placeholders={[]} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Classes stays in Blueprints, because Albus, Bo, and Cy link to it or to something in it. Remove those links first.',
    );
  });

  it('names what keeps a read trait out of Blueprints', () => {
    const { unmount } = render(<TraitDropRefusalNotice refusal={{ reason: 'into-blueprints', name: 'Brave', reader: { kind: 'requires', trait: "Ash's Bold" } }} placeholders={[]} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      "Brave stays out of Blueprints, because Ash's Bold requires it. Remove that requirement first.",
    );
    unmount();
    render(<TraitDropRefusalNotice refusal={{ reason: 'into-blueprints', name: 'Brave', reader: { kind: 'readBy', stat: 'Mood' } }} placeholders={[]} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Brave stays out of Blueprints, because the code of Mood reads it.');
  });

  const bp = { reason: 'into-blueprints', name: 'Paladin' } as const;
  const move = (owner: string | null, item: 'trait' | 'group') => ({ reason: 'owner-move', name: 'Class', item, owner }) as const;
  const direct = { kind: 'requires', trait: 'Smite' } as const;
  const emptied = { kind: 'requires', trait: 'Smite', group: 'Vows' } as const;
  it.each([
    [{ ...bp, reader: emptied }, 'Paladin stays out of Blueprints, because Smite requires a trait from Vows.'],
    [{ ...move(null, 'trait'), reader: direct }, 'Class stays a world trait, because Smite requires it.'],
    [{ ...move(null, 'group'), reader: direct }, 'Class stays a world group, because Smite requires it.'],
    [{ ...move('Mira', 'trait'), reader: direct }, "Class stays Mira's trait, because Smite requires it."],
    [{ ...move('Mira', 'group'), reader: direct }, "Class stays Mira's group, because Smite requires it."],
    [{ ...move(null, 'trait'), reader: emptied }, 'Class stays a world trait, because Smite requires a trait from Vows.'],
    [{ ...move(null, 'group'), reader: emptied }, 'Class stays a world group, because Smite requires a trait from Vows.'],
    [{ ...move('Mira', 'trait'), reader: emptied }, "Class stays Mira's trait, because Smite requires a trait from Vows."],
    [{ ...move('Mira', 'group'), reader: emptied }, "Class stays Mira's group, because Smite requires a trait from Vows."],
    [{ ...move(null, 'trait'), name: 'Paladin', fromBlueprints: true, reader: direct }, 'Paladin stays in Blueprints, because Smite requires it.'],
    [{ ...move(null, 'trait'), fromBlueprints: true, reader: emptied }, 'Class stays in Blueprints, because Smite requires a trait from Vows.'],
  ])('says where a read item stays: %#', (refusal, note) => {
    render(<TraitDropRefusalNotice refusal={refusal} placeholders={[]} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent(`${note} Remove that requirement first.`);
  });

  it('dismisses', () => {
    const onDismiss = vi.fn();
    render(<TraitDropRefusalNotice refusal={{ reason: 'root', name: 'Newcomer' }} placeholders={[]} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
