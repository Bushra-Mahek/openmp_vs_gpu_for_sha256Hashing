"""Generate an SVG chart from measured CPU benchmark CSV data (stdlib only)."""
import csv
from pathlib import Path

source = Path("results/cpu_results.csv")
output = Path("results/cpu_execution_times.svg")
rows = list(csv.DictReader(source.open(newline="", encoding="utf-8")))
data = [(int(r["candidates"]), float(r["sequential_ms"])) for r in rows]
w, h, left, top, right, bottom = 900, 520, 100, 55, 35, 90
plot_w, plot_h = w-left-right, h-top-bottom
max_y = max(v for _, v in data) * 1.08
max_x = max(n for n, _ in data)
def x(n): return left + plot_w*n/max_x
def y(v): return top + plot_h*(1-v/max_y)
parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
         '<rect width="100%" height="100%" fill="white"/>',
         '<text x="450" y="28" text-anchor="middle" font-family="Arial" font-size="20">Sequential CPU SHA-256 benchmark</text>']
for tick in range(6):
    value=max_y*tick/5; yy=y(value)
    parts.append(f'<line x1="{left}" y1="{yy:.1f}" x2="{w-right}" y2="{yy:.1f}" stroke="#ddd"/>')
    parts.append(f'<text x="{left-12}" y="{yy+5:.1f}" text-anchor="end" font-family="Arial" font-size="12">{value:.0f}</text>')
for n, _ in data:
    parts.append(f'<text x="{x(n):.1f}" y="{h-bottom+20}" text-anchor="middle" font-family="Arial" font-size="11">{n:,}</text>')
points=[]
for n,v in data:
    points.append(f'{x(n):.1f},{y(v):.1f}')
    parts.append(f'<circle cx="{x(n):.1f}" cy="{y(v):.1f}" r="5" fill="#1463a5"/>')
    parts.append(f'<text x="{x(n):.1f}" y="{y(v)-10:.1f}" text-anchor="middle" font-family="Arial" font-size="12">{v:.1f} ms</text>')
parts.append(f'<polyline points="{" ".join(points)}" fill="none" stroke="#1463a5" stroke-width="3"/>')
parts += [f'<line x1="{left}" y1="{top}" x2="{left}" y2="{h-bottom}" stroke="#222"/>',
          f'<line x1="{left}" y1="{h-bottom}" x2="{w-right}" y2="{h-bottom}" stroke="#222"/>',
          f'<text x="{left+plot_w/2}" y="{h-25}" text-anchor="middle" font-family="Arial" font-size="14">Candidates processed</text>',
          f'<text transform="translate(24 {top+plot_h/2}) rotate(-90)" text-anchor="middle" font-family="Arial" font-size="14">Average execution time (ms)</text>',
          '<text x="450" y="495" text-anchor="middle" font-family="Arial" font-size="11" fill="#555">CPU measurements from this machine; no GPU data available</text>', '</svg>']
output.write_text("\n".join(parts), encoding="utf-8")
print(f"Wrote {output}")
