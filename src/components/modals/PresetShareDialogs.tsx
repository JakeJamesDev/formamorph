import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { settingsCopy } from './settingsCopy';
import { useResetOnOpen } from '@/lib/useResetOnOpen';
import { Dialog, DialogContent, DialogHeader, DialogTitle, dialogCenteredAnimation } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'react-toastify';
import { downloadBlob } from '@/lib/downloadBlob';
import { copyText } from '@/lib/clipboard';
import { filesFrom } from '@/lib/importFiles';
import { CHIP_BASE } from '@/components/Chip';
import { MarkdownRenderer } from '@/components/game/MarkdownRenderer';
import { cn } from '@/lib/utils';
import { FieldError, Hint, Meta } from '@/components/ui/typography';
import { hasOverviewContent, type PresetOverview } from '@/lib/promptPresets';
import {
  serializeSharedJson, serializeSharedCode, parseSharedAny, presetFileName,
  type SharedPreset, type ImportedPreset, type ParseResult,
} from '@/lib/promptPresetShare';
import { hasTuningFields } from '@/lib/presetFields';
import { presetScriptToolWarning, planPresetTools } from '@/lib/tools/toolPack';
import type { Tool } from '@/types';

/** Export dialog: the share code (copy) plus a .json download, for the selected preset. */
export function ExportPresetDialog({ open, onOpenChange, shared }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  shared: SharedPreset | null;
}) {
  const { t } = useTranslation('settings');
  if (!shared) return null;
  const code = serializeSharedCode(shared);
  const copy = () => {
    void copyText(code).then((copied) => {
      if (copied) toast.success(t(($) => $.settings.presetShareDialogs.codeCopied));
      else toast.error(t(($) => $.settings.presetShareDialogs.codeCopyFailed));
    });
  };
  const download = () => downloadBlob(new Blob([serializeSharedJson(shared)], { type: 'application/json' }), presetFileName(shared.name));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{t(($) => $.settings.presetShareDialogs.exportTitle, { name: shared.name })}</DialogTitle></DialogHeader>
        <Hint>{t(($) => $.settings.presetShareDialogs.exportHint)}</Hint>
        <textarea
          readOnly
          value={code}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full h-24 resize-none rounded-md border bg-muted/40 p-2 font-mono text-meta"
        />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={download}>{t(($) => $.settings.presetShareDialogs.exportJson)}</Button>
          <Button onClick={copy}>{t(($) => $.settings.presetShareDialogs.copyCode)}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The imported preset's Overview, one row per field that has content. */
function OverviewPreview({ overview }: { overview: PresetOverview }) {
  const { t } = useTranslation('settings');
  const chips = (items: string[]) => (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => <span key={item} className={cn(CHIP_BASE, 'bg-primary text-primary-foreground')}>{item}</span>)}
    </div>
  );
  if (!hasOverviewContent(overview)) return null;
  const { author, description, tags, models } = overview;
  const { presetAuthor, presetDescription, presetTags, presetModels } = settingsCopy();
  return (
    <ScrollArea className="max-h-60 rounded-md border" focusable>
      <dl aria-label={t(($) => $.settings.presetShareDialogs.overviewLabel)} className="flex flex-col gap-2 p-3">
        {author && <OverviewRow label={presetAuthor.label}><span className="text-label">{author}</span></OverviewRow>}
        {description && <OverviewRow label={presetDescription.label}><div className="text-muted-foreground"><MarkdownRenderer text={description} /></div></OverviewRow>}
        {tags.length > 0 && <OverviewRow label={presetTags.label}>{chips(tags)}</OverviewRow>}
        {models.length > 0 && <OverviewRow label={presetModels.label}>{chips(models)}</OverviewRow>}
      </dl>
    </ScrollArea>
  );
}

function OverviewRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-helper font-semibold text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** A dialog whose top edge stays at `top` while its content grows or shrinks. It centers by margins, and it
 *  stops at the bottom of the screen. */
const heldAtTop = (top: number): React.CSSProperties => ({
  top,
  left: 0,
  right: 0,
  // eslint-disable-next-line i18next/no-literal-string -- a CSS value, not text
  marginInline: 'auto',
  transform: 'none',
  transition: 'none',
  // eslint-disable-next-line i18next/no-literal-string -- a CSS value, not text
  maxHeight: `calc(var(--app-top, 0px) + var(--app-h, 100dvh) - env(safe-area-inset-bottom) - ${top}px)`,
});

/** Import dialog: choose a file or paste a code → preview warnings, Overview, and name → pick tuning + collision handling → add. */
export function ImportPresetDialog({ open, onOpenChange, currentAppVersion, existingUserNames, userTools, onImport }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  currentAppVersion: string;
  existingUserNames: { id: string; name: string }[];
  /** The player's Tools, which embedded Tools merge into by name. */
  userTools: readonly Tool[];
  onImport: (imported: ImportedPreset, opts: { includeTuning: boolean; name: string; overwriteId?: string }) => void;
}) {
  const { t } = useTranslation(['settings', 'shared']);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [name, setName] = useState('');
  const [includeTuning, setIncludeTuning] = useState(true);
  const [overwrite, setOverwrite] = useState(false);
  const [heldTop, setHeldTop] = useState<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Reset on open, not close — clearing on close blanks the still-visible fields during the fade-out.
  useResetOnOpen(open, () => { setParsed(null); setName(''); setIncludeTuning(true); setOverwrite(false); setHeldTop(null); });

  const ingest = (text: string) => {
    if (!text.trim()) { setParsed(null); return; }
    const r = parseSharedAny(text, currentAppVersion);
    setParsed(r);
    setOverwrite(false);
    setIncludeTuning(true);
    if (r.ok && r.preset) setName(r.preset.name);
  };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const [f] = filesFrom(e);
    if (f) ingest(await f.text());
  };

  const warnings = useMemo(() => {
    if (!parsed?.preset) return [];
    const addsScript = planPresetTools(userTools, parsed.preset.tools ?? [], () => '').hasScript;
    return addsScript ? [...parsed.warnings, presetScriptToolWarning()] : parsed.warnings;
  }, [parsed, userTools]);
  const hasTuning = !!parsed?.preset && hasTuningFields(parsed.preset);
  const collision = parsed?.ok ? existingUserNames.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase()) : undefined;
  const canAdd = !!(parsed?.ok && name.trim());
  const overwritten = overwrite ? collision : undefined;
  const tuningLabel = () => {
    if (!overwritten) return t(($) => $.settings.presetShareDialogs.includeTuning);
    const { name: held } = overwritten;
    return hasTuning
      ? t(($) => $.settings.presetShareDialogs.replaceTuning, { name: held })
      : t(($) => $.settings.presetShareDialogs.resetTuning, { name: held });
  };
  const toggleOverwrite = (checked: boolean) => {
    // The box must not move under the pointer, so the dialog stops centering and grows downward.
    setHeldTop(contentRef.current?.getBoundingClientRect().top ?? null);
    setOverwrite(checked);
  };
  const submit = () => {
    if (!parsed?.preset) return;
    onImport(parsed.preset, { includeTuning, name: name.trim(), overwriteId: overwritten?.id });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={contentRef}
        aria-describedby={undefined}
        unanimated={heldTop !== null}
        className={cn('max-h-[var(--app-h,100dvh)] overflow-y-auto', heldTop !== null && dialogCenteredAnimation)}
        style={heldTop !== null ? heldAtTop(heldTop) : undefined}
      >
        <DialogHeader><DialogTitle>{t(($) => $.settings.presetShareDialogs.importTitle)}</DialogTitle></DialogHeader>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={onFile} />
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>{t(($) => $.settings.presetShareDialogs.chooseFile)}</Button>
          <Meta>{t(($) => $.settings.presetShareDialogs.orPasteCode)}</Meta>
        </div>
        <textarea
          // eslint-disable-next-line i18next/no-literal-string -- the share code's own format prefix
          placeholder="FMPRESET1:…"
          onChange={(e) => ingest(e.target.value)}
          className="w-full h-20 resize-none rounded-md border bg-muted/40 p-2 font-mono text-meta"
        />

        {parsed && !parsed.ok && <FieldError>{parsed.error}</FieldError>}

        {parsed?.ok && (
          <div className="flex flex-col gap-3">
            {warnings.map((w, i) => (
              <p key={i} className="text-meta text-amber-600 dark:text-amber-500">{t(($) => $.settings.presetShareDialogs.warning, { warning: w })}</p>
            ))}
            {parsed.preset?.overview && <OverviewPreview overview={parsed.preset.overview} />}
            <label className="flex flex-col gap-1 text-label">
              {t(($) => $.settings.presetShareDialogs.nameLabel)}
              <Input value={name} onChange={(e) => { setName(e.target.value); setOverwrite(false); }} />
            </label>
            {collision && (
              <label className="flex items-start gap-2">
                <Checkbox checked={overwrite} onCheckedChange={(c) => toggleOverwrite(c === true)} className="mt-0.5 shrink-0" />
                <Meta>{t(($) => $.settings.presetShareDialogs.nameTaken, { name: collision.name })}</Meta>
              </label>
            )}
            {(hasTuning || overwritten) && (
              <label className="flex items-start gap-2">
                <Checkbox checked={includeTuning} onCheckedChange={(c) => setIncludeTuning(c === true)} className="mt-0.5 shrink-0" />
                <Meta>{tuningLabel()}</Meta>
              </label>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t(($) => $.shared.buttons.cancel)}</Button>
          <Button disabled={!canAdd} onClick={submit}>
            {overwritten ? t(($) => $.settings.presetShareDialogs.overwrite) : t(($) => $.settings.presetShareDialogs.import)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// scroll-guard: allow migration-candidate: the whole import dialog scrolls, so its held top edge can stay put
