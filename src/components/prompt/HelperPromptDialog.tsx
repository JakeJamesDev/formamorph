import { useMemo, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { PromptOptionsPanel } from '@/components/modals/PromptOptionsPanel';
import { SETTINGS_DIALOG_SIZE } from '@/components/modals/settingsDialogSize';
import { usePresetLock } from '@/components/modals/usePresetLock';
import { usePromptOptionRows } from '@/components/modals/usePromptOptionRows';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSettings } from '@/contexts/SettingsContext';
import { LazyNamespaceGate } from '@/i18n/LazyNamespaces';
import { REQUEST_LABELS } from '@/lib/promptGroups';
import { promptVocabulary } from '@/lib/chipVocabulary';
import { optionsChanged, shownOptions } from '@/lib/promptOptionRows';
import type { PromptVariable } from '@/lib/promptVariables';
import type { TokenValues } from '@/lib/promptValues';
import type { HelperRequestType } from '@/types';
import { PromptOptionsReset } from './PromptOptionsReset';
import { PromptResetCompare } from './PromptResetCompare';
import PromptField from './PromptField';

export type HelperPromptPage = 'prompt' | 'options';

/** One editable prompt text, with its Reset and Compare. `name` is its full noun, such as "AI-Facing Summary Prompt". */
export function HelperPromptEditor({ name, value, defaultValue, onChange, variables, previewValues, chipReads, presetBound = true }: {
  name: string;
  value: string;
  defaultValue: string;
  onChange: (value: string) => void;
  variables: PromptVariable[];
  /** What the chips put in, for the Preview. Leave it out of a text with no chips. */
  previewValues?: TokenValues;
  chipReads?: TokenValues;
  /** False for a text that no preset holds, so a built-in preset does not lock it. */
  presetBound?: boolean;
}) {
  const lock = usePresetLock();
  const readOnly = presetBound && lock.readOnly;
  const { readOnlyReason, duplicate } = lock;
  const vocabulary = useMemo(() => promptVocabulary(variables), [variables]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <PromptField
        className="min-h-0 flex-1" ariaLabel={name}
        value={value} onChange={onChange} variables={variables} previewValues={previewValues} chipReads={chipReads}
        readOnly={readOnly} readOnlyReason={readOnlyReason} onRequestEdit={duplicate}
      />
      {!readOnly && (
        <PromptResetCompare
          className="shrink-0" name={name} value={value} defaultValue={defaultValue}
          onReset={() => onChange(defaultValue)} vocabulary={vocabulary} surface="helperPromptCompare"
        />
      )}
    </div>
  );
}

function OptionsPage({ kind }: { kind: HelperRequestType }) {
  const { resetPromptOptions } = useSettings();
  const { readOnly, readOnlyReason, duplicate } = usePresetLock();
  const rows = usePromptOptionRows(kind, null);
  return (
    <>
      <ScrollArea className="min-h-0 flex-1">
        <PromptOptionsPanel {...rows} disabled={readOnly} readOnlyReason={readOnlyReason} onRequestEdit={duplicate} />
      </ScrollArea>
      {!readOnly && (
        <PromptOptionsReset
          className="shrink-0" name={REQUEST_LABELS[kind]} disabled={!optionsChanged(rows, kind)}
          onReset={() => resetPromptOptions(kind, shownOptions(rows))}
        />
      )}
    </>
  );
}

function SavedIn() {
  const { t } = useTranslation('game');
  const { presetName } = usePresetLock();
  return <DialogDescription>{t(($) => $.game.helperPrompt.savedIn, { name: presetName })}</DialogDescription>;
}

/**
 * Edits a prompt behind one of the World Editor's generate buttons. `children` is the Prompt page: one or more
 * `HelperPromptEditor`s. With `optionsKind` it also has that request's Options page.
 */
export function HelperPromptDialog({ open, onOpenChange, title, page, onPageChange, optionsKind, savedNote, returnFocusRef, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The whole dialog title, so no caller's word is put into a shared sentence. */
  title: string;
  page: HelperPromptPage;
  onPageChange: (page: HelperPromptPage) => void;
  optionsKind?: HelperRequestType;
  /** Where the text is saved, when that is not the active preset. */
  savedNote?: string;
  /** The arrow that opened the dialog. */
  returnFocusRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const { t } = useTranslation('game');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        surface="helperPrompt" className={SETTINGS_DIALOG_SIZE}
        // Portal clicks bubble through the React tree into the field that holds the button.
        onClick={(event) => event.stopPropagation()}
        onCloseAutoFocus={(event) => { event.preventDefault(); returnFocusRef.current?.focus({ preventScroll: true }); }}
      >
        {/* The option rows and the preset lock read their text from Settings. */}
        <LazyNamespaceGate namespaces={['settings']}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {savedNote ? <DialogDescription>{savedNote}</DialogDescription> : <SavedIn />}
          </DialogHeader>
          {optionsKind ? (
            <Tabs value={page} onValueChange={(next) => onPageChange(next as HelperPromptPage)} className="flex min-h-0 flex-1 flex-col">
              <TabsList className="shrink-0 self-start">
                <TabsTrigger value="prompt">{t(($) => $.game.helperPrompt.promptTab)}</TabsTrigger>
                <TabsTrigger value="options">{t(($) => $.game.promptGroups.surfaces.options)}</TabsTrigger>
              </TabsList>
              <TabsContent value="prompt" className="min-h-0 flex-1 flex-col data-[state=active]:flex">{children}</TabsContent>
              <TabsContent value="options" className="min-h-0 flex-1 flex-col gap-2 data-[state=active]:flex">
                <OptionsPage kind={optionsKind} />
              </TabsContent>
            </Tabs>
          ) : children}
        </LazyNamespaceGate>
      </DialogContent>
    </Dialog>
  );
}
