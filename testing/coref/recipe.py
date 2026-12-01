"""Trains one recipe on several seeds and summarizes it for the publish gate.

  python testing/coref/recipe.py --arch fcoref --recipe small-2026-12a [--seeds 42,7,1234] [--smoke]

Each seed trains, exports and scores as <recipe>-s<seed>; a seed that already has a scores file is skipped, so
the same command resumes. Writes <work>/scores/<recipe>.json: every seed's scores (no clusters), the seed means
and the seed to ship, the median by narration dev.
"""
import argparse
import json
import os
import statistics
import subprocess
import sys

import kit

SCORES = os.path.join(kit.WORK, 'scores')
EXPORTS = os.path.join(kit.WORK, 'exports')


def strip(scores):
    """A seed's scores without the gold clusters, which the gate never reads."""
    gold = {name: {k: v for k, v in s.items() if k != 'clusters'} for name, s in scores['gold'].items()}
    return {**scores, 'gold': {k: v for k, v in gold.items() if v}}


def summarize(recipe, arch, runs):
    """The recipe file from {seed: scores}: per-set seed means and the median seed by narration dev."""
    seeds = sorted(runs)
    dev_sets = sorted(set.intersection(*(set(runs[s]['dev']) for s in seeds)))
    gold_sets = sorted(set.intersection(*({k for k, v in runs[s]['gold'].items() if 'links' in v} for s in seeds)))
    means = {'dev': {d: round(statistics.mean(runs[s]['dev'][d]['f1'] for s in seeds), 4) for d in dev_sets},
             'gold': {g: round(statistics.mean(runs[s]['gold'][g]['links']['f1'] for s in seeds), 4) for g in gold_sets}}
    if 'narration-dev' not in dev_sets:
        sys.exit('The seeds have no narration-dev score to choose the shipped seed by.')
    ranked = sorted(seeds, key=lambda s: (runs[s]['dev']['narration-dev']['f1'], s))
    chosen = ranked[(len(ranked) - 1) // 2]
    return {'recipe': recipe, 'arch': arch, 'seeds': seeds, 'chosen': chosen, 'means': means,
            'runs': {str(s): strip(runs[s]) for s in seeds}}


def step(*args):
    print('>', ' '.join(args), flush=True)
    r = subprocess.run([sys.executable, *args])
    if r.returncode:
        sys.exit(f'{args[0]} exited {r.returncode}; rerun the same command to resume.')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--arch', choices=kit.ARCHS, required=True)
    p.add_argument('--recipe', required=True)
    p.add_argument('--seeds', default='42,7,1234')
    p.add_argument('--smoke', action='store_true', help='train each seed with train.py --smoke')
    a = p.parse_args()
    seeds = [int(s) for s in a.seeds.split(',')]
    if len(set(seeds)) != len(seeds):
        sys.exit('--seeds repeats a seed.')

    runs = {}
    for seed in seeds:
        run = f'{a.recipe}-s{seed}'
        out = os.path.join(SCORES, f'{run}.json')
        if not os.path.exists(out):
            here = os.path.dirname(os.path.abspath(__file__))
            model, export = os.path.join(kit.RUNS, run, 'model'), os.path.join(EXPORTS, run)
            step(os.path.join(here, 'train.py'), '--arch', a.arch, '--run', run, '--seed', str(seed), *(['--smoke'] if a.smoke else []))
            step(os.path.join(here, 'export.py'), '--checkpoint', model, '--out', export)
            step(os.path.join(here, 'score.py'), '--checkpoint', model, '--export', export, '--out', out, '--preds', f'{run}-int8')
        with open(out, encoding='utf8') as f:
            runs[seed] = json.load(f)

    summary = summarize(a.recipe, a.arch, runs)
    path = os.path.join(SCORES, f'{a.recipe}.json')
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        json.dump(summary, f, ensure_ascii=False, indent=1)
    print(f"seed means: {json.dumps(summary['means'])}\nshipped seed: {summary['chosen']}\nwrote {path}")


if __name__ == '__main__':
    main()
