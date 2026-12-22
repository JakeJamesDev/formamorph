import { useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { toastError } from "@/lib/linkToast";
import { ImagePlus, Megaphone, Move, Plus, Save, Trophy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ColorPicker } from "@/components/ui/color-picker";
import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time-field";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Hint, Meta } from "@/components/ui/typography";
import PromptField from "@/components/prompt/PromptField";
import { plainVocabulary } from "@/lib/chipVocabulary";
import { EventPosterBand } from "@/components/events/EventPosterBand";
import { PosterPositionDialog } from "@/components/events/PosterPositionDialog";
import { useResetOnOpen } from "@/lib/useResetOnOpen";
import { fromLocalInputValue, toLocalInputValue } from "@/lib/adminEvents";
import { eventState } from "@/lib/serverEvents";
import { parseServerDate } from "@/lib/serverDate";
import { parsePosterColor, parsePosterPlacement } from "@/lib/posterStyle";
import { IMAGE_UPLOAD_ACCEPT } from "@/lib/avatar";
import { filesFrom } from "@/lib/importFiles";
import EventService from "@/services/EventService";
import type { PosterPlacement, ServerEvent, ServerEventDraft, ServerEventType } from "@/types";

/** Mirrors the server's caps, so the counters and the field limits agree with what it will accept. */
const TITLE_MAX = 120;
const BANNER_MAX = 280;
const BODY_MAX = 4000;

/** The largest artwork the server will take. Matches its own cap, so the refusal happens before the upload. */
const POSTER_MAX_BYTES = 2 * 1024 * 1024;

/** Where the color picker starts before an organizer has chosen anything — the app's own info blue. */
const COLOR_PICKER_START = '#3b82f6';

interface EventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The event being rewritten; absent schedules a new one. */
  editing?: ServerEvent | null;
  /** Called after a successful save, so the list behind can pick the change up. */
  onSaved?: () => void;
}

/**
 * The one form both event types are authored in.
 *
 * A contest and an announcement are the same thing told twice — a title, a line for the banner, a body
 * to acknowledge and a window — so they share a form rather than a form each, and the type picker is a
 * full-width strip above the fields instead of a control hidden among them. The broadcast composer is
 * left alone: what goes out when this starts is written by the server from these fields.
 *
 * The prose fields are the same markdown editor world prose is written in, and the poster band is
 * composed live under them, so what an organizer writes and styles is what players are shown.
 *
 * Only what the server would refuse is withheld: an event's type never changes, a started event's
 * start cannot move, and a passed end cannot either. All are shown as read-only rather than as absent fields, because the value is
 * still what an admin came to check.
 */
export function EventFormDialog({ open, onOpenChange, editing = null, onSaved }: EventFormDialogProps) {
  const [type, setType] = useState<ServerEventType>('contest');
  const [title, setTitle] = useState('');
  const [bannerText, setBannerText] = useState('');
  const [body, setBody] = useState('');
  const [rulesText, setRulesText] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [saving, setSaving] = useState(false);
  // Decided at open, so an end the admin already changed is never silently dropped.
  const [endPassed, setEndPassed] = useState(false);
  // The band: the chosen color, whatever artwork the server already holds, and the picked replacement.
  // `imageChanged` is what tells "left alone" from "cleared" on an edit, which the two nulls cannot.
  const [posterColor, setPosterColor] = useState<string | null>(null);
  const [storedImage, setStoredImage] = useState<string | null>(null);
  const [pickedImage, setPickedImage] = useState<string | null>(null);
  const [imageChanged, setImageChanged] = useState(false);
  // Where the organizer framed the artwork, and whether the positioning dialog is up. The framing is
  // edited there rather than on the form's own preview — a crop surface inside a scrolling form takes
  // its scroll gestures — so the preview here stays inert and only ever shows the committed choice.
  const [posterPlacement, setPosterPlacement] = useState<PosterPlacement | null>(null);
  const [positioning, setPositioning] = useState(false);
  const filePicker = useRef<HTMLInputElement | null>(null);

  // No placeholders in an event: a `{{ph…}}` an organizer types stays inert text, exactly as it reads.
  const plainVocab = useMemo(() => plainVocabulary(), []);

  // Reset on open rather than on close: the dialog is still on screen while it fades out, and blanking
  // the fields in the close handler shows the reader an empty form for those frames.
  useResetOnOpen(open, () => {
    setType((editing?.type === 'announcement' ? 'announcement' : 'contest'));
    setTitle(editing?.title ?? '');
    setBannerText(editing?.bannerText ?? '');
    setBody(editing?.body ?? '');
    setRulesText(editing?.rulesText ?? '');
    setStartsAt(toLocalInputValue(editing?.startsAt));
    setEndsAt(toLocalInputValue(editing?.endsAt));
    const storedEnd = editing ? parseServerDate(editing.endsAt) : null;
    setEndPassed(storedEnd !== null && storedEnd.getTime() <= Date.now());
    setPosterColor(parsePosterColor(editing?.posterColor));
    setStoredImage(editing?.posterImageUrl ?? null);
    setPickedImage(null);
    setImageChanged(false);
    // Read through the parser, exactly as the color beside it is: a framing outside its ranges held in
    // form state would be sent straight back, and the save refused over a field nobody touched.
    setPosterPlacement(parsePosterPlacement(editing?.posterPlacement));
    setPositioning(false);
    setSaving(false);
  });

  const isContest = type === 'contest';
  const started = editing ? eventState(editing) !== 'scheduled' : false;
  const previewImage = pickedImage ?? storedImage;

  /** Read the picked file as the data URI the server stores it from. */
  const takeImage = (file: File | null | undefined) => {
    if (!file) return;
    if (file.size > POSTER_MAX_BYTES) return toast.error('That image is larger than 2MB');

    const reader = new FileReader();
    reader.onload = () => {
      setPickedImage(String(reader.result));
      setImageChanged(true);
      // A framing chosen for one picture would crop a different one somewhere nobody meant — and the
      // positioning dialog opens straight onto the fresh pick, the way the avatar's crop does.
      setPosterPlacement(null);
      setPositioning(true);
    };
    reader.onerror = () => toastError(reader.error, { headline: 'That image could not be read' });
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setPickedImage(null);
    setStoredImage(null);
    setImageChanged(true);
    // Nothing left to frame, and a transform left behind would misplace whatever is uploaded next.
    setPosterPlacement(null);
    setPositioning(false);
  };

  const handleSave = async () => {
    const start = fromLocalInputValue(startsAt);
    const end = fromLocalInputValue(endsAt);

    if (!title.trim()) return toast.error('A title is required');
    if (!bannerText.trim()) return toast.error('Banner text is required');
    if (!body.trim()) return toast.error('Details are required');
    if (!start || !end) return toast.error('A start and an end are required');
    // A passed end isn't sent, and its minute can match the start's after a "close now".
    if (!endPassed && new Date(end) <= new Date(start)) return toast.error('The end has to come after the start');

    const authored = {
      type,
      title: title.trim(),
      bannerText: bannerText.trim(),
      body: body.trim(),
      rulesText: isContest ? rulesText.trim() || null : null,
      posterColor,
      // Sent whether or not the artwork moved: nudging the framing of a stored image must not mean
      // re-uploading it, and the server reads the two keys independently.
      posterPlacement,
    };
    // The image is sent only when it changed: an edit that never opened the picker must keep the stored
    // file, and sending null for "unchanged" would delete it.
    const styled = imageChanged ? { ...authored, posterImage: pickedImage } : authored;
    // A fixed start or end is left out. An edit reads the keys it is given, so omitting them keeps a
    // banner typo fix from being refused for changing a date.
    const draft: Partial<ServerEventDraft> = {
      ...styled,
      ...(started ? {} : { startsAt: start }),
      ...(endPassed ? {} : { endsAt: end }),
    };

    setSaving(true);
    try {
      if (editing) {
        await EventService.update(editing.id, draft);
        toast.success('Event saved');
      } else {
        await EventService.create({ ...authored, posterImage: pickedImage, startsAt: start, endsAt: end });
        toast.success('Event scheduled');
      }

      onSaved?.();
      onOpenChange(false);
    } catch (error) {
      toastError(error, 'Failed to save the event');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px] max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit Event' : 'New Event'}</DialogTitle>
          <DialogDescription>
            Shows every player a banner and an announcement while the event runs. When it starts, a pinned
            broadcast goes out, written from the title and banner text. You can edit that broadcast under
            <strong>Broadcasts</strong>.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="space-y-4 py-2">
            {/* The same full-width strip the Feedback tab's branches use: two things of equal weight, not
                a setting with a default. An edit says which one this is instead of offering the choice —
                the type decides what a client unlocks, and it is already out in a broadcast by the time
                anyone could want it changed. */}
            {editing ? (
              <div className="flex items-center gap-2 text-label font-medium">
                {isContest
                  ? <><Trophy className="h-4 w-4 text-warning" aria-hidden /> Contest</>
                  : <><Megaphone className="h-4 w-4 text-info" aria-hidden /> Announcement</>}
              </div>
            ) : (
              <Tabs value={type} onValueChange={(value) => setType(value as ServerEventType)}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="contest">
                    <Trophy className="mr-2 h-4 w-4" aria-hidden /> Contest
                  </TabsTrigger>
                  <TabsTrigger value="announcement">
                    <Megaphone className="mr-2 h-4 w-4" aria-hidden /> Announcement
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            )}

            <div className="space-y-2">
              <Label htmlFor="eventTitle">Title</Label>
              <Input
                id="eventTitle"
                value={title}
                maxLength={TITLE_MAX}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isContest ? 'Autumn Hauntings Contest' : 'Update Preview'}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="eventBanner">Banner Text</Label>
              <Hint>Shows on the main menu and in Community Creations while the event runs</Hint>
              <Input
                id="eventBanner"
                value={bannerText}
                maxLength={BANNER_MAX}
                onChange={(e) => setBannerText(e.target.value)}
                placeholder="One line for the banner"
              />
            </div>

            {/* Players read these rendered, so they are authored the way the world editor's prose is —
                the same toolbar, the same Preview tab. Lexical renders a div, so the caption names the
                field through `ariaLabel` rather than `htmlFor`. */}
            <div className="space-y-2">
              <PromptField
                value={body}
                onChange={(next) => setBody(next.slice(0, BODY_MAX))}
                vocabulary={plainVocab}
                markdown
                ariaLabel="Details"
                label="Details"
                labelAside={<Meta>{body.length} / {BODY_MAX}</Meta>}
                placeholder="What players read in the announcement they acknowledge"
                className="h-[300px]"
              />
            </div>

            {isContest && (
              <div className="space-y-2">
                <PromptField
                  value={rulesText}
                  onChange={(next) => setRulesText(next.slice(0, BODY_MAX))}
                  vocabulary={plainVocab}
                  markdown
                  ariaLabel="Rules"
                  label="Rules"
                  hint="Shows where authors enter the contest and where players browse its entries"
                  placeholder="What entrants agree to"
                  className="h-[260px]"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label>Poster</Label>
              <Hint>
                A color and an image are optional. Without them, the event uses the default band. Images
                can be up to 2MB.
                {previewImage && <> <strong>Reposition</strong> sets which part of the image the band shows.</>}
              </Hint>
              <div className="flex flex-wrap items-center gap-2">
                <ColorPicker
                  aria-label="Poster color"
                  value={posterColor ?? COLOR_PICKER_START}
                  onChange={(hex) => setPosterColor(parsePosterColor(hex))}
                />
                <Button variant="outline" size="sm" disabled={!posterColor} onClick={() => setPosterColor(null)}>
                  Default Color
                </Button>
                <Button variant="outline" size="sm" onClick={() => filePicker.current?.click()}>
                  <ImagePlus className="mr-2 h-4 w-4" aria-hidden /> Upload Image
                </Button>
                <Button variant="outline" size="sm" disabled={!previewImage} onClick={clearImage}>
                  Remove Image
                </Button>
                {/* Only alongside artwork. Reopens the positioning dialog a fresh pick opens by itself,
                    so a bad crop on an event edited later is a ten-second fix without re-uploading. */}
                {previewImage && (
                  <Button variant="outline" size="sm" onClick={() => setPositioning(true)}>
                    <Move className="mr-2 h-4 w-4" aria-hidden /> Reposition
                  </Button>
                )}
                <input
                  ref={filePicker}
                  type="file"
                  accept={IMAGE_UPLOAD_ACCEPT}
                  aria-label="Poster image"
                  className="hidden"
                  onChange={(e) => takeImage(filesFrom(e)[0])}
                />
              </div>

              {/* The same band players are shown, composed from what is in the form right now. Inert by
                  design: the framing is edited in its own dialog, so scrolling past this preview can
                  never nudge the picture or highlight its text. */}
              <div className="overflow-hidden rounded-lg border" data-testid="poster-preview">
                <EventPosterBand
                  event={{
                    posterColor,
                    posterImageUrl: previewImage,
                    posterPlacement,
                    startsAt,
                    endsAt,
                  }}
                  icon={isContest ? Trophy : Megaphone}
                  eyebrow={isContest ? 'A Contest Has Started' : 'An Announcement'}
                  title={<div className="text-display font-semibold text-balance">{title || 'Your event title'}</div>}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="eventStarts">Starts</Label>
                {started && (
                  <Hint>The event has started, so its start can’t change</Hint>
                )}
                <DateTimeField id="eventStarts" label="Starts" value={startsAt} onChange={setStartsAt} readOnly={started} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="eventEnds">Ends</Label>
                {endPassed && (
                  <Hint>The end has passed, so it can’t change</Hint>
                )}
                <DateTimeField id="eventEnds" label="Ends" value={endsAt} onChange={setEndsAt} readOnly={endPassed} />
              </div>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>
            {editing
              ? <><Save className="mr-2 h-4 w-4" aria-hidden /> Save Event</>
              : <><Plus className="mr-2 h-4 w-4" aria-hidden /> Create Event</>}
          </Button>
        </DialogFooter>

        {/* The crop surface, avatar-style: opened by a fresh pick and by Reposition, its body is the
            same band composed from the form's values with the framing being tried. */}
        <PosterPositionDialog
          open={positioning}
          onOpenChange={setPositioning}
          imageUrl={previewImage}
          placement={posterPlacement}
          onSave={setPosterPlacement}
        >
          {(draft) => (
            <EventPosterBand
              event={{
                posterColor,
                posterImageUrl: previewImage,
                posterPlacement: draft,
                startsAt,
                endsAt,
              }}
              icon={isContest ? Trophy : Megaphone}
              eyebrow={isContest ? 'A Contest Has Started' : 'An Announcement'}
              title={<div className="text-display font-semibold text-balance">{title || 'Your event title'}</div>}
            />
          )}
        </PosterPositionDialog>
      </DialogContent>
    </Dialog>
  );
}
