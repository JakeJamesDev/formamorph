import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/label";
import { HelpButton } from "@/components/HelpButton";
import { SKILL_SCRIPT_TIMINGS } from "@/lib/scripts";
import type { CodeUseReveal } from "@/lib/codeUseReveal";
import type { ScriptHomeRef } from "@/lib/worldScripts";
import type { Script, Skill } from "@/types";
import { ScriptsSection } from "./ScriptsSection";
import { useScriptBoxContext } from "./useScriptBoxContext";

/** A Skill's scripts. They run after each use, with `self` as the Skill and `owner` as its user. */
export function SkillScripts({ skill, ownerName, reveal, onChange }: {
  skill: Skill;
  /** The Skill's name as the author reads it, which a script with a blank name reads as. */
  ownerName: string;
  /** A Find All Uses row bound for one of these scripts. */
  reveal?: CodeUseReveal | null;
  onChange: (scripts: Script[] | undefined) => void;
}) {
  const { t } = useTranslation('editor');
  const home = useMemo<ScriptHomeRef>(() => ({ kind: 'skill', skillId: skill.id }), [skill.id]);
  const context = useScriptBoxContext(home);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Label>{t(($) => $.editor.skillScripts.scripts)}</Label>
        <HelpButton topicId="worldEditor.scriptBox" className="h-6 w-6" />
      </div>
      <ScriptsSection
        scripts={skill.scripts ?? []}
        onChange={onChange}
        ownerName={ownerName}
        context={context}
        reveal={reveal}
        timings={SKILL_SCRIPT_TIMINGS}
      />
    </div>
  );
}
