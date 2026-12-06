import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RequirementRowsField } from '@/components/editor/RequirementRowsField';
import { conditionClauses, requirementOptions, type ClauseHost, type GateInput } from '@/lib/traitGates';
import { requirementTargets } from '@/lib/requirementTargets';
import type { TraitRequirementRow } from '@/types';

const INPUT: Omit<GateInput, 'active' | 'persona'> = {
  global: {
    traits: [{ id: 'lamplighter', name: 'Lamplighter', modifiers: [] }, { id: 'ferry-pass', name: 'Ferry Pass', modifiers: [] }],
    groups: [],
  },
  owners: [],
  entities: [],
};
const HOST: ClauseHost = { kind: 'persona' };
const TARGETS = requirementTargets(INPUT, HOST);
const OPTIONS = requirementOptions(INPUT);
const CLAUSES = conditionClauses(INPUT, 'ui');
const NO_ROWS: TraitRequirementRow[] = [];
const ROWS: TraitRequirementRow[] = [
  { all: [{ kind: 'trait', id: 'lamplighter' }, { kind: 'time', dayparts: ['night'] }] },
  { all: [{ kind: 'trait', id: 'ferry-pass' }] },
];
const noop = () => {};

function Sample({ label, initial, emptyLabel, info }: { label: string; initial: TraitRequirementRow[]; emptyLabel: string; info?: string }) {
  const [rows, setRows] = useState(initial);
  return (
    <div className="rounded-md border p-3">
      <RequirementRowsField
        label={label} info={info} emptyLabel={emptyLabel} rows={rows} onChange={setRows}
        targets={TARGETS} options={OPTIONS} clausesOf={CLAUSES} clauseHost={HOST} placeholders={[]} onOpen={noop}
      />
    </div>
  );
}

/** Requirement rows empty, with rows, and with an ⓘ, in local state. */
export function RequirementRowsReference() {
  return (
    <Card role="region" aria-labelledby="requirement-rows-reference-title" className="min-w-0">
      <CardHeader>
        <CardTitle id="requirement-rows-reference-title" className="text-heading">Requirement Rows Reference</CardTitle>
        <CardDescription>Add a requirement, or delete one to see what an empty list means</CardDescription>
      </CardHeader>
      <CardContent className="max-w-2xl space-y-3">
        <Sample label="Empty" initial={NO_ROWS} emptyLabel="Always available" />
        <Sample label="Nested" initial={NO_ROWS} emptyLabel="Follows Harbor Ward" />
        <Sample label="With Rows" initial={ROWS} emptyLabel="Always available" />
        <Sample
          label="With Help" initial={NO_ROWS} emptyLabel="Never locked"
          info="Lets the player travel here while any requirement is met. A location above can still lock it."
        />
      </CardContent>
    </Card>
  );
}
