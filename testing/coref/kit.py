"""Shared parts of the coref kit: paths, library patches, model loading, the ONNX host replica and corpus scoring."""
import hashlib
import json
import math
import os
import subprocess
import sys

KIT = os.path.dirname(os.path.abspath(__file__))


def _main_checkout():
    """The main formamorph checkout, also from a git worktree (its common git dir's parent)."""
    repo = os.path.dirname(os.path.dirname(KIT))
    try:
        common = subprocess.run(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=repo,
                                capture_output=True, text=True, check=True).stdout.strip()
        return os.path.dirname(common)
    except (OSError, subprocess.CalledProcessError):
        return repo


MAIN = _main_checkout()
DATA = os.path.abspath(os.environ.get('FORMAMORPH_TRAINING_DATA', os.path.join(MAIN, '..', 'formamorph-training-data')))
WORK = os.path.abspath(os.environ.get('COREF_WORK', os.path.join(DATA, 'coref', 'work')))
CORPUS, RUNS, CACHE = (os.path.join(WORK, d) for d in ('corpus', 'runs', 'cache'))
GOLD = os.path.join(DATA, 'coref', 'gold')
VENDOR = os.path.join(KIT, 'vendor', 'lingmess_coref')

GRAPH_CONTRACT = 1
ARCHS = ('lingmess', 'fcoref')
# Peak per run at --max-tokens 5000, measured 2026-11-30: fcoref 6,421 MiB, lingmess 11,163 MiB. Headroom on top.
GPU_NEED_MIB = {'fcoref': 8000, 'lingmess': 14000}
GPU_NEED_TOKENS = 5000
LOCAL_LLM_SERVERS = {'Ollama': 'http://127.0.0.1:11434/api/ps', 'LM Studio': 'http://127.0.0.1:1234/api/v1/models'}
os.environ.setdefault('WANDB_MODE', 'disabled')
os.environ.setdefault('HF_HUB_DISABLE_PROGRESS_BARS', '1')

import numpy as np  # noqa: E402
import torch  # noqa: E402
import transformers  # noqa: E402

# CPU work (export, scoring, smoke runs) leaves most cores to the person at the machine.
torch.set_num_threads(int(os.environ.get('COREF_THREADS', max(1, (os.cpu_count() or 4) // 4))))

_from_pretrained = transformers.PreTrainedModel.from_pretrained.__func__
# Longformer has no SDPA path; eager attention everywhere keeps training, scoring and export on one code path.
transformers.PreTrainedModel.from_pretrained = classmethod(
    lambda cls, *a, **k: _from_pretrained(cls, *a, **{'attn_implementation': 'eager', **k}))


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def loaded_llms(servers=None):
    """The models a local Ollama or LM Studio server holds loaded. A server that does not answer holds none."""
    import urllib.request
    found = []
    for name, url in (servers or LOCAL_LLM_SERVERS).items():
        try:
            # Windows waits out the whole timeout on a refused local port, so keep it short.
            with urllib.request.urlopen(url, timeout=0.5) as r:
                models = json.load(r).get('models') or []
        except (OSError, ValueError, AttributeError):
            continue
        # Ollama's /api/ps lists only loaded models; LM Studio lists every model with its loaded instances.
        found += [f'{name}: {m.get("name") or m.get("key")}' for m in models
                  if 'loaded_instances' not in m or m['loaded_instances']]
    return found


def gpu_refusal(need_mib, free_mib, loaded):
    """Why a training run cannot start now, or None."""
    if loaded:
        return f'Unload these local models first: {", ".join(loaded)}.'
    if free_mib < need_mib:
        return f'The GPU has {free_mib} MiB free and this run needs about {need_mib} MiB. Close GPU-heavy apps first.'
    return None


def gpu_guard(arch, max_tokens):
    """Training needs CUDA, room for its peak memory, and no local LLM holding the GPU."""
    if not torch.cuda.is_available():
        sys.exit('CUDA is not available; refusing to train on CPU (use --smoke for a CPU check).')
    try:
        free = int(subprocess.run(['nvidia-smi', '--query-gpu=memory.free', '--format=csv,noheader,nounits'],
                                  capture_output=True, text=True, check=True).stdout.split()[0])
    except (OSError, subprocess.CalledProcessError, ValueError, IndexError) as e:
        sys.exit(f'Could not read GPU memory with nvidia-smi: {e}')
    need = math.ceil(GPU_NEED_MIB[arch] * max(1, max_tokens / GPU_NEED_TOKENS))
    refusal = gpu_refusal(need, free, loaded_llms())
    if refusal:
        sys.exit(refusal)
    print(f'GPU memory free: {free} MiB; this run needs about {need} MiB')


def dense_longformer():
    """Longformer's banded attention as dense masked attention: the form the browser graph uses."""
    from transformers.models.longformer import modeling_longformer as ml

    def forward(self, hidden_states, attention_mask=None, layer_head_mask=None, is_index_masked=None,
                is_index_global_attn=None, is_global_attn=None, output_attentions=False):
        B, S, E = hidden_states.shape
        H, D = self.num_heads, self.head_dim
        q = (self.query(hidden_states) / math.sqrt(D)).view(B, S, H, D).transpose(1, 2)
        k = self.key(hidden_states).view(B, S, H, D).transpose(1, 2)
        v = self.value(hidden_states).view(B, S, H, D).transpose(1, 2)
        pos = torch.arange(S, device=hidden_states.device)
        blocked = ((pos[None, :] - pos[:, None]).abs() > self.one_sided_attn_window_size)[None, None] \
            | (attention_mask != 0)[:, None, None, :]
        scores = (q @ k.transpose(-1, -2)).masked_fill(blocked, torch.finfo(q.dtype).min)
        probs = torch.softmax(scores, dim=-1).masked_fill(is_index_masked[:, None, :, None], 0.0)
        return ((probs @ v).transpose(1, 2).reshape(B, S, E),)

    def no_pad(self, input_ids, attention_mask, token_type_ids, position_ids, inputs_embeds, pad_token_id):
        return 0, input_ids, attention_mask, token_type_ids, position_ids, inputs_embeds

    ml.LongformerSelfAttention.forward = forward
    ml.LongformerModel._pad_to_window_size = no_pad


def arch_of(checkpoint):
    with open(os.path.join(checkpoint, 'config.json'), encoding='utf8') as f:
        cfg = json.load(f)
    return 'lingmess' if cfg.get('model_type') == 'longformer' else 'fcoref'


def load_wrapper(arch, checkpoint, device='cpu'):
    """The fastcoref inference wrapper (spaCy words, RoBERTa BPE) around a checkpoint."""
    from fastcoref import FCoref, LingMessCoref
    if arch == 'lingmess':
        dense_longformer()
        return LingMessCoref(model_name_or_path=checkpoint, device=device, enable_progress_bar=False)
    return FCoref(model_name_or_path=checkpoint, device=device, enable_progress_bar=False)


def position_ids(mask):
    """Pads take 1; other tokens take 2, 3, … per row (RoBERTa's padding_idx + 1 onward)."""
    return torch.where(mask == 1, torch.cumsum(mask, dim=1) + 1, torch.ones_like(mask))


def onnx_sessions(export_dir, fp32=False):
    d = os.path.join(export_dir, 'fp32') if fp32 else export_dir
    return tuple(ort_session(os.path.join(d, f'graph_{g}.onnx')) for g in 'ab')


def ort_session(path):
    import onnxruntime as ort
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = torch.get_num_threads()
    # Optimizations fuse DequantizeLinear + MatMul into an int8-activation kernel the browser never runs.
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
    return ort.InferenceSession(path, opts, providers=['CPUExecutionProvider'])


def use_onnx(wrapper, arch, A, B, record=None):
    """Routes the wrapper's model forward through graphs A and B, replicating the browser host's steps.
    record: a list that receives each (feeds_a, feeds_b) pair."""
    m = wrapper.model.eval()
    i64 = lambda t: t.cpu().numpy().astype(np.int64)

    def lingmess_forward(batch, gold_clusters=None, return_all_outputs=False):
        ids, mask = batch['input_ids'], batch['attention_mask']
        assert ids.shape[0] == 1, 'the host runs one passage at a time'
        fa = {'input_ids': i64(ids), 'attention_mask': i64(mask), 'position_ids': i64(position_ids(mask))}
        seq, mlog = A.run(None, fa)
        ml_t = torch.from_numpy(mlog)
        starts, ends, span_mask, topk, _ = m._prune_topk_mentions(ml_t, mask)
        _, cat = m._get_categories_labels(batch['tokens'], batch['subtoken_map'], batch['new_token_map'], starts, ends)
        fb = {'sequence_output': seq, 'starts': i64(starts), 'ends': i64(ends), 'span_mask': span_mask.numpy().astype(np.int32),
              'topk_mention_logits': topk.numpy().astype(np.float32), 'categories_masks': cat.numpy().astype(np.int32)}
        final, = B.run(None, fb)
        if record is not None:
            record.append((fa, fb))
        out = (starts, ends, ml_t, torch.from_numpy(final))
        return ((torch.zeros(()),) + out) if gold_clusters is not None else out

    def fcoref_forward(batch, gold_clusters=None, return_all_outputs=False):
        ids, mask = batch['input_ids'], batch['attention_mask']
        assert ids.shape[0] == 1, 'the host runs one passage at a time'
        # Graph A takes whole segments: every row, the leftover included, is padded to max_segment_len.
        seg, full = ids.shape[-1], wrapper.max_segment_len
        rows_ids, rows_mask = list(ids.reshape(-1, seg)), list(mask.reshape(-1, seg))
        if len(batch['leftovers']['input_ids']) > 0:
            rows_ids.append(batch['leftovers']['input_ids'][0]); rows_mask.append(batch['leftovers']['attention_mask'][0])
        padded = lambda rows, v: torch.stack([torch.nn.functional.pad(r, (0, full - r.shape[-1]), value=v) for r in rows])
        ids, mask = padded(rows_ids, wrapper.tokenizer.pad_token_id), padded(rows_mask, 0)
        fa = {'input_ids': i64(ids), 'attention_mask': i64(mask), 'position_ids': i64(position_ids(mask))}
        sr, er, mlog = A.run(None, fa)
        flat = mask.reshape(1, -1)
        ml_t = torch.from_numpy(mlog)
        # Padding is not a mention: the host masks it before top-k.
        pad = (flat == 0)
        ml_t = ml_t.masked_fill(pad[:, :, None] | pad[:, None, :], torch.finfo(ml_t.dtype).min)
        starts, ends, span_mask, topk = m._prune_topk_mentions(ml_t, flat, None)
        fb = {'start_reps': sr, 'end_reps': er, 'starts': i64(starts), 'ends': i64(ends),
              'span_mask': span_mask.numpy().astype(np.int32), 'topk_mention_logits': topk.numpy().astype(np.float32)}
        final, = B.run(None, fb)
        if record is not None:
            record.append((fa, fb))
        out = (starts, ends, ml_t, torch.from_numpy(final))
        return ((torch.zeros(()),) + out) if gold_clusters is not None else out

    m.forward = lingmess_forward if arch == 'lingmess' else fcoref_forward


def read_jsonlines(path):
    with open(path, encoding='utf8') as f:
        return [json.loads(line) for line in f if line.strip()]


def write_jsonlines(path, docs):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        for d in docs:
            f.write(json.dumps(d) + '\n')  # ASCII escapes: fastcoref reads with the locale's codepage


def corpus_dataset(path, tokenizer):
    from fastcoref.utilities import coref_dataset
    return coref_dataset.create(file=path, tokenizer=tokenizer, nlp=None)


def prf_f1(p_num, p_den, r_num, r_den):
    """fastcoref's F1 from one metric's counts."""
    p = 0 if p_den == 0 else p_num / float(p_den)
    r = 0 if r_den == 0 else r_num / float(r_den)
    return 0 if p + r == 0 else 2 * p * r / (p + r)


def conll_from_counts(docs):
    """CoNLL F1 over documents' counts: each metric's counts summed, then the mean of the three F1s."""
    totals = [[0, 0, 0, 0] for _ in range(3)]
    for doc in docs:
        for t, counts in zip(totals, doc):
            for i, n in enumerate(counts):
                t[i] += n
    return sum(prf_f1(*t) for t in totals) / 3


def conll_f1(model, collator, dataset, arch):
    """CoNLL F1 (mean of MUC, B³, CEAFe) on a token-form corpus dataset, one document at a time."""
    return conll_from_counts(conll_counts(model, collator, dataset, arch).values())


def conll_counts(model, collator, dataset, arch):
    """Per document: [p_num, p_den, r_num, r_den] for MUC, B³ and CEAFe, keyed by doc_key."""
    from fastcoref.utilities.metrics import CorefEvaluator
    from fastcoref.utilities.util import create_clusters, create_mention_to_antecedent, extract_clusters, \
        extract_mentions_to_clusters
    docs = {}
    model.eval()
    for example in dataset:
        if arch == 'lingmess' and example['length'] > 4096:
            sys.exit(f"{example['doc_key']} is {example['length']} BPE tokens; LingMess reads at most 4096.")
        batch = collator([example])
        with torch.no_grad():
            out = model(batch, return_all_outputs=True)
        starts, ends, _, logits = (t.cpu().numpy() for t in out[-4:])
        doc_idx, m2a = create_mention_to_antecedent(starts, ends, logits)
        predicted = create_clusters(m2a[np.nonzero(doc_idx == 0)])
        gold = extract_clusters([[tuple(s) for s in c] for c in example['gold_clusters']])
        evaluator = CorefEvaluator()
        evaluator.update(predicted, gold, extract_mentions_to_clusters(predicted), extract_mentions_to_clusters(gold))
        docs[example['doc_key']] = [list(e.get_counts()) for e in evaluator.evaluators]
    return docs
