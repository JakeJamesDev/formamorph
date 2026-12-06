import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n/instance";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import { ColorPicker } from "@/components/ui/color-picker";
import type { ColorChannel } from "@/types";

const channelOrder: readonly ColorChannel[] = ["skin", "eye", "hair"];

const channelLabel = (channel: ColorChannel): string => {
  switch (channel) {
    case "skin": return i18n.t(($) => $.editor.colorRowsField.skin);
    case "eye": return i18n.t(($) => $.editor.colorRowsField.eye);
    case "hair": return i18n.t(($) => $.editor.colorRowsField.hair);
  }
};

interface ColorRow {
  channel: ColorChannel;
  color: string;
}

/**
 * The Colors field of a stat or a trait: a channel multi-select, then one row per picked channel with its color.
 * A picked channel keeps its color; a new one starts at `seedColor`. A row whose channel the known model lacks
 * reads "Not on this model".
 */
export function ColorRowsField<R extends ColorRow>({ id, label, rows, column, lacksChannel, seedColor, note, disabled, onOpen, onChange }: {
  /** Remounts the uncontrolled multi-select when the edited record changes. */
  id: string;
  label: ReactNode;
  rows: readonly R[];
  /** The color column's heading, also each picker's label. */
  column: string;
  lacksChannel: (channel: ColorChannel) => boolean;
  seedColor: (channel: ColorChannel) => string;
  note?: (channel: ColorChannel) => ReactNode;
  disabled?: boolean;
  onOpen?: () => void;
  onChange: (rows: ColorRow[]) => void;
}) {
  const { t } = useTranslation("editor");
  const options = channelOrder.map((value) => ({ label: channelLabel(value), value }));
  const pick = (channels: string[]) =>
    onChange((channels as ColorChannel[]).map((channel) => rows.find((r) => r.channel === channel) ?? { channel, color: seedColor(channel) }));
  const setColor = (channel: ColorChannel, color: string) =>
    onChange(rows.map((r) => (r.channel === channel ? { channel, color } : r)));
  return (
    <div className="space-y-2">
      {label}
      <MultiSelect
        key={id}
        options={options}
        defaultValue={rows.map((r) => r.channel)}
        onValueChange={pick}
        onOpenChange={(open) => { if (open) onOpen?.(); }}
        placeholder={t(($) => $.editor.colorRowsField.selectColors)}
        searchable={false}
        disabled={disabled}
      />
      {rows.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 pt-1">
          <span />
          <Label className="text-meta text-muted-foreground">{column}</Label>
          {rows.map(({ channel, color }) => (
            <div key={channel} className="contents">
              <div className="min-w-0">
                <div className="truncate text-body">{channelLabel(channel)}</div>
                {lacksChannel(channel) && <div className="text-helper text-muted-foreground">{t(($) => $.editor.colorRowsField.notOnModel)}</div>}
                {note?.(channel)}
              </div>
              {disabled ? (
                <span className="flex items-center gap-2 font-mono text-body">
                  <span aria-hidden className="h-5 w-5 rounded-sm border border-border" style={{ backgroundColor: color }} />
                  {color}
                </span>
              ) : (
                <ColorPicker value={color} aria-label={t(($) => $.editor.colorRowsField.pickerLabel, { column, channel: channelLabel(channel) })} onChange={(hex) => setColor(channel, hex)} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
