import { Trans, useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Code } from "./guideBits";

/** The inline markup the guide's sentences use. */
const RICH = { strong: <strong />, em: <em />, code: <Code>{null}</Code> };

/** Explains how to turn a ComfyUI workflow the user already has into the API-format template the Workflow
 *  field expects, by exporting it and swapping the Formamorph-controlled values for %tokens%. */
const ComfyWorkflowGuide = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => {
  const { t } = useTranslation("settings");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-[600px] max-h-[85dvh] flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>{t(($) => $.settings.comfyWorkflowGuide.title)}</DialogTitle>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0 pr-3">
          <div className="space-y-3 text-label">
            <p className="text-muted-foreground">
              <Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.intro} components={RICH} />
            </p>

            <ol className="list-decimal list-inside space-y-1.5">
              <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.enableDevMode} components={RICH} /></li>
              <li>{t(($) => $.settings.comfyWorkflowGuide.loadWorkflow)}</li>
              <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.exportApi} components={RICH} /></li>
              <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.pasteFile} components={RICH} /></li>
              <li>{t(($) => $.settings.comfyWorkflowGuide.replaceValues)}</li>
            </ol>

            <div className="rounded-md border bg-muted/40 p-3">
              <p className="font-medium mb-1">{t(($) => $.settings.comfyWorkflowGuide.tokensTitle)}</p>
              <ul className="space-y-0.5 text-muted-foreground">
                <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.tokenPrompt} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.tokenNegative} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.tokenCheckpoint} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.tokenSampler} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.tokenSize} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.tokenKSampler} components={RICH} /></li>
                <li><Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.tokenPrefix} components={RICH} /></li>
              </ul>
            </div>

            <p className="text-muted-foreground">
              <Trans t={t} i18nKey={($) => $.settings.comfyWorkflowGuide.tokensNote} components={RICH} />
            </p>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};

export default ComfyWorkflowGuide;
