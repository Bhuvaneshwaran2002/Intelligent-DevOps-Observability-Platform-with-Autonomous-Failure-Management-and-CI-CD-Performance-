import unittest
from app.evaluation import evaluate


class Evaluation(unittest.TestCase):
    start = "2025-01-01T00:00:00+00:00"

    def rows(self):
        return [dict(observed_at=f"2025-01-01T00:00:0{i}+00:00", fault=x, anomaly=y)
                for i, (x, y) in enumerate([(True, True), (False, True), (False, False), (True, False)], 1)]

    def test_matrix(self):
        result = evaluate(self.rows(), self.start)
        self.assertEqual(result.pop("counts"), dict(tp=1, tn=1, fp=1, fn=1))
        self.assertTrue(all(v == .5 for v in result.values()))

    def test_no_predictions(self):
        self.assertIsNone(evaluate([dict(r, anomaly=False) for r in self.rows()], self.start)["precision"])

    def test_reject_invalid_labels_and_leakage(self):
        for rows in [self.rows()[:1], self.rows()[::-1], [dict(r, fault=None) for r in self.rows()],
                     [dict(r, observed_at=self.start) for r in self.rows()]]:
            with self.assertRaises(ValueError):
                evaluate(rows, self.start)
