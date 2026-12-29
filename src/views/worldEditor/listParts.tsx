import { memo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import { Card, CardContent } from '@/components/ui/card';
import { ListDetail } from '@/components/ui/list-detail';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tip } from '@/components/ui/tooltip';
import { isSurfaceTarget, routeText, TARGET_ATTRIBUTE, type TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useElementSize } from '@/lib/useElementSize';
import { cn } from '@/lib/utils';
import WorldOverviewManager from '../../managers/WorldOverviewManager';
import { LOCATION_VIEWS, type LocationView } from '../locationViews';
import { RAIL_ROOM_PX } from '../worldEditorTabs';
import { BenchPanel } from './benchParts';
import { SaveStatusButton, SectionRail, SectionsBarPart } from './chromeParts';
import { DetailPanel } from './detailParts';
import { useEditorTabTables, useTabParts, useTabShape, useUnsplitParts } from './editorParts';
import { LibraryActions } from './tabs/LibraryActions';
import { splitTab } from './tabs/splitTabs';

/** The open tab's list, its toolbar and actions, and the layouts that hold the list. */

/** The Take Me There mark for a tab's search and add row. The registry says which tabs have one; Overview has no list. */
function listToolbarTarget(tab: string): TargetAttribute | undefined {
  // eslint-disable-next-line i18next/no-literal-string -- a surface route id, not text
  const surface = `worldEditor.${tab}`;
  return isSurfaceTarget(surface, 'list-toolbar') ? { [TARGET_ATTRIBUTE]: routeText(surface, 'list-toolbar') } : undefined;
}

/** The Locations toolbar's List/Canvas switch, icon buttons past the search box. */
function LocationViewToggle() {
  const { t } = useTranslation('editor');
  const locationView = useEditorView('locationView');
  const setLocationView = useEditorViewSetter('locationView');
  return (
    <ToggleGroup
      type="single"
      value={locationView}
      onValueChange={(v) => { if (v) setLocationView(v as LocationView); }}
      aria-label={t(($) => $.editor.worldEditor.locationsView)}
      className="flex-shrink-0"
    >
      {LOCATION_VIEWS.map((v) => (
        <Tip key={v.value} tip={v.label}>
          <ToggleGroupItem value={v.value} className="px-2">
            <v.icon className="h-4 w-4" />
          </ToggleGroupItem>
        </Tip>
      ))}
    </ToggleGroup>
  );
}

/** A tab with no list (Overview) renders no row. */
function ListToolbar() {
  const activeTab = useEditorView('activeTab');
  const split = splitTab(activeTab);
  if (split) return <split.Toolbar target={listToolbarTarget(activeTab)} />;
  return <UnsplitToolbar />;
}

function UnsplitToolbar() {
  const { list } = useTabParts();
  const activeTab = useEditorView('activeTab');
  if (!list) return null;
  const after = activeTab === 'locations' ? <LocationViewToggle /> : false;
  return <>{list.toolbar('', { after, target: listToolbarTarget(activeTab) })}</>;
}

/** The list, or the Overview's first form, with the unsplit adapters' confirm dialogs. */
function ListContent() {
  const split = splitTab(useEditorView('activeTab'));
  return (
    <>
      {split ? <split.List /> : <UnsplitList />}
      <HostDialogs />
    </>
  );
}

function UnsplitList() {
  const { list } = useTabParts();
  const activeTab = useEditorView('activeTab');
  return (
    <>
      {activeTab === 'overview' && <WorldOverviewManager />}
      <EditorRowDeselectProvider value={list?.onBack ?? null}>{list?.list}</EditorRowDeselectProvider>
    </>
  );
}

function HostDialogs() {
  return <>{useTabParts().dialogs}</>;
}

/** One panel per tab so every trigger's `aria-controls` resolves. Only the active tab has a body, so the
 *  rest render empty; `contents` keeps that body a direct flex child of its column. */
function TabPanels({ children }: { children?: ReactNode }) {
  const { visibleTabs } = useEditorTabTables();
  const activeTab = useEditorView('activeTab');
  return visibleTabs.map((tab) => (
    <TabsContent key={tab.value} value={tab.value} className="contents">
      {tab.value === activeTab && children ? <PanelErrorBoundary>{children}</PanelErrorBoundary> : null}
    </TabsContent>
  ));
}

/** The tab's own actions: the List Editor's, or Save to Library on the two tabs that act on a selected item. */
function TabActions() {
  const split = splitTab(useEditorView('activeTab'));
  if (split) return split.Actions ? <split.Actions /> : null;
  return <UnsplitActions />;
}

function UnsplitActions() {
  const { list, hasSelectedContent, selectedLinkable } = useTabParts();
  if (list?.listActions) return <>{list.listActions}</>;
  return hasSelectedContent ? <LibraryActions item={selectedLinkable} /> : null;
}

const footerRow = (actions: ReactNode) => <div className="p-3 border-t flex flex-wrap gap-2">{actions}</div>;

/** Desktop's world actions live in the app bar, so its footer draws only on a tab with actions of its own. */
export function DesktopFooterBody() {
  const split = splitTab(useEditorView('activeTab'));
  const parts = useUnsplitParts(split);
  if (split) return split.Actions ? footerRow(<split.Actions />) : null;
  return !parts?.list?.listActions && !parts?.hasSelectedContent ? null : footerRow(<UnsplitActions />);
}
export const DesktopFooter = memo(DesktopFooterBody);

/** Mobile has no app bar, so its footer keeps the world actions within thumb reach. On a wrap they stay right. */
export function MobileFooterBody() {
  return (
    <div className="p-3 border-t flex flex-wrap items-center gap-2">
      <TabActions />
      <div className="ml-auto flex items-center gap-2">
        <SaveStatusButton iconOnly />
      </div>
    </div>
  );
}
export const MobileFooter = memo(MobileFooterBody);

/** Desktop's list card: the rail, the list or the docked-in Bench, and the tab's actions. */
export function ListPaneBody() {
  const activeTab = useEditorView('activeTab');
  const setActiveTab = useEditorViewSetter('activeTab');
  const embedded = useEditorView('benchEmbedded');
  const { hasList, ownsSlot, back } = useTabShape();
  const [cardRef, cardSize] = useElementSize();
  const railAutoCollapsed = cardSize.width > 0 && cardSize.width < RAIL_ROOM_PX;
  return (
    <Card ref={cardRef} className="h-full flex flex-col">
      {/* The rail is the card's first column, full height; the tab root wraps it and the panels. */}
      <Tabs value={activeTab} onValueChange={setActiveTab} orientation="vertical" className="flex min-h-0 flex-1">
        <SectionRail autoCollapsed={railAutoCollapsed} />
        <div className="flex min-w-0 flex-1 flex-col">
          <CardContent className="flex-grow flex flex-col overflow-hidden p-3">
            {/* The embedded Bench replaces the list; the panels stay mounted empty so each rail tab controls one. */}
            {embedded ? (
              <>
                <div className="flex-grow min-h-0"><BenchPanel /></div>
                <TabPanels />
              </>
            ) : (
              <>
                <ListToolbar />
                {/* The tab's content is this list; the detail pane sits in its own panel outside the tab root. */}
                <TabPanels>
                  <div className={cn('flex-grow min-h-0', hasList && 'mt-4')} onClick={hasList && !ownsSlot ? back : undefined}>
                    {ownsSlot ? <ListContent /> : <ScrollArea landingRoom className="h-full"><ListContent /></ScrollArea>}
                  </div>
                </TabPanels>
              </>
            )}
          </CardContent>
          <DesktopFooter />
        </div>
      </Tabs>
    </Card>
  );
}
export const ListPane = memo(ListPaneBody);

/** The footer of mobile's pushed detail. */
function ListFooterActions() {
  return splitTab(useEditorView('activeTab')) ? null : <UnsplitDetailActions />;
}

function UnsplitDetailActions() {
  return <>{useTabParts().list?.footer}</>;
}

/** Mobile's holder of the list and the detail. A selection redraws it only when the detail opens or closes. */
export function MobileTabsBody() {
  const { t } = useTranslation('editor');
  const { visibleTabs } = useEditorTabTables();
  const activeTab = useEditorView('activeTab');
  const setActiveTab = useEditorViewSetter('activeTab');
  const { hasList, showDetail, ownsSlot, back } = useTabShape();
  // Mobile's pushed detail covers the toolbar's row too, so the detail gets the full height.
  const listRow = hasList && !showDetail;
  return (
    <Tabs
      value={activeTab}
      onValueChange={setActiveTab}
      orientation="vertical"
      activationMode="manual"
      className="flex-grow flex flex-col min-h-0"
    >
      <SectionsBarPart />
      <CardContent className="flex-grow flex flex-col overflow-hidden p-2">
        {listRow && <ListToolbar />}
        <TabPanels>
          {!hasList ? (
            // Overview isn't master-detail — stack its two forms.
            <ScrollArea landingRoom className="flex-grow min-h-0">
              <ListContent />
              <DetailPanel />
            </ScrollArea>
          ) : (
            <ListDetail
              className={listRow ? 'mt-4' : undefined}
              showDetail={showDetail}
              onBack={back}
              backLabel={visibleTabs.find((tab) => tab.value === activeTab)?.label ?? t(($) => $.editor.worldEditor.list)}
              scrollList={!ownsSlot}
              scrollDetail={false}
              list={<div className="h-full" onClick={ownsSlot ? undefined : back}><ListContent /></div>}
              detail={<DetailPanel frozen />}
              detailFooter={<ListFooterActions />}
            />
          )}
        </TabPanels>
      </CardContent>
    </Tabs>
  );
}
export const MobileTabs = memo(MobileTabsBody);
