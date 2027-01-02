import { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { PROMPT_BUTTON_SIZE, type PromptButtonSize } from './promptButtonSize';

/** A prompt's Reset button with its confirm. */
export function PromptResetButton({ label, title, hint, confirm, disabled, onReset, size = 'default' }: {
  label: string;
  /** The confirm's title and the button's accessible name. */
  title: string;
  hint: string;
  confirm: string;
  disabled: boolean;
  onReset: () => void;
  size?: PromptButtonSize;
}) {
  const [confirming, setConfirming] = useState(false);
  const resetRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Tip tip={hint}>
        <Button
          ref={resetRef} variant="outline" size={size} className={PROMPT_BUTTON_SIZE[size].button}
          aria-label={title} disabled={disabled} onClick={() => setConfirming(true)}
        >
          <RotateCcw className={PROMPT_BUTTON_SIZE[size].icon} aria-hidden /> {label}
        </Button>
      </Tip>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={title}
        description={confirm}
        onConfirm={onReset}
        // A confirmed reset disables the button, so focus has nowhere to go but the default.
        onCloseAutoFocus={(event) => { if (resetRef.current && !resetRef.current.disabled) { event.preventDefault(); resetRef.current.focus(); } }}
      />
    </>
  );
}
