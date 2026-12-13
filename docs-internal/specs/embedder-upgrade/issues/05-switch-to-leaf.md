# 05: Switch the App to LEAF

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, changes shipped data, and the gates never load the model.

## What to build

Spec: "Part B: the model", "cutoffs", "download and cleanup" and "shipped help vectors"; rulings R4, Q1, Q8, Q12, Q13, Q14. LEAF replaces MiniLM in every on-device semantic feature.

**Context Selection:** its lore cutoff moves with this change, and its meaning cutoff stops working under LEAF. Do not tune that one here. Every Context Selection ticket has landed, and the Story Planning spec session, whose probes use the same picks, was told on 2026-12-13. Before the first edit, check that no Story Planning ticket is `in-progress`.

- The app loads our pinned copy from ticket 02. The shared module from ticket 03 learns LEAF: the model's own sentence output, normalized, 1,024 numbers, with the prefix on queries only. The cached-file list includes the second weights file and uses the pinned address.
- **A cut download must show as an error.** On the server, transformers.js 4.3.2 left an unhandled rejection when LEAF's graph file failed while its second weights file still loaded (ticket 06). Check the app's version for the same fault, in the worker and in Node.
- The cutoffs change together, with the values in the spec's table. Semantic Lore is 0.67.
- The diary near-duplicate value (0.86) comes from digests. Measure it on diary entries. If the result disagrees, ask the spec session before changing it.
- The section vectors store one signed byte per number, scaled per vector, and are normalized again on load. Rebuild them. The help pack keeps float32 and its format version. Update the help pack's format document.
- After LEAF has loaded on a device, the app deletes the MiniLM files, by exact address, and the stored vectors whose key has the MiniLM id. The voice model shares that cache and stays. A failed delete is ignored.
- **The real-model check** runs by hand and in the help-vector build, never in the normal gates. It embeds one text at a time and compares with saved vectors. Measure the spread between correct runs and the two faults (no prefix, token mean), then set the minimum cosine between them.
- Update the guide pages that state the model or its size. The changelog says that the Test Bench's semantic switch stays off for a world until the author plays it once.

## Acceptance criteria

- [ ] The real-model check passes, and fails on a missing prefix and on the token mean. The measured spread is in this ticket.
- [ ] On the 264 actions (`semantic-oblique-cases.json`), the finished code path gives a top 12 of about 95.8% in Node and 96.2% in a browser worker, the numbers in the note. The tracked phone-check page can drive the browser run.
- [ ] The lore, scene recall, recall Tool and help search results match the numbers in the note. Any difference is explained in this ticket.
- [ ] A failed download of either LEAF file, the graph or the weights, shows the error with Retry and leaves no unhandled rejection.
- [ ] The diary near-duplicate measurement is in this ticket.
- [ ] A one-byte vector reads back normalized, and the section vector file is about 1 MB.
- [ ] The help pack builds with the new model name and size, and still passes the format version that the server reads today.
- [ ] Cleanup removes the MiniLM files and vectors only after LEAF has loaded, removes nothing after a failed load, and leaves the voice model's files. Each is proven by putting the bug back.
- [ ] In a browser that holds only MiniLM with Semantic Memory on, a game session downloads LEAF, embeds the old memories again, and ranks by meaning.
- [ ] An old save loads, and its file format is unchanged.
- [ ] Changelog fragment.

For you: install the finished Android build, turn on Semantic Memory, and play a few turns. Check that the model downloads and that the game does not crash.
