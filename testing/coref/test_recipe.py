"""Recipe summary tests. Run with the kit's venv: python -m unittest testing/coref/test_recipe.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recipe import summarize  # noqa: E402


def scores(narration, litbank, real):
    return {'model': {'arch': 'fcoref'},
            'dev': {'narration-dev': {'f1': narration, 'sha256': 'n', 'docs': {'a': []}}, 'litbank-test': {'f1': litbank, 'sha256': 'l'}},
            'gold': {'real': {'links': {'f1': real}, 'sha256': 'r', 'clusters': {'p': [[[0, 1], [2, 3]]]}},
                     'quotes': {'sha256': 'q', 'clusters': {}},
                     'checks': {'sha256': 'c', 'results': {'p/she': True}, 'clusters': {}}}}


class Summarize(unittest.TestCase):
    def test_ships_the_median_seed_by_narration_dev(self):
        s = summarize('r', 'fcoref', {42: scores(0.72, 0.6, 0.9), 7: scores(0.70, 0.5, 0.8), 1234: scores(0.75, 0.4, 0.7)})
        self.assertEqual(s['chosen'], 42)
        self.assertEqual(s['seeds'], [7, 42, 1234])

    def test_ships_the_lower_middle_seed_of_an_even_count(self):
        self.assertEqual(summarize('r', 'fcoref', {1: scores(0.8, 0, 0), 2: scores(0.6, 0, 0)})['chosen'], 2)

    def test_averages_every_dev_and_gold_set_over_the_seeds(self):
        s = summarize('r', 'fcoref', {1: scores(0.7, 0.6, 0.9), 2: scores(0.8, 0.5, 0.8)})
        self.assertEqual(s['means'], {'dev': {'litbank-test': 0.55, 'narration-dev': 0.75}, 'gold': {'real': 0.85}})

    def test_keeps_counts_and_checks_but_drops_gold_clusters(self):
        run = summarize('r', 'fcoref', {1: scores(0.7, 0.6, 0.9)})['runs']['1']
        self.assertEqual(run['gold'], {'real': {'links': {'f1': 0.9}, 'sha256': 'r'}, 'quotes': {'sha256': 'q'},
                                       'checks': {'sha256': 'c', 'results': {'p/she': True}}})
        self.assertEqual(run['dev']['narration-dev']['docs'], {'a': []})

    def test_refuses_seeds_without_narration_dev(self):
        bare = scores(0.7, 0.6, 0.9)
        del bare['dev']['narration-dev']
        with self.assertRaises(SystemExit):
            summarize('r', 'fcoref', {1: bare})


if __name__ == '__main__':
    unittest.main()
