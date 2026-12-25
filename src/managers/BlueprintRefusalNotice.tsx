import type { ReactElement, ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { Trans, useTranslation } from 'react-i18next';
import { DropRefusalNotice } from '@/components/editor/DropRefusalNotice';
import { joinedList as joined } from '@/components/editor/joinedList';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { i18n } from '@/i18n/instance';
import type { BlueprintRefusal, BlueprintUse } from '@/lib/blueprintMove';
import type { Placeholder } from '@/types';

const KIND_LABEL: Record<BlueprintUse['kind'], () => string> = {
  trait: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.trait),
  blueprint: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.blueprint),
  copy: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.copy),
  entity: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.entity),
  item: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.item),
  location: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.location),
  connection: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.connection),
  stat: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.stat),
  'stat-group': () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.statGroup),
  'stat-update': () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.statUpdate),
  entry: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.entry),
  overview: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.overview),
  option: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.option),
  placeholder: () => i18n.t(($) => $.editor.blueprintRefusalNotice.kinds.placeholder),
};

type Count = 'one' | 'many';

/** The 'into' sentence for one or many names and one or many uses. */
function intoLine(t: TFunction<'editor'>, names: Count, uses: Count, components: Record<string, ReactElement>): ReactNode {
  if (names === 'one') {
    return uses === 'one'
      ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.intoOneUseOne} components={components} />
      : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.intoOneUseMany} components={components} />;
  }
  return uses === 'one'
    ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.intoManyUseOne} components={components} />
    : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.intoManyUseMany} components={components} />;
}

/** The 'out' sentence: `uses` is null when nothing uses the names, `reaches` says whether their values reach
 *  a blueprint that stays. */
function outLine(
  t: TFunction<'editor'>, removing: boolean, names: Count, uses: Count | null, reaches: boolean,
  components: Record<string, ReactElement>,
): ReactNode {
  const c = components;
  if (removing) {
    if (!reaches) {
      return uses === 'one'
        ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.removingUseOne} components={c} />
        : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.removingUseMany} components={c} />;
    }
    if (uses === null) {
      return names === 'one'
        ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.removingOneReaches} components={c} />
        : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.removingManyReaches} components={c} />;
    }
    if (uses === 'one') {
      return names === 'one'
        ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.removingUseOneOneReaches} components={c} />
        : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.removingUseOneManyReaches} components={c} />;
    }
    return names === 'one'
      ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.removingUseManyOneReaches} components={c} />
      : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.removingUseManyManyReaches} components={c} />;
  }
  if (names === 'one') {
    if (uses === null) return <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outOneReaches} components={c} />;
    if (uses === 'one') {
      return reaches
        ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outOneUseOneReaches} components={c} />
        : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outOneUseOne} components={c} />;
    }
    return reaches
      ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outOneUseManyReaches} components={c} />
      : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outOneUseMany} components={c} />;
  }
  if (uses === null) return <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outManyReaches} components={c} />;
  if (uses === 'one') {
    return reaches
      ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outManyUseOneReaches} components={c} />
      : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outManyUseOne} components={c} />;
  }
  return reaches
    ? <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outManyUseManyReaches} components={c} />
    : <Trans t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.outManyUseMany} components={c} />;
}

/** The line after a move across the Blueprints edge was refused, naming what holds each placeholder on
 *  its side. `removing` words it for the group's own removal. */
export function BlueprintRefusalNotice({ refusal, removing = false, placeholders, onDismiss }: {
  refusal: BlueprintRefusal;
  removing?: boolean;
  placeholders: Placeholder[];
  onDismiss: () => void;
}) {
  const { t } = useTranslation('editor');
  const text = (s: string) => <PlaceholderText text={s} placeholders={placeholders} />;
  const bold = (s: string) => <strong>{text(s)}</strong>;
  const uses = joined(refusal.uses.map((u, i) => (
    <Trans key={i} t={t} i18nKey={($) => $.editor.blueprintRefusalNotice.useOf} values={{ kind: KIND_LABEL[u.kind]() }} components={{ name: <>{text(u.name)}</> }} />
  )));
  const components = {
    names: <>{joined(refusal.names.map(bold))}</>,
    uses: <>{uses}</>,
    reaches: <>{refusal.reaches ? joined(refusal.reaches.map(bold)) : null}</>,
    strong: <strong />,
  };
  const names: Count = refusal.names.length === 1 ? 'one' : 'many';
  const useCount: Count | null = refusal.uses.length === 0 ? null : refusal.uses.length === 1 ? 'one' : 'many';
  return (
    <DropRefusalNotice onDismiss={onDismiss}>
      {refusal.reason === 'into'
        ? intoLine(t, names, useCount ?? 'many', components)
        : outLine(t, removing, names, useCount, !!refusal.reaches, components)}
    </DropRefusalNotice>
  );
}
