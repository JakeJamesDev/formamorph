import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/label";
import { HelpButton } from "@/components/HelpButton";
import { ITEM_SCRIPT_TIMINGS } from "@/lib/scripts";
import type { CodeUseReveal } from "@/lib/codeUseReveal";
import type { ScriptHomeRef } from "@/lib/worldScripts";
import type { Item, Script } from "@/types";
import { ScriptsSection } from "./ScriptsSection";
import { useScriptBoxContext } from "./useScriptBoxContext";

/**
 * An item's Scripts tab. Its scripts run on its Item Instances' events, one timing per event (Q33), with `self` as the
 * item and `owner` as the Item Instance's owner (Q67).
 */
export function ItemScripts({ item, ownerName, reveal, onChange }: {
  item: Item;
  /** The item's name as the author reads it, which a script with a blank name reads as. */
  ownerName: string;
  /** A Find All Uses row bound for one of these scripts. */
  reveal?: CodeUseReveal | null;
  onChange: (scripts: Script[] | undefined) => void;
}) {
  const { t } = useTranslation("editor");
  const home = useMemo<ScriptHomeRef>(() => ({ kind: 'item', itemId: item.id }), [item.id]);
  const context = useScriptBoxContext(home);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Label>{t(($) => $.editor.itemScripts.scripts)}</Label>
        <HelpButton topicId="worldEditor.scriptBox" className="h-6 w-6" />
      </div>
      <ScriptsSection
        scripts={item.scripts ?? []}
        onChange={onChange}
        ownerName={ownerName}
        context={context}
        reveal={reveal}
        timings={ITEM_SCRIPT_TIMINGS}
      />
    </div>
  );
}
