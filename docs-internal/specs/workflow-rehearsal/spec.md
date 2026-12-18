# Spec: Workflow Rehearsal

Status: in-progress

## Problem Statement

The ticket workflow has no dry-run mode. This effort runs one tiny real ticket through `/implement`, gates, review, prepare and landing, so the session can report where its instructions are unclear, conflicting, repeated or wasteful. The landing is reverted afterwards and this spec closes as `wontfix`.

## Solution

One ticket shortens the header comment of `src/lib/uuid.ts` to one line. The code does not change.

## Rulings

- Q1: The change is real but disposable. A revert commit removes it after the audit.
- Q2: The ticket's effort line is `high` so the review step runs both review agents, whatever the diff size.
- Q3: No changelog entry: nothing a player or author sees changes.
- Q4: This effort has no spec session. The ticket session decides intent questions from the ticket and logs each one.
- Q5: Ticket 02 reruns the rehearsal on a low fan-in file after the first run's fixes, and checks them.
