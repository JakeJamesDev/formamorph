import { Trans, useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { isCrossOriginEmbed, isLocalEndpoint, openInOwnTab } from "@/lib/localNetworkEmbed";
import { isDesktop } from "@/lib/imageGen/desktop";
import { Code } from "./guideBits";

/** The inline markup the guide's sentences use. */
const RICH = { strong: <strong />, code: <Code>{null}</Code> };

/** Derive a browsable base (`http://host:port`) from the configured chat-completions URL, for the
 *  "open it in a tab" reachability check. Falls back to the raw string if it doesn't parse. */
const baseOf = (url?: string): string | null => {
  if (!url) return null;
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}`;
  } catch {
    return url;
  }
};

/** Shown after the app can't reach the configured AI server. The failure is opaque in-page (a server
 *  that's off, a wrong URL, CORS-disabled and a denied local-network permission all look identical), so
 *  this walks the causes in likelihood order rather than asserting one. Shown on desktop too — the CORS
 *  shim should make the CORS step moot there, but users still report CORS-shaped desktop failures. */
const LlmSetupGuide = ({
  open,
  onOpenChange,
  endpointUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  endpointUrl?: string;
}) => {
  const { t } = useTranslation("game");
  const base = baseOf(endpointUrl);
  const modelsUrl = base ? `${base}/v1/models` : null;
  // A checklist of candidate causes, not a verdict — so, like the three below it, the embed cause is
  // listed whenever it *could* apply. (The setup gate asserts a cause instead, and gates on a real
  // failed probe: `shouldOfferPopOut`.) Both conditions are false in the desktop app, which is never
  // framed and reaches local servers directly.
  const localEndpoint = !isDesktop() && isLocalEndpoint(endpointUrl ?? "");
  const embedBlocked = isCrossOriginEmbed() && localEndpoint;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{t(($) => $.game.llmSetupGuide.title)}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 text-label">
          <p className="text-muted-foreground">{t(($) => $.game.llmSetupGuide.intro)}</p>

          <ol className="list-decimal list-outside space-y-3 pl-5">
            {embedBlocked && (
              <li>
                <strong>{t(($) => $.game.llmSetupGuide.embedTitle)}</strong>
                <p className="text-muted-foreground">{t(($) => $.game.llmSetupGuide.embedBody)}</p>
                <Button size="sm" className="mt-2" onClick={openInOwnTab}>
                  {t(($) => $.game.llmSetupGuide.openInNewTab)}
                </Button>
              </li>
            )}
            <li>
              <strong>{t(($) => $.game.llmSetupGuide.serverRunningTitle)}</strong>
              <p className="text-muted-foreground">
                {modelsUrl ? (
                  <Trans
                    t={t}
                    i18nKey={($) => $.game.llmSetupGuide.serverRunningAt}
                    values={{ url: modelsUrl }}
                    components={{ anchor: <a href={modelsUrl} target="_blank" rel="noopener noreferrer" className="underline break-all" /> }}
                  />
                ) : (
                  <Trans t={t} i18nKey={($) => $.game.llmSetupGuide.serverRunning} components={RICH} />
                )}
              </p>
            </li>
            <li>
              <strong>{t(($) => $.game.llmSetupGuide.endpointTitle)}</strong>
              <p className="text-muted-foreground">
                <Trans t={t} i18nKey={($) => $.game.llmSetupGuide.endpointBody} components={RICH} />
              </p>
            </li>
            <li>
              <strong>{t(($) => $.game.llmSetupGuide.corsTitle)}</strong>
              <p className="text-muted-foreground">{t(($) => $.game.llmSetupGuide.corsBody)}</p>
              <ul className="list-disc list-outside space-y-0.5 pl-5 text-muted-foreground">
                <li><Trans t={t} i18nKey={($) => $.game.llmSetupGuide.corsLmStudio} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.game.llmSetupGuide.corsOllama} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.game.llmSetupGuide.corsOther} components={RICH} /></li>
              </ul>
            </li>
          </ol>

          {localEndpoint && (
            <p className="text-muted-foreground">
              <Trans t={t} i18nKey={($) => $.game.llmSetupGuide.permission} components={RICH} />
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default LlmSetupGuide;
