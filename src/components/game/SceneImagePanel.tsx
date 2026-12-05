import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { Dices, Loader2, Square, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import TagField from '@/components/prompt/TagField';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';

/**
 * A turn's scene job, under its narration: the draw status, the live frame while a render runs, and the tag
 * line the image came from, editable and re-rollable, so a bad draw can be corrected without touching the
 * story. The tag row stays available on a turn with no image yet, because re-rolling tags is the cheap way
 * to judge them (one small text request) and shouldn't cost a render.
 */
export const SceneImagePanel = ({
  hasImage,
  tags,
  ready,
  job,
  progress,
  preview,
  onGenerate,
  onRegenerateTags,
  onCancel,
}: {
  hasImage: boolean;
  /** The tag line the last image was drawn from; seeds the editable field. */
  tags: string;
  /** The viewed page holds a committed turn — without one there is nothing to tag or draw. */
  ready: boolean;
  /** Which half of the pipeline is running: the tag pass, the render, or nothing. */
  job: 'tags' | 'image' | null;
  /** 0..1 while the provider reports it; null for providers that don't. */
  progress: number | null;
  /** The provider's live in-progress frame, shown while it renders. */
  preview: string | null;
  /** Draw. A tag line means "use exactly this"; undefined draws the stored line. */
  onGenerate: (tags?: string) => void;
  /** Re-write the tag line from the narration without drawing anything. */
  onRegenerateTags: () => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation('play');
  const [draft, setDraft] = useState(tags);
  const [showTags, setShowTags] = useState(false);
  const busy = job !== null;

  // Adopt a freshly written line, but never overwrite an edit the player is in the middle of. A finished
  // re-roll is the exception: it was asked for, so it replaces the field — and it must key off the job
  // ending rather than the value changing, or a re-roll that happens to return the same line leaves the
  // field on whatever it held, which is exactly when it looks like nothing happened.
  const lastJob = useRef<'tags' | 'image' | null>(job);
  useEffect(() => {
    const finishedReroll = lastJob.current === 'tags' && job === null;
    lastJob.current = job;
    setDraft((prev) => (finishedReroll || !prev.trim() ? tags : prev));
  }, [job, tags]);

  if (!ready || (!hasImage && !busy && !tags)) return null;

  const edited = draft.trim() !== tags.trim();

  return (
    <div className="mt-3 flex flex-col gap-2 border border-border rounded-md p-2 bg-background/40">
      {busy && (
        <div className="flex items-center gap-2">
          {job === 'tags' || progress === null ? (
            <Meta className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              {job === 'tags' ? t(($) => $.play.sceneImage.writingTags) : t(($) => $.play.sceneImage.drawing)}
            </Meta>
          ) : (
            <>
              <Progress value={progress * 100} className="h-1.5 flex-1" />
              <Meta className="whitespace-nowrap">{t(($) => $.play.sceneImage.percent, { percent: Math.round(progress * 100) })}</Meta>
            </>
          )}
          <Tip tip={t(($) => $.play.sceneImage.stop)}>
            <Button variant="destructive" size="icon" className="h-7 w-7 shrink-0" onClick={onCancel}>
              <Square className="h-3.5 w-3.5" />
            </Button>
          </Tip>
        </div>
      )}

      {/* The finished image shows on the plate; the live frame shows here while the picture forms. */}
      {job === 'image' && preview && (
        <img src={preview} alt={t(($) => $.play.sceneImage.drawingAlt)} className="mx-auto max-h-72 rounded-md border opacity-90" />
      )}

      <div className="flex items-center justify-end">
        <Button variant="ghost" size="sm" className="text-meta" onClick={() => setShowTags((v) => !v)}>
          {showTags ? t(($) => $.play.sceneImage.hideTags) : t(($) => $.play.sceneImage.tags)}
        </Button>
      </div>

      {showTags && (
        <div className="flex flex-col gap-1">
          {/* The same Danbooru autocomplete the editor's Image Tags field uses — this is where tags get
              hand-fixed, so it is exactly where completion is worth having. */}
          <TagField
            value={draft}
            onChange={setDraft}
            ariaLabel={t(($) => $.play.sceneImage.tagsLabel)}
            placeholder={t(($) => $.play.sceneImage.tagsPlaceholder)}
          />
          <div className="flex items-center gap-2">
            {/* Re-rolling the tags costs one small text request and no render — the loop for judging whether
                the tags themselves are any good, before spending a picture on them. */}
            <Tip tip={t(($) => $.play.sceneImage.rerollTip)} labelsChild={false}>
              <Button variant="outline" size="sm" disabled={busy} onClick={onRegenerateTags}>
                <Dices className="h-4 w-4" /> {t(($) => $.play.sceneImage.reroll)}
              </Button>
            </Tip>
            {/* An edited line is drawn exactly as written; an untouched one redraws the stored line. */}
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => onGenerate(edited ? draft : undefined)}>
              <Sparkles className="h-4 w-4" /> {edited ? t(($) => $.play.sceneImage.drawTags) : t(($) => $.play.sceneImage.drawAgain)}
            </Button>
            {edited && (
              <Button variant="ghost" size="sm" onClick={() => setDraft(tags)}>{t(($) => $.play.sceneImage.revert)}</Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
