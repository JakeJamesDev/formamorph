import { ListFilter, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/Chip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tip } from "@/components/ui/tooltip";
import { TokenAutocomplete } from "@/components/TokenAutocomplete";
import {
  STATUS_FACET_LABELS, availableFacets, type StatusFacet,
} from "@/lib/communityStatusFacets";
import { TutorialPopover } from "@/components/TutorialPopover";
import type { TutorialEntry, TutorialNav } from "@/lib/tutorials";

interface CommunityFilterBarProps {
  authorFilter: string[];
  setAuthorFilter: (values: string[]) => void;
  tagFilter: string[];
  setTagFilter: (values: string[]) => void;
  tagMode: 'any' | 'all';
  setTagMode: (mode: 'any' | 'all') => void;
  statusFilter: StatusFacet[];
  toggleStatus: (facet: StatusFacet) => void;
  clearFilters: () => void;
  allAuthors: string[];
  allTags: string[];
  /** The Models filter, for the sections whose listings name models. Absent elsewhere. */
  models?: { filter: string[]; setFilter: (values: string[]) => void; options: string[] };
  /** Whether the reader has an account — the Liked and Mine facets need one, so without it they're absent
   *  rather than shown as controls that can only ever return nothing. */
  signedIn: boolean;
  /** Slotted in beside the filters: the separate Hidden popover. */
  children?: React.ReactNode;
  /** Sits centered on the row rather than after the filters — the collapsed event chips. */
  centered?: React.ReactNode;
  /** Sits at the far end of the row: the Updates first and Hidden Gems checkboxes. */
  trailing?: React.ReactNode;
  /** The filters tutorial, anchored to the Add Filter control when this bar is the one to carry it. */
  addFilterTutorial?: TutorialEntry | null;
  tutorialNav?: TutorialNav;
}

/**
 * Every applied narrowing in one row: status facets, authors, tags, and models as removable chips, with one
 * popover to add more.
 *
 * The chips are the state — an "Add filter" panel that closed on a filter the reader can't see is how a
 * grid ends up looking empty for no visible reason, and filters now survive a restart.
 */
export function CommunityFilterBar({
  authorFilter, setAuthorFilter, tagFilter, setTagFilter, tagMode, setTagMode,
  statusFilter, toggleStatus, clearFilters, allAuthors, allTags, models, signedIn, children,
  centered, trailing, addFilterTutorial, tutorialNav,
}: CommunityFilterBarProps) {
  const { t } = useTranslation('shared');
  const facets = availableFacets(signedIn);
  const modelFilter = models?.filter ?? [];
  const otherTagMode: CommunityFilterBarProps['tagMode'] = tagMode === 'any' ? 'all' : 'any';
  const activeCount = statusFilter.length + authorFilter.length + tagFilter.length + modelFilter.length;

  const addFilter = (
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="shrink-0 gap-1">
            <ListFilter className="h-4 w-4" />
            {t(($) => $.shared.community.filterBar.addFilter)}
          </Button>
        </PopoverTrigger>
        {/* Focus stays on the trigger: the first field inside opens its suggestion list on focus, which
            would arrive covering the panel it was opened to show. */}
        <PopoverContent
          portal={false}
          align="start"
          side="bottom"
          className="w-80 space-y-3"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="space-y-1">
            <span className="text-meta font-medium text-muted-foreground">{t(($) => $.shared.community.filterBar.status)}</span>
            <div className="grid grid-cols-2 gap-1">
              {facets.map((facet) => (
                <label key={facet} className="flex items-center gap-2 cursor-pointer text-label select-none">
                  <Checkbox
                    checked={statusFilter.includes(facet)}
                    onCheckedChange={() => toggleStatus(facet)}
                  />
                  {STATUS_FACET_LABELS[facet]}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-meta font-medium text-muted-foreground">{t(($) => $.shared.community.filterBar.authors)}</span>
            <TokenAutocomplete
              values={authorFilter}
              onChange={setAuthorFilter}
              options={allAuthors}
              placeholder={t(($) => $.shared.community.filterBar.addAuthor)}
              ariaLabel={t(($) => $.shared.community.filterBar.filterByAuthor)}
              openOnFocus
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-meta font-medium text-muted-foreground">{t(($) => $.shared.community.filterBar.tags)}</span>
              <Tip tip={t(($) => $.shared.community.filterBar.matchTip)} labelsChild={false}>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-meta"
                  onClick={() => setTagMode(otherTagMode)}
                >
                  {tagMode === 'any' ? t(($) => $.shared.community.filterBar.matchAny) : t(($) => $.shared.community.filterBar.matchAll)}
                </Button>
              </Tip>
            </div>
            <TokenAutocomplete
              values={tagFilter}
              onChange={setTagFilter}
              options={allTags}
              placeholder={t(($) => $.shared.community.filterBar.addTag)}
              ariaLabel={t(($) => $.shared.community.filterBar.filterByTag)}
              openOnFocus
            />
          </div>

          {models && (
            <div className="space-y-1">
              <span className="text-meta font-medium text-muted-foreground">{t(($) => $.shared.community.filterBar.models)}</span>
              <TokenAutocomplete
                values={models.filter}
                onChange={models.setFilter}
                options={models.options}
                placeholder={t(($) => $.shared.community.filterBar.addModel)}
                ariaLabel={t(($) => $.shared.community.filterBar.filterByModel)}
                openOnFocus
              />
            </div>
          )}
        </PopoverContent>
      </Popover>
  );

  const filters = (
    <>
      {/* The tutorial wraps the Add Filter popover rather than sitting inside it, the way the Hidden control's
          does: its own Popover would otherwise become the context the trigger binds to. The span carries the
          anchor, since a Popover root renders no element of its own. */}
      {addFilterTutorial && tutorialNav ? (
        <TutorialPopover entry={addFilterTutorial} nav={tutorialNav} align="start">
          <span className="inline-flex shrink-0">{addFilter}</span>
        </TutorialPopover>
      ) : addFilter}

      {/* Applied filters. Tags carry the any/all mode on the chip group so what "two tags" means is read
          off the row rather than remembered from the panel. */}
      {activeCount > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {statusFilter.map((facet) => (
            <Chip
              key={`status-${facet}`}
              label={STATUS_FACET_LABELS[facet]}
              removeLabel={STATUS_FACET_LABELS[facet]}
              className="border-primary/40 bg-primary/10 text-foreground"
              tip={t(($) => $.shared.community.filterBar.statusChipTip, { facet: STATUS_FACET_LABELS[facet] })}
              onRemove={() => toggleStatus(facet)}
            />
          ))}
          {authorFilter.map((author) => (
            <Chip
              key={`author-${author}`}
              label={t(($) => $.shared.community.filterBar.byAuthor, { author })}
              removeLabel={author}
              tip={t(($) => $.shared.community.filterBar.authorChipTip, { author })}
              onRemove={() => setAuthorFilter(authorFilter.filter((a) => a !== author))}
            />
          ))}
          {tagFilter.length > 0 && (
            <Tip tip={t(($) => $.shared.community.filterBar.matchTip)} labelsChild={false}>
              <button
                type="button"
                onClick={() => setTagMode(otherTagMode)}
                className="text-meta text-muted-foreground underline-offset-2 hover:underline"
              >
                {tagMode === 'any' ? t(($) => $.shared.community.filterBar.anyOf) : t(($) => $.shared.community.filterBar.allOf)}
              </button>
            </Tip>
          )}
          {tagFilter.map((tag) => (
            <Chip
              key={`tag-${tag}`}
              label={`#${tag}`}
              removeLabel={tag}
              tip={t(($) => $.shared.community.filterBar.tagChipTip, { tag })}
              onRemove={() => setTagFilter(tagFilter.filter((other) => other !== tag))}
            />
          ))}
          {modelFilter.map((model) => (
            <Chip
              key={`model-${model}`}
              label={t(($) => $.shared.community.filterBar.modelChip, { model })}
              removeLabel={model}
              tip={t(($) => $.shared.community.filterBar.modelChipTip, { model })}
              onRemove={() => models?.setFilter(modelFilter.filter((m) => m !== model))}
            />
          ))}
          <Button variant="ghost" size="sm" className="h-7 px-2 text-meta" onClick={clearFilters}>
            <RotateCcw className="h-3 w-3 mr-1" /> {t(($) => $.shared.community.filterBar.clear)}
          </Button>
        </div>
      )}

      {children}
    </>
  );

  // Nothing to center, so the row is one wrapping line and `trailing` is pushed to the end by margin.
  if (!centered) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {filters}
        {trailing && <div className="ml-auto shrink-0">{trailing}</div>}
      </div>
    );
  }

  // Three tracks so the middle one centers on the row itself, not on the space the sides happen to
  // leave: two `1fr` tracks are equal by definition, so the track between them is centered on the row.
  // The sides floor at their own min-content and the middle can shrink under its, so a long name in the
  // middle shrinks before the controls beside it do.
  return (
    <div className="grid grid-cols-[minmax(min-content,1fr)_minmax(0,auto)_minmax(min-content,1fr)] items-center gap-x-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">{filters}</div>
      <div className="flex min-w-0 justify-center">{centered}</div>
      <div className="flex min-w-0 justify-end">{trailing}</div>
    </div>
  );
}
