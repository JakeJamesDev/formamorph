import { useState, type ReactNode } from 'react';
import { screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { RequirementsField } from '@/components/editor/RequirementsField';
import { conditionClauses, conditionOptions, type ClauseHost, type GateInput, type ConditionOptions } from '@/lib/traitGates';
import { conditionTargets, type ConditionTargets } from '@/lib/conditionTargets';
import type { Condition, Requirement } from '@/types';

export type FieldInput = Omit<GateInput, 'active' | 'persona'>;

export const EMPTY_INPUT: FieldInput = { global: { traits: [], groups: [] }, owners: [], entities: [] };

/** The Requires field over a real gate input's clauses and options, with edits that land in an `<output>`. */
export function FieldHarness({
  input = EMPTY_INPUT, initial = [], options, targets, host = { kind: 'entity' }, offWorld = false, onOpen = () => {}, opens, emptyLabel, info, labelAside,
}: {
  input?: FieldInput;
  initial?: Requirement[];
  /** Absent, the input's own options. */
  options?: ConditionOptions;
  /** Absent, the input's own traits, groups and stats on `host`. */
  targets?: ConditionTargets;
  host?: ClauseHost;
  offWorld?: boolean;
  onOpen?: (condition: Condition) => void;
  opens?: (condition: Condition) => boolean;
  emptyLabel?: string;
  info?: string;
  labelAside?: ReactNode;
}) {
  const [requirements, setRequirements] = useState(initial);
  return (
    <TooltipProvider>
      <RequirementsField
        requirements={requirements} targets={targets ?? conditionTargets(input, host)} options={options ?? conditionOptions(input)} clausesOf={conditionClauses(input, 'ui')} clauseHost={host}
        placeholders={[]} offWorld={offWorld} onChange={setRequirements} onOpen={onOpen} opens={opens} emptyLabel={emptyLabel} info={info} labelAside={labelAside}
      />
      <output data-testid="requirements">{JSON.stringify(requirements)}</output>
    </TooltipProvider>
  );
}

/** The Requirements the last edit wrote. */
export const writtenRequirements = (): Requirement[] => JSON.parse(screen.getByTestId('requirements').textContent!);

/** Each Requirement's sentence as the author reads it. */
export const sentences = () => [...document.querySelectorAll('[data-requirement] p')].map((p) => p.textContent?.replace(/\s+/g, ' ').trim());

export const ADD_FIRST = 'Add a requirement…';
export const ADD_REQUIREMENT = 'Add another way';
export const ADD_TO_REQUIREMENT = 'Add a condition to this requirement';
