"""Scoring tests. Run with the kit's venv: python -m unittest testing/coref/test_score.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from fastcoref.utilities.metrics import CorefEvaluator  # noqa: E402
from fastcoref.utilities.util import extract_clusters, extract_mentions_to_clusters  # noqa: E402
from score import check_results  # noqa: E402

DOCS = [  # (predicted, gold) clusters as word spans
    ([[(0, 0), (3, 3)], [(5, 6), (9, 9)]], [[(0, 0), (3, 3), (9, 9)], [(5, 6), (12, 12)]]),
    ([[(1, 1), (4, 4), (8, 8)]], [[(1, 1), (4, 4)], [(8, 8), (11, 11)]]),
    ([], [[(2, 2), (7, 7)]]),
]


def doc_counts(predicted, gold):
    p, g = extract_clusters(predicted), extract_clusters(gold)
    e = CorefEvaluator()
    e.update(p, g, extract_mentions_to_clusters(p), extract_mentions_to_clusters(g))
    return [list(m.get_counts()) for m in e.evaluators]


class ConllFromCounts(unittest.TestCase):
    def test_summed_document_counts_match_one_evaluator_over_the_corpus(self):
        whole = CorefEvaluator()
        for predicted, gold in DOCS:
            p, g = extract_clusters(predicted), extract_clusters(gold)
            whole.update(p, g, extract_mentions_to_clusters(p), extract_mentions_to_clusters(g))
        self.assertAlmostEqual(kit.conll_from_counts([doc_counts(*d) for d in DOCS]), whole.get_f1(), places=12)

    def test_a_corpus_with_no_predictions_scores_zero(self):
        self.assertEqual(kit.conll_from_counts([doc_counts([], DOCS[2][1])]), 0)


def passage(*checks):
    # "Mira nodded. She drew a key. Tom watched her."
    return {'id': 'p', 'mentions': [
        {'start': 0, 'end': 4, 'entity': 'mira'}, {'start': 13, 'end': 16, 'entity': 'mira'},
        {'start': 22, 'end': 27, 'entity': 'NONE'}, {'start': 29, 'end': 32, 'entity': 'tom'},
        {'start': 41, 'end': 44, 'entity': 'mira'}], 'checks': list(checks)}


SHE = {'name': 'p/she', 'start': 13, 'end': 16, 'entity': 'mira'}


class Checks(unittest.TestCase):
    def test_passes_when_the_mention_links_to_its_entity(self):
        self.assertEqual(check_results([passage(SHE)], {'p': [[[0, 4], [13, 16]]]}), {'p/she': True})

    def test_fails_when_the_cluster_also_holds_another_character(self):
        self.assertEqual(check_results([passage(SHE)], {'p': [[[0, 4], [13, 16], [29, 32]]]}), {'p/she': False})

    def test_fails_when_the_mention_is_in_no_cluster(self):
        self.assertEqual(check_results([passage(SHE)], {'p': [[[0, 4], [41, 44]]]}), {'p/she': False})

    def test_fails_when_the_mention_links_only_to_the_wrong_entity(self):
        self.assertEqual(check_results([passage(SHE)], {'p': [[[13, 16], [29, 32]]]}), {'p/she': False})

    def test_fails_when_the_cluster_holds_no_other_mention_of_the_entity(self):
        self.assertEqual(check_results([passage(SHE)], {'p': [[[13, 16], [22, 27]]]}), {'p/she': False})

    def test_a_non_character_mention_in_the_cluster_does_not_fail_it(self):
        self.assertEqual(check_results([passage(SHE)], {'p': [[[0, 4], [13, 16], [22, 27]]]}), {'p/she': True})

    def test_refuses_a_check_name_used_twice(self):
        with self.assertRaises(SystemExit):
            check_results([passage(SHE, dict(SHE, start=41, end=44))], {'p': []})


if __name__ == '__main__':
    unittest.main()
