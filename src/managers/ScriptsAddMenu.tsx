import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DrillSlide, type SlideFrom } from '@/components/DrillSlide';
import { useListAdd } from '@/components/listToolbarHooks';
import { MENU_ROW } from '@/components/menuRow';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { useGameData } from '@/contexts/GameDataContext';
import { i18n } from '@/i18n/instance';
import { EffectIcon, ItemIcon, SkillIcon, StatIcon, TraitIcon, WorldIcon } from '@/lib/elementIcons';
import { scriptOwners, type ScriptAddKind } from '@/lib/scriptAddChoices';
import { SCRIPT_TIMING_LABEL } from '@/lib/scripts';
import { timingsOfHome, type ScriptHomeRef } from '@/lib/worldScripts';
import type { ScriptTiming } from '@/types';
import { MENU_ROW_NAME, MenuLevel, OwnerList } from './OwnerPicker';

type Kind = ScriptAddKind | 'world';

const KINDS: { kind: Kind; readonly label: string; Icon: typeof WorldIcon }[] = [
  { kind: 'world', get label() { return i18n.t(($) => $.editor.scriptsAddMenu.kinds.world); }, Icon: WorldIcon },
  { kind: 'stat', get label() { return i18n.t(($) => $.editor.scriptsAddMenu.kinds.stat); }, Icon: StatIcon },
  { kind: 'trait', get label() { return i18n.t(($) => $.editor.scriptsAddMenu.kinds.trait); }, Icon: TraitIcon },
  { kind: 'item', get label() { return i18n.t(($) => $.editor.scriptsAddMenu.kinds.item); }, Icon: ItemIcon },
  { kind: 'effect', get label() { return i18n.t(($) => $.editor.scriptsAddMenu.kinds.effect); }, Icon: EffectIcon },
  { kind: 'skill', get label() { return i18n.t(($) => $.editor.scriptsAddMenu.kinds.skill); }, Icon: SkillIcon },
];

/** The owner picked: its home, its authored name, and the owner list level the Timing level goes back to. */
interface Picked {
  home: ScriptHomeRef;
  name: string;
  path: string[];
}

/**
 * The Scripts tab's + menu: a kind, then the owner, then a Timing the home's own panel offers. World has no
 * owner level. Lives inside a `ListSearchToolbar` menu; a pick closes it, and the search text names the script.
 * Closing unmounts the drill-in, so the next open starts at the top.
 */
export function ScriptsAddMenu({ onPick }: {
  onPick: (home: ScriptHomeRef, timing: ScriptTiming, name: string) => void;
}) {
  const { t } = useTranslation('editor');
  const { add } = useListAdd();
  const { stats, statGroups, traits, traitGroups, entities, entityGroups, items, itemGroups, effects, effectGroups, skills, skillGroups, placeholders } = useGameData();
  const owners = useMemo(
    () => scriptOwners({ stats, statGroups, traits, traitGroups, entities, entityGroups, items, itemGroups, effects, effectGroups, skills, skillGroups }),
    [stats, statGroups, traits, traitGroups, entities, entityGroups, items, itemGroups, effects, effectGroups, skills, skillGroups],
  );
  const [kind, setKind] = useState<Kind | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  // The kind last left, whose row takes focus back.
  const [left, setLeft] = useState<Kind | null>(null);
  // The owner level the last Timing level was reached from.
  const [ownerPath, setOwnerPath] = useState<string[]>([]);
  const [from, setFrom] = useState<SlideFrom>(null);
  const openKind = (next: Kind) => {
    setKind(next);
    setOwnerPath([]);
    setPicked(next === 'world' ? { home: { kind: 'world' }, name: i18n.t(($) => $.editor.scriptsAddMenu.kinds.world), path: [] } : null);
    setFrom('right');
  };
  const closeKind = () => { setLeft(kind); setKind(null); setPicked(null); setFrom('left'); };
  const current = KINDS.find((each) => each.kind === kind);

  if (picked) {
    const back = () => {
      if (kind === 'world') { closeKind(); return; }
      setOwnerPath(picked.path);
      setPicked(null);
      setFrom('left');
    };
    return (
      <DrillSlide key="timing" from={from}>
        <MenuLevel
          // eslint-disable-next-line i18next/no-literal-string -- the level's id, not text
          levelKey="timing"
          from={null}
          back={{ label: <PlaceholderText text={picked.name} placeholders={placeholders} />, onBack: back }}
          label={t(($) => $.editor.scriptsAddMenu.timings)}
        >
          {timingsOfHome(picked.home).map((timing) => (
            <button key={timing} type="button" className={MENU_ROW} onClick={() => add((typed) => onPick(picked.home, timing, typed))}>
              <span className={MENU_ROW_NAME}>{SCRIPT_TIMING_LABEL[timing]}</span>
            </button>
          ))}
        </MenuLevel>
      </DrillSlide>
    );
  }
  if (current && current.kind !== 'world') {
    const { choices, leaves } = owners[current.kind];
    const { Icon, label } = current;
    return (
      <DrillSlide key={current.kind} from={from}>
        <OwnerList
          choices={choices}
          label={label}
          startPath={ownerPath}
          onPick={(id, path) => {
            const leaf = leaves.get(id);
            if (!leaf) return;
            setPicked({ ...leaf, path });
            setFrom('right');
          }}
          leafIcon={() => <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
          back={{ label, onBack: closeKind }}
        />
      </DrillSlide>
    );
  }
  return (
    <DrillSlide key="" from={from}>
      {KINDS.map((each) => (
        <button
          key={each.kind}
          type="button"
          className={MENU_ROW}
          disabled={each.kind !== 'world' && owners[each.kind].choices.length === 0}
          onClick={() => openKind(each.kind)}
          autoFocus={left === each.kind}
        >
          <each.Icon className="h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1">{each.label}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      ))}
    </DrillSlide>
  );
}
