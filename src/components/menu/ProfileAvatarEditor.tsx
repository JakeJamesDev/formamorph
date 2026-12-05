import { useTranslation } from "react-i18next";
import { useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/UserAvatar";
import { AvatarCropDialog } from "@/components/menu/AvatarCropDialog";
import { IMAGE_UPLOAD_ACCEPT, MAX_AVATAR_UPLOAD_BYTES } from "@/lib/avatar";
import { filesFrom } from "@/lib/filesFrom";
import AuthService from "@/services/AuthService";
import { Tip } from "@/components/ui/tooltip";

interface ProfileAvatarEditorProps {
  username: string | null | undefined;
  /** The account's current avatar URL, or null. */
  avatarUrl: string | null | undefined;
  /** Fired after a successful change, with the new URL (or null once removed). */
  onChanged: (avatarUrl: string | null) => void;
  /**
   * Say what happened. The game floats a toast; the account page writes a line under the control, and
   * has no toast container to float one into. So the channel comes from above rather than from here.
   */
  notify: (message: string, kind: 'success' | 'error') => void;
  /** A suspended account writes nothing, so the controls are shown but inert. */
  disabled?: boolean;
}

/**
 * The reader's own face, in the profile dialog's header, with the controls that change it.
 *
 * The picture is the button: clicking it picks a file, which is where a reader looks first. The remove
 * control is separate and only present when there is something to remove.
 */
export function ProfileAvatarEditor({ username, avatarUrl, onChanged, notify, disabled = false }: ProfileAvatarEditorProps) {
  const { t } = useTranslation('shared');
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File | null>(null);
  const [cropping, setCropping] = useState(false);
  const [busy, setBusy] = useState(false);

  const pick = (file: File | undefined) => {
    // Reset first: picking the same file twice in a row fires no change event otherwise, which reads as
    // the button being broken.
    if (input.current) input.current.value = '';
    if (!file) return;

    if (file.size > MAX_AVATAR_UPLOAD_BYTES) {
      notify(t(($) => $.shared.profileAvatar.tooLarge, { megabytes: Math.round(MAX_AVATAR_UPLOAD_BYTES / 1024 / 1024) }), 'error');
      return;
    }

    setPicked(file);
    setCropping(true);
  };

  const save = async (image: string) => {
    setBusy(true);
    try {
      const url = await AuthService.setAvatar(image);
      onChanged(url);
      setCropping(false);
      setPicked(null);
      notify(t(($) => $.shared.profileAvatar.updated), 'success');
    } catch (error) {
      notify((error as Error).message || t(($) => $.shared.profileAvatar.saveFailed), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await AuthService.removeAvatar();
      onChanged(null);
      notify(t(($) => $.shared.profileAvatar.removed), 'success');
    } catch (error) {
      notify((error as Error).message || t(($) => $.shared.profileAvatar.removeFailed), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={disabled || busy}
          aria-label={avatarUrl ? t(($) => $.shared.profileAvatar.change) : t(($) => $.shared.profileAvatar.add)}
          className="group relative block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UserAvatar username={username} avatarUrl={avatarUrl} size="xl" />
          {/* Only on hover: a permanent badge over a face reads as part of the picture. */}
          <span className="absolute inset-0 hidden items-center justify-center rounded-full bg-black/50 text-white group-hover:flex group-focus-visible:flex">
            <Camera className="h-5 w-5" />
          </span>
        </button>

        <input
          ref={input}
          type="file"
          accept={IMAGE_UPLOAD_ACCEPT}
          className="hidden"
          aria-label={t(($) => $.shared.profileAvatar.file)}
          onChange={(event) => pick(filesFrom(event)[0])}
        />
      </div>

      {avatarUrl && (
        <Tip tip={t(($) => $.shared.profileAvatar.remove)}>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 self-end"
            onClick={remove}
            disabled={disabled || busy}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </Tip>
      )}

      <AvatarCropDialog
        open={cropping}
        onOpenChange={(open) => { setCropping(open); if (!open) setPicked(null); }}
        file={picked}
        onCropped={save}
        onError={(message) => notify(message, 'error')}
        busy={busy}
      />
    </div>
  );
}
