import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { OptionSwitcher } from '@/components/SettingsRows';
import { fieldFrame } from '@/lib/historyField';
import { cn } from '@/lib/utils';
import { isAlwaysOn } from '@/lib/traitEffects';
import type { Trait, TraitLinkFields } from '@/types';

const MODE_OPTIONS = [
  { value: 'optional', label: 'Optional' },
  { value: 'alwaysOn', label: 'Automatic' },
  { value: 'hidden', label: 'Hidden' },
] as const;

const STARTS_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
] as const;

const IN_GAME_OPTIONS = [
  { value: 'fixed', label: 'Fixed' },
  { value: 'toggleable', label: 'Toggleable' },
] as const;

/** What each Mode means. */
const MODE_LINES: Record<(typeof MODE_OPTIONS)[number]['value'], string> = {
  optional: 'The player chooses this trait',
  alwaysOn: "On while it meets its requirements. The player can't switch it.",
  hidden: 'On while it meets its requirements. Only the AI sees it.',
};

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
  const automatic = isAlwaysOn(trait);
  const mode = trait.mode ?? 'optional';
  const row = (label: string, field: keyof TraitLinkFields, control: ReactNode) => (
    <div className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto]" {...fieldFrame(field)}>
      <Label>{label}</Label>
      {control}
      <div className="flex min-h-6 items-center">{reset(field, label)}</div>
    </div>
  );
  return (
    <div className="space-y-2">
      {row('Mode', 'mode', (
        <OptionSwitcher
          value={mode}
          onChange={(v) => onChange({ mode: v === 'optional' ? undefined : v })}
          options={MODE_OPTIONS}
          ariaLabel="Mode"
        />
      ))}
      {row('Starts', 'isDefault', (
        <OptionSwitcher
          value={trait.isDefault ? 'on' : 'off'}
          onChange={(v) => onChange({ isDefault: v === 'on' })}
          options={STARTS_OPTIONS}
          ariaLabel="Starts"
          slots={MODE_OPTIONS.length}
          disabled={automatic}
        />
      ))}
      {row('In Game', 'playerToggle', (
        <OptionSwitcher
          value={trait.playerToggle ? 'toggleable' : 'fixed'}
          onChange={(v) => onChange({ playerToggle: v === 'toggleable' })}
          options={IN_GAME_OPTIONS}
          ariaLabel="In Game"
          slots={MODE_OPTIONS.length}
          disabled={automatic}
        />
      ))}
      {/* The lines share one cell, so a Mode choice moves nothing below. */}
      <div className="grid">
        {MODE_OPTIONS.map(({ value }) => (
          <Hint key={value} className={cn('col-start-1 row-start-1', value !== mode && 'invisible')}>{MODE_LINES[value]}</Hint>
        ))}
      </div>
    </div>
  );
}
