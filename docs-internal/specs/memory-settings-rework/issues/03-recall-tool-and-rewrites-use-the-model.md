# 03: The Recall Tool and Character Rewrites Use the Model When It Is There

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: concurrency. The indexer must notice a model that arrives during play from another window, and a wrong gate starts a download that the player did not ask for.

## What to build

Spec: "The model"; rulings Q4, Q14. The recall Tool and the rewrite of a discovered character's description match by meaning whenever the model is on the device. No setting turns this on, and neither ever downloads.

- When the recall Tool is on offer and the model is on the device, play opens the model and indexes memories. It indexes diary entries too while Character Diaries is on.
- The indexer already starts when a load ends, whoever started it (4a6a53b62), but only while a semantic setting is on. It must do the same for the recall Tool alone.
- A cached model is not opened for a session in which nothing can use it.
- The character rewrite opens the cached model itself and embeds that character's missing memories before it ranks. It is bounded in time. On a miss it uses the next source, as today.
- Without the model, both work as they do today with Semantic Memory off.

## Acceptance criteria

- [ ] With every semantic setting off, Tools on and the model cached, recall finds a memory that shares no word with the query.
- [ ] The same for a diary entry while Character Diaries is on. With it off, no diary entry is indexed.
- [ ] Without the model, recall matches by words, and no model file is requested.
- [ ] A model that the help window downloads during play makes the next recall match by meaning, with no reload.
- [ ] In a resumed story with every semantic setting off, Tools on and the model cached, the memories are indexed before the first action, with no story change.
- [ ] With Tools off and every semantic setting off, play does not open the cached model.
- [ ] A character rewrite with the model cached and Tools off uses that character's closest memories.
- [ ] A rewrite with no model, with a slow model, or after a cancel uses the next source or stops, and requests no model file.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] The guide pages and the tool's help text that tie these to Semantic Memory are corrected.
- [ ] Changelog fragment.
