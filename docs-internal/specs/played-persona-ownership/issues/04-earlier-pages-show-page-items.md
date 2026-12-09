# 04: Earlier Pages Show That Page's Items

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet: the viewed page's item instances already exist in the gameplay context and other views read them; the GamePanels harness checks the result.

## What to build

On an earlier page, the Inventory panel, the Money list and the Equipped section show that page's items and money, as the stats beside them already do (Q6). This answers currency ticket 03's open question.

- Read the viewed page's item instances; the live page reads the same values it does today.
- Actions that change items stay disabled or unavailable on an earlier page as today.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [x] On an earlier page with different items, Inventory, Money and Equipped show that page's items; a GamePanels harness test reads them. (`Earlier pages` cases in `GamePanels.inventoryHere.test.tsx`)
- [x] On the current page the views are unchanged. (`shows the current items and money on the current page`)
- [x] Each new test fails with the fix reverted. (reverted the four read sites; both page-1 tests went red)

## Landed

**Not verified:**
- The Equipped test renders `EntityEquipped` for a non-played entity. The played persona's own Equipped section on a past page reads the same variable but has no test of its own.
- No live-preview check of a real earlier page.

**For you:**
- Page back in a save where you bought or equipped something: Inventory, Money and Equipped should match that page.
- The trait-gate world in `GamePanels` now reads the viewed page's items too, as `useInPlayWorld` does. Check an item-gated trait on an earlier page.
