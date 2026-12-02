# Coreference Models: Training Kit

Character Mentions links names, pronouns and descriptors in narration to the cast, with an on-device coreference model. This folder trains both models on one corpus, scores them, exports them for the browser and writes the manifest the app downloads from.

| Model | Architecture | Encoder | Runs when |
|---|---|---|---|
| **big** | LingMess | Longformer large | WebGPU passes the speed probe |
| **small** | FCoref | DistilRoBERTa | everywhere else |

> ⚖️ **Clean data only.** Training uses LitBank (CC BY 4.0), our seed set and accepted player corrections. No OntoNotes data, no OntoNotes-trained weights as a starting point, and no OntoNotes-trained teacher.

## 📁 Where things live

| What | Where | Tracked |
|---|---|---|
| The kit | `testing/coref/` | ✅ |
| LingMess training code (MIT) | [`vendor/lingmess_coref/`](vendor/lingmess_coref/) | ✅ |
| Gold sets, seed set, accepted corrections | the private `formamorph-training-data` repo, under `coref/` | 🔒 private repo |
| LitBank checkout, venv, corpus, runs, exports, scores | `coref/work/` in the training-data repo, gitignored | ❌ |

- The kit finds the data repo at `../formamorph-training-data`, next to the main checkout. Set `FORMAMORPH_TRAINING_DATA` to use another folder.
- Set `COREF_WORK` to move the `coref/work/` work folder.
- CPU steps use a quarter of the cores. Set `COREF_THREADS` to change that.

## 🛠️ Setup

```bash
python -m venv ../formamorph-training-data/coref/work/env
../formamorph-training-data/coref/work/env/Scripts/python -m pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cu132
../formamorph-training-data/coref/work/env/Scripts/python -m pip install -r testing/coref/requirements.txt
git clone https://github.com/dbamman/litbank ../formamorph-training-data/coref/work/litbank
```

The Python tests need this venv, so the app's test run skips them. Run them with `../formamorph-training-data/coref/work/env/Scripts/python -m unittest testing/coref/test_corpus.py`. The manifest tests (`manifest.test.ts`) run with the app's tests.

## 🔁 A retrain, step by step

Run every command from the repo root with the venv's Python (`$PY` below).

**1. Build the corpus.** LitBank splits 80/10/10 with a fixed seed. Add the seed set, accepted corrections and hand-fixed contributions:

- `accepted.jsonl` is the server's export of accepted contributions. Refresh it before each retrain.
- `hand-fixed.jsonl` holds queue passages we labeled by hand. Its lines start `"reviewed": false`, so review them in the seed editor first.
- `creatures.jsonl` holds seed-play passages from the creature scripts, where one beast is "it" for a whole scene. Player worlds rarely produce these, so they come from `seed-play.cli.ts --worlds sugarscape-creatures,emberwatch-creatures,drone-creatures`. Same review rule.
- `targeted.jsonl` holds seed-play passages aimed at known misses: a pack with one lead beast, and characters named by title, surname and first name in one scene. They come from `seed-play.cli.ts --worlds emberwatch-pack,emberwatch-names,slime-names`. Same review rule.

```bash
$PY testing/coref/corpus.py --litbank ../formamorph-training-data/coref/work/litbank \
  --add train:../formamorph-training-data/coref/corpus/accepted.jsonl \
  --add train:../formamorph-training-data/coref/corpus/hand-fixed.jsonl \
  --add train:../formamorph-training-data/coref/corpus/creatures.jsonl \
  --add train:../formamorph-training-data/coref/corpus/targeted.jsonl \
  --add narration-dev:../formamorph-training-data/coref/seed/dev.jsonl \
  --add narration-test:../formamorph-training-data/coref/seed/test.jsonl
```

The build refuses a train passage whose id or text is also in narration dev, narration test or a gold set.

**2. Train the recipe.** ⚠️ Three seeds hold the GPU for about 3 hours (small). Agree on a window first.

```bash
$PY testing/coref/recipe.py --arch fcoref --recipe small-2026-12a
```

- Each seed (default `42,7,1234`) trains, exports and scores as `<recipe>-s<seed>`. Steps 3 and 4 below run inside it.
- A seed that already has scores is skipped, so the same command resumes.
- It writes `scores/<recipe>.json`: every seed's scores, the seed means and the seed to ship (the median by narration dev).
- One seed by hand: `$PY testing/coref/train.py --arch fcoref --run <name> --seed 7`.

- The GPU guard refuses to start when:
  - CUDA is missing.
  - A local Ollama or LM Studio server has a model loaded.
  - The GPU has less free memory than the run needs: about 8,000 MiB for small and 14,000 MiB for big, more with a larger `--max-tokens`.
- A finished run prints PyTorch's peak GPU memory. Update `GPU_NEED_MIB` in `kit.py` when it drifts.
- Stop with Ctrl+C, or create `../formamorph-training-data/coref/work/runs/STOP`. The run saves and exits with code 3.
- Run the same command again to continue. It deletes the STOP file first. State also saves every 10 minutes (`SAVE_MINUTES`).
- `GC=0` turns off gradient checkpointing for LingMess. `AMP=fp16` trains in fp16 instead of bf16.
- The best checkpoint on narration dev lands in `runs/<run>/model`. `best_f1.json` marks a finished run.
- `--smoke` runs two short epochs on a corpus slice, on 4 CPU threads. It proves the loop, not the model.

**3. Export.**

```bash
$PY testing/coref/export.py --checkpoint ../formamorph-training-data/coref/work/runs/small-2026-11/model --out ../formamorph-training-data/coref/work/exports/small-2026-11
```

It fails when the fp32 graphs give different clusters than PyTorch on the parity passage. `--compare <older export>` runs another export of the same checkpoint on the same inputs, and fails when any output differs by more than 1e-4.

**4. Score the export.** Scores always come from the shipped int8 graphs:

```bash
$PY testing/coref/score.py --checkpoint ../formamorph-training-data/coref/work/runs/small-2026-11/model \
  --export ../formamorph-training-data/coref/work/exports/small-2026-11 --out ../formamorph-training-data/coref/work/scores/small-2026-11.json
```

**5. Check browser parity.** Needs installed Chrome and onnxruntime-web:

```bash
node testing/coref/bench/run.mjs --exports ../formamorph-training-data/coref/work/exports --ort node_modules/onnxruntime-web small-2026-11
```

`--ep wasm` runs one backend only. The bar: on WebGPU and on WASM, top-k mention overlap and antecedent argmax agreement are 1.0 against the same graphs on onnxruntime CPU. The line also shows both numbers against the fp32 graphs, for information.

**6. Rescore the published model.** The gate compares against the published export scored on today's sets, never against the numbers stored in the manifest:

```bash
$PY testing/coref/score.py --checkpoint ../formamorph-training-data/coref/work/runs/<published run>/model \
  --export ../formamorph-training-data/coref/work/exports/<published run> --out ../formamorph-training-data/coref/work/scores/baseline-small.json
```

- The published run is `<recipe>-s<seed>` from the live manifest entry (for example `small-2026-12a-s42`). Rescore after every publish and after any change to a scored set.

**7. Compare and publish.**

```bash
node testing/coref/manifest.mjs report --model small --scores ../formamorph-training-data/coref/work/scores/small-2026-12a.json \
  --baseline ../formamorph-training-data/coref/work/scores/baseline-small.json --current https://<models host>/coref/manifest.json
node testing/coref/manifest.mjs publish … the same flags … --export ../formamorph-training-data/coref/work/exports/small-2026-12a-s<shipped seed> \
  --base-url https://<models host>/coref --out ../formamorph-training-data/coref/work/publish
```

- `--accept <check>,<check>` ships despite named failed checks. The manifest entry records them.
- Upload `publish/small/<version>/` first, then `publish/manifest.json`.
- When `--current` does not exist yet (HTTP 404, or no file), nothing is published, and the first publish passes.

## 🌱 The narration seed set

About 100 passages of real narration from the bundled worlds, labeled by a model and then corrected by hand. Once corrected, they are the `narration-dev` set. They live in the data repo at `coref/seed/dev.jsonl`.

**1. Play.** Plays the bundled worlds in the real dev build on the cloud endpoint, with scripts that pull several characters into talk ([`seed-worlds.ts`](seed-worlds.ts)). Each turn's stored narration becomes one passage, with its world, run, turn and action:

```powershell
npx vite-node testing/coref/seed-play.cli.ts -- --worlds all
```

- It writes `coref/seed/play/<batch>.jsonl` in the data repo. `--worlds` and `--runs` narrow a batch; `--endpoint` and `--model` change the target.
- An opening page the world wrote itself is left out: only model narration counts. Turn numbers still count it.

**2. Pre-label.** Labels the new passages with the current big model (LitBank e120) on the CPU and adds them to the seed file as `"reviewed": false`. Passages already in the file keep their labels:

```powershell
../formamorph-training-data/coref/work/env/Scripts/python testing/coref/seed_label.py --checkpoint <e120 checkpoint> --export ../formamorph-training-data/coref/work/exports/big-e120 ../formamorph-training-data/coref/seed/play/<batch>.jsonl
```

**3. Correct.** Start the editor's server, then open a file by its path in the data repo. **Save** writes back to that file.

```powershell
node testing/coref/seed-editor-server.mjs
```

- Open `http://localhost:5320/seed-editor.html?file=coref/corpus/hand-fixed.jsonl`, or `?file=coref/seed/dev.jsonl`.
- `--port` changes the port. The server listens on localhost only and writes only existing `.jsonl`/`.json` files in the data repo.
- Without the server, open [`seed-editor.html`](seed-editor.html) in Chrome and pick the file with **Open**. Chrome saves back to it.

- Click a mention to select it; click again for the mention around it. Drag across words to add a mention.
- `1`–`9` moves the selection to that cluster, `N` starts a new cluster, `Delete` removes it.
- `R` marks the passage reviewed, `←` `→` change passages, `Ctrl+Z` undoes, `Ctrl+S` saves.

**4. Score.** Build the corpus with the seed file as `narration-dev` (step 1 of a retrain), then score. Passages still marked `"reviewed": false` are left out of the corpus, and `corpus.py` prints how many.

## 🧪 A local manifest for the dev server

The dev server serves `../formamorph-training-data/coref/work/publish` at `/coref-dev/`, and the app reads its manifest there until the public bucket exists. Publish each export there with `--base-url /coref-dev`:

```powershell
node testing/coref/manifest.mjs publish --model small --scores <recipe.json> --baseline <scores.json> --export <shipped seed's export> --current ../formamorph-training-data/coref/work/publish/manifest.json --base-url /coref-dev --out ../formamorph-training-data/coref/work/publish
```

- Run it once per model. The second run keeps the first model's entry.
- `COREF_DEV_DIR` serves another folder. `VITE_COREF_MANIFEST_URL` points the app at any manifest.

## 🚦 The publish gate

Each model publishes on its own. The gate judges a **recipe** (every seed) against the **published export rescored on the current sets**:

| Rule | Set | Passes when |
|---|---|---|
| Primary | `narration-test` | The 95% lower bound of the seed-mean change is above 0 (paired bootstrap over documents, 2,000 resamples, fixed RNG seed) |
| Guard | `litbank-test` | Seed-mean change ≥ −0.015 |
| Guard | gold `real`, `blind` | Seed-mean change in link F1 ≥ −0.02 |
| Checks | gold `checks` | Every check the published model passes also passes on the shipped seed, or is named in `--accept` |

- The guard margins sit just above the change between seeds of one recipe (about 0.014 on LitBank).
- Every gated set must come from the same file (SHA-256) on both sides.
- The baseline's graphs and tokenizer must match the published files.
- `litbank-dev`, `narration-dev` and gold `hard` are printed, never gated.

## 🔒 Held-out sets

- **Narration test** (`coref/seed/test.jsonl`) and **checks** (`coref/gold/checks.json`) are only for the gate. Never train on them, never choose checkpoints on them, and never write training data aimed at their misses.
- **Targeted training data** comes only from misses on narration dev.
- Gold `hard` is report only. `targeted.jsonl` was written for its exact misses, so it no longer measures generalization.
- `corpus.py` refuses a train passage that shares an id or text with any held-out passage.

## 📊 What gets scored

| Set | Source | Score |
|---|---|---|
| `narration-test` | corpus files added as `narration-test` | CoNLL F1 (mean of MUC, B³, CEAFe) with per-document counts — **gated** |
| `litbank-test` | LitBank test split, 10 books | CoNLL F1 — **guard** |
| `narration-dev` | corpus files added as `narration-dev` | CoNLL F1; picks the checkpoint and the shipped seed |
| `litbank-dev` | LitBank dev split, 10 books | CoNLL F1, reported |
| gold `real`, `blind` | data repo `coref/gold/` | cluster-only — **guard** |
| gold `hard` | data repo `coref/gold/hard.json` | cluster-only, reported |
| gold `checks` | data repo `coref/gold/checks.json` | pass/fail per check — **gated** |
| gold `quotes` | data repo `coref/gold/quotes.json` | clusters only; the app's tests score speakers |

A check names one mention and the character it must link to. It passes when the mention's cluster holds another mention of that character and no mention of another character.

`--preds <tag>` also writes the model's clusters for every gold passage to `coref/gold/preds/<tag>.json` in the data repo, as `{"model": tag, "clusters": {"<set>:<id>": [[[start, end], …], …]}}`. The app's Mention Reading tests read them.

Onnxruntime CPU sessions run with graph optimizations off. With them on, onnxruntime fuses `DequantizeLinear` and `MatMul` into an int8 kernel that the browser never runs.

The gold scores need no naming step:

- **link F1:** pairs of gold character mentions; a pair is linked when both fall in one predicted cluster.
- **per kind (name, descriptor, pronoun):** ok when the mention's cluster holds another gold mention of the same character; wrong when it holds only other characters' mentions.
- **negatives:** a mention that names no character is ok when its cluster holds no character mention.

The full Mention Reading score (cluster naming, In Scene) lives in the app's tests, because the naming rules have one implementation, in TypeScript.

## 📄 Formats

### Annotation format (seed set, accepted corrections)

JSON Lines, one passage per line:

```json
{"id": "seed-0042", "text": "Mira nodded. She drew a brass key.", "clusters": [[[0, 4], [13, 16]]]}
```

- `id` is unique across the whole corpus.
- Each cluster lists `[start, end)` character offsets into `text`.
- A span that does not fall on spaCy word boundaries is skipped, and `corpus.py` lists it. The build goes on.
- Clusters with one mention are dropped.
- A passage with `"reviewed": false` is a pre-label not yet corrected, and the corpus leaves it out.
- Other fields are ignored. Seed passages also carry `source` (world, run, turn, action, model, batch) and `labeledBy`.

### Corpus (token form)

`corpus.py` writes `{doc_key, tokens, clusters}` per line, with clusters as inclusive word-index spans. Both trainers read this form.

### Gold sets

`coref/gold/<set>.json` in the data repo, for `real`, `hard` and `blind`. The quote-speaker set goes in `quotes.json` in the same shape.

```json
{"set": "blind", "passages": [{
  "id": "f-ivy-grace-garden",
  "text": "…",
  "cast": [{"id": "grace", "name": "Mother Grace Abernathy", "aliases": ["the abbess"], "strangerName": "a stern old nun"}],
  "present": ["grace"],
  "mentions": [{"start": 48, "end": 85, "text": "A severe old nun in a starched wimple", "entity": "grace"}],
  "quotes": [{"start": 120, "end": 161, "speaker": "grace"}]
}]}
```

- Offsets are `[start, end)` into `text`. The texts hold no characters outside the Basic Multilingual Plane, so Python and JavaScript offsets agree.
- `entity` is a cast id, or `NONE` / `OTHER` for a mention that is not a cast character.
- `speaker` is a cast id, or `null` when nobody in the cast speaks.
- `cast` entries can also carry `generic: true`.

## 🔌 Graph contract (version 1)

Each export ships four files. The host reads `host-config.json` and must support its `graphContract`.

| File | Contents |
|---|---|
| `graph_a.onnx` | encoder and mention logits |
| `graph_b.onnx` | antecedent logits |
| `tokenizer.json` | RoBERTa byte-level BPE, prefix space on |
| `host-config.json` | `architecture`, `top_lambda`, `max_span_length`, `max_segment_len`, `graphContract` |

**Words, then subwords.** Graph A takes RoBERTa BPE ids over spaCy-style words, with `<s>` first and `</s>` last.

**Position ids are an input.** Pads take 1. Other tokens take 2, 3, 4, … counted per row. (WebGPU reads wrong rows from position ids computed inside the graph.)

**Weights are weight-only int8.** Each large weight is int8 with one fp32 scale per output channel, read through `DequantizeLinear`, so all math is fp32. Dynamic int8 (`MatMulInteger`) gives wrong results on WebGPU. LingMess's three-operand Einsum is rewritten as MatMuls, because it hangs WebGPU.

### Big (LingMess)

| Graph | Inputs | Outputs |
|---|---|---|
| A | `input_ids`, `attention_mask`, `position_ids`: int64 `[1, S]`, S ≤ 4096 | `sequence_output` f32 `[1, S, 1024]`, `mention_logits` f32 `[1, S, S]` |
| B | `sequence_output`; `starts`, `ends` int64 `[1, k]`; `span_mask` int32 `[1, k]`; `topk_mention_logits` f32 `[1, k, k]`; `categories_masks` int32 `[1, 7, k, k]` | `final_logits` f32 `[1, k, k + 1]` |

### Small (FCoref)

| Graph | Inputs | Outputs |
|---|---|---|
| A | `input_ids`, `attention_mask`, `position_ids`: int64 `[n, 512]`, the passage cut into 512-token rows, the last row padded | `start_reps`, `end_reps` f32 `[1, n·512, ffnn_size]` (1024 by default), `mention_logits` f32 `[1, n·512, n·512]` |
| B | `start_reps`, `end_reps`; `starts`, `ends` int64 `[1, k]`; `span_mask` int32 `[1, k]`; `topk_mention_logits` f32 `[1, k, k]` | `final_logits` f32 `[1, k, k + 1]` |

### Host steps between the graphs

1. Set `mention_logits[i][j]` to the float32 minimum where `attention_mask` is 0 at `i` or at `j`. Padding is never a mention.
2. Keep the top `k = floor(real tokens × top_lambda)` spans by mention logit, sorted by position. Starts are `index ÷ S`, ends are `index mod S`.
3. `topk_mention_logits[i][j]` = logit of span `i` + logit of span `j`. `span_mask` is 1 for the `k` kept spans.
4. Big only: `categories_masks` holds LingMess's seven pair categories for the kept spans.
5. Graph B's last column is the "no antecedent" choice (always 0). Each span links to its argmax; linked spans form clusters.

Reference code for these steps: `use_onnx` in [`kit.py`](kit.py), which `score.py` and `export.py` run.

## 🗂️ Manifest format (version 1)

```json
{
 "format": 1,
 "models": {
  "small": {
   "version": 3,
   "architecture": "fcoref",
   "minHostVersion": 1,
   "recipe": "small-2026-12a",
   "seed": 42,
   "scores": {"narration-test": {"f1": 0.7312, "sha256": "…"}, "…": "every dev set"},
   "means": {"dev": {"narration-test": 0.7288}, "gold": {"real": 0.9512}},
   "accepted": [],
   "files": {
    "graph_a": {"url": "https://…/coref/small/3/graph_a.onnx", "size": 139276371, "sha256": "…"},
    "graph_b": {"url": "…", "size": 4228036, "sha256": "…"},
    "tokenizer": {"url": "…", "size": 3558642, "sha256": "…"},
    "hostConfig": {"url": "…", "size": 132, "sha256": "…"}
   }
  },
  "big": {"…": "same shape, architecture lingmess"}
 }
}
```

- `version` counts up by one per publish of that model. Files of a version never change.
- `minHostVersion` is the graph contract version. A host that supports a lower version skips the model.
- `size` is in bytes; `sha256` is the hex digest of the file.
- `recipe` and `seed` name the shipped run. `scores` are that seed's dev scores, and `means` are the recipe's seed means. The gate rescores the published export instead of reading them.
- `accepted` lists the failed checks shipped with `--accept`.
- The app reads only `version`, `architecture`, `minHostVersion` and `files`.

## 📚 Licenses

- **LitBank:** CC BY 4.0. Shipped weights are trained on it, so the app's Credits must name it.
- **lingmess-coref:** MIT, Shon Otmazgin, vendored at commit `3492a53`. Changes: resumable training (`training.py`, `run.py`), `AdamW` from `torch`, bf16 autocast, and CPU support for smoke runs.
- **fastcoref:** MIT, installed from PyPI. Its models are not used: only the architecture code, the inference wrapper and the metrics.
