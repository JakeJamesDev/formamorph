import { useRef, useState } from 'react';
import { TextCursorInput } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { insertableSnippet, useScriptInsertTarget } from '@/lib/formaquestion/scriptInsert';
import { SCRIPT_TIMING_LABEL, SCRIPT_TIMINGS } from '@/lib/scripts';
import { cn } from '@/lib/utils';
import type { ScriptTiming } from '@/types';
import type { SnippetBlock } from './CodeSnippet';

/** Insert: a menu that writes the block as a new script of the chosen timing. */
export function CodeInsert({ block }: { block: SnippetBlock }) {
  const { t } = useTranslation('help');
  const target = useScriptInsertTarget();
  const [open, setOpen] = useState(false);
  const items = useRef<Partial<Record<ScriptTiming, HTMLButtonElement | null>>>({});
  const menu = useRef<HTMLDivElement>(null);
  const { timing: named, code } = insertableSnippet(block.code, block.meta);

  if (!target) {
    return (
      <Tip tip={t(($) => $.help.code.noPanel)}>
        <Button variant="ghost" size="icon" aria-label={t(($) => $.help.code.insert)} aria-disabled className="h-6 w-6 cursor-not-allowed opacity-50">
          <TextCursorInput aria-hidden className="h-3.5 w-3.5" />
        </Button>
      </Tip>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tip tip={t(($) => $.help.code.insert)}>
        <PopoverTrigger asChild pressOpen>
          <Button variant="ghost" size="icon" className="h-6 w-6">
            <TextCursorInput aria-hidden className="h-3.5 w-3.5" />
          </Button>
        </PopoverTrigger>
      </Tip>
      {/* Inline, so it stays in the window's layer above every dialog. */}
      <PopoverContent
        portal={false}
        align="end"
        role="menu"
        aria-label={t(($) => $.help.code.insertInto, { home: target.homeName })}
        className="pointer-events-auto w-48 p-1"
        ref={menu}
        tabIndex={-1}
        // The fence's timing tag picks the item that has focus on open; with none, no item has it.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (named ? items.current[named] : menu.current)?.focus();
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          const rows = SCRIPT_TIMINGS.map((timing) => items.current[timing]);
          const at = rows.findIndex((row) => row === document.activeElement);
          const step = event.key === 'ArrowDown' ? 1 : -1;
          const next = at < 0 ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length;
          rows[next]?.focus();
        }}
      >
        <Meta aria-hidden className="block truncate px-2 py-1">{target.homeName}</Meta>
        {SCRIPT_TIMINGS.map((timing) => (
          <Button
            key={timing}
            ref={(element) => { items.current[timing] = element; }}
            role="menuitem"
            variant="ghost"
            className={cn('h-8 w-full justify-start text-meta', timing === named &&'bg-accent text-accent-foreground')}
            onClick={() => {
              setOpen(false);
              target.insert(timing, code);
            }}
          >
            {SCRIPT_TIMING_LABEL[timing]}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
