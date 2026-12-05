import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CompactSelectionRow } from '@/components/ui/compact-selection-row';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SearchField } from '@/components/ui/search-field';
import { FieldError, Meta } from '@/components/ui/typography';
import { groupNameTakenMessage, isGroupNameTaken, type LibraryGroup } from '@/lib/libraryOrganization';

/** The tile menu's chooser and named creation flow share one focus scope. */
// eslint-disable-next-line no-restricted-syntax -- a panel id, not text
export function LibraryGroupPicker({ name, groups, currentGroupId, initialPanel = 'picker', onSelect, onCreate, onClose, restoreFocus }: {
  name: string;
  groups: LibraryGroup[];
  currentGroupId?: string;
  initialPanel?: 'picker' | 'create';
  onSelect: (groupId: string) => void;
  onCreate: (name: string) => void;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const { t } = useTranslation(['game', 'shared']);
  const [panel, setPanel] = useState(initialPanel);
  const [query, setQuery] = useState('');
  const [groupName, setGroupName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const trimmedName = groupName.trim();
  const duplicate = isGroupNameTaken(groups, trimmedName);
  const error = duplicate ? groupNameTakenMessage() : submitted && !trimmedName ? t(($) => $.game.library.enterGroupName) : undefined;
  const matches = groups.filter((group) => group.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        surface={panel === 'create' ? 'designSystemGroupPicker.create' : 'designSystemGroupPicker.picker'}
        className="block max-h-[calc(var(--app-h,100dvh)-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-hidden rounded-lg p-0"
        onOpenAutoFocus={(event) => { event.preventDefault(); input.current?.focus(); }}
        onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus(); }}
      >
        <ScrollArea className="max-h-[calc(var(--app-h,100dvh)-1rem-2px)]">
        <div className="flex max-h-[calc(var(--app-h,100dvh)-1rem-2px)] flex-col gap-4 p-6">
        <DialogTitle className="shrink-0 pr-8">{panel === 'picker' ? t(($) => $.game.library.addToGroup) : t(($) => $.game.library.createNewGroup)}</DialogTitle>
        <DialogDescription className="shrink-0 break-words [overflow-wrap:anywhere]">{name}</DialogDescription>
        {panel === 'picker' ? <>
          <SearchField ref={input} className="shrink-0" aria-label={t(($) => $.game.library.findGroup)} placeholder={t(($) => $.game.library.findGroup)} value={query} onChange={setQuery} />
          <ScrollArea className="h-64 min-h-8 shrink rounded-md border border-border p-1" type="always">
            <div aria-label={t(($) => $.game.library.groups)} role="group">
              {matches.map((group) => (
                <CompactSelectionRow key={group.id} selected={group.id === currentGroupId} onClick={() => {
                  if (group.id !== currentGroupId) onSelect(group.id);
                  onClose();
                }}>{group.name}</CompactSelectionRow>
              ))}
              {!matches.length && <Meta as="p" className="p-3" role="status">{groups.length ? t(($) => $.game.library.noGroupsMatch) : t(($) => $.game.library.noGroupsYet)}</Meta>}
            </div>
          </ScrollArea>
          <DialogFooter className="shrink-0">
            <Button variant="outline" onClick={onClose}>{t(($) => $.shared.buttons.cancel)}</Button>
            <Button variant="outline" onClick={() => setPanel('create')}><FolderPlus className="mr-2 h-4 w-4" />{t(($) => $.game.library.createNewGroupMenu)}</Button>
          </DialogFooter>
        </> : <form className="grid shrink-0 gap-4" onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (!trimmedName || duplicate) return;
          onCreate(trimmedName);
          onClose();
        }}>
          <label className="grid gap-2 text-label">{t(($) => $.game.library.groupName)}
            <Input key="name" ref={input} autoFocus value={groupName} onChange={(event) => setGroupName(event.target.value)} aria-invalid={!!error} aria-describedby={error ? errorId : undefined} />
          </label>
          {error && <FieldError id={errorId} role="alert">{error}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t(($) => $.shared.buttons.cancel)}</Button>
            <Button type="submit" disabled={!trimmedName || duplicate}>{t(($) => $.game.library.createGroup)}</Button>
          </DialogFooter>
        </form>}
        </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
