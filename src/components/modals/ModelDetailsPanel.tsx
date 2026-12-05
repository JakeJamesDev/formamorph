import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import { Dialog, DialogContent, DialogHeader, DialogTitle, dialogHeaderBar, dialogHeaderBarTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { X } from 'lucide-react';
import VRMViewer from '@/views/VRMViewer';
import { MobileControlsDrawer } from '@/components/MobileControlsDrawer';
import { useVrmCustomization } from '@/lib/useVrmCustomization';
import { useIsMobile } from '@/lib/useIsMobile';
import { useBackStop } from '@/hooks/useBackStop';
import { useAvatarDetailsOpen } from '@/lib/useAvatarDetailsOpen';
import { CollapsibleSection } from '@/components/ui/collapsible-section';
import { VrmFileDetails, Row } from '@/components/VrmFileDetails';
import type { VrmLicense } from '@/types';
import { SurfaceLayer } from '@/components/ui/surface';
import { Hint, Meta } from '@/components/ui/typography';
import { gateAvatarLicense, type AvatarLicenseRequirement } from '@/lib/avatarLicenseGate';

/** Player-facing name for each Permissive License requirement, named only when it fails — a passing
 *  requirement is never called out (see `avatarLicenseGate.ts` for the identifiers themselves). */
function requirementLabel(id: AvatarLicenseRequirement): string {
  switch (id) {
    case 'metaVersion': return i18n.t(($) => $.game.modelDetailsPanel.requirements.metaVersion);
    case 'avatarPermission': return i18n.t(($) => $.game.modelDetailsPanel.requirements.avatarPermission);
    case 'allowRedistribution': return i18n.t(($) => $.game.modelDetailsPanel.requirements.allowRedistribution);
    case 'modification': return i18n.t(($) => $.game.modelDetailsPanel.requirements.modification);
    case 'commercialUsage': return i18n.t(($) => $.game.modelDetailsPanel.requirements.commercialUsage);
    case 'allowExcessivelySexualUsage': return i18n.t(($) => $.game.modelDetailsPanel.requirements.allowExcessivelySexualUsage);
    case 'allowExcessivelyViolentUsage': return i18n.t(($) => $.game.modelDetailsPanel.requirements.allowExcessivelyViolentUsage);
    case 'allowPoliticalOrReligiousUsage': return i18n.t(($) => $.game.modelDetailsPanel.requirements.allowPoliticalOrReligiousUsage);
    case 'allowAntisocialOrHateUsage': return i18n.t(($) => $.game.modelDetailsPanel.requirements.allowAntisocialOrHateUsage);
    case 'creditNotation': return i18n.t(($) => $.game.modelDetailsPanel.requirements.creditNotation);
    case 'licenseUrl': return i18n.t(($) => $.game.modelDetailsPanel.requirements.licenseUrl);
    case 'otherLicenseUrl': return i18n.t(($) => $.game.modelDetailsPanel.requirements.otherLicenseUrl);
  }
}

/**
 * A model's 3D preview and everything its file says about itself, in the layout both VRM surfaces share: the
 * library's details modal and the World Overview's store Avatar preview. Read-only — it's a details panel rather
 * than an editor. The caller owns where the bytes come from and passes a ready object/data URL; anything extra
 * that varies per surface (each one's Export button, which resolves its bytes differently) goes in `footer`.
 *
 * Portrait/narrow: the model fills the screen and its info + controls move into a bottom sheet, mirroring the
 * Avatar Customization step. A standalone full-screen overlay (not a nested Dialog) keeps the vaul drawer
 * out of a Radix focus trap. Desktop keeps the side-by-side dialog.
 */
export function ModelDetailsPanel({ open, name, url, license, size, failed = false, footer, onClose }: {
  open: boolean;
  name: string;
  /** Object or data URL for the model's bytes; undefined while they're still being resolved. */
  url?: string;
  license?: VrmLicense;
  size?: number;
  /** The bytes couldn't be resolved — shown in place of the viewer. */
  failed?: boolean;
  /** Surface-specific action pinned below the controls (desktop) or at the sheet's end (mobile). */
  footer?: ReactNode;
  onClose: () => void;
}) {
  // The same slider/color surface the enter-world flow uses, so a creator can test that a model's morphs
  // actually respond here.
  const { t } = useTranslation(['game', 'shared']);
  const { setCaps, vrmViewerRef, viewerProps, controls } = useVrmCustomization();
  const [detailsOpen, setDetailsOpen] = useAvatarDetailsOpen();
  const isMobile = useIsMobile();
  // The mobile overlay is not a Radix layer, so the Android back button cannot see it and closes it here.
  useBackStop(isMobile && open ? onClose : undefined);

  // Absence is failure, same as every other license read: a model whose license hasn't resolved yet gates
  // exactly like a plain glTF would, never like a pass.
  const verdict = gateAvatarLicense(license ?? { metaVersion: null });

  // Keyed on the url so switching models rebuilds the scene rather than reusing the old one.
  const preview = failed ? (
    <div className="h-full flex items-center justify-center p-4">
      <Hint className="text-center">{t(($) => $.game.modelDetailsPanel.loadFailed)}</Hint>
    </div>
  ) : url ? (
    <VRMViewer key={url} ref={vrmViewerRef} {...viewerProps} modelUrl={url} onCapabilities={setCaps} />
  ) : (
    <div className="h-full flex items-center justify-center">
      <Hint>{t(($) => $.game.modelDetailsPanel.loading)}</Hint>
    </div>
  );

  const info = (
    <CollapsibleSection title={t(($) => $.game.modelDetailsPanel.detailsTitle)} open={detailsOpen} onOpenChange={setDetailsOpen} contentClassName="mt-2">
      <VrmFileDetails license={license} size={size ?? 0}>
        <Row label={t(($) => $.game.modelDetailsPanel.communityCreations)}>
          {verdict.allowed
            ? <span className="text-success">{t(($) => $.game.modelDetailsPanel.shareable)}</span>
            : <span className="text-destructive">{t(($) => $.game.modelDetailsPanel.notShareable)}</span>}
        </Row>

        {!verdict.allowed && (
          <Meta as="p" className="mt-3">
            {t(($) => $.game.modelDetailsPanel.needsToPublish, { requirements: formatList(verdict.failedRequirements.map(requirementLabel), 'unit') })}
          </Meta>
        )}
      </VrmFileDetails>
    </CollapsibleSection>
  );

  // The mobile path is a plain overlay rather than a Radix dialog, so it has no exit transition to preserve
  // and can unmount outright. The desktop dialog must stay mounted with `open={false}` for its close
  // animation to play.
  if (isMobile) {
    if (!open) return null;
    return (
      <div className="fixed inset-0 z-50 bg-background flex flex-col">
        <SurfaceLayer id="modelDetails" />
        <div className="flex items-center justify-between border-b px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
          <h2 className="truncate text-title font-semibold">{name}</h2>
          <Button variant="ghost" size="icon" aria-label={t(($) => $.shared.buttons.close)} onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        <div className="relative flex-1 min-h-0 bg-muted/30">{preview}</div>
        <MobileControlsDrawer title={name} triggerLabel={t(($) => $.game.modelDetailsPanel.drawerTrigger)}>
          {info}
          {controls}
          {footer}
        </MobileControlsDrawer>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent surface="modelDetails" aria-describedby={undefined} className="max-w-[900px] w-[95vw] h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className={dialogHeaderBar}>
          <DialogTitle className={cn('truncate pr-8', dialogHeaderBarTitle)}>{name}</DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 flex flex-row">
          <div className="flex-1 min-h-0 bg-muted/30">{preview}</div>

          {/* Right column: frozen info on top, the detected controls in the only scroll region, the footer
              action pinned to the bottom so it stays reachable however many sliders a model exposes. */}
          <div className="w-72 shrink-0 border-l flex flex-col min-h-0">
            <div className="shrink-0 p-4">{info}</div>
            {/* Only region that scrolls. The controls gate themselves to the model's detected capabilities. */}
            <ScrollArea className="flex-1 min-h-0 border-t">
              <div className="px-4 py-3 space-y-6">{controls}</div>
            </ScrollArea>
            {footer && <div className="shrink-0 border-t p-4">{footer}</div>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
