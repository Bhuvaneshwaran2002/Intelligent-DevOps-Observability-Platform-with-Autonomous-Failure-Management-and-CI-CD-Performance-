from scripts.experiments.summarize import calculate
import unittest


class TrialsTest(unittest.TestCase):
    def test_keep_failed_and_undetected(self):
        t = dict(id=1, start="2020-01-01T00:00:00Z", end="2020-01-01T00:00:20Z",
                 method="automatic", scenario="fixture", healthy=1, scheduled=2, outcome="failed")
        success = dict(t, id=2, detected="2020-01-01T00:00:05Z", action="2020-01-01T00:00:06Z",
                       verified="2020-01-01T00:00:10Z", outcome="success")
        row, = calculate([t, success])
        self.assertEqual((row["trials"],row["success"],row["mttd_s"],row["mttr_s"]), (2,.5,5,10))
        with self.assertRaises(ValueError):
            list(calculate([t,t]))
        with self.assertRaises(ValueError):
            list(calculate([dict(success,verified=None)]))
