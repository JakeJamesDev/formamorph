# Spec: Community Download Progress

Status: done
Status note: Closed 2026-11-28. Tickets 01–02 landed, last landing 12c9aabf5 (server 5bd91fb, not deployed). Review clean. Gates: test green, lint red only in untracked worlds-wip/ files.

Both repos: the server states the size, the client reads it. Ticket 01 carries a `Repo:` line for the server half.

## Problem Statement

A Community Creations download always shows an indeterminate bar, even for a large world. The client already streams the body and reports a fraction when it knows the size. It never knows the size: the proxy in front of `api.formamorph.ai` compresses the response with gzip and drops `Content-Length`. A browser always asks for gzip, and a script cannot stop it.

Measured 2026-11-27 on `GET /api/worlds`: with `Accept-Encoding: gzip, br` the response has `Content-Encoding: gzip` and `Transfer-Encoding: chunked` and no length. Without it, `Content-Length` is present.

## Solution

The content route sends the uncompressed body size in its own header. The client divides the bytes it reads by that size. The reader gets the decompressed bytes, so the fraction is exact. Compression stays on.

## User Stories

1. As a player downloading a large world, I want a bar that fills, so that I know how long it will take.
2. As a player downloading a character or a dictionary, I want the same bar, so that every kind behaves the same.
3. As a player on an older server or behind a proxy that strips the header, I want the indeterminate bar as today, so that I never see a wrong bar.

## Implementation Decisions

**Rulings** (2026-11-28, from the user)

- Q1. Scope is the shared content route (`GET /api/worlds/:id/content`) only. Supporter-only installs and source downloads keep their current behavior.

**Server**

- `getWorldContent` serializes the body once, sets `X-Content-Size` to its byte length (`Buffer.byteLength`), and sends that string as JSON. The body bytes do not change.
- CORS adds `X-Content-Size` to `exposedHeaders`. A cross-origin fetch cannot read the header without it.
- Error responses do not carry the header.

**Client**

- `fetchCatalogContent` reads the size from `X-Content-Size`, then `Content-Length`, then reports `-1` as today. A value that is not a positive integer counts as missing.
- The fraction stays capped at 1.
- No UI change: the cards already draw a `Progress` bar for a fraction and `IndeterminateProgress` for `-1`.

**Deploy order**

- Either order is safe. An old client ignores the header. A new client against an old server falls back to `-1`.

## Out of Scope

- Supporter-only installs (`/supporter-content`, `src/lib/supporterContent/supporterContent.ts`), which fetch through `getJson` with no streaming.
- Source downloads (`/dependencies/:sourceId/content`, `WorldStorageService`).
- A size or MB readout beside the bar.
- Turning off compression at the proxy.

## Testing Decisions

- Server: a route test proves the header equals the byte length of the body it sent, with a multi-byte character in the content so a character count would fail. A CORS test proves the header is exposed.
- Client: `fetchCatalogContent` tests with a streamed body and no `Content-Length` prove a fraction from `X-Content-Size`, the fallback to `Content-Length`, and `-1` for a missing or junk value.
- Live check after deploy: a gzip request to a real listing's content returns `X-Content-Size`. Count the download that check adds.
