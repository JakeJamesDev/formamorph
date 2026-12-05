# 02: Namespaces And Test Language

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the shared test setup and the catalog loading that every screen uses, and the test gate selects tests by catalog key.

## What to build

The catalog structure that 20 parallel tickets write into.

- **Namespaces.** The game app's text splits into namespaces by screen group, so that a group's text loads with its code. Set the groups and names from how the app splits its code today. Each area ticket of this spec (05 to 22) must be able to tell its namespace from the guide.
- App start loads only what the first screen needs. The pilot's keys move to their group's namespace.
- The account site keeps its three-namespace rule. The shell keeps its own catalog.
- **The test language is generated.** Tests and dev builds build it in memory from the English catalog. The hand-written test-language files go away. The dev route for the UI Language still shows it.
- **One catalog test per surface** builds the test language and proves that every key resolves and every plural key has its forms.
- **The prompt guard (Q7).** A test pins that the AI request bodies are byte-equal under English and under the test language. Use the byte-equal request body tests as prior art.
- The test gate's selection by changed catalog key works for each new namespace.

## Acceptance criteria

- [ ] The guide's namespace table names each group, what it holds, and when it loads.
- [ ] A screen group's namespace is not in the first-screen bundle. Show the bundle evidence.
- [ ] The pilot's dialog reads the same English from its new namespace; its mounted tests pass unedited.
- [ ] No hand-written test-language file is left, and the dev route shows the Load Game dialog in the test language.
- [ ] The catalog test fails when a key is removed from use, and when a plural key lacks a form. Prove each by a mutation, then restore.
- [ ] The prompt test fails when a prompt string is made to read the catalog. Prove it by a mutation, then restore.
- [ ] A catalog edit in a new namespace selects the tests of the code that reads the key.
- [ ] The site's bundle boundary test still passes.
