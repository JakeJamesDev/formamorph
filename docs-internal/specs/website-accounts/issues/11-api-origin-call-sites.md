# 11: Read the API Origin from apiBase

Status: ready-for-agent
Source: backlog line 2026-12-01 (inventory.md, Adjacent findings), picked as a hold on release 3.10.0 on 2026-12-03.
Blocks: release 3.10.0
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: low

## What to build

`src/lib/apiBase.ts` owns the API origin, but 11 source call sites still read `WorldStorageService.API_URL`. Counted on 2026-12-03 at caddfefb4: `ManageUsersTab.tsx` (3), and one each in `RemoteWorldCard.tsx`, `RemoteWorldDetailsModal.tsx`, `EventPosterBand.tsx`, `useSupporterMascotListings.ts`, `PodiumDialog.tsx`, `fetchCatalogContent.ts`, `useDownloadCoordinator.ts` and `CommunityCreationsBrowser.tsx`. Each must read `API_BASE_URL`.

`AuthService.API_URL` readers are out of scope: the line named only `WorldStorageService`. Many test files mock `WorldStorageService` with their own `API_URL`. A test that reads a moved call site's URL must mock `@/lib/apiBase` or use the real origin.

## Acceptance criteria

- [ ] No source file outside the service reads `WorldStorageService.API_URL`. A grep shows zero.
- [ ] The service's `API_URL` field is gone, or stays only for its own calls.
- [ ] Every request URL is unchanged. Existing tests stay green.
- [ ] No changelog entry: players see no change.
