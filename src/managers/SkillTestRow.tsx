import { useId } from "react";
import { useTranslation } from "react-i18next";
import { OptionSwitcher } from "@/components/SettingsRows";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { OpeningFoldWorld } from "@/lib/openingState";
import { allPlaceholders } from "@/lib/placeholderHomes";
import { labelPlaceholders } from "@/lib/placementLetters";
import { pickedIds, PLAYER_PICK, type SkillTestPick } from "@/lib/skillTestUse";

/** Who uses the Skill in a Test Code run, on whom, and whether it hits. Only a One Entity Skill offers a target. */
export function SkillTestRow({ label, skillId, world, pick, setPick }: {
  /** The script's name, which each control carries. */
  label: string;
  skillId: string;
  world: OpeningFoldWorld;
  pick: SkillTestPick;
  setPick: (pick: SkillTestPick) => void;
}) {
  const { t } = useTranslation("editor");
  const userLabelId = useId();
  const targetLabelId = useId();
  const placeholders = allPlaceholders(world);
  const options = [
    { id: PLAYER_PICK, name: t(($) => $.editor.bench.skills.player) },
    // The Custom Persona is the player.
    ...(world.entities ?? []).filter((entity) => !entity.customPersona).map(({ id, name }) => ({ id, name: labelPlaceholders(name, placeholders) || t(($) => $.editor.bench.unnamed) })),
  ];
  const picked = pickedIds(pick, world);
  const select = (id: string, text: string, ariaLabel: string, value: string, onChange: (value: string) => void) => (
    <div className="space-y-1">
      <Label htmlFor={id}>{text}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} size="sm" aria-label={ariaLabel} className="w-auto min-w-28 max-w-56 gap-1"><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
  return (
    <div className="flex flex-wrap items-end gap-2">
      {select(
        userLabelId, t(($) => $.editor.scriptBox.testUser), t(($) => $.editor.scriptBox.testUserNamed, { label }), picked.userId,
        (userId) => setPick({ ...pick, userId }),
      )}
      {world.skills?.find((skill) => skill.id === skillId)?.target === 'one' && select(
        targetLabelId, t(($) => $.editor.scriptBox.testTarget), t(($) => $.editor.scriptBox.testTargetNamed, { label }), picked.targetId,
        (targetId) => setPick({ ...pick, targetId }),
      )}
      <OptionSwitcher
        value={pick.hit ? 'hit' : 'missed'}
        onChange={(value) => setPick({ ...pick, hit: value === 'hit' })}
        ariaLabel={t(($) => $.editor.scriptBox.testOutcomeNamed, { label })}
        options={[
          { value: 'hit', label: t(($) => $.editor.scriptBox.hit) },
          { value: 'missed', label: t(($) => $.editor.scriptBox.missed) },
        ]}
      />
    </div>
  );
}
