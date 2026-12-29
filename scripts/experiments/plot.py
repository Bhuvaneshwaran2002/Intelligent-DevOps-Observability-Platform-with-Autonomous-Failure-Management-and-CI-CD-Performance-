from pathlib import Path
import csv
from statistics import mean

folder = Path("docs/experiments")
rows = list(csv.DictReader((folder / "loopback.csv").open()))
keys = ["detect_ms", "onset_to_verified_ms"]
maximum = max(float(r[keys[1]]) for r in rows)
svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="800" height="420" style="font:15px sans-serif;background:#10141a;fill:white">',
       '<text x="24" y="32">Loopback HTTP · milliseconds from fault injection</text>',
       '<text x="24" y="62" fill="#22d3ee">Detection</text><text x="170" y="62" fill="#a78bfa">Through verification</text>']
for i, r in enumerate(rows):
    y = 86 + i * 32
    svg.append(f'<text x="24" y="{y+12}">{i+1}</text>')
    for key, color in zip(keys[::-1], ["#a78bfa", "#22d3ee"]):
        w = float(r[key]) / maximum * 570
        svg.append(f'<rect x="60" y="{y}" width="{w}" height="16" fill="{color}"/>')
    labels = " / ".join(f"{float(r[k]):.3f}" for k in keys)
    svg.append(f'<text x="645" y="{y+14}">{labels}</text>')
svg.append("</svg>")
(folder / "loopback.svg").write_text("\n".join(svg), encoding="utf8")
for k in keys:
    print(k, mean(float(r[k]) for r in rows))
