import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { PublishModal } from '@/components/menu/PublishModal';
import { useSettings } from '@/contexts/SettingsContext';
import AuthService from '@/services/AuthService';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import { promptPublishBlock, promptPublishPayload, type PublishPayload } from '@/lib/publishPayload';
import { APP_VERSION } from '@/lib/version';

/**
 * Publish for the active user preset: the empty-Models block, the publish dialog, and the link the preset
 * takes to its listing afterward.
 *
 * @param openModels - Opens the Overview on its Models field
 */
export function usePresetPublish(openModels: () => void) {
  const { t } = useTranslation(['game', 'shared']);
  const { presetOverview, activePresetId, exportActivePreset, linkPresetToListing, userPromptPresets } = useSettings();
  const [payload, setPayload] = useState<PublishPayload | null>(null);
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  // The preset being published, fixed at the start so a selection change mid-publish links the right one.
  const [presetId, setPresetId] = useState<string | null>(null);
  const opener = useRef<Element | null>(null);
  const toOverview = useRef(false);

  const start = () => {
    opener.current = document.activeElement;
    if (promptPublishBlock(presetOverview)) {
      setBlocked(true);
      return;
    }
    setPresetId(activePresetId);
    setPayload(promptPublishPayload(exportActivePreset(APP_VERSION)));
    setOpen(true);
  };

  const dialogs = (
    <>
      <AlertDialog open={blocked} onOpenChange={setBlocked}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            const target = opener.current;
            opener.current = null;
            // The Overview takes focus itself; anywhere else, focus goes back to what opened this.
            if (toOverview.current) { toOverview.current = false; event.preventDefault(); return; }
            if (!(target instanceof HTMLElement) || !target.isConnected) return;
            event.preventDefault();
            target.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t(($) => $.game.presetPublish.title)}</AlertDialogTitle>
            <AlertDialogDescription>
              <Trans t={t} i18nKey={($) => $.game.presetPublish.needsModel} components={{ strong: <strong /> }} />
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t(($) => $.shared.buttons.cancel)}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { toOverview.current = true; openModels(); }}>
              {t(($) => $.game.presetPublish.openOverview)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <PublishModal
        open={open}
        onOpenChange={setOpen}
        isAuthenticated={AuthService.isAuthenticated()}
        payload={payload}
        localId={presetId ?? undefined}
        linkedListingId={userPromptPresets.find((preset) => preset.id === presetId)?.sourceId}
        onPublished={(listing) => {
          if (!presetId) return;
          const author = AuthService.getCurrentUser();
          linkPresetToListing(presetId, listing.id, listing.updatedAt, {
            id: author?.id ? String(author.id) : undefined,
            name: author?.username,
          });
        }}
      />
    </>
  );

  return {
    /** Publish shows only for a signed-in user, as it does for every other kind. */
    canPublish: COMMUNITY_ENABLED && AuthService.isAuthenticated(),
    start,
    dialogs,
  };
}
