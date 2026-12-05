import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, dialogFullHeight, dialogSafeArea, dialogCenteredAnimation } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PromptField from "@/components/prompt/PromptField";
import { plainVocabulary } from "@/lib/chipVocabulary";
import { cn } from "@/lib/utils";
import { useResetOnOpen } from "@/lib/useResetOnOpen";
import { useMorphResize } from "@/lib/useMorphFullscreen";
import { AttachmentThumbs } from "@/components/game/AttachmentThumbs";
import type { ImageAttachment } from "@/types";
import { NO_ATTACHMENTS, withoutAttachment } from "@/lib/actionAttachments";

// Narration is prose, not a template: `plainVocabulary` chips nothing, so a brace the AI happened to write
// stays the text it is.
const VOCABULARY = plainVocabulary();

export const EditTextModal = ({
  isOpen,
  onOpenChange,
  text,
  attachments = NO_ATTACHMENTS,
  onSave
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  text: string;
  /** An action's attachments. The player can remove them; the removal lands on Save. */
  attachments?: ImageAttachment[];
  onSave: (text: string, attachments: ImageAttachment[]) => void;
}) => {
  const { t } = useTranslation(['game', 'shared']);
  const [editedText, setEditedText] = useState(text);
  const [keptAttachments, setKeptAttachments] = useState(attachments);
  const [fullscreen, setFullscreen] = useState(false);
  // This window grows in place rather than raising a second one over itself, so the trip is the dialog
  // travelling between its own two sizes — the same animation, measured on one element.
  // eslint-disable-next-line i18next/no-literal-string -- size ids the resize hook keys on
  const morphRef = useMorphResize(fullscreen ? 'full' : 'window');

  // Reseed from `text` on each open, not on `text` changing — otherwise cancelling and reopening the same
  // page (unchanged `text`) would leave the discarded edits sitting in the editor. Fullscreen resets with
  // it, so a dialog never reopens filling the screen for a small edit.
  useResetOnOpen(isOpen, () => { setEditedText(text); setKeptAttachments(attachments); setFullscreen(false); });

  const handleSave = () => {
    onSave(editedText, keptAttachments);
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        surface="editText"
        placement="own"
        ref={morphRef}
        hideClose
        // The stock slide is a half-width offset that assumes a transform-centered dialog; this one is
        // centered by margins, so it opens and closes on the zoom and fade alone.
        unanimated
        aria-describedby={undefined}
        className={cn(
          'flex flex-col',
          dialogCenteredAnimation,
          // Centered by margins, not by `translate(-50%, -50%)` as a dialog normally is. This one is the
          // only window that animates *itself* between two sizes, and a trip that has to compose with a
          // centering transform inherits every other thing writing to that property. Margin centering
          // leaves `transform` free for the animation alone.
          'inset-0 m-auto translate-x-0 translate-y-0',
          // Growing this dialog rather than letting the field raise its own overlay: an overlay inside a
          // dialog is a window on top of a window, and the buttons that save the edit would be under it.
          // A fixed height, not a max: the window keeps its size and the editor scrolls inside it, so a long
          // turn and a short one open the same box.
          fullscreen ? `${dialogFullHeight} ${dialogSafeArea} max-w-none w-screen rounded-none` : 'sm:max-w-[760px] h-[85dvh]',
        )}
      >
        <DialogHeader>
          <DialogTitle className="text-label">{t(($) => $.game.editText.title)}</DialogTitle>
        </DialogHeader>
        {/* No margins of its own: the dialog's own `gap-4` spaces header, editor and footer evenly, where
            extra margin here stacked on top of it. */}
        <div className="flex-grow min-h-0 flex flex-col">
          <PromptField
            value={editedText}
            onChange={setEditedText}
            vocabulary={VOCABULARY}
            markdown
            ariaLabel={t(($) => $.game.editText.editorLabel)}
            className="flex-grow min-h-0"
            onRequestFullscreen={() => setFullscreen((f) => !f)}
            fullscreen={fullscreen}
          />
        </div>
        <AttachmentThumbs
          attachments={keptAttachments}
          onRemove={(id) => setKeptAttachments((prev) => withoutAttachment(prev, id))}
          className="pt-1.5"
        />
        {/* A row at every width: two short buttons never need the stacked form. */}
        <DialogFooter className="flex-row">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t(($) => $.shared.buttons.cancel)}
          </Button>
          <Button onClick={handleSave}>
            {t(($) => $.game.editText.save)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
