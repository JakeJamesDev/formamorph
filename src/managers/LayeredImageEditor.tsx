// The Layered Image editor in the Media tab: on desktop a pane summary with a full-screen, canvas-first editor;
// on mobile a master–detail pane (Q25).

import { useState, type MouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, dialogCenteredAnimation, dialogFullHeight, dialogHeaderBar, dialogHeaderBarTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tip } from '@/components/ui/tooltip';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Hint, Meta } from '@/components/ui/typography';
import { useIsMobile } from '@/lib/useIsMobile';
import { useAuthoredWorldOptional } from '@/contexts/authoredWorldStore';
import { layeredEntry } from '@/lib/mediaList';
import { cn } from '@/lib/utils';
import type { MediaLayer } from '@/types';
import {
  AddLayerButton, BlendField, DeleteLayerButton, EyeToggle, LayerList, LayerNameField, LayerThumb, OpacityField, PreviewAs, RigPreview, TintField, TransitionField,
  pickedIndex, VariantStrip, VariantSummary,
} from './LayeredImageParts';
import { draftOpacity, layerMismatched, layerNames, shownName, useRig, type Rig } from './layeredRig';

/**
 * Clears the selected Variant on a click that lands on no control. Clicks from portaled content, such as a
 * popover, bubble through the React tree but are not inside the element, so they keep it.
 */
const clearPickOnEmptyClick = (rig: Rig) => (e: MouseEvent<HTMLElement>) => {
  const target = e.target as Element;
  const control = target.closest('button, a, input, textarea, label, [role], [data-variant]');
  if (!e.currentTarget.contains(target) || (control && e.currentTarget.contains(control))) return;
  if (rig.layer) rig.pickVariant(rig.layer.id, null);
};

/** The Layers' empty state, with Add Layer. */
function NoLayers({ rig }: { rig: Rig }) {
  const { t } = useTranslation('editor');
  return (
    <div className="space-y-2 rounded-md border border-dashed p-3 text-center" data-layered-empty="">
      <Hint>{t(($) => $.editor.layeredImageEditor.noLayersYet)}</Hint>
      <AddLayerButton rig={rig} />
    </div>
  );
}

/**
 * A Layered Image's editor inside its Media tab panel: the desktop summary and full-screen editor, or the
 * mobile master–detail. `openOnMount` opens the desktop editor at once.
 */
export function LayeredImageEditor({ entryId, openOnMount = false }: { entryId: string; openOnMount?: boolean }) {
  const { t } = useTranslation('editor');
  const rig = useRig(entryId);
  const mobile = useIsMobile();
  if (!rig) return null;
  if (mobile) return <MobileRigEditor rig={rig} />;
  return (
    <div className="space-y-3" data-layered-summary={rig.entry.id}>
      <RigPreview rig={rig} className="h-64 p-2" />
      {rig.entry.layers.length ? <Hint>{layerNames(rig.entry)}</Hint> : <Hint>{t(($) => $.editor.layeredImageEditor.noLayersYet)}</Hint>}
      <EditLayersButton entryId={entryId} variant="default" openOnMount={openOnMount} />
    </div>
  );
}

/**
 * Edit Layers for one Layered Image: the full-screen editor on desktop, the Layer panel in a full-height
 * dialog on mobile.
 */
export function EditLayersButton({ entryId, previewAs, variant = 'outline', size = 'default', openOnMount = false, iconOnly = false, className }: {
  entryId: string;
  /** The entity whose slot opened the editor, which Preview As starts on. */
  previewAs?: string;
  variant?: 'default' | 'outline';
  size?: 'default' | 'sm';
  openOnMount?: boolean;
  /** The icon alone, named by its tooltip, for a frame overlay. */
  iconOnly?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('editor');
  const entry = layeredEntry(useAuthoredWorldOptional('worldOverview')?.mediaList, entryId);
  const mobile = useIsMobile();
  const [open, setOpen] = useState(openOnMount);
  if (!entry) return null;
  return (
    <>
      {iconOnly
        ? (
          <Tip tip={t(($) => $.editor.layeredImageEditor.editLayers)}>
            <Button type="button" variant={variant} size="icon" className={className} onClick={() => setOpen(true)} data-edit-layers={entry.id}>
              <Layers className="h-4 w-4" aria-hidden />
            </Button>
          </Tip>
        )
        : (
          <Button type="button" variant={variant} size={size} className={className} onClick={() => setOpen(true)} data-edit-layers={entry.id}>
            <Layers className="mr-1 h-4 w-4" />{t(($) => $.editor.layeredImageEditor.editLayers)}
          </Button>
        )}
      <Dialog open={open} onOpenChange={setOpen}>
        {mobile
          ? (
            <DialogContent surface="layeredEditor" className={cn('flex flex-col gap-0 p-0', dialogFullHeight)}>
              <div className={dialogHeaderBar}>
                <DialogTitle className={cn(dialogHeaderBarTitle, 'truncate pr-10')}>{entry.name}</DialogTitle>
              </div>
              <ScrollArea className="min-h-0 flex-1">
                <div className="p-3"><OpenRig entryId={entryId} previewAs={previewAs} editor={MobileRigEditor} /></div>
              </ScrollArea>
            </DialogContent>
          )
          : (
            <DialogContent
              surface="layeredEditor"
              // Margin-centered, so the stock slide (a transform-centered offset) would fly it in from the top.
              unanimated
              className={cn('inset-x-0 mx-auto flex max-w-none translate-x-0 flex-col gap-0 p-0 sm:w-[96vw]', dialogCenteredAnimation, dialogFullHeight)}
            >
              <OpenRig entryId={entryId} previewAs={previewAs} editor={DesktopRigEditor} />
            </DialogContent>
          )}
      </Dialog>
    </>
  );
}

/** An open dialog's editor. It reads the rig only while the dialog is open. */
function OpenRig({ entryId, previewAs, editor: Editor }: { entryId: string; previewAs?: string; editor: (props: { rig: Rig }) => ReactNode }) {
  const rig = useRig(entryId, previewAs);
  return rig ? <Editor rig={rig} /> : null;
}

/** The full-screen editor: a large canvas, the selected Layer's Variants under it, and the Layer panel beside it. */
function DesktopRigEditor({ rig }: { rig: Rig }) {
  const { t } = useTranslation('editor');
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const { layer } = rig;
  const toggle = (id: string) => setHidden((h) => {
    const next = new Set(h);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return (
    <>
      <div className={cn(dialogHeaderBar, 'flex items-center gap-3 pr-14')}>
        <DialogTitle className={cn(dialogHeaderBarTitle, 'min-w-0 flex-1 truncate')}>{rig.entry.name}</DialogTitle>
        <PreviewAs rig={rig} />
      </div>
      <div className="flex min-h-0 flex-1" onClick={clearPickOnEmptyClick(rig)}>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <RigPreview rig={rig} hidden={hidden} zoomable className="min-h-0 flex-1 rounded-none p-4" />
          <div className="border-t p-3" data-variant-panel="">
            {layer
              ? (
                // The summary sits above the strip: the panel grows upward from the bottom edge, so a Variant
                // with a longer summary never moves the strip being clicked through.
                <div className="space-y-2">
                  <Meta>{t(($) => $.editor.layeredImageEditor.layerVariants, { name: layer.name })}</Meta>
                  <VariantSummary rig={rig} layer={layer} index={pickedIndex(rig, layer)} />
                  <VariantStrip rig={rig} layer={layer} />
                </div>
              )
              : <Hint>{t(($) => $.editor.layeredImageEditor.addLayerForVariants)}</Hint>}
          </div>
        </div>
        <div className="flex w-80 shrink-0 flex-col border-l">
          <div className="flex items-center justify-between px-3 pt-3">
            <Label>{t(($) => $.editor.layeredImageEditor.layers)}</Label>
            {!!rig.entry.layers.length && <AddLayerButton rig={rig} />}
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <div className="px-2 py-2">
            {rig.entry.layers.length
              ? (
                <LayerList
                  rig={rig}
                  row={(l, handle) => (
                    <LayerRow rig={rig} layer={l} selected={l.id === layer?.id} handle={handle}>
                      <EyeToggle layer={l} hidden={hidden.has(l.id)} onToggle={() => toggle(l.id)} />
                    </LayerRow>
                  )}
                />
              )
              : <NoLayers rig={rig} />}
            </div>
          </ScrollArea>
          {layer && (
            <div key={layer.id} className="space-y-3 border-t p-3" data-layer-settings={layer.id}>
              <LayerNameField rig={rig} layer={layer} />
              <OpacityField rig={rig} layer={layer} />
              <BlendField rig={rig} layer={layer} />
              <TintField rig={rig} layer={layer} />
              <TransitionField rig={rig} layer={layer} />
              <DeleteLayerButton rig={rig} layer={layer} />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** One Layer row: its controls, handle, current thumbnail and name. Selecting it shows its Variants and settings. */
function LayerRow({ rig, layer, selected, handle, children, detail }: {
  rig: Rig;
  layer: MediaLayer;
  selected: boolean;
  handle: ReactNode;
  children?: ReactNode;
  /** The line under the name; the opacity shows when none is given. */
  detail?: ReactNode;
}) {
  const { t } = useTranslation('editor');
  const mismatched = layerMismatched(rig, layer);
  const opacity = draftOpacity(rig, layer.id) ?? layer.opacity ?? 1;
  return (
    <div className={cn('flex items-center gap-1.5 rounded-md px-1.5 py-1', selected ? 'bg-primary/10' : 'hover:bg-muted/50')}>
      {children}
      {handle}
      <button type="button" aria-pressed={selected} onClick={() => rig.select(layer.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <LayerThumb rig={rig} layer={layer} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body">{layer.name}</span>
          {detail && <Meta className="block truncate">{detail}</Meta>}
        </span>
        {mismatched && <TriangleAlert className="h-4 w-4 shrink-0 text-warning" aria-label={t(($) => $.editor.layeredImageEditor.variantSizeDiffers)} />}
        {!detail && <Meta className="shrink-0 tabular-nums">{t(($) => $.editor.layeredImageEditor.percent, { percent: Math.round(opacity * 100) })}</Meta>}
      </button>
    </div>
  );
}

/** Mobile: the preview beside a compact Layer list, and the selected Layer below with Variants, Look and Motion tabs. */
function MobileRigEditor({ rig }: { rig: Rig }) {
  const { t } = useTranslation('editor');
  const { layer } = rig;
  return (
    <div className="space-y-3" data-layered-mobile={rig.entry.id} onClick={clearPickOnEmptyClick(rig)}>
      <PreviewAs rig={rig} />
      <div className="flex gap-3">
        <RigPreview rig={rig} fit="width" className="w-32 shrink-0 self-start" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between">
            <Label>{t(($) => $.editor.layeredImageEditor.layers)}</Label>
            {!!rig.entry.layers.length && <AddLayerButton rig={rig} />}
          </div>
          {rig.entry.layers.length
            ? (
              <LayerList
                rig={rig}
                row={(l, handle) => <LayerRow rig={rig} layer={l} selected={l.id === layer?.id} handle={handle} detail={shownName(rig, l)} />}
              />
            )
            : <NoLayers rig={rig} />}
        </div>
      </div>
      {layer && (
        <div className="space-y-2 rounded-md border p-3" data-layer-settings={layer.id}>
          <div className="flex items-center gap-2">
            <LayerNameField key={layer.id} rig={rig} layer={layer} className="h-8 flex-1" />
          </div>
          {/* eslint-disable-next-line i18next/no-literal-string -- the tab's value id, not text */}
          <Tabs defaultValue="variants">
            <TabsList>
              <TabsTrigger value="variants">{t(($) => $.editor.layeredImageEditor.tabVariants)}</TabsTrigger>
              <TabsTrigger value="look">{t(($) => $.editor.layeredImageEditor.tabLook)}</TabsTrigger>
              <TabsTrigger value="motion">{t(($) => $.editor.layeredImageEditor.tabMotion)}</TabsTrigger>
            </TabsList>
            <TabsContent value="variants" className="space-y-2">
              <VariantStrip rig={rig} layer={layer} />
              <VariantSummary rig={rig} layer={layer} index={pickedIndex(rig, layer)} />
            </TabsContent>
            <TabsContent value="look" className="space-y-3">
              <OpacityField rig={rig} layer={layer} />
              <BlendField rig={rig} layer={layer} />
              <TintField rig={rig} layer={layer} />
            </TabsContent>
            <TabsContent value="motion">
              <TransitionField key={layer.id} rig={rig} layer={layer} />
            </TabsContent>
          </Tabs>
          <DeleteLayerButton rig={rig} layer={layer} />
        </div>
      )}
    </div>
  );
}
