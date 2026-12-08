import { useCallback, useEffect, useState, type ChangeEvent, type MouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, CornerDownLeft, ImagePlus, Link as LucideLink, Box as LucideBox, Music, Upload, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { Meta } from "@/components/ui/typography";
import ModelViewer from '../views/ModelViewer';
import AudioPlayer from '../components/game/AudioPlayer';
import { useDownscalePrompt } from './useDownscalePrompt';
import { ImageZoomViewer } from '../components/ImageZoomViewer';
import { ImageConvertOverlay } from '../components/ImageConvertOverlay';
import type { ImageCap } from './imageOptim';
import { readSdPromptFromFile } from './sdMetadata';
import { imageHost, isRemoteImage, webLinkError } from './imageSource';
import { isExpiringImageHost } from './imageBytes';
import { useRemoteImage } from './useRemoteImage';
import { fileToDataUrl } from './imageDrop';
import { useImageDropTarget } from './useImageDropTarget';
import { urlFileName } from './mediaList';
import type { MediaAsset } from '@/types';
import { PictureImg } from '../components/PictureImg';
import type { LayeredPicture } from './layeredImages';

/** An uploaded media file, base64-encoded as a data URL. */
interface UploadedMedia {
  name: string;
  type: string;
  size: number;
  data: string;
}

/** Read an uploaded file into the base64 data-URL envelope the media uploaders emit. */
export function readMediaFile(file: File): Promise<UploadedMedia> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve({ name: file.name, type: file.type, size: file.size, data: reader.result as string });
    reader.readAsDataURL(file);
  });
}

export type ModelType = 'glb' | 'fbx' | 'obj' | 'unknown';

const typeFromExtension = (fileName: string): ModelType => {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  switch (extension) {
    case 'glb':
    case 'gltf':
      return 'glb';
    case 'fbx':
      return 'fbx';
    case 'obj':
      return 'obj';
    default:
      return 'unknown';
  }
};

/** Browsers report model MIME types inconsistently — often empty for .fbx/.obj — so this map is a hint, not a source of truth. */
const MODEL_MIME_TYPES: Record<string, ModelType> = {
  /* eslint-disable no-restricted-syntax -- MIME types and model type ids */
  'model/gltf-binary': 'glb',
  'model/gltf+json': 'glb',
  'model/obj': 'obj',
  'application/x-tgif': 'obj',
  'application/octet-stream': 'unknown',
/* eslint-enable no-restricted-syntax */
};

/** Last resort: read the file's leading bytes. GLB and binary FBX both carry a magic string; the text formats are matched by their opening tokens. */
const typeFromMagic = (data: string): ModelType => {
  const marker = data.indexOf(';base64,');
  if (marker === -1) return 'unknown';
  let head: string;
  try {
    head = atob(data.slice(marker + 8, marker + 8 + 64));
  } catch {
    return 'unknown';
  }
  if (head.startsWith('glTF')) return 'glb';
  if (head.startsWith('Kaydara FBX') || head.includes('FBXHeaderExtension')) return 'fbx';
  if (/^\s*\{/.test(head)) return 'glb'; // .gltf JSON — GLTFLoader reads both
  if (/^\s*(#|v\s|vt\s|vn\s|o\s|g\s|mtllib\s)/.test(head)) return 'obj';
  return 'unknown';
};

/** Pick the loader for an uploaded model: filename first, then MIME, then the file's own bytes. */
// eslint-disable-next-line react-refresh/only-export-components -- the model viewer callers share this helper
export const resolveModelType = (model: Partial<MediaAsset>): ModelType => {
  // eslint-disable-next-line i18next/no-literal-string -- model type id
  const byName = model.name ? typeFromExtension(model.name) : 'unknown';
  if (byName !== 'unknown') return byName;
  const mime = (model.type || model.data?.slice(5, model.data.indexOf(';')) || '').toLowerCase();
  const byMime = MODEL_MIME_TYPES[mime];
  if (byMime && byMime !== 'unknown') return byMime;
  return model.data ? typeFromMagic(model.data) : 'unknown';
};

/** The shared dashed "click to upload" frame for the media uploaders (image / sound / 3D model). Pass
 *  `frameClassName` to give it a fixed size (e.g. the thumbnail crop); without it the box is compact and
 *  auto-sized. The dashed look lives here so every uploader stays in sync. */
const Dropzone = ({ htmlFor, frameClassName, dragOver, overlay, asLabel = true, children }: {
  htmlFor: string;
  /** False keeps a click on the frame from opening the file picker, for a frame that holds its own buttons. */
  asLabel?: boolean;
  frameClassName?: string;
  /** A droppable drag is overhead — the frame says so rather than leaving the gesture to guesswork. */
  dragOver?: boolean;
  /** Covers the frame edge to edge. Anchored here rather than outside, because a caller's own
   *  `frameClassName` may centre and cap the frame's width — anchoring further out spills past the picture. */
  overlay?: ReactNode;
  children: ReactNode;
}) => {
  const frame = (
    <div
      className={cn(
        'relative border-2 border-dashed border-border rounded-md transition-colors hover:border-muted-foreground',
        frameClassName ?? 'flex items-center justify-center p-4',
        dragOver && 'border-primary ring-2 ring-primary',
      )}
    >
      {children}
      {/* Inside the label, so a click on it would otherwise re-open the file picker mid-encode. */}
      {overlay && <div onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>{overlay}</div>}
    </div>
  );
  return asLabel ? <Label htmlFor={htmlFor} className="cursor-pointer">{frame}</Label> : frame;
};

/** A link box with its commit cell and a held error line, for a media slot that takes an http(s) URL. */
export const UrlCommitField = ({ noun, value, onChange, onCommit, error }: {
  noun: 'image' | 'sound';
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  error: string | null;
}) => {
  const { t } = useTranslation('game');
  // Lit only once the draft is a link the slot could take.
  const committable = isRemoteImage(value.trim());
  return (
    <div className="w-full space-y-1">
      {/* Field and button are one widget: the button fills the field's right edge, divided from it by a
          border rather than a gap, so it reads as a second cell and not a second control. `pr-10` keeps
          typed text clear of it. */}
      <div className="group relative">
        <Input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onCommit(); } }}
          placeholder={noun === 'image' ? t(($) => $.game.utilityComponents.image.pastePlaceholder) : t(($) => $.game.utilityComponents.sound.pastePlaceholder)}
          aria-label={noun === 'image' ? t(($) => $.game.utilityComponents.image.urlLabel) : t(($) => $.game.utilityComponents.sound.urlLabel)}
          // The focus ring is drawn by the overlay below instead, so it covers both cells rather than
          // being covered by the button along the edge they share.
          className="pr-10 focus-visible:ring-0"
        />
        {/* Icon-only: the Enter key already commits, and the icon says so. Inert until the draft is a link,
            so the cell says whether pressing it would do anything. */}
        <Tip tip={noun === 'image' ? t(($) => $.game.utilityComponents.image.useUrl) : t(($) => $.game.utilityComponents.sound.useUrl)}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={!committable}
            className={cn(
              // Only the divider edge is bordered, so the cell shares the field's own frame on its other three
              // sides. `disabled:opacity-100` keeps that divider at full strength while inert — the muted
              // foreground carries the off state on its own.
              'absolute inset-y-0 right-0 h-auto w-10 rounded-l-none border-y-0 border-r-0 border-l border-l-input disabled:opacity-100',
              committable
                ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                : 'bg-transparent text-muted-foreground',
            )}
            onClick={onCommit}
          >
            <CornerDownLeft className="h-4 w-4" />
          </Button>
        </Tip>
        {/* Last child, so the focus ring paints over the button cell too and reads as one widget's glow
            rather than stopping at the divider. Inert to the pointer, so it never eats a click. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-md ring-ring ring-inset group-focus-within:ring-2"
        />
      </div>
      {/* The line is held whether or not it says anything, so a rejected link doesn't shift the box either. */}
      <p className="min-h-4 text-meta text-destructive">{error}</p>
    </div>
  );
};

// eslint-disable-next-line no-restricted-syntax -- object-fit id
export const ImageUpload = ({ onChange, id, value, picture, cap, previewClassName, objectFit = 'contain', onPromptExtracted, onFiles, onFile, choose, removable = true, frameOverlay }: {
  /** A picked file's name rides along, for a slot that names its picture. */
  onChange: (value: string, fileName?: string) => void;
  // Several pictures arriving at once (a multi-file drop). A caller holding more than one slot takes them
  // all; without this the first file is used and the rest are ignored, which is right for a single slot.
  onFiles?: (files: File[]) => void;
  id: string | number;
  value?: string | null;
  /** A Layered Image's composed picture, drawn and zoomed in place of `value`'s tile. */
  picture?: LayeredPicture;
  cap?: ImageCap;
  // Optional fixed-size preview box (e.g. the 4:3 thumbnail crop). When set, replaces the default dashed box.
  previewClassName?: string;
  objectFit?: 'contain' | 'cover';
  // Called with the embedded SD positive prompt when an A1111/Forge PNG is uploaded (before optimization
  // strips the metadata). Lets callers offer to reuse it (e.g. as Image Tags).
  onPromptExtracted?: (positivePrompt: string) => void;
  // Takes files only, for a slot that stores blobs: a file arrives here as is, the link field hides, and a
  // dropped link is refused. `onChange` still receives the empty string on remove.
  onFile?: (file: File) => void;
  // A Media List slot's Choose control. Set, the empty frame offers Import and Choose above the link field,
  // and a filled one drops its remove button for the host's Unlink.
  choose?: ReactNode;
  /** False for a host that draws its own remove control, so a filled frame shows no remove button. */
  removable?: boolean;
  /** Drawn over a filled preview box's picture, under its badges. */
  frameOverlay?: ReactNode;
}) => {
  const { t } = useTranslation('game');
  const { promptImage, dialog } = useDownscalePrompt();
  const [zoomOpen, setZoomOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The picture currently being re-encoded, shown dimmed under a bar. Null whenever nothing is converting.
  const [encoding, setEncoding] = useState<string | null>(null);
  const remote = isRemoteImage(value);
  // Cached blob when there is one, live URL otherwise; an embedded value passes through untouched.
  // `status` is what tells the author this host won't hand its bytes over.
  const { src: displaySrc, status } = useRemoteImage(value);
  // Known before any request, so this shows the instant the link is pasted.
  const expiring = isExpiringImageHost(value);

  // A pasted link is stored verbatim — no downscale pass, since a remote image costs the payload nothing.
  const commitUrl = useCallback(() => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (!isRemoteImage(trimmed)) {
      setUrlError(webLinkError());
      return;
    }
    setUrlError(null);
    setUrlDraft('');
    onChange(trimmed, urlFileName(trimmed));
  }, [urlDraft, onChange]);

  /** Store one picked or dropped file into this slot. */
  const takeFile = useCallback(async (file: File) => {
    if (onFile) { setUrlError(null); onFile(file); return; }
    // Parse the raw file for an embedded SD prompt before the FileReader/optimize path re-encodes it.
    if (onPromptExtracted) void readSdPromptFromFile(file).then((p) => { if (p) onPromptExtracted(p); });
    const dataUrl = await fileToDataUrl(file);
    if (!cap) { onChange(dataUrl, file.name); return; }
    // The overlay shows the file itself, not the data URL about to be encoded — an <img> given a
    // multi-megabyte base64 string blocks the main thread long enough to swallow the overlay whole.
    const thumb = URL.createObjectURL(file);
    try {
      // Offer to downscale before storing when the image exceeds its budget. The overlay is raised from
      // inside the prompt, once a choice is made — not here, or it would sit behind the consent dialog.
      onChange(await promptImage(dataUrl, cap, () => setEncoding(thumb)), file.name);
    } finally {
      setEncoding(null);
      URL.revokeObjectURL(thumb);
    }
  }, [onChange, cap, promptImage, onPromptExtracted, onFile]);

  const handleImageChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    // Clear the input so re-selecting the same file fires change again (a remove-then-reupload otherwise no-ops).
    e.target.value = '';
    if (!files.length) return;
    if (files.length > 1 && onFiles) onFiles(files);
    else void takeFile(files[0]);
  }, [takeFile, onFiles]);

  const takeDropped = useCallback((files: File[]) => {
    if (files.length > 1 && onFiles) onFiles(files);
    else void takeFile(files[0]);
  }, [onFiles, takeFile]);

  // A filled slot never takes a drop: it is changed by removing it first, exactly as the URL box already
  // works. Dropping onto a picture and silently replacing it is the hard gesture to take back.
  const { dragOver, dropProps } = useImageDropTarget({
    enabled: !value,
    onUrl: onFile ? () => setUrlError(t(($) => $.game.utilityComponents.noLinks)) : (url) => onChange(url, urlFileName(url)),
    onFiles: takeDropped,
  });

  const removeButton = removable && !choose && (
    <Tip tip={t(($) => $.game.utilityComponents.removeImage)}>
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onChange(""); }}
        className="absolute top-1 right-1 rounded-full bg-overlay/60 p-1 text-white hover:bg-overlay/80"
      >
        <X className="h-4 w-4" />
      </button>
    </Tip>
  );

  // Clicking an uploaded image opens the shared pan/zoom viewer instead of re-triggering the file picker.
  const openZoom = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); setZoomOpen(true); };

  /** Only offered on an empty slot: a filled one is changed by removing it first, as it always was. */
  const urlBox = (
    // Sited inside the frame, this sits within the Label. preventDefault, not stopPropagation: opening the
    // picker is the label's default action for the click, so halting the React event does not cancel it.
    // The input and the button are exempt already — a label never activates for interactive content — but
    // the gap between them and the line held for an error are not.
    <div className="w-full" onClick={(e) => e.preventDefault()}>
      <UrlCommitField
        noun="image"
        value={urlDraft}
        onChange={(v) => { setUrlDraft(v); setUrlError(null); }}
        onCommit={commitUrl}
        error={urlError}
      />
    </div>
  );

  // A new resolved src gets a fresh chance to load — otherwise one bad link poisons the slot after it's
  // replaced. Keyed on displaySrc (not value): it lags value by a render, so a value-keyed reset can run
  // before a stale-src error arrives and the failure would latch.
  useEffect(() => { setLoadFailed(false); }, [displaySrc]);

  // A file-only slot has no link field, only the line that refuses a dropped link.
  const linkSlot = onFile ? <p className="min-h-4 text-meta text-destructive">{urlError}</p> : urlBox;

  // A Media List slot: Import (a label on the file input) and Choose side by side, the link field below.
  const pickerSlot = (
    <div className="flex w-full max-w-[280px] flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <Label htmlFor={`image-upload-${id}`} className={cn(buttonVariants({ variant: 'outline' }), 'cursor-pointer')}>
          <Upload className="mr-2 h-4 w-4" />{t(($) => $.game.utilityComponents.import)}
        </Label>
        {choose}
      </div>
      {dragOver && <span className="text-label text-muted-foreground">{t(($) => $.game.utilityComponents.dropToAdd)}</span>}
      {linkSlot}
    </div>
  );

  // Marks a filled slot as pointing somewhere rather than carrying its own bytes, and says when that link
  // comes with a catch. An expiring host outranks an unreadable one: it breaks everything, just later.
  const badge = expiring
    ? {
        label: t(($) => $.game.utilityComponents.expiringLink),
        tip: t(($) => $.game.utilityComponents.expiringLinkTip, { url: value ?? '' }),
        className: 'bg-amber-500/90',
        icon: <AlertTriangle className="h-3 w-3" />,
      }
    : status === 'unreadable'
      ? {
          label: t(($) => $.game.utilityComponents.linkedDisplayOnly),
          tip: t(($) => $.game.utilityComponents.linkedDisplayOnlyTip, { host: imageHost(value ?? ''), url: value ?? '' }),
          className: 'bg-amber-500/90',
          icon: <LucideLink className="h-3 w-3" />,
        }
      : {
          label: t(($) => $.game.utilityComponents.linkedImage),
          tip: value ?? '',
          className: 'bg-overlay/60',
          icon: <LucideLink className="h-3 w-3" />,
        };

  // A marker with nothing but its tip to go on, so it takes a tab stop rather than staying mouse-only.
  const remoteBadge = remote && (
    <Tip tip={badge.tip}>
      <span
        tabIndex={0}
        className={cn('absolute top-1 left-1 rounded-full p-1 text-white', badge.className)}
        aria-label={badge.label}
      >
        {badge.icon}
      </span>
    </Tip>
  );

  // A dead link is worth showing at authoring time rather than letting it surface mid-play.
  const brokenFrame = (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center text-muted-foreground">
      <span className="text-label">{t(($) => $.game.utilityComponents.couldNotLoad)}</span>
      <span className="max-w-full truncate text-meta opacity-70">{value}</span>
    </div>
  );

  return (
    <div className="space-y-1">
      {dialog}
      {value && <ImageZoomViewer src={picture ?? displaySrc} alt="" open={zoomOpen} onOpenChange={setZoomOpen} />}
      <Input
        type="file"
        accept="image/*"
        multiple={!!onFiles}
        onChange={handleImageChange}
        className="hidden"
        id={`image-upload-${id}`}
      />
      {/* Wrapped rather than handled inside Dropzone: the frame is a Label, and a drop
          on a label's own child would otherwise re-open the file picker on the way through. */}
      <div {...dropProps} className="relative">
      <Dropzone
        htmlFor={`image-upload-${id}`}
        frameClassName={previewClassName}
        dragOver={dragOver}
        asLabel={!choose || !!value}
        overlay={encoding && <ImageConvertOverlay thumb={encoding} done={0} total={1} objectFit={objectFit} />}
      >
        {previewClassName ? (
          value ? (
            <>
              {/* displaySrc lags value by a render; an <img src=""> fires error and would latch the broken frame. */}
              {picture ? (
                <PictureImg src={picture} crop center contain={objectFit !== 'cover'} alt={t(($) => $.game.utilityComponents.uploadedAlt)} onClick={openZoom} className="absolute inset-0 h-full w-full rounded-md" />
              ) : loadFailed ? brokenFrame : displaySrc ? (
                <img
                  src={displaySrc}
                  alt={t(($) => $.game.utilityComponents.uploadedAlt)}
                  onClick={openZoom}
                  onError={() => setLoadFailed(true)}
                  className={`absolute inset-0 w-full h-full rounded-md ${objectFit === 'cover' ? 'object-cover' : 'object-contain'}`}
                />
              ) : null}
              {frameOverlay}
              {remoteBadge}
              {removeButton}
            </>
          ) : (
            // The link field lives in the empty frame rather than under it: the frame is already this tall,
            // so nothing below the slot moves when an empty one comes into view.
            // The overlay's thumbnail is dimmed rather than opaque, so anything left underneath shows through it.
            encoding ? null : choose ? (
              <div className="absolute inset-0 flex items-center justify-center p-3">{pickerSlot}</div>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-muted-foreground">
                <span className="text-label">
                  {dragOver ? t(($) => $.game.utilityComponents.dropToAdd) : t(($) => $.game.utilityComponents.clickToUpload)}
                </span>
                <div className="w-full max-w-[280px]">{linkSlot}</div>
              </div>
            )
          )
        ) : (
          value ? (
            <div className="relative">
              {picture ? (
                <PictureImg src={picture} alt={t(($) => $.game.utilityComponents.uploadedAlt)} onClick={openZoom} className="max-w-full max-h-32 object-contain" />
              ) : loadFailed ? (
                <div className="flex h-32 w-48 items-center justify-center">{brokenFrame}</div>
              ) : displaySrc ? (
                <img
                  src={displaySrc}
                  alt={t(($) => $.game.utilityComponents.uploadedAlt)}
                  onClick={openZoom}
                  onError={() => setLoadFailed(true)}
                  className="max-w-full max-h-32 object-contain"
                />
              ) : null}
              {remoteBadge}
              {removeButton}
            </div>
          ) : (
            encoding ? null : choose ? pickerSlot : (
              <>
                <ImagePlus className="mr-2" />
                <span>{dragOver ? t(($) => $.game.utilityComponents.dropToAdd) : t(($) => $.game.utilityComponents.addImage)}</span>
              </>
            )
          )
        )}
      </Dropzone>
      </div>
      {/* The longest-fuse failure gets a line of its own, not just a tooltip — by the time it bites, the
          author is long past hovering this slot. */}
      {expiring && (
        <p className="text-meta text-amber-600 dark:text-amber-500">
          {t(($) => $.game.utilityComponents.discordExpires)}
        </p>
      )}
      {/* A frame sized by its caller holds this inside itself; a compact box has no room, so it sits below. */}
      {!value && !previewClassName && !choose && !encoding && linkSlot}
    </div>
  );
};

export const SoundUpload = ({ onChange, id, value }: {
  onChange: (value: UploadedMedia | undefined) => void;
  id: string | number;
  value?: { name?: string; data?: string } | null;
}) => {
  const { t } = useTranslation('game');
  const handleSoundChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readMediaFile(file).then(onChange);
  }, [onChange]);

  return (
    <div>
      <Input
        type="file"
        accept="audio/*"
        onChange={handleSoundChange}
        className="hidden"
        id={`sound-upload-${id}`}
      />
      <Dropzone htmlFor={`sound-upload-${id}`}>
        {value ? (
          <div className="w-full" onClick={(e) => e.preventDefault()}>
            <AudioPlayer src={value.data} className="w-full" />
            <div className="flex items-center justify-between gap-2 mt-2">
              <Meta as="p" className="truncate">{value.name}</Meta>
              <Tip tip={t(($) => $.game.utilityComponents.removeSound)}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); onChange(undefined); }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </Tip>
            </div>
          </div>
        ) : (
          <>
            <Music className="mr-2" />
            <span>{t(($) => $.game.utilityComponents.addSound)}</span>
          </>
        )}
      </Dropzone>
    </div>
  );
};

export const ModelUpload = ({ model, onModelChange, uniqueId }: {
  model?: Partial<MediaAsset> | null;
  onModelChange: (model: UploadedMedia | undefined) => void;
  uniqueId: string | number;
}) => {
  const { t } = useTranslation('game');
  const [isModelViewerOpen, setIsModelViewerOpen] = useState(false);

  const handleModelChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readMediaFile(file).then(onModelChange);
  };

  return (
    <div className="space-y-2">
      {model ? (
        <div className="flex items-center space-x-2">
          <span className="truncate">{model.name ?? t(($) => $.game.utilityComponents.modelFallbackName)}</span>
          <Dialog open={isModelViewerOpen} onOpenChange={setIsModelViewerOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">{t(($) => $.game.utilityComponents.viewModel)}</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>{t(($) => $.game.utilityComponents.modelViewerTitle)}</DialogTitle>
              <DialogDescription className="sr-only">{t(($) => $.game.utilityComponents.modelViewerDescription)}</DialogDescription>
              </DialogHeader>
              <ModelViewer model={model} modelType={resolveModelType(model)} />
            </DialogContent>
          </Dialog>
          <Tip tip={t(($) => $.game.utilityComponents.removeModel)}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onModelChange(undefined)}
            >
              <X className="h-4 w-4" />
            </Button>
          </Tip>
        </div>
      ) : (
        <div>
          <Input
            type="file"
            accept=".glb,.gltf,.fbx,.obj"
            onChange={handleModelChange}
            className="hidden"
            id={`model-upload-${uniqueId}`}
          />
          <Dropzone htmlFor={`model-upload-${uniqueId}`}>
            <LucideBox className="mr-2" />
            <span>{t(($) => $.game.utilityComponents.addModel)}</span>
          </Dropzone>
        </div>
      )}
    </div>
  );
};
