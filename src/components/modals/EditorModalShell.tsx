import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, dialogHeaderBar, dialogHeaderBarTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { CollapsingTabsList } from '@/components/ui/collapsing-tabs-list';
import type { CollapsingSegmentOption } from '@/components/ui/collapsing-segments';
import { Save } from 'lucide-react';
import { ActionIcon } from '@/lib/actionIcons';
import { BlockedActionTip } from '@/components/BlockedActionTip';
import { UnsavedChangesDialog } from '@/components/UnsavedChangesDialog';
import type { SurfaceIdName, SurfaceLedgerName } from '@/components/ui/surface';

interface EditorModalShellProps {
  open: boolean;
  /** The surface id the editor reports while it is open. */
  surface: SurfaceIdName;
  /** The tab ledger the editor reports its active tab under. */
  surfaceTabs: SurfaceLedgerName;
  /** Header title — the record's name, or a fallback while unnamed. */
  title: string;
  /** Width/height overrides for the dialog surface (the two editors differ in width). */
  contentClassName: string;
  /** While true, the body/footer are replaced by a centered "Loading…"; tabs are hidden. */
  loading: boolean;
  tabs: readonly CollapsingSegmentOption<string>[];
  tab: string;
  onTabChange: (value: string) => void;
  /** Drives the Save button's disabled state and the close-time unsaved prompt. */
  hasUnsavedChanges: boolean;
  /** Persist; resolves `true` on success so save-and-exit only closes when the write succeeded. */
  onSave: () => Promise<boolean>;
  onClose: () => void;
  onExport: () => void;
  /** Why Export or Publish is blocked, null when allowed. A blocked button shows disabled with this as its tooltip. */
  exportBlock?: string | null;
  publishBlock?: string | null;
  /** When provided (signed in), renders a Publish button wired to this handler. */
  onPublish?: () => void;
  /** The loaded editor body (already tab-switched and, for dictionaries, store-wrapped by the caller). */
  children: ReactNode;
}

/**
 * Shared chrome for the library entity/dictionary editors: the dialog surface, a title + two-tab header,
 * the Export / Publish / Save footer, and the unsaved-changes-on-close handshake. The concrete editor
 * supplies the tab labels, the loaded body, and the save/download/publish handlers; everything data-model
 * specific stays in the caller.
 */
const EditorModalShell = ({
  open, surface, surfaceTabs, title, contentClassName, loading, tabs, tab, onTabChange,
  hasUnsavedChanges, onSave, onClose, onExport, exportBlock, publishBlock, onPublish, children,
}: EditorModalShellProps) => {
  const { t } = useTranslation('game');
  const [showUnsaved, setShowUnsaved] = useState(false);
  const attemptClose = () => { if (hasUnsavedChanges) setShowUnsaved(true); else onClose(); };

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => { if (!o) attemptClose(); }}>
        <DialogContent surface={surface} aria-describedby={undefined} className={contentClassName}>
          {/* The switcher sits in the header and the body below it, so one root spans both. `contents` on the
              root and each panel keeps the body a direct flex child of the dialog, as it was unwrapped. */}
          <Tabs value={tab} onValueChange={onTabChange} surfaceTabs={surfaceTabs} className="contents">
            {/* Below `sm` the title and the strip each take a full row. Above it, the title and the spacer
                share the free room, so the strip stays centered; the title truncates to its floor before the
                strip folds. */}
            <DialogHeader className={cn(dialogHeaderBar, 'shrink-0 flex-row flex-wrap items-center justify-center gap-3 space-y-0')}>
              <DialogTitle className={cn('truncate basis-full sm:basis-0 sm:flex-1 sm:min-w-32', dialogHeaderBarTitle)}>{title}</DialogTitle>
              {!loading && <CollapsingTabsList hug tabs={tabs} value={tab} aria-label={t(($) => $.game.editorModalShell.sections)} />}
              <div className="hidden sm:block sm:flex-1" />
            </DialogHeader>
            {loading ? (
              <div className="flex-1 flex items-center justify-center text-helper text-muted-foreground">{t(($) => $.game.editorModalShell.loading)}</div>
            ) : (
              <>
                {/* A panel per tab so every trigger's `aria-controls` resolves; the caller hands us only the
                    active tab's body, so the rest render empty. */}
                {tabs.map((t) => (
                  <TabsContent key={t.value} value={t.value} className="contents">
                    {t.value === tab ? children : null}
                  </TabsContent>
                ))}
                <div className="px-4 py-3 border-t shrink-0 flex justify-between gap-2">
                  <BlockedActionTip reason={exportBlock ?? null}>
                    <Button variant="outline" size="sm" onClick={onExport} disabled={!!exportBlock}>
                      <ActionIcon.export className="h-4 w-4 mr-2" /> {t(($) => $.game.editorModalShell.export)}
                    </Button>
                  </BlockedActionTip>
                  <div className="flex gap-2">
                    {onPublish && (
                      // Publishes what's on screen, saved or not — the same thing Save would write.
                      <BlockedActionTip reason={publishBlock ?? null}>
                        <Button variant="outline" size="sm" onClick={onPublish} disabled={!!publishBlock}>
                          <ActionIcon.publish className="h-4 w-4 mr-2" /> {t(($) => $.game.editorModalShell.publish)}
                        </Button>
                      </BlockedActionTip>
                    )}
                    <Button size="sm" onClick={onSave} disabled={!hasUnsavedChanges}>
                      <Save className="h-4 w-4 mr-2" /> {t(($) => $.game.editorModalShell.save)}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </Tabs>
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog
        open={showUnsaved}
        onOpenChange={setShowUnsaved}
        onSave={async () => { if (await onSave()) onClose(); }}
        onExit={onClose}
      />
    </>
  );
};

export default EditorModalShell;
