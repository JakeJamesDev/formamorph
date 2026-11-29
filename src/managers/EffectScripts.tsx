import { useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Hint } from "@/components/ui/typography";
import { HelpButton } from "@/components/HelpButton";
import { EFFECT_SCRIPT_TIMINGS } from "@/lib/scripts";
import type { CodeUseReveal } from "@/lib/codeUseReveal";
import type { ScriptHomeRef } from "@/lib/worldScripts";
import type { Effect, Script } from "@/types";
import { ScriptsSection } from "./ScriptsSection";
import { useScriptBoxContext } from "./useScriptBoxContext";

/** An Effect's scripts. They run once per turn per Effect Copy, with `self` as the Effect and `owner` as its holder (R28). */
export function EffectScripts({ effect, ownerName, reveal, onChange }: {
  effect: Effect;
  /** The Effect's name as the author reads it, which a script with a blank name reads as. */
  ownerName: string;
  /** A Find All Uses row bound for one of these scripts. */
  reveal?: CodeUseReveal | null;
  onChange: (scripts: Script[] | undefined) => void;
}) {
  const home = useMemo<ScriptHomeRef>(() => ({ kind: 'effect', effectId: effect.id }), [effect.id]);
  const context = useScriptBoxContext(home);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Label>Scripts</Label>
        <HelpButton topicId="worldEditor.scriptBox" className="h-6 w-6" />
      </div>
      <Hint>Runs code once each turn while a character has it, once for each copy, such as poison that hurts over time. Code reads the minutes the turn took.</Hint>
      <ScriptsSection
        scripts={effect.scripts ?? []}
        onChange={onChange}
        ownerName={ownerName}
        context={context}
        reveal={reveal}
        timings={EFFECT_SCRIPT_TIMINGS}
      />
    </div>
  );
}
