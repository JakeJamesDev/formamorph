import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { ConnectionFields } from '@/components/editor/ConnectionFields';
import type { TravelHintFocus } from '@/components/editor/TravelHintPair';
import { connectionEnds, deleteIntent, updateIntent, type CanvasIntent } from '@/lib/locationCanvas';
import { connectionLegs } from '@/lib/locationGraph';
import type { Connection, LegKey, Placeholder } from '@/types';

/** The selected arrow's Connection panel. Every edit goes back as an intent; Travel reads from the pair's first end. */
export const ConnectionInspector = ({ connection, focus, nameOf, onIntent, onClose, placeholders }: {
  connection: Connection;
  placeholders: Placeholder[];
  /** The leg whose arrow was clicked last. */
  focus: TravelHintFocus | null;
  nameOf: (id: string) => string;
  onIntent: (intent: CanvasIntent, typedLeg?: LegKey) => void;
  onClose: () => void;
}) => {
  const { t } = useTranslation(['editor', 'shared']);
  const [a, b] = connectionEnds(connection);
  const names = [nameOf(a), nameOf(b)] as const;
  return (
    <div className="space-y-2 rounded-md border bg-card p-3 shadow-md">
      <div className="flex items-center gap-1">
        <Tip tip={`${names[0]} — ${names[1]}`} labelsChild={false}>
          <span className="min-w-0 flex-grow truncate text-label">
            {names[0]} — {names[1]}
          </span>
        </Tip>
        <Tip tip={t(($) => $.editor.connectionInspector.deleteConnection)}>
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0"
            onClick={() => onIntent(deleteIntent(connection))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </Tip>
        <Tip tip={t(($) => $.shared.buttons.close)}>
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </Tip>
      </div>
      <ConnectionFields
        connection={connection}
        viewpoint={a}
        groupNames={{
          travel: t(($) => $.editor.connectionInspector.travelBetween, { first: names[0], second: names[1] }),
          distance: t(($) => $.editor.connectionInspector.distanceBetween, { first: names[0], second: names[1] }),
        }}
        travelLabels={{
          'two-way': { tip: t(($) => $.editor.connectionInspector.travelBothWays, { first: names[0], second: names[1] }) },
          outgoing: { tip: t(($) => $.editor.connectionInspector.travelOneWay, { from: names[0], to: names[1] }) },
          incoming: { tip: t(($) => $.editor.connectionInspector.travelOneWay, { from: names[1], to: names[0] }) },
        }}
        legs={connectionLegs(connection).map(({ key }) => {
          const [Icon, destination] = key === 'aToB' ? [ArrowRight, names[1]] : [ArrowLeft, names[0]];
          return {
            key,
            label: (
              <>
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 truncate">{destination}</span>
              </>
            ),
            name: t(($) => $.editor.connectionInspector.travelHintTo, { name: destination }),
          };
        })}
        idPrefix={`canvas-connection-${connection.id}`}
        placeholders={placeholders}
        onChange={(next, typedLeg) => onIntent(updateIntent(next), typedLeg)}
        focus={focus}
      />
    </div>
  );
};
