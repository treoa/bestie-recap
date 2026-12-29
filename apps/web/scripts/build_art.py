"""Inks the public-domain prints and the paper grain into a module for the cards.

A card is one SVG string that has to carry its own pictures: nothing may be fetched,
and the demo works offline. So they are inlined as data URIs.

Regenerate from the repository root (needs numpy and Pillow):
    python -I apps/web/scripts/build_art.py
The sources and their credits are in design/mockups; the site serves
apps/web/public/art-credits.txt.

To use your own art instead of a print, save it as design/mockups/art-src/own-<name>.jpg
(or .png), with <name> one of the keys of PRINTS, and run this again. It is cropped from
the middle and printed in the same three inks. Only use art you have the rights to.
"""

import base64
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

WEB = Path(__file__).resolve().parent.parent
ART = WEB.parent.parent / "design" / "mockups" / "art-src"

PAPER = np.array([242, 242, 242], dtype=float)
ORANGE = np.array([240, 92, 15], dtype=float)
BLACK = np.array([20, 18, 16], dtype=float)

# Pixels kept per card unit. The grain over everything hides the softness, and the
# whole set stays well under a megabyte.
DENSITY = 0.75
QUALITY = 70

# name: (file, crop as fractions, size on the card in card units, saturation that turns orange)
PRINTS = {
    "flames": ("met-73623.jpg", (0.10, 0.12, 0.90, 0.95), (960, 1180), (0.20, 0.42)),
    "carp": ("met-54158.jpg", (0.02, 0.0, 0.98, 1.0), (960, 1014), (0.20, 0.42)),
    "night": ("aic-196863.jpg", (0.07, 0.07, 0.94, 0.965), (960, 1180), (0.20, 0.42)),
    "smile": ("aic-152844.jpg", (0.08, 0.06, 0.90, 0.80), (560, 720), (0.20, 0.42)),
    "actor": ("met-37358.jpg", (0.20, 0.06, 0.88, 0.76), (540, 720), (0.22, 0.45)),
    "snow": ("met-56915.jpg", (0.26, 0.05, 0.93, 0.95), (960, 900), (0.20, 0.42)),
    # A high warm threshold: the wave's buff sky is paper, not the spot colour.
    "wave": ("met-45434.jpg", (0.0, 0.14, 1.0, 0.82), (960, 400), (0.40, 0.62)),
}

# One for each cover word, at the size of the cover's panel. Smaller and harder compressed
# than the rest: there are many of them, and a pair sees only one.
COVER = (528, 720)
COVER_DENSITY = 0.7
COVER_QUALITY = 60
PRINTS |= {
    "fuji": ("met-36490.jpg", (0.47, 0.05, 0.93, 0.95), COVER, (0.20, 0.42)),
    "gust": ("met-55735.jpg", (0.20, 0.05, 0.64, 0.95), COVER, (0.26, 0.48)),
    "umbrella": ("met-56791.jpg", (0.05, 0.05, 0.95, 0.96), COVER, (0.34, 0.56)),
    "plum": ("met-58262.jpg", (0.06, 0.08, 0.92, 0.92), COVER, (0.34, 0.54)),
    "shower": ("met-55433.jpg", (0.08, 0.05, 0.92, 0.93), COVER, (0.26, 0.48)),
    "maple": ("met-37096.jpg", (0.07, 0.07, 0.93, 0.93), COVER, (0.20, 0.42)),
    "drum": ("met-56933.jpg", (0.06, 0.05, 0.93, 0.95), COVER, (0.34, 0.56)),
    "verandah": ("met-36633.jpg", (0.06, 0.05, 0.80, 0.90), COVER, (0.28, 0.50)),
    "mirror": ("met-54868.jpg", (0.33, 0.06, 0.76, 0.94), COVER, (0.32, 0.54)),
    "fireworks": ("met-37093.jpg", (0.06, 0.04, 0.94, 0.94), COVER, (0.24, 0.46)),
    "sails": ("met-49932.jpg", (0.17, 0.09, 0.63, 0.91), COVER, (0.28, 0.50)),
}


# Above 1 darkens the midtones: a night sky stretched to the full range comes out as day.
GAMMA = {"fireworks": 2.2}


def data_url(image, kind, **options):
    buffer = io.BytesIO()
    image.save(buffer, kind, **options)
    mime = "jpeg" if kind == "JPEG" else "png"
    return f"data:image/{mime};base64,{base64.b64encode(buffer.getvalue()).decode()}"


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def inked(name, box, size, warm, density=DENSITY, gamma=1.0, contrast=1.3, screen=0.5):
    """Crops to `box` (fractions), fills `size`, and reprints in black, orange and paper."""
    image = Image.open(name).convert("RGB")
    w, h = image.size
    image = image.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
    scale = max(size[0] / image.width, size[1] / image.height)
    image = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
    left, top = (image.width - size[0]) // 2, (image.height - size[1]) // 2
    image = image.crop((left, top, left + size[0], top + size[1]))
    image = image.filter(ImageFilter.UnsharpMask(radius=2, percent=80, threshold=2))

    rgb = np.asarray(image, dtype=float) / 255
    hsv = np.asarray(image.convert("HSV"), dtype=float) / 255
    hue, saturation = hsv[..., 0] * 360, hsv[..., 1]
    light = rgb @ [0.299, 0.587, 0.114]
    low, high = np.percentile(light, 2), np.percentile(light, 93)
    light = np.clip((light - low) / (high - low), 0, 1) ** gamma
    light = np.clip((light - 0.5) * contrast + 0.5, 0, 1)

    # Reds, oranges and saturated yellows become the one spot colour.
    is_warm = ((hue < 52) | (hue > 330)).astype(float)
    amount = np.clip((saturation - warm[0]) / (warm[1] - warm[0]), 0, 1) * is_warm
    grey = mix(np.broadcast_to(BLACK, rgb.shape), PAPER, light)
    spot = mix(np.broadcast_to(BLACK, rgb.shape), ORANGE, np.clip(light * 6 - 0.2, 0, 1))
    spot = mix(spot, PAPER, np.clip((light - 0.86) * 4, 0, 1))
    out = grey + (spot - grey) * amount[..., None]

    # A 45 degree dot screen over the grey midtones, as in a printed duotone.
    y, x = np.mgrid[0 : size[1], 0 : size[0]]
    u, v = (x + y) / np.sqrt(2), (x - y) / np.sqrt(2)
    pitch = 7.0 * density
    dots = (np.cos(2 * np.pi * u / pitch) + np.cos(2 * np.pi * v / pitch)) / 4 + 0.5
    printed = mix(np.broadcast_to(BLACK, rgb.shape), PAPER, np.clip((light - dots) * 3 + 0.5, 0, 1))
    midtone = np.clip(1 - np.abs(light - 0.5) / 0.3, 0, 1) * (1 - amount) * screen
    out = out + (printed - out) * midtone[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def grain(size=300, strength=19.0):
    """A tile of dark and light specks, as on uncoated paper.

    Drawn over twice as many card units as it has pixels: single-unit specks average
    away when a phone scales the card down.
    """
    rng = np.random.default_rng(2026)
    fine = rng.standard_normal((size, size))
    soft = np.asarray(
        Image.fromarray((rng.standard_normal((size, size)) * 40 + 128).clip(0, 255).astype(np.uint8))
        .filter(ImageFilter.GaussianBlur(0.8)),
        dtype=float,
    )
    soft = (soft - soft.mean()) / soft.std()
    # Mostly single-pixel noise: much blurred noise reads as plaster, not film.
    noise = fine + 0.35 * soft
    noise /= noise.std()
    # A palette of dark and light specks at a few opacities is far smaller than truecolour.
    levels = np.array([0, 5, 10, 16, 23, 31, 40, 52, 66])
    n = len(levels) - 1
    alpha = np.clip(np.abs(noise) * strength, 0, levels[-1])
    step = np.abs(alpha[..., None] - levels).argmin(axis=-1)
    index = np.where(step == 0, 0, np.where(noise < 0, step, step + n)).astype(np.uint8)
    image = Image.fromarray(index, mode="P")
    image.putpalette([0, 0, 0] * (n + 1) + [255, 255, 255] * n)
    alphas = bytes([*levels, *levels[1:]])
    # The screens lay the same paper over their pages.
    image.save(WEB / "public" / "grain.png", transparency=alphas, optimize=True)
    return data_url(image, "PNG", transparency=alphas, optimize=True)


def main():
    entries = {}
    for key, (name, box, (width, height), warm) in PRINTS.items():
        cover = (width, height) == COVER
        density = COVER_DENSITY if cover else DENSITY
        pixels = (round(width * density), round(height * density))
        own = [p for p in (ART / f"own-{key}.jpg", ART / f"own-{key}.png") if p.exists()]
        file, box = (own[0], (0.0, 0.0, 1.0, 1.0)) if own else (ART / name, box)
        quality = COVER_QUALITY if cover else QUALITY
        image = inked(file, box, pixels, warm, density, GAMMA.get(key, 1.0))
        href = data_url(image, "JPEG", quality=quality, optimize=True)
        entries[key] = {"href": href, "width": width, "height": height}
    entries["grain"] = {"href": grain(), "width": 600, "height": 600}
    print({key: f"{len(entry['href']) // 1024} KB" for key, entry in entries.items()})

    out = WEB / "src" / "cards" / "prints.ts"
    lines = "".join(f"  {key}: {json.dumps(entry)},\n" for key, entry in entries.items())
    out.write_text(
        "// Generated by scripts/build_art.py from public-domain prints (see\n"
        "// apps/web/public/art-credits.txt). Do not edit. Sizes are in card units.\n\n"
        "export interface Print {\n  href: string;\n  width: number;\n  height: number;\n}\n\n"
        "export const PRINTS = {\n"
        f"{lines}"
        "} satisfies Record<string, Print>;\n\n"
        "export type PrintName = keyof typeof PRINTS;\n",
        encoding="utf-8",
    )
    print(out, out.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
