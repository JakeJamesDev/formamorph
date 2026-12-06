import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { OptionSwitcher } from '@/components/SettingsRows';
import { fieldFrame } from '@/lib/historyField';
import { cn } from '@/lib/utils';
import { isAlwaysOn } from '@/lib/traitEffects';
import type { Trait, TraitLinkFields, TraitMode } from '@/types';

type ModeChoice = 'optional' | TraitMode;

const modes: readonly ModeChoice[] = ['optional', 'alwaysOn', 'hidden'];

function modeLabel(t: TFunction<'editor'>, mode: ModeChoice): string {
  switch (mode) {
    case 'optional': return t(($) => $.editor.traitAvailabilityRule.modes.optional);
    case 'alwaysOn': return t(($) => $.editor.traitAvailabilityRule.modes.alwaysOn);
    case 'hidden': return t(($) => $.editor.traitAvailabilityRule.modes.hidden);
  }
}

/** What each Mode means. */
function modeLine(t: TFunction<'editor'>, mode: ModeChoice): string {
  switch (mode) {
    case 'optional': return t(($) => $.editor.traitAvailabilityRule.modeLines.optional);
    case 'alwaysOn': return t(($) => $.editor.traitAvailabilityRule.modeLines.alwaysOn);
    case 'hidden': return t(($) => $.editor.traitAvailabilityRule.modeLines.hidden);
  }
}

/**
 * The top of the Availability tab: Mode, Starts and In Game as three rows, then what the Mode means. Starts and
 * In Game stay in place and disable under Automatic and Hidden, which ignore them. Each row ends in the Reset
 * `reset` returns for its field, so a link shows one on an overridden field.
 */
export function TraitAvailabilityRule({ trait, onChange, reset }: {
  trait: Trait;
  onChange: (patch: Partial<Trait>) => void;
  reset: (field: keyof TraitLinkFields, label: string) => ReactNode;
}) {
  const { t } = useTranslation('editor');
  const automatic = isAlwaysOn(trait);
  const mode: ModeChoice = trait.mode ?? 'optional';
  const modeOptions = modes.map((value) => ({ value, label: modeLabel(t, value) }));
  const startsOptions: readonly { value: 'off' | 'on'; label: string }[] = [
    { value: 'off', label: t(($) => $.editor.traitAvailabilityRule.starts.off) },
    { value: 'on', label: t(($) => $.editor.traitAvailabilityRule.starts.on) },
  ];
  const inGameOptions: readonly { value: 'fixed' | 'toggleable'; label: string }[] = [
    { value: 'fixed', label: t(($) => $.editor.traitAvailabilityRule.inGame.fixed) },
    { value: 'toggleable', label: t(($) => $.editor.traitAvailabilityRule.inGame.toggleable) },
  ];
  const modeName = t(($) => $.editor.traitAvailabilityRule.mode);
  const startsName = t(($) => $.editor.traitAvailabilityRule.startsName);
  const inGameName = t(($) => $.editor.traitAvailabilityRule.inGameName);
  const row = (label: string, field: keyof TraitLinkFields, control: ReactNode) => (
    <div className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto]" {...fieldFrame(field)}>
      <Label>{label}</Label>
      {control}
      <div className="flex min-h-6 items-center">{reset(field, label)}</div>
    </div>
  );
  return (
    <div className="space-y-2">
      {row(modeName, 'mode', (
        <OptionSwitcher
          value={mode}
          onChange={(v) => onChange({ mode: v === 'optional' ? undefined : v })}
          options={modeOptions}
          ariaLabel={modeName}
        />
      ))}
      {row(startsName, 'isDefault', (
        <OptionSwitcher
          value={trait.isDefault ? 'on' : 'off'}
          onChange={(v) => onChange({ isDefault: v === 'on' })}
          options={startsOptions}
          ariaLabel={startsName}
          slots={modes.length}
          disabled={automatic}
        />
      ))}
      {row(inGameName, 'playerToggle', (
        <OptionSwitcher
          value={trait.playerToggle ? 'toggleable' : 'fixed'}
          onChange={(v) => onChange({ playerToggle: v === 'toggleable' })}
          options={inGameOptions}
          ariaLabel={inGameName}
          slots={modes.length}
          disabled={automatic}
        />
      ))}
      {/* The lines share one cell, so a Mode choice moves nothing below. */}
      <div className="grid">
        {modes.map((value) => (
          <Hint key={value} className={cn('col-start-1 row-start-1', value !== mode && 'invisible')}>{modeLine(t, value)}</Hint>
        ))}
      </div>
    </div>
  );
}
