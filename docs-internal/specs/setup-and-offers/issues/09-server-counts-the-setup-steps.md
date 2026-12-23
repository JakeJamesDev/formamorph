# 09: Server Counts the Setup Steps

Status: ready-for-agent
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

- [ ] The totals route accepts each name and refuses an unknown one. The limiter stays as it is, and no address is stored.
- [ ] The offer's names, numbers and report are unchanged, for old clients too.
- [ ] The usage report and the weekly Summary list the setup steps apart from the offer steps.
- [ ] A week before the first stored setup step reads as not measured, not as zero.
- [ ] The server doc describes the names, the report group and the Summary section.

The privacy policy changes with ticket 10, when a client first sends these.
