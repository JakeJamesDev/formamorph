import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { SetupTraitList, TraitCascadeNotice } from './SetupTraitList';
import { groupPickState, type ConditionState } from '@/lib/traitGates';
import { scoped } from '@/lib/scope';
import type { Stat, Trait, TraitGroup } from '@/types';

/**
 * The setup screen's trait list renders from the world's traits alone. In Game shows it inside the World
 * Editor, outside the full-screen setup dialog and with no game running.
 */

const stats: Stat[] = [
  { id: 'grit', name: 'Grit', min: 0, max: 10, value: 5 } as Stat,
  { id: 'secret', name: 'Secret', min: 0, max: 10, value: 0, hidden: true } as Stat,
];
const origin: TraitGroup = {
  id: 'origin', name: 'Origin', parentId: null, maxPicks: 1, playerDescription: 'Where you grew up.',
};
const dockhand: Trait = {
  id: 'dockhand', name: 'Dockhand', groupId: 'origin', playerDescription: 'You hauled nets for years.',
  modifiers: [{ id: 'r0', kind: 'stat', statId: 'grit', facet: 'value', amount: 2 }, { id: 'r1', kind: 'stat', statId: 'grit', facet: 'max', amount: -1 }, { id: 'r2', kind: 'stat', statId: 'secret', facet: 'value', amount: 3 }],
} as Trait;
const scholar: Trait = { id: 'scholar', name: 'Scholar', groupId: 'origin', modifiers: [] } as Trait;

const identity = (text: string) => text;
const traitIdentity = (_trait: Trait, text: string) => text;

const view = (props: Partial<Parameters<typeof SetupTraitList>[0]> = {}) => {
  const onTraitSelect = vi.fn();
  render(
    <SetupTraitList
      name="Origin"
      groups={[origin]}
      traits={[dockhand, scholar]}
      picks={groupPickState(origin, [dockhand, scholar], props.selectedTraits ?? [])}
      stats={stats}
      selectedTraits={[]}
      resolveText={identity}
      resolveTraitText={traitIdentity}
      onTraitSelect={onTraitSelect}
      {...props}
    />,
  );
  return onTraitSelect;
};

afterEach(cleanup);

describe('SetupTraitList outside the setup dialog', () => {
  it('shows the group, its traits, their Player-Facing Descriptions and their shown stat changes', () => {
    view();
    expect(screen.getByRole('heading', { name: 'Origin' })).toBeInTheDocument();
    expect(screen.getByText('Where you grew up.')).toBeInTheDocument();
    expect(screen.getByText('Dockhand')).toBeInTheDocument();
    expect(screen.getByText('You hauled nets for years.')).toBeInTheDocument();
    // A hidden stat's change still applies; the list just never names it.
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Grit +2', 'Max Grit -1']);
  });

  it('shows an entity owner its own stat changes and the global ones, played or not (Q18, Q30)', () => {
    const resolve = { id: 'resolve', name: 'Resolve', min: 0, max: 10, value: 5 } as Stat;
    const sworn: Trait = {
      id: 'sworn', name: 'Sworn', modifiers: [{ id: 'r0', kind: 'stat', statId: 'resolve', facet: 'value', amount: 3 }, { id: 'r1', kind: 'stat', statId: 'grit', facet: 'value', amount: 1 }],
    } as Trait;
    const owned = { traits: [sworn], groups: [], picks: null, ownerId: 'ent-1', ownStats: [resolve] };
    view(owned);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Resolve +3', 'Grit +1']);
  });

  it('offers a max-one group as one choice at most', () => {
    const onTraitSelect = view({ selectedTraits: ['dockhand'] });
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByRole('radio', { name: 'Dockhand' })).toBeChecked();
    // Clicking the chosen one clears it, so "none of these" stays reachable.
    fireEvent.click(screen.getByRole('radio', { name: 'Dockhand' }));
    expect(onTraitSelect).toHaveBeenCalledWith('dockhand', null);
  });

  it('offers a group with no max as checkboxes', () => {
    const onTraitSelect = view({ picks: null });
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Scholar' }));
    expect(onTraitSelect).toHaveBeenCalledWith('scholar', null);
  });

  it('disables the unchecked rows of a full group with a larger max, and keeps the checked ones switchable', () => {
    const skills = { ...origin, maxPicks: 2 };
    const sailor = { ...scholar, id: 'sailor', name: 'Sailor' };
    const traits = [dockhand, scholar, sailor];
    const selectedTraits = ['dockhand', 'scholar'];
    view({ traits, selectedTraits, picks: groupPickState(skills, traits, selectedTraits) });
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Sailor' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Dockhand' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Scholar' })).toBeEnabled();
  });

  describe('a group with a minimum', () => {
    const skills = { ...origin, minPicks: 2, maxPicks: undefined };
    const shortBy = (selectedTraits: string[]) =>
      view({ selectedTraits, picks: groupPickState(skills, [dockhand, scholar], selectedTraits) });

    it('says how many more picks it needs', () => {
      shortBy([]);
      expect(screen.getByText('Choose 2 more traits')).toBeInTheDocument();
    });

    it('names one more trait in the singular', () => {
      shortBy(['dockhand']);
      expect(screen.getByText('Choose 1 more trait')).toBeInTheDocument();
    });

    it('says nothing once the minimum is met', () => {
      shortBy(['dockhand', 'scholar']);
      expect(screen.queryByText(/more trait/)).toBeNull();
    });
  });

  it('keeps every row open below a larger max', () => {
    const skills = { ...origin, maxPicks: 2 };
    view({ selectedTraits: ['dockhand'], picks: groupPickState(skills, [dockhand, scholar], ['dockhand']) });
    expect(screen.getByRole('checkbox', { name: 'Scholar' })).toBeEnabled();
  });
});

describe('SetupTraitList gates', () => {
  const condition = (clause: string, holds: boolean, hidden = false): ConditionState => ({ clause, holds, unresolved: false, hidden });
  /** Each Condition as a Requirement of its own. */
  const oneEach = (...conditions: ReturnType<typeof condition>[]) => conditions.map((c) => ({ holds: c.holds, conditions: [c] }));
  const gates = scoped(new Map([
    ['dockhand', { unlocked: false, requirements: oneEach(condition('you have Paladin', false), condition('you have Knight', false)) }],
    ['scholar', { unlocked: true, requirements: oneEach(condition('you have Mage', true), condition('you have a trait in Class', false)) }],
  ]));

  it('keeps a locked trait in place, disabled, and says what it requires', () => {
    view({ gates, picks: null });
    expect(screen.getByRole('checkbox', { name: 'Dockhand' })).toBeDisabled();
    expect(screen.getByText('Requires: you have Paladin or you have Knight.')).toBeInTheDocument();
  });

  it('disables a locked radio in a max-one group', () => {
    view({ gates });
    expect(screen.getByRole('radio', { name: 'Dockhand' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Scholar' })).toBeEnabled();
  });

  it('names only the Conditions that unlocked an open gated trait', () => {
    view({ gates, picks: null });
    expect(screen.getByRole('checkbox', { name: 'Scholar' })).toBeEnabled();
    expect(screen.getByText('Unlocked by: you have Mage.')).toBeInTheDocument();
  });

  it('reads the persona as "you" in the line, with no You pill (Q18)', () => {
    const onPersona = scoped(new Map([
      ['dockhand', { unlocked: false, requirements: oneEach(condition('you are Kate', false), condition('you have Knight', false)) }],
    ]));
    view({ gates: onPersona, picks: null });
    expect(screen.getByText('Requires: you are Kate or you have Knight.')).toBeInTheDocument();
    expect(screen.queryByText('You')).toBeNull();
  });

  it('shows a dismissible banner naming what a change turned off and why', () => {
    const onDismissCascade = vi.fn();
    view({ cascade: { off: ['Plate Armor', 'Shield'], because: { kind: 'name', name: 'Rogue' } }, onDismissCascade });
    expect(screen.getByRole('status')).toHaveTextContent('Turned off Plate Armor and Shield, because of Rogue.');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismissCascade).toHaveBeenCalled();
  });

  it('shows no banner when nothing turned off', () => {
    view();
    expect(screen.queryByRole('status')).toBeNull();
  });

  describe('an Automatic trait', () => {
    const marked: Trait = { id: 'marked', name: 'Marked', groupId: 'origin', mode: 'alwaysOn', modifiers: [] } as Trait;
    const traits = [dockhand, scholar, marked];

    it('does not show while dormant', () => {
      view({ traits, picks: groupPickState(origin, traits, []) });
      expect(screen.queryByText('Marked')).toBeNull();
      expect(screen.getByRole('radio', { name: 'Scholar' })).toBeEnabled();
    });

    it('shows checked with no control while active, and blocks the max-one group’s other picks', () => {
      view({ traits, selectedTraits: ['marked'], picks: groupPickState(origin, traits, ['marked']) });
      expect(screen.getByText('Marked')).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Automatic' })).toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: 'Marked' })).toBeNull();
      expect(screen.getByRole('radio', { name: 'Scholar' })).toBeDisabled();
      expect(screen.getByRole('radio', { name: 'Dockhand' })).toBeDisabled();
    });

    it('shows no control in a checkbox group either', () => {
      view({ traits: [marked], picks: null, selectedTraits: ['marked'] });
      expect(screen.queryByRole('checkbox')).toBeNull();
      expect(screen.getByRole('img', { name: 'Automatic' })).toBeInTheDocument();
    });
  });

  describe('a Hidden trait', () => {
    const secret: Trait = { id: 'secret-bond', name: 'Secret Bond', groupId: 'origin', mode: 'hidden', modifiers: [] } as Trait;
    const traits = [dockhand, scholar, secret];

    it('does not show while active, and still blocks the max-one group’s other picks', () => {
      view({ traits, selectedTraits: ['secret-bond'], picks: groupPickState(origin, traits, ['secret-bond']) });
      expect(screen.queryByText('Secret Bond')).toBeNull();
      expect(screen.queryByRole('img', { name: 'Automatic' })).toBeNull();
      expect(screen.getByRole('radio', { name: 'Scholar' })).toBeDisabled();
    });

    it('leaves a Hidden Condition out of the gate line', () => {
      const hiddenGates = scoped(new Map([
        ['dockhand', { unlocked: false, requirements: oneEach(condition('Secret Bond', false, true), condition('you have Knight', false)) }],
        ['scholar', { unlocked: true, requirements: oneEach(condition('Secret Bond', true, true), condition('you have Mage', true)) }],
      ]));
      view({ gates: hiddenGates, picks: null });
      expect(screen.getByText('Requires: you have Knight.')).toBeInTheDocument();
      expect(screen.getByText('Unlocked by: you have Mage.')).toBeInTheDocument();
      expect(screen.queryByText(/Secret Bond/)).toBeNull();
    });

    it('reads a bare "Locked" when every Condition is Hidden', () => {
      const hiddenGates = scoped(new Map([
        ['dockhand', { unlocked: false, requirements: oneEach(condition('Secret Bond', false, true)) }],
      ]));
      view({ gates: hiddenGates, picks: null });
      expect(screen.getByText('Locked')).toBeInTheDocument();
      expect(screen.queryByText(/Secret Bond/)).toBeNull();
    });
  });
});

describe('the Preset notice', () => {
  it('names six traits per sentence and counts the rest', () => {
    const on = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    render(<TraitCascadeNotice cascade={{ kind: 'preset', value: 'Hard', on, off: ['I'], traitsNotApplied: [], notSet: ['Size'] }} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Applied Hard. Turned on A, B, C, D, E, F, and 2 more. Turned off I. Couldn’t set Size.');
  });

  it('names a persona and Starting Location change, and a row it could not set (Q37)', () => {
    render(<TraitCascadeNotice
      cascade={{ kind: 'preset', value: 'Hard', on: [], off: [], persona: 'Mira', location: 'Ashgate', traitsNotApplied: [], notSet: ['Persona'] }}
      onDismiss={() => {}}
    />);
    expect(screen.getByRole('status')).toHaveTextContent('Applied Hard. Persona set to Mira. Starting Location set to Ashgate. Couldn’t set Persona.');
  });
});
