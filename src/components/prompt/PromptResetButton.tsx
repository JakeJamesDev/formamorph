import { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';

/** A prompt's Reset button with its confirm. */
export function PromptResetButton({ label, title, hint, confirm, disabled, onReset, size = 'default' }: {
  label: string;
  /** The confirm's title and the button's accessible name. */
  title: string;
  hint: string;
  confirm: string;
  disabled: boolean;
  onReset: () => void;
  /** `sm` fits a label row; `default` fits a modal footer. */
  size?: 'default' | 'sm';
}) {
  const [confirming, setConfirming] = useState(false);
  const resetRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Tip tip={hint}>
        <Button
          ref={resetRef} variant="outline" size={size} className={size === 'sm' ? 'h-7 gap-1 px-2' : 'gap-2'}
          aria-label={title} disabled={disabled} onClick={() => setConfirming(true)}
        >
          <RotateCcw className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden /> {label}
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
