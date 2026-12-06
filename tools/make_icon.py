"""Generate the marketplace icon (180x180 PNG) from the QP badge geometry.

Run with system Python 3.12 (has Pillow):
    python tools/make_icon.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icon-180.png"

S = 4                      # supersample factor for anti-aliasing
N = 180 * S
K = N / 24                 # SVG viewBox 24 -> output scale

BRAND = (15, 108, 189, 255)   # Fluent 2 brand blue #0F6CBD
WHITE = (255, 255, 255, 255)

img = Image.new("RGBA", (N, N), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# Rounded-square badge, matching the sidebar row icon.
d.rounded_rectangle(
    [2.25 * K, 2.25 * K, 21.75 * K, 21.75 * K],
    radius=5.5 * K,
    fill=BRAND,
)

w = int(1.9 * K)
# Prompt glyph: "<" + underscore
d.line([(6.8 * K, 8.4 * K), (10 * K, 12 * K), (6.8 * K, 15.6 * K)],
       fill=WHITE, width=w, joint="curve")
d.line([(11.6 * K, 15.8 * K), (15.1 * K, 15.8 * K)], fill=WHITE, width=w)

# Lightning bolt (QuickPrompt accent)
bolt = [
    (17.9 * K, 5.7 * K), (14.9 * K, 10.0 * K), (16.8 * K, 10.0 * K),
    (14.5 * K, 13.5 * K), (18.9 * K, 8.8 * K), (17.0 * K, 8.8 * K),
    (18.8 * K, 5.7 * K),
]
d.polygon(bolt, fill=WHITE)

img.resize((180, 180), Image.LANCZOS).save(OUT)
print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")
