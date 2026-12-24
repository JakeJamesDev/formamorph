# 09: Server Counts the Setup Steps

Status: ready-for-human
Base: bda54f4
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The offer totals and their tests are the example, and the table's shape does not change.

**What to build:** the server counts the setup steps and the Semantic Model notice beside the Formamorph AI offer, and reports them in a group of their own (Q4; spec, Totals). It must be deployed before a client sends them.

This ticket owns the names on the wire. Ticket 10 sends exactly these:

| Source | Steps |
|---|---|
| `desktop_setup` | `shown`, `download`, `later`, `demo_now`, `wait`, `play`, `browse` |
| `web_setup` | `shown`, `play`, `browse` |
| `semantic_setup` | `turned_off`, `failed` |
| `semantic_notice` | `shown`, `turned_off`, `kept`, `failed` |

A name is `<source>_<step>`. `web_setup` is the one-step setup on the web and Android.

- [x] The totals route accepts each name and refuses an unknown one. The limiter stays as it is, and no address is stored. (`funnelTotals`: every setup step counts, left-out pairs get 400; the existing limiter and stored-columns tests pass, and the route file is unchanged.)
- [x] The offer's names, numbers and report are unchanged, for old clients too. (`funnelTotals` legacy and pair tests; `offer` still has 22 rows (`hostedAiUsageReport`).)
- [x] The usage report and the weekly Summary list the setup steps apart from the offer steps. (`hostedAiUsageReport` "setup steps in a group of their own"; `summaryWeeklyTrends` "apart from the offer".)
- [x] A week before the first stored setup step reads as not measured, not as zero. (`summaryWeeklyTrends`, both directions; both tests fail when `firstDay` reads every row.)
- [x] The server doc describes the names, the report group and the Summary section. (`docs-internal/server.md`, "Offer and setup totals" and the `weekly` section table.)

The privacy policy changes with ticket 10, when a client first sends these.

## Landed

**Shapes for ticket 10.** A step on the wire is `<source>_<step>`, sent to `POST /api/funnel/:step`; it answers `204`.

- Usage report (`GET /api/hosted-ai/admin/usage-report`): `offer` is unchanged. `setupSteps: [{ step, count }]` lists all 16 names (`step` is the wire name, for example `desktop_setup_shown`), zeros included, in the same range as `offer`.
- Weekly Summary: `funnel` is unchanged. `setupSteps: { week, weekBefore }`, each `{ from, to, recordedFrom, steps: [{ source, step, count }] }` or null for a week before the first stored setup step. `source` is `desktop_setup`, `web_setup`, `semantic_setup` or `semantic_notice`.
- `GET /api/funnel`: offer steps only. A day with only setup rows is not listed.

**Review.** Two review agents (standards, spec) against `bda54f4`.

**Not verified**

- Nothing. All criteria are ticked. The server is not deployed.

**For you**

- Deploy the server before a build with ticket 10 ships.
- Your scheduled weekly trends task holds its own copy of the prompt. Update it from `docs-internal/server.md`, "Weekly trends task prompt".
- `tests/hostedUsageReportRun.test.js`, "a stuck worker", failed once under load: `vi.waitFor` advances the fake clock. This ticket does not change it.
