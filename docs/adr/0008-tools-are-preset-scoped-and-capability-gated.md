# ADR-0008 — Tools are defined in settings, enabled per prompt preset, and go only to endpoints known to support them

**Date:** 2026-09-25

## Context

The AI can call a Tool during a request to get information it lacks, such as an entity's full entry. Our probes showed tool calling works on some models (MeroMero) and not others. A hosted endpoint rejects any request that carries tools with an HTTP 400 when its server runs without tool calling.

## Decision

- **A player's Tool is defined once in settings and enabled per prompt preset.** World Tools follow their own rules ([ADR-0013](0013-world-tools-ship-in-worlds.md)).
- **Tools are sent only to an endpoint and model known to support them.** Support comes from the server's capability list (LM Studio `tool_use`, Ollama `tools`). Where there is no list, a one-time probe answers it, bundled with the reasoning probe. An LM Studio model without the `tool_use` flag gets no tools.
- **There is no runtime fallback.** A request to an unsupported endpoint carries no tools, and the prompt text is unchanged. A prompt written for tools then sends summaries only. The Tools tab says so.

## Consequences

- A preset that relies on a Tool degrades on an endpoint without tool support. Choosing that preset for that endpoint is the player's call.

## Alternatives rejected

**Retry without tools on rejection:** keeps every turn working, but costs a failed request per turn and hides the unsupported endpoint from the player.
