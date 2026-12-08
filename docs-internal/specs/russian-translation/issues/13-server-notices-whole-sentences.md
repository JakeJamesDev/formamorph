# 13: Server Notices In Whole Sentences

Status: ready-for-agent
Source: close review 2026-12-08: server notices splice translated phrases and build keys at runtime
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default. A catalog restructure with a clear rule from the i18n README; English output stays byte-equal, which the existing tests pin.

## What to build

Russian report and event notices read as grammatical whole sentences.

- The report notice passes a translated target phrase into its body sentence, and the event podium joins places with list keys. Russian nouns change case with the sentence around them, so splicing gives wrong grammar.
- Follow the client catalog rules (the i18n README): each sentence holds its phrase as written, one whole sentence per kind, chosen in a written-out switch. A list joins through `Intl.ListFormat` in the recipient's language, not hand-written separator keys.
- Write every key out; build none at runtime (`accountMail.${kind}.${key}`, `eventNotice.place.${place}`, `reportNotice.namedTarget.${noun}`).
- Redraft the Russian strings for the new keys through the catalog tooling, with the approved term list; they stay drafts.
- The server's docs-internal catalog section reflects the rule.

## Acceptance criteria

- [ ] English mail and notice output stays byte-equal (the existing English tests pass unchanged).
- [ ] No catalog key in the server is built from a runtime value.
- [ ] A Russian report notice and a podium notice render as whole sentences from single keys; a test reads them from the shipped Russian catalog.
- [ ] `missing ru` lists no server string.
