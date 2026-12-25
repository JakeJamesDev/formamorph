import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { buildLens } from '@/lib/testBench/lens';
import type { SkillBenchWorld } from '@/lib/testBench/skillBench';
import { useSkillBench } from '@/lib/testBench/useSkillBench';
import type { Skill } from '@/types';
import { SkillsInstrument } from './SkillsInstrument';

const mend: Skill = {
  id: 'mend', name: 'Mend', description: '', target: 'self', cooldown: 2, cost: { statId: 'mana', amount: 1 }, rows: [],
  scripts: [{ id: 's', timing: 'used', code: 'clock.advance(30);' }],
};
const world = (skills: Skill[]) => ({
  entities: [{
    id: 'wren', name: 'Wren', persona: true, skills: skills.map((s) => s.id),
    stats: [{ id: 'mana', name: 'Mana', type: 'number', description: '', value: 6, min: 0, max: 10, descriptors: [] }],
  }],
  locations: [{ id: 'quay', name: 'Quay' }], stats: [], traits: [], traitGroups: [], placeholders: [], skills,
}) as unknown as SkillBenchWorld; // A world slice: the fold reads the rest as empty.

/** The panel over the Bench's own hook. */
function Bench({ skills }: { skills: Skill[] }) {
  const [from] = useState(() => world(skills));
  const [lens] = useState(() => buildLens(from, { personaId: 'wren', locationId: 'quay' }));
  return <SkillsInstrument {...useSkillBench(from, lens, true)} />;
}

const useButton = () => screen.getByRole('button', { name: 'Use Skill' });

describe('the Skills instrument', () => {
  it('shows what a use did, then why the next is refused, and starts over', async () => {
    const user = userEvent.setup();
    render(<Bench skills={[mend]} />);
    await user.click(useButton());
    expect(await screen.findByText('Wren used Mend')).toBeInTheDocument();
    expect(screen.getByText('Hit')).toBeInTheDocument();
    expect(screen.getByText('Mend: Mana -1')).toBeInTheDocument();
    expect(screen.getByText('Mend · When Used')).toBeInTheDocument();
    expect(screen.getByText('Not kept for the next use')).toBeInTheDocument();
    expect(useButton()).toBeDisabled();
    expect(useButton()).toHaveAccessibleDescription('This Skill is on cooldown for 2 hours more');

    await user.click(screen.getByRole('button', { name: 'Start Over' }));
    expect(screen.queryByText('Wren used Mend')).not.toBeInTheDocument();
    expect(useButton()).toBeEnabled();
  });

  it('uses the picked outcome in place of a roll', async () => {
    const user = userEvent.setup();
    render(<Bench skills={[{ ...mend, scripts: undefined }]} />);
    act(() => { fireEvent.keyDown(screen.getByRole('combobox', { name: 'Outcome' }), { key: 'Enter' }); });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Miss' }), { key: 'Enter' });
    await user.click(useButton());
    expect(await screen.findByText('Missed')).toBeInTheDocument();
    expect(screen.queryByText(/Rolled/)).not.toBeInTheDocument();
  });

  it('asks a script\u2019s question in the panel, and Start Over cancels it', async () => {
    const user = userEvent.setup();
    const asks = { ...mend, scripts: [{ id: 's', timing: 'used' as const, code: 'if (player.confirm("Really?")) owner.stats.Mana.value = 0;' }] };
    render(<Bench skills={[asks]} />);
    await user.click(useButton());
    expect(await screen.findByText('Really?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start Over' }));
    expect(screen.queryByText('Really?')).not.toBeInTheDocument();
    expect(screen.queryByText('Wren used Mend')).not.toBeInTheDocument();
    expect(useButton()).toBeEnabled();
  });

  it('says so when the user has no Skills', () => {
    render(<Bench skills={[]} />);
    expect(screen.getByText('Wren has no Skills')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use Skill' })).not.toBeInTheDocument();
  });
});
