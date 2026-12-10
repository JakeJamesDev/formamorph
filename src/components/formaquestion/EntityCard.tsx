import { createContext, useContext, useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { i18n } from '@/i18n/instance';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { noteEntityAdded } from '@/lib/formaquestion/entityAdds';
import { ENTITY_BLOCK_LANGUAGE, readEntityBlock, type EntityDraft, type EntityProblem } from '@/lib/formaquestion/entityBlock';
import { useHelpWorld } from '@/lib/formaquestion/helpWorld';
import { entityNamesOf } from '@/lib/formaquestion/worldIndex';
import { CopyButton, type SnippetBlock, type SnippetCard } from './CodeSnippet';

/** The text of the entity fence the answer is still writing, or null: that fence shows as a card while it arrives. */
export const OpenEntityFence = createContext<string | null>(null);

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const duplicateTip = (name: string) => i18n.t(($) => $.help.entity.duplicate, { name: name.trim() });

/** Add's reason it is off: the block's problem wins over a missing World Editor. */
function disabledTip(draft: EntityDraft | null, problem: EntityProblem | null): string | null {
  if (problem) return i18n.t(($) => $.help.entity.problem[problem]);
  return draft ? i18n.t(($) => $.help.entity.noEditor) : null;
}

/** Add: writes the draft into the open World Editor's world. A duplicate name keeps it on, with the warning as its tip. */
function AddButton({ draft, problem, duplicate, onAdded }: { draft: EntityDraft | null; problem: EntityProblem | null; duplicate: boolean; onAdded: () => void }) {
  const world = useHelpWorld();
  const add = world?.addEntity;
  if (!add || !draft) {
    const button = (
      <Button variant="outline" size="xs" aria-disabled className="cursor-not-allowed gap-1 opacity-50">
        <Plus aria-hidden className="h-3.5 w-3.5" />
        {i18n.t(($) => $.help.entity.add)}
      </Button>
    );
    const tip = disabledTip(draft, problem);
    return tip ? <Tip tip={tip} labelsChild={false}>{button}</Tip> : button;
  }
  return (
    <Tip tip={duplicate ? duplicateTip(draft.name) : null} labelsChild={false}>
      <Button
        variant="outline"
        size="xs"
        className="gap-1"
        onClick={() => {
          add(draft);
          noteEntityAdded(draft.name);
          onAdded();
        }}
      >
        <Plus aria-hidden className="h-3.5 w-3.5" />
        {i18n.t(($) => $.help.entity.add)}
      </Button>
    </Tip>
  );
}

/** The warning beside a name the open world already has. */
function DuplicateMark({ name }: { name: string }) {
  const tip = duplicateTip(name);
  return (
    <Tip tip={tip}>
      <span role="img" aria-label={tip} tabIndex={0} className="inline-flex shrink-0 rounded-sm text-warning">
        <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
      </span>
    </Tip>
  );
}

/** One entity block as a read-only card: the name, the AI description, Copy and Add. A `problem` names why Add is off. */
export function EntityCard({ code, draft, partial, problem = null }: { code: string; draft: EntityDraft | null; partial: Partial<EntityDraft>; problem?: EntityProblem | null }) {
  const world = useHelpWorld();
  // Editor edits reach no help render, so an Add renders the card again to read the name it added.
  const [, setAdds] = useState(0);
  const name = draft?.name ?? partial.name ?? '';
  const aiDescription = draft?.aiDescription ?? partial.aiDescription ?? '';
  const duplicate = draft !== null && world?.world !== undefined && entityNamesOf(world.world()).some((taken) => sameName(taken, draft.name));
  return (
    <div role="group" aria-label={name ? i18n.t(($) => $.help.entity.named, { name }) : i18n.t(($) => $.help.entity.label)} data-entity-card className="my-4 flex flex-col gap-1.5 rounded-md border bg-muted/40 p-3">
      <div className="flex items-center gap-2">
        <Meta className="shrink-0">{i18n.t(($) => $.help.entity.label)}</Meta>
        <span className="min-w-0 truncate font-medium">{name}</span>
        {duplicate && <DuplicateMark name={name} />}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <CopyButton code={code} />
          <AddButton draft={draft} problem={problem} duplicate={duplicate} onAdded={() => setAdds((count) => count + 1)} />
        </div>
      </div>
      {aiDescription && <p className="whitespace-pre-wrap text-label text-muted-foreground">{aiDescription}</p>}
    </div>
  );
}

/** An `entity` block: a card while it arrives, when it reads, and when it doesn't. */
function EntitySnippet({ block }: { block: SnippetBlock }) {
  const open = useContext(OpenEntityFence);
  const read = readEntityBlock(block.code);
  // A fence still arriving offers no Add: its last line may be cut off.
  if (open !== null && open === block.code) return <EntityCard code={block.code} draft={null} partial={read.ok ? read.draft : read.partial} />;
  return read.ok
    ? <EntityCard code={block.code} draft={read.draft} partial={read.draft} />
    : <EntityCard code={block.code} draft={null} partial={read.partial} problem={read.problems[0]} />;
}

/** The answer's card for `entity` fences. */
export const entityCard: SnippetCard = (block) =>
  block.language.toLowerCase() === ENTITY_BLOCK_LANGUAGE ? <EntitySnippet block={block} /> : undefined;
