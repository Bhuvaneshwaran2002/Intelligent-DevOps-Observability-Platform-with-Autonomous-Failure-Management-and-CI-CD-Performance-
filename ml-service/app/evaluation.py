"""Classification evaluation from explicitly labelled, held-out observations."""
from datetime import datetime


def evaluate(rows, trained_at):
    counts = dict(tp=0, tn=0, fp=0, fn=0)
    previous = datetime.fromisoformat(trained_at)
    if previous.tzinfo is None:
        raise ValueError("Timezone required")
    for row in rows:
        at = datetime.fromisoformat(row["observed_at"])
        if at.tzinfo is None or at <= previous:
            raise ValueError("After training, supply strictly increasing UTC timestamps")
        previous = at
        truth, predicted = row["fault"], row["anomaly"]
        if type(truth) is not bool or type(predicted) is not bool:
            raise ValueError("Boolean labels and predictions required")
        counts[("t" if truth == predicted else "f") + ("p" if predicted else "n")] += 1
    tp, tn, fp, fn = counts.values()
    if not tp + fn or not tn + fp:
        raise ValueError("Include both normal and fault observations")

    def ratio(a, b):
        return a / b if b else None

    return dict(counts=counts, accuracy=ratio(tp + tn, sum(counts.values())),
                precision=ratio(tp, tp + fp), recall=ratio(tp, tp + fn),
                f1=ratio(2 * tp, 2 * tp + fp + fn), false_positive_rate=ratio(fp, fp + tn),
                false_negative_rate=ratio(fn, fn + tp))
