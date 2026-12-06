import { useState, type ReactNode } from 'react';
import { screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { RequirementRowsField } from '@/components/editor/RequirementRowsField';
import { conditionClauses, requirementOptions, type ClauseHost, type GateInput, type RequirementOptions } from '@/lib/traitGates';
import { requirementTargets, type RequirementTargets } from '@/lib/requirementTargets';
import type { TraitRequirement, TraitRequirementRow } from '@/types';

export type FieldInput = Omit<GateInput, 'active' | 'persona'>;

export const EMPTY_INPUT: FieldInput = { global: { traits: [], groups: [] }, owners: [], entities: [] };

/** The Requires field over a real gate input's clauses and options, with edits that land in an `<output>`. */
export function FieldHarness({
  input = EMPTY_INPUT, initial = [], options, targets, host = { kind: 'entity' }, offWorld = false, onOpen = () => {}, opens, emptyLabel, info, labelAside,
}: {
  input?: FieldInput;
  initial?: TraitRequirementRow[];
  /** Absent, the input's own options. */
  options?: RequirementOptions;
  /** Absent, the input's own traits, groups and stats on `host`. */
  targets?: RequirementTargets;
  host?: ClauseHost;
  offWorld?: boolean;
  onOpen?: (requirement: TraitRequirement) => void;
  opens?: (requirement: TraitRequirement) => boolean;
  emptyLabel?: string;
  info?: string;
  labelAside?: ReactNode;
}) {
  const [rows, setRows] = useState(initial);
  return (
    <TooltipProvider>
      <RequirementRowsField
        rows={rows} targets={targets ?? requirementTargets(input, host)} options={options ?? requirementOptions(input)} clausesOf={conditionClauses(input, 'ui')} clauseHost={host}
        placeholders={[]} offWorld={offWorld} onChange={setRows} onOpen={onOpen} opens={opens} emptyLabel={emptyLabel} info={info} labelAside={labelAside}
      />
      <output data-testid="rows">{JSON.stringify(rows)}</output>
    </TooltipProvider>
  );
}

/** The rows the last edit wrote. */
export const writtenRows = (): TraitRequirementRow[] => JSON.parse(screen.getByTestId('rows').textContent!);

/** Each row's sentence as the author reads it. */
export const sentences = () => [...document.querySelectorAll('[data-requirement-row] p')].map((p) => p.textContent?.replace(/\s+/g, ' ').trim());

export const ADD_FIRST = 'Add a requirement…';
export const ADD_ROW = 'Add another way';
export const ADD_TO_ROW = 'Add a condition to this requirement';
