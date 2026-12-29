import unittest
from app.risk import assess, clean


class RiskTest(unittest.TestCase):
    def test_missing(self):
        self.assertEqual(clean({"cpu": None, "up": 1}), {"up": 1})

    def test_invalid(self):
        for value in (-1, 2, float("nan"), float("inf"), None):
            with self.assertRaises(ValueError):
                clean({"cpu": value})

    def test_levels(self):
        for cpu, expected in zip([0, .35, .65, .9], ["Low", "Medium", "High", "Critical"]):
            self.assertEqual(assess("a", {"cpu": cpu})["risk_level"], expected)

    def test_down(self):
        self.assertEqual(assess("a", {"up": 0})["failure_type"], "Service crash")
