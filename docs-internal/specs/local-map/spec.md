# Spec: Local Map and Background Crossfade

Status: ready-for-agent
Status note: 2026-12-20, tickets 01–05 closed at ad376276e; reopened the same day for Q25–Q29 (list travel moves the map, right and middle drag). Earlier close: Review: 1 blocking gap fixed in ticket 05, spec text corrected. 2 gaps deferred to the backlog. Closed red: selectionReplay.test.mjs and statCodeExecutor.preludeCost.test.ts failed under load and pass alone.
Spec session: local-map — spec

## Problem Statement

The Location tab names the player's place and lists its **Connected Locations** as plain text. To see where a path leads, or to travel, the player opens the Change Location dialog, finds their place on the full **Map**, clicks, and returns to the story. The author's layout, which says the most about where things are, stays behind that dialog.

When the player does travel, the location background swaps in one frame. Every other scene change in the game moves; this one cuts.

## Solution

**Local Map.** A small **Map** sits in the Location tab. It shows the player's place and the places its **Connections** lead to, in the author's layout, at a size where names read. A click travels. The camera then holds still until the turn commits, so a second click in the same spot never sends the player somewhere else. The Connected Locations list moves directly under it and travels too. A drag pans the map to look further; a sent turn, a move or Recenter brings the view back.

**Background Crossfade.** The location background fades from the old image to the new one over 600 ms, whatever caused the change.

The two parts share no code and can land in either order.

## Rulings

- **Q1.** The crossfade runs on every location change, on an image change in the same place, and on paging through turns. The first background of an opened game appears at once.
- **Q2.** The style is a crossfade.
- **Q3.** It takes 600 ms. With reduced motion it changes at once.
- **Q4.** Recenter is an icon button beside **Current Location**. It is always there, and disabled when the camera already frames the player's place.
- **Q5.** A Connected Location outside the view is reached through the list, which is clickable.
- **Q6.** A place with no Connections frames its parent and siblings.
- **Q7.** The Local Map shows the full Map's entity badges, by the same rules.
- **Q8.** On a past turn the Local Map frames that turn's place, dimmed, with no travel. It draws no entity badges there, because the roster is the present one.
- **Q9.** The list holds its rows with the camera, until the commit or Recenter. The row the player traveled to is marked as here.
- **Q10.** On mobile the smallest zoom is higher, so a location box is about 40 px tall.
- **Q11.** The framing rule is the player's place plus its Connected Locations. The prototype ruled out the immediate parent and the outermost parent (see Further Notes).
- **Q12.** The map is tall on mobile and short everywhere else.
- **Q13.** A click on the Local Map travels. The camera moves on the commit, not on the click.
- **Q14.** The Local Map pans. It does not zoom: the framing rule sets the zoom, and the wheel keeps scrolling the panel. This replaces "No pan and no zoom".
- **Q15.** On desktop, a mouse drag pans. A drag that ends on a location does not travel.
- **Q16.** On touch, a two-finger drag pans. A one-finger drag scrolls the tab as before.
- **Q17.** Every event that re-anchors the camera also clears a pan. Travel from the map keeps both the hold and the pan.
- **Q18.** A pan stops at the box around every location, plus a margin of about half the map's size.
- **Q19.** Recenter is enabled after a pan, even when the anchor is the player's place, and glides back.
- **Q20.** A past turn's map pans too. Paging to another turn clears the pan.
- **Q21.** A re-anchor during a drag waits for the release, then glides.
- **Q22.** Desktop shows a grab cursor over the map. The How to Play page names both gestures. No hint in the game.
- **Q23.** The list keeps the anchor's Connections. A pan never changes it. Q5 stands.
- **Q24.** No keyboard panning. The list and the location buttons already reach every place.
- **Q25.** Travel from the list moves the map, not the list. The map glides to the new place and clears any pan. The list stays held until the turn lands. Travel from the map still holds both. This replaces Q17 for the list.
- **Q26.** Recenter Map stays enabled while the list is held, even when the map already frames the player's place. It re-anchors the list too.
- **Q27.** A right drag pans. The context menu never opens over the map, also on a right click that does not move.
- **Q28.** A middle drag pans. A middle press over the map starts no autoscroll and no paste.
- **Q29.** A drag pressed with two buttons is one drag. It ends only when every button is up. A right or middle press never travels.

## User Stories

### Local Map

1. As a player, I want a small map in the Location tab, so that I see where I am without opening a dialog.
2. As a player, I want it centered on my place and its Connected Locations, so that I see where I can go next.
3. As a player, I want location names I can read at the panel's width, so that the map is useful at a glance.
4. As a player, I want the author's layout, arrows and Map Background, so that the small map and the full Map agree.
5. As a player, I want my place marked, so that I find myself at once.
6. As a player, I want to click a location to travel there, so that travel takes one click.
7. As a player, I want the camera to stay still when I travel, so that a double click never sends me to a second place.
8. As a player, I want the camera to move to my new place when the turn commits, so that the map is ready for my next choice.
9. As a player, I want a Recenter button, so that I can travel on past the edge of the view before the turn commits.
10. As a player, I want Recenter always in the same spot, so that it never covers a location or moves other controls.
11. As a player, I want the map to follow at once when I travel from the Change Location dialog, so that it never shows an old place by surprise.
12. As a player, I want the map to follow at once when I undo a move, rewind or load a save.
13. As a player, I want the Connected Locations list to travel on a click, so that I reach places outside the view.
14. As a player, I want the list to keep its rows after I travel, so that a second click on the same row does nothing.
15. As a player, I want the row I traveled to marked as here, so that I know the click worked.
16. As a player in a place with no Connections, I want its parent and siblings in view, so that the map still shows somewhere to go.
17. As a player, I want a locked location to show its lock and refuse the click, so that the Local Map follows the same gate as the full Map.
18. As a player, I want to see why a location is locked, so that I know what opens it.
19. As a player, I want the entity badges, so that I see who is nearby.
20. As a player, I want strangers shown by the full Map's rules, so that the small map never gives a name away.
21. As a player on a past turn, I want that turn's place framed and travel blocked, so that history reads correctly.
22. As a player, I want travel blocked while a turn runs, as it is today.
23. As a player, I want a trip from the Local Map listed in Since Last Turn, so that I can hide or undo it.
24. As a player, I want the page to scroll when my wheel or finger passes over the map, so that the map never traps the scroll.
25. As a player of a one-location world, I want no map, so that the tab shows nothing useless.
26. As a player of a world with no arranged canvas, I want the map to work on the fallback layout.
27. As a mobile player, I want a taller map with larger boxes, so that I can tap the right one.
28. As a keyboard player, I want to reach and activate locations and list rows, so that I can travel without a mouse.
29. As a screen reader user, I want each location and row named, with my place announced as current.
30. As a player with reduced motion, I want the camera to jump, so that nothing slides.
31. As a player, I want **Current Location** to keep opening the Change Location dialog, so that the full Map stays one click away.
32. As a world author in the World Editor's In Game view, I want the Location tab to stay as it is, so that a preview with no running game offers no travel.

### Background Crossfade

33. As a player, I want the background to fade to the new place when I travel, so that the move feels like a move.
34. As a player, I want the same fade when the AI, a script, a followed character, an undo or a rewind moves me, so that every move looks alike.
35. As a player, I want the fade when I step through a place's images, or a script or rule switches one.
36. As a player paging through turns, I want the fade to run straight to the newest image, so that fast paging never queues old scenes.
37. As a player who travels again during a fade, I want it to continue from what is on screen, so that nothing flashes.
38. As a player with reduced motion, I want the background to change at once.
39. As a player with the location background turned off, I want no image work at all.
40. As a player opening a game, I want the first background there at once.
41. As a player with weather on, I want the weather's mask to belong to the image it was drawn for, so that rain never falls through the old room's shape.
42. As a world author with Layered Images, I want my Layers to keep their own transitions inside one image, so that a rain Layer fades as I tuned it.
43. As a player, I want typing and streaming to stay as smooth as before, so that the fade costs nothing at rest.

### Local Map Panning

44. As a player, I want to drag the Local Map, so that I can look past what the frame shows.
45. As a player, I want a drag that ends on a location to leave me where I am, so that looking around never moves me.
46. As a player, I want the wheel over the map to keep scrolling the panel, so that the tab scrolls the same everywhere.
47. As a player on a phone, I want two fingers to pan the map and one finger to scroll the tab, so that the tall map never traps my scroll.
48. As a player, I want the pan to stop near the edge of the world, so that I never lose the map in empty space.
49. As a player who panned away, I want Recenter to bring the view back to my place, so that I don't need to wait for a turn.
50. As a player, I want a sent turn, a move and a loaded save to bring the view back to my place, so that the map shows where I am after the story moves on.
51. As a player who travels from the map after a pan, I want the view to stay where I panned it, so that the next place stays under the pointer.
52. As a player reading a past turn, I want to pan its map too, so that I can see where that turn happened.
53. As a player in the middle of a drag, I want the drag to keep control when a turn lands, so that the map never pulls away from my hand.
54. As a desktop player, I want a grab cursor over the map, so that I can tell it pans.
55. As a keyboard player, I want the list and the location buttons to reach every place, so that panning is never the only way to a place.
56. As a player who travels from the list, I want the map to move to my new place, so that I see where I went.
57. As a player who travels from the list, I want the rows to stay where they are, so that a second click never picks another row.
58. As a player whose list still shows the old place, I want Recenter Map to bring the list to my place, so that I don't need to wait for a turn.
59. As a player used to map tools, I want a right drag or a middle drag to pan the map, so that any mouse button works.
60. As a player, I want no context menu after a right drag, so that a pan never ends in a menu.
61. As a Windows player, I want a middle press on the map to start no autoscroll, so that the panel does not scroll while I pan.
62. As a player who presses a second button mid-drag, I want the drag to go on until I let go of both, so that the map never sticks to the pointer.

## Implementation Decisions

### Local Map

- **A second renderer, not a mode of the first.** The Local Map reuses the canvas mapping, the arrows, the Map Background, the lock mark, the entity roster and the travel-click test that the full Map uses. Shared node parts move out of the full Map where both need them. The full Map's behavior does not change.
- **Framing is a pure function** beside the canvas mapping: from the player's place, the locations, the Connections, the view size and a smallest zoom, to a viewport. It takes three steps:
  1. The framed set is the place plus the far ends of its outbound Connections. With none, it is the parent and siblings. A top-level place with no Connections uses the other top-level places.
  2. The zoom fits the set, between the smallest zoom and 0.9.
  3. An axis that does not fit at that zoom centers on the player's place and stays inside the set's bounds.
- **Smallest zoom:** 0.5 on desktop, which draws a box 26 px tall with names about 10.5 px. On mobile it is the zoom that draws a box 40 px tall. Names grow in canvas units as the zoom falls, up to the box's room, and wrap to two lines.
- **Height:** 200 px, or 340 px on mobile. Mobile is the game view's own test, not a new one.
- **Panning, no zoom** (Q14–Q24). The wheel and a one-finger touch drag stay the panel's scroll. A mouse drag and a two-finger touch drag pan. Zoom stays where the framing rule set it; a two-finger gesture never changes it.
- **Pan limits** are a pure function beside the framing rule: from the locations, the view size and the zoom, to the limits of the view. The limits are the box around every location, grown by half the view on each side.
- **A pan never reaches the hold.** The anchor hook does not learn about pans. Instead, each re-anchor event asks the camera to reframe, a landed turn at the same place included. Reframing on an anchor id alone would miss that case, because the id does not change. Travel from the map asks for no reframe.
- **A drag is not a click.** The full Map's press-to-click test decides whether a click that follows a drag travels.
- **Recenter's state** comes from the camera, not the anchor: it is disabled only when the camera shows the framed view of the player's place.
- **A reframe during a drag** waits for the drag to end, then glides. A pan sets no click guard; only a glide does.
- **The hold has two anchors** (Q25, Q26): the map's anchor and the list's anchor. Travel from the map holds both. Travel from the list holds the list's anchor and moves the map's anchor to the player's place, which counts a reframe. Every other row of the table below moves both. Recenter Map is disabled only when both anchors are the player's place and the map is not panned.
- **Every mouse button pans** (Q27–Q29), as on the full Map: the map blocks the context menu and cancels a press that is not the left button, so no autoscroll or paste starts. A drag ends when no button is down, not on the first release. Only a left click travels.
- **The hold.** The Local Map keeps one anchor, the place it frames, apart from the player's place:

  | Event | Anchor |
  |---|---|
  | Travel from the Local Map | Holds |
  | Travel from its list | Holds the list; moves the map to the player's place (Q25) |
  | A turn commits | Moves to the player's place |
  | Recenter | Moves to the player's place |
  | Any other change of the player's place (dialog, undo, rewind, load, script) | Moves to the player's place |
  | The tab opens | Starts at the player's place |
  | The viewed page changes | Moves to that turn's place |

  A turn that is stopped or fails before it commits leaves the anchor alone. A choices-only run is not a commit, and neither is a stat re-roll or a turn stopped after its narration. The signal is a runtime count raised only where a sent turn lands. A regenerate and a script turn send a turn, so their landing re-anchors. The snapshot list is not a signal, because a rewind and a regenerate keep its later entries. A save load re-anchors even when the place did not change, and a refused click starts no hold.
- **Clicks wait for the camera.** While it moves (350 ms), a click on the map or a list row does nothing.
- **A click on the player's own place does nothing.** It never reaches the **Action List**.
- **Travel goes through the existing listed travel action**, so Since Last Turn, undo and the weather report work as they do for the full Map. Every click asks the one travel gate (ADR-0018). Navigation rules never refuse it (ADR-0006).
- **The Location tab's order:** Current Location with Recenter beside it, the map, the Connected Locations list, the description. The description's length then never moves a control.
- **The list** shows the outbound Connections of the anchor, not of the player's place. A row shows here, or a lock with its line, as the Change Location list does. Rows keep one height. It stays hidden when the anchor has none.
- **Outside a running game** (the World Editor's In Game view) the tab gets no map, no Recenter, and a text list in today's form.
- **Naming.** "Local Map" is a glossary word for code and specs. Player-facing copy comes from the Writing Guide.

### Background Crossfade

- **The animation lives where the background is drawn, not where the player is moved.** This is how every cause shares one path. An undo, a rewind, a loaded save and a past page change the place without the change-location call, so an animation on that call would miss them. No caller asks for a fade or can skip one.
- **What counts as a change:** a different picture. Two pictures of one Layered Image are the same picture, so its Layers run their own transitions and no crossfade runs over them. Two places that show the same image do not fade.
- **The new image fades in over the old one**, which stays at full strength below until the fade ends and then unmounts. Fading both would show the theme color through the middle.
- **The fade starts when the new image has decoded.** Until then the old one stays.
- **Interrupted:** a newer picture fades in over what is on screen. An image that was still waiting to decode is dropped.
- **To or from no image**, the picture fades against the theme color.
- **The theme-colored fade over the image stays a separate layer** and does not animate.
- **At rest there is one image layer**, promoted as it is today. The compositor split is what keeps typing cheap, and it must hold during a fade too: only opacity animates.
- **The weather mask changes with its image.** The masked weather fades out and in with the crossfade, so one mask is never drawn over the other image. The weather foreground does not change.
- **First paint:** the opening place's background appears at once, however late it arrives. The default background that shows while there is no place yet also gives way at once. First paint ends when the opening place has shown its picture, or has none to show. So travel from an opening place with no art to one with art fades.
- **A save loaded over a running game** starts a new first paint, marked by the existing count of save loads. It covers only the loaded place's background, even when the place did not change. The next change after it fades.
- **Dev backdrop override** swaps as any other picture.

### Both

- No world, save or settings change. No prompt change.
- This replaces user story 12 of the Location Backdrop Layer spec, which asked for an immediate swap.

## Testing Decisions

A good test here checks what the player sees and where a click goes, never the component's own state. Each guard is proven by putting its bug back.

- **Framing function** (new pure seam, beside the canvas mapping's tests): Connections only; no Connections; top level with none; one far Connection; a set that fits; each axis clamped alone; the mobile zoom.
- **Location tab** (existing seam): the tab body's tests cover order, list rows, locks, the past turn and the form outside a game. The `GamePanels` harness covers the hold with real providers: travel, then a second click at the same place adds no second listed action; a commit, Recenter, an undo and a dialog move each re-anchor; a stopped turn does not. The full Map's tests already have the measuring stubs that xyflow needs in jsdom.
- **Location background** (existing component seam): an image change keeps the old image until the end; a second change mid-fade; reduced motion; first paint; two pictures of one Layered Image; no image; one layer at rest. Existing tests on compositor promotion and layer order stay as they are.
- **Every cause fades**, at the game view's backdrop: a player move, an AI move, a script move, an undo, and a past page each change the picture through the one component.
- **Playwright**, sampled per frame, because jsdom draws nothing: opacity rises with no frame showing the theme color; a double click on the Local Map lands once and the same box stays under the pointer; the wheel over the map scrolls the panel; phone-width taps. Prior art: the layer transition and entity view slide specs.
- **Typing cost** is measured once by hand with a large image, before and after, and recorded in the ticket. No timing assertion in CI.
- **List travel and every mouse button** (Q25–Q29) use the same three seams:
  - The anchor hook's tests: travel from the list moves the map's anchor and holds the list's anchor; travel from the map holds both; Recenter's state while the list is held.
  - The `GamePanels` harness: after a list click, the rows stay the same and the map marks the new place.
  - Playwright, following the full Map's tests: a right drag and a middle drag pan; neither press opens the context menu or starts autoscroll; a drag with two buttons pressed ends only when both are up; a right or middle press on a location never travels; a list click glides the map.
- **Panning** (Q14–Q24) uses the same three seams:
  - The pure pan-limit function, beside the framing tests: a world that fits the view, a wide world, a tall world, the mobile zoom.
  - The anchor hook's tests: each re-anchor event asks for a reframe, including a landed turn at the same place and Recenter at the player's place; travel from the map asks for none.
  - Playwright, because jsdom cannot drag: a drag pans and does not travel, also when it ends on a location; the wheel scrolls the panel; on touch, two fingers pan and one finger scrolls; the limits hold; Recenter is enabled after a pan and glides back; a turn that lands mid-drag waits for the release; a past turn pans.

## Out of Scope

- Zoom, keyboard panning or search on the Local Map.
- Names for out-of-view places at the map's edge.
- Any change to the full Map, the Change Location dialog or the Locations Canvas.
- A setting for either part, or an author-chosen transition per location.
- Directional or other transition styles.
- Fading ambient sound or music on a move.
- Travel rules, the AI router and prompts.

## Further Notes

**Panning and the map library (ticket 04).** The library cannot pan as Q15 and Q16 require. With its pan on, one finger pans and the tab's scroll is lost. With its pinch off, it drops any touch that starts with more than one finger. So the Local Map turns off the library's pan, zoom and wheel and does its own pointer handling. A mouse press is followed on the window, so a drag that leaves the map keeps panning. The pan threshold equals the click threshold, so a drag never also travels. The map blocks the browser's own image drag on the Map Background.

**Prototype.** Branch `prototype/location-minimap`, commit `1c2663d0e`. Start the `prototype-location-minimap` launch entry (port 5367) and open `?variant=A&height=short#dev?view=gameViewer&tab=location&fixture=bundled-emberwatch`.

- **Question:** which framing rule and height make a small clickable map useful in the Location tab?
- **Verdict:** Nearby (variant A), tall on mobile, short elsewhere.
- **Why not a parent:** seven of the eight bundled worlds hold every location under one root, one of them a single-location world. In Veilwood, framing the immediate or the outermost parent draws names at 4 px. Nearby draws them at about 10.5 px in Veilwood and Emberwatch.
- **Seen with real clicks:** travel holds the camera, a second click in the same spot does nothing, and Recenter and a simulated commit both move it.
- **Found there:** Recenter in the map's corner covered a location (Q4). The short map cut off a Connected Location in Veilwood (Q5).
- **Not tested there:** a real sent turn, mobile, the light theme, and everything decided after it: Q4 to Q10.

The prototype treats the end of any AI wait as the commit. The real one must use the turn's landing.
