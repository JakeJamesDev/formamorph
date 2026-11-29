import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import type { Entity, Script } from '@/types';
import { statCodeNames, type StatCodeWorld } from '@/lib/statCodeTestRun';
import { useOpeningPick } from '@/lib/testBench/useOpeningPick';
import { OpeningPickProvider } from '@/contexts/OpeningPickContext';
import { OpeningPickSelect } from '@/components/editor/OpeningPickSelect';
import { ScriptBox, type ScriptBoxContext } from './ScriptBox';

/** Each Test Code box picks its own Opening, under its Test Code row, while its code reads `opening`. */

vi.mock('@/components/prompt/CodeArea', () => ({
  CodeArea: (props: { value: string; onChange: (next: string) => void; ariaLabel: string }) => (
    <textarea aria-label={props.ariaLabel} value={props.value} onChange={(event) => props.onChange(event.target.value)} />
  ),
}));

const pell = { id: 'pell', name: 'Pell', traits: [], openings: [{ id: 'o1', name: 'lantern', text: 'Pell lifts a lantern.', kind: 'action' }] } as unknown as Entity;
const world: StatCodeWorld = {
  stats: [{ id: 'h', name: 'Health', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] }],
  statGroups: [], traits: [], traitGroups: [], entities: [pell], entityGroups: [], placeholders: [], placeholderGroups: [], dictionaries: [],
};
const context: ScriptBoxContext = { owner: null, names: statCodeNames(world), world, ownerStats: [], selfName: '', placeholderPlaces: [], home: { kind: 'world' } };
const LABEL = 'World · After the AI';
const script: Script = { id: 's', timing: 'after', code: 'stats.Health.value = opening === null ? 11 : opening.name === "lantern" ? 77 : 0;' };

/** The World Editor's wiring: the Bench's pick, provided to the boxes, with the Bench's picker beside them. */
function Editor({ children }: { children: ReactNode }) {
  const pick = useOpeningPick('w1', { ...world, locations: [] });
  return (
    <OpeningPickProvider value={pick}>
      <OpeningPickSelect {...pick} label="Bench Opening" />
      {children}
    </OpeningPickProvider>
  );
}

function Box({ label = LABEL, initial = script.code }: { label?: string; initial?: string }) {
  const [code, setCode] = useState({ ...script, code: initial });
  return <ScriptBox script={code} label={label} context={context} onChange={(next) => setCode({ ...code, code: next })} />;
}

/** The run's result line, never the code that wrote it. */
const result = () => document.querySelector('.text-success')?.textContent ?? '';

const pickOption = (combobox: HTMLElement, option: string) => {
  act(() => { fireEvent.keyDown(combobox, { key: 'Enter' }); });
  fireEvent.keyDown(screen.getByRole('option', { name: option }), { key: 'Enter' });
};

const testCode = (label = LABEL) => screen.getByRole('button', { name: `Test Code ${label}` });
const boxPicker = (label = LABEL) => screen.queryByRole('combobox', { name: `Test Opening ${label}` });

beforeEach(() => sessionStorage.clear());

describe("a box's own Opening pick", () => {
  it('reads None and names it, whatever the Bench picks, until the box picks', async () => {
    const user = userEvent.setup();
    render(<Editor><Box /></Editor>);
    pickOption(screen.getByRole('combobox', { name: 'Bench Opening' }), 'lantern');
    expect(boxPicker()).toHaveTextContent('None');

    await user.click(testCode());
    await waitFor(() => expect(result()).toBe('Opening: None · stats.Health.value = 11'));

    pickOption(boxPicker()!, 'lantern');
    await user.click(testCode());
    await waitFor(() => expect(result()).toBe('Opening: lantern · stats.Health.value = 77'));
  });

  it('leaves the Bench and the other boxes on their own picks', () => {
    render(<Editor><Box /><Box label="Other" /></Editor>);
    pickOption(boxPicker()!, 'lantern');
    expect(boxPicker()).toHaveTextContent('lantern');
    expect(boxPicker('Other')).toHaveTextContent('None');
    expect(screen.getByRole('combobox', { name: 'Bench Opening' })).toHaveTextContent('None');
  });

  it('shows only while the code reads `opening`, below the Test Code row', () => {
    render(<Editor><Box initial="stats.Health.value = 5;" /></Editor>);
    expect(boxPicker()).toBeNull();

    fireEvent.change(screen.getByLabelText(`Code ${LABEL}`), { target: { value: 'stats.Health.value = opening ? 1 : 2;' } });
    const picker = boxPicker()!;
    expect(screen.getByLabelText('Test Opening')).toBe(picker);
    expect(testCode().compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('names no Opening for code that never reads one', async () => {
    const user = userEvent.setup();
    render(<Editor><Box initial="stats.Health.value = 5;" /></Editor>);
    await user.click(testCode());
    await waitFor(() => expect(result()).toBe('stats.Health.value = 5'));
  });

  it('shows no picker outside the World Editor', () => {
    render(<Box />);
    expect(boxPicker()).toBeNull();
  });
});
