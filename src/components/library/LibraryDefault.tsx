import { UserCheck, UserX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ContextMenuItem } from '@/components/ui/context-menu';

interface DefaultMenuItemProps {
  isDefault: boolean;
  onSet: () => void;
  onClear: () => void;
}

type DefaultKind = 'persona' | 'avatar';

/** The tile menu action that makes a library item the default, or clears it when it already is. */
function DefaultMenuItem({ kind, isDefault, onSet, onClear }: DefaultMenuItemProps & { kind: DefaultKind }) {
  const { t } = useTranslation('game');
  const label = (() => {
    switch (kind) {
      case 'persona': return isDefault ? t(($) => $.game.library.clearDefaultPersona) : t(($) => $.game.library.setDefaultPersona);
      case 'avatar': return isDefault ? t(($) => $.game.library.clearDefaultAvatar) : t(($) => $.game.library.setDefaultAvatar);
    }
  })();
  return isDefault ? (
    <ContextMenuItem onSelect={onClear}>
      <UserX className="h-4 w-4 shrink-0" /> {label}
    </ContextMenuItem>
  ) : (
    <ContextMenuItem onSelect={onSet}>
      <UserCheck className="h-4 w-4 shrink-0" /> {label}
    </ContextMenuItem>
  );
}

export const DefaultPersonaMenuItem = (props: DefaultMenuItemProps) => <DefaultMenuItem kind="persona" {...props} />;

export const DefaultAvatarMenuItem = (props: DefaultMenuItemProps) => <DefaultMenuItem kind="avatar" {...props} />;

/** The grid card's mark for the default persona or Avatar. */
export function DefaultBadge() {
  const { t } = useTranslation('game');
  return <span className="rounded bg-overlay/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">{t(($) => $.game.library.defaultBadge)}</span>;
}
