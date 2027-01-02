import { Trans, useTranslation } from 'react-i18next';
import { useAuthoredWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { i18n } from '@/i18n/instance';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fieldFrame } from '@/lib/historyField';
import { bodyLabel } from '@/lib/bodies';
import type { Body, BodyPick, Entity } from '@/types';

/** The ⓘ body beside Body. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const bodyInfo = (): string => i18n.t(($) => $.editor.entityBodyField.bodyInfo);

/** The ⓘ body beside the Custom Persona entity's Body. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const customPersonaBodyInfo = (): string => i18n.t(($) => $.editor.entityBodyField.customPersonaBodyInfo);

type FixedPick = 'default' | 'none';
const defaultPick: FixedPick = 'default';
const nonePick: FixedPick = 'none';

// A pick naming a Body the world lacks shows as Default, which is what it resolves to (Q33).
const pickValue = (pick: BodyPick | undefined, bodies: readonly Body[]) =>
  pick?.kind === 'none' ? nonePick : pick && bodies.some((b) => b.id === pick.id) ? pick.id : defaultPick;

/** An entity's Body pick, above its starting items: Default (the first Body), None, then each Body (Q28). */
const EntityBodyField = ({ entity }: { entity: Entity }) => {
  const { t } = useTranslation('editor');
  const bodies = useAuthoredWorld('bodies');
  const { editEntity } = useWorldActions();
  const write = (value: string) => editEntity(entity.id, (e) => {
    const { body: _drop, ...rest } = e;
    return value === defaultPick ? rest : { ...rest, body: value === nonePick ? { kind: 'none' } : { kind: 'body', id: value } };
  });

  return (
    // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
    <div className="space-y-2" {...fieldFrame('entities', entity.id, 'body')}>
      {bodies[0] ? (
        <>
          <InfoLabel id="entity-body-label" field={t(($) => $.editor.entityBodyField.body)} info={entity.customPersona ? customPersonaBodyInfo() : bodyInfo()} />
          <Select value={pickValue(entity.body, bodies)} onValueChange={write}>
            <SelectTrigger aria-labelledby="entity-body-label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={defaultPick}>{t(($) => $.editor.entityBodyField.defaultBody, { body: bodyLabel(bodies[0]) })}</SelectItem>
              <SelectItem value={nonePick}>{t(($) => $.editor.entityBodyField.none)}</SelectItem>
              {bodies.map((b) => <SelectItem key={b.id} value={b.id}>{bodyLabel(b)}</SelectItem>)}
            </SelectContent>
          </Select>
        </>
      ) : (
        <>
          <Label id="entity-body-label">{t(($) => $.editor.entityBodyField.body)}</Label>
          <Hint><Trans t={t} i18nKey={($) => $.editor.entityBodyField.addBodyHint} components={{ b: <b /> }} /></Hint>
        </>
      )}
    </div>
  );
};

export default EntityBodyField;
