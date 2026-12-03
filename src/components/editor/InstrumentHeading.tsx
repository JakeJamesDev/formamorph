import { HintInfo } from '@/components/SettingsRows';
import { Meta } from '@/components/ui/typography';

/** A Test Bench section's heading, with its count or note. `info` is the ⓘ's Markdown body. */
export const InstrumentHeading = ({ label, note, info }: { label: string; note?: string; info?: string }) => (
  <div className="flex items-baseline gap-2 pt-1">
    <p className="text-meta font-medium">{label}</p>
    {info && <span className="flex self-center"><HintInfo field={label}>{info}</HintInfo></span>}
    {note && <Meta as="p" className="min-w-0 truncate">{note}</Meta>}
  </div>
);
