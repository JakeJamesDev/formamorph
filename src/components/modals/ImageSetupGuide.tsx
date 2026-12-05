import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEffect, useSyncExternalStore } from "react";
import { Trans, useTranslation } from "react-i18next";
import type { ImageProviderId } from "@/lib/imageGen";
import { useDevRoute } from "@/lib/devRouter";
import {
  closeImageSetupGuide, getImageSetupGuideState, subscribeImageSetupGuide, toastImageFailure,
} from "@/lib/imageGen/failureToast";
import { imageConnectionError } from "@/lib/imageGen/http";
import { isDesktop } from "@/lib/imageGen/desktop";
import { Code, Snippet } from "./guideBits";

/** The inline markup the guide's sentences use. */
const RICH = { strong: <strong />, code: <Code>{null}</Code> };

/** Connection guide for the currently-selected image provider. Assumes the tool is already installed and
 *  running — it only covers the one step needed to let Formamorph reach it. */
const ImageSetupGuide = ({
  provider,
  open,
  onOpenChange,
}: {
  provider: ImageProviderId;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const { t } = useTranslation("game");
  const title = (() => {
    switch (provider) {
      case "a1111": return t(($) => $.game.imageSetupGuide.a1111Title);
      case "comfyui": return t(($) => $.game.imageSetupGuide.comfyuiTitle);
      case "invokeai": return t(($) => $.game.imageSetupGuide.invokeaiTitle);
      case "novelai": return t(($) => $.game.imageSetupGuide.novelaiTitle);
      case "openai": return t(($) => $.game.imageSetupGuide.openaiTitle);
    }
  })();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent surface="imageSetup" aria-describedby={undefined} className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="space-y-2 text-label">
          {provider !== "openai" && provider !== "novelai" && (
            <p className="text-muted-foreground">{t(($) => $.game.imageSetupGuide.installFirst)}</p>
          )}

          {provider === "a1111" && (
            <>
              <p><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.a1111AddLine} components={RICH} /></p>
              {/* eslint-disable-next-line i18next/no-literal-string -- a command line the player copies */}
              <Snippet>set COMMANDLINE_ARGS=--api --cors-allow-origins=*</Snippet>
              <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.a1111FaceFix} components={RICH} /></li>
              </ul>
            </>
          )}

          {provider === "comfyui" && (
            <>
              {isDesktop() ? (
                <p><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.comfyuiDesktop} components={RICH} /></p>
              ) : (
                <>
                  <p><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.comfyuiAddFlag} components={RICH} /></p>
                  <Snippet>{`--enable-cors-header ${window.location.origin}`}</Snippet>
                </>
              )}
              <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                {!isDesktop() && (
                  <li>{t(($) => $.game.imageSetupGuide.comfyuiKeepAddress)}</li>
                )}
                <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.comfyuiLists} components={RICH} /></li>
              </ul>
            </>
          )}

          {provider === "invokeai" && (
            <>
              <p><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.invokeaiAddOrigin} components={RICH} /></p>
              {/* eslint-disable-next-line i18next/no-literal-string -- a config line the player copies */}
              <Snippet>{`allow_origins: ["${window.location.origin}"]`}</Snippet>
              <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.invokeaiEndpoint} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.invokeaiZImage} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.invokeaiFaceFix} components={RICH} /></li>
              </ul>
            </>
          )}

          {provider === "novelai" && (
            <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
              <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.novelaiSubscription} components={RICH} /></li>
              <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.novelaiToken} components={RICH} /></li>
              <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.novelaiOpus} components={RICH} /></li>
              <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.novelaiStop} components={RICH} /></li>
            </ul>
          )}

          {provider === "openai" && (
            <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
              <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.openaiDesktopOnly} components={RICH} /></li>
              <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.openaiEndpoint} components={RICH} /></li>
              <li><Trans t={t} i18nKey={($) => $.game.imageSetupGuide.openaiApiKey} components={RICH} /></li>
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

/** The guide a failed image request's Fix connection link opens; mounted once, beside the toast container. */
export function ImageSetupGuideHost() {
  const { open, provider } = useSyncExternalStore(subscribeImageSetupGuide, getImageSetupGuideState);

  // DEV: `#dev?modal=imageSetup` raises a canned ComfyUI connection toast.
  const devRoute = useDevRoute();
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.modal === 'imageSetup') {
      toastImageFailure(
        // eslint-disable-next-line i18next/no-literal-string -- a dev-build fixture of a failed request
        imageConnectionError('comfyui', 'http://localhost:8188', 'POST', 'http://localhost:8188/prompt', new TypeError('Failed to fetch')),
        '',
      );
    }
  }, [devRoute?.modal]);

  return <ImageSetupGuide provider={provider} open={open} onOpenChange={(next) => { if (!next) closeImageSetupGuide(); }} />;
}

export default ImageSetupGuide;
