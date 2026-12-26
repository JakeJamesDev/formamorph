import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RequirementsField } from '@/components/editor/RequirementsField';
import { conditionClauses, conditionOptions, type ClauseHost, type GateInput } from '@/lib/traitGates';
import { conditionTargets } from '@/lib/conditionTargets';
import type { Requirement } from '@/types';

const INPUT: Omit<GateInput, 'active' | 'persona'> = {
  global: {
    traits: [{ id: 'lamplighter', name: 'Lamplighter', modifiers: [] }, { id: 'ferry-pass', name: 'Ferry Pass', modifiers: [] }],
    groups: [],
  },
  owners: [],
  entities: [],
};
const HOST: ClauseHost = { kind: 'persona' };
const TARGETS = conditionTargets(INPUT, HOST);
const OPTIONS = conditionOptions(INPUT);
const CLAUSES = conditionClauses(INPUT, 'ui');
const NO_REQUIREMENTS: Requirement[] = [];
const REQUIREMENTS: Requirement[] = [
  { all: [{ kind: 'trait', id: 'lamplighter' }, { kind: 'time', dayparts: ['night'] }] },
  { all: [{ kind: 'trait', id: 'ferry-pass' }] },
];
const noop = () => {};

function Sample({ label, initial, emptyLabel, info }: { label: string; initial: Requirement[]; emptyLabel: string; info?: string }) {
  const [requirements, setRequirements] = useState(initial);
  return (
    <div className="rounded-md border p-3">
      <RequirementsField
        label={label} info={info} emptyLabel={emptyLabel} requirements={requirements} onChange={setRequirements}
        targets={TARGETS} options={OPTIONS} clausesOf={CLAUSES} clauseHost={HOST} placeholders={[]} onOpen={noop}
      />
    </div>
  );
}

/** Requirements empty, filled, and with an ⓘ, in local state. */
export function RequirementsReference() {
  return (
    <Card role="region" aria-labelledby="requirements-reference-title" className="min-w-0">
      <CardHeader>
        <CardTitle id="requirements-reference-title" className="text-heading">Requirements Reference</CardTitle>
        <CardDescription>Add a requirement, or delete one to see what an empty list means</CardDescription>
      </CardHeader>
      <CardContent className="max-w-2xl space-y-3">
        <Sample label="Empty" initial={NO_REQUIREMENTS} emptyLabel="Always available" />
        <Sample label="Nested" initial={NO_REQUIREMENTS} emptyLabel="Follows Harbor Ward" />
        <Sample label="Filled" initial={REQUIREMENTS} emptyLabel="Always available" />
        <Sample
          label="With Help" initial={NO_REQUIREMENTS} emptyLabel="Never locked"
          info="Lets the player travel here while any requirement is met. A location above can still lock it."
        />
      </CardContent>
    </Card>
  );
}
