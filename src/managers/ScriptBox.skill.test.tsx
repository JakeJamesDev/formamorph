import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { scriptHomeOf } from '@/lib/scriptBoxHome';
import { statCodeNames, type StatCodeWorld } from '@/lib/statCodeTestRun';
import type { Entity, Script, Skill, SkillTargetKind } from '@/types';
import { ScriptBox, type ScriptBoxContext } from './ScriptBox';

/** A Skill script's Test Code picks: who uses it, on whom, and whether it hits. */

vi.mock('@/components/prompt/CodeArea', () => ({ CodeArea: (props: { ariaLabel: string }) => <textarea aria-label={props.ariaLabel} readOnly /> }));

const LABEL = 'Mend · When Used';
const bram = { id: 'bram', name: 'Bram', traits: [], locations: [], stats: [{ id: 'v', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] }] } as unknown as Entity;
const contextFor = (target: SkillTargetKind): ScriptBoxContext => {
  const mend: Skill = { id: 'mend', name: 'Mend', description: '', target, rows: [] };
  const world = {
    stats: [], statGroups: [], traits: [], traitGroups: [], entities: [bram], entityGroups: [], placeholders: [], placeholderGroups: [], dictionaries: [], skills: [mend],
  } as StatCodeWorld;
  return { owner: null, names: statCodeNames(world), world, ownerStats: [], selfName: 'Mend', placeholderPlaces: [], home: scriptHomeOf({ kind: 'skill', skillId: 'mend' }, { ...world, entities: [bram], statGroups: [], traits: [], traitGroups: [] }, []) };
};
const script: Script = { id: 's', timing: 'used', code: 'args.targets[0].stats.Vigor.value = args.hit ? 70 : 20;' };
const show = (target: SkillTargetKind) => render(<ScriptBox script={script} label={LABEL} context={contextFor(target)} onChange={() => {}} />);
const pickOption = (name: string, option: string) => {
  act(() => { fireEvent.keyDown(screen.getByRole('combobox', { name }), { key: 'Enter' }); });
  fireEvent.keyDown(screen.getByRole('option', { name: option }), { key: 'Enter' });
};

describe('the Test Code row of a Skill\u2019s script', () => {
  it('runs on the picked target and outcome, and clears the report when a pick changes', async () => {
    const user = userEvent.setup();
    show('one');
    pickOption(`Test Target ${LABEL}`, 'Bram');
    await user.click(screen.getByRole('button', { name: `Test Code ${LABEL}` }));
    await waitFor(() => expect(document.body).toHaveTextContent('entities.Bram.stats.Vigor.value = 70'));
    await user.click(screen.getByText('Missed'));
    expect(document.body).not.toHaveTextContent('entities.Bram.stats.Vigor.value = 70');
    await user.click(screen.getByRole('button', { name: `Test Code ${LABEL}` }));
    await waitFor(() => expect(document.body).toHaveTextContent('entities.Bram.stats.Vigor.value = 20'));
  });

  it('offers a target for a One Entity Skill only', () => {
    show('self');
    expect(screen.getByRole('combobox', { name: `Test User ${LABEL}` })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: `Test Target ${LABEL}` })).not.toBeInTheDocument();
  });
});
