"""Builds the mock-up assets: inked prints, a grain tile and glyph outlines.

Run with python -I: it reads downloaded files. The argument is this folder:
    python -I assets.py .
"""

import base64
import io
import json
import sys
from pathlib import Path

import numpy as np
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image, ImageFilter

SCRATCH = Path(sys.argv[1])
ART = SCRATCH / "art-src"
FONTS = SCRATCH
OUT = SCRATCH

PAPER = np.array([242, 242, 242], dtype=float)
ORANGE = np.array([240, 92, 15], dtype=float)
BLACK = np.array([20, 18, 16], dtype=float)


def data_url(image, kind, **options):
    buffer = io.BytesIO()
    image.save(buffer, kind, **options)
    mime = "jpeg" if kind == "JPEG" else "png"
    return f"data:image/{mime};base64,{base64.b64encode(buffer.getvalue()).decode()}", buffer.tell()


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def inked(name, box, size, warm=(0.30, 0.52), contrast=1.25, screen=0.35):
    """Crops to `box` (fractions), fills `size`, and reprints in black, orange and paper."""
    image = Image.open(ART / name).convert("RGB")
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
    light = np.clip((light - low) / (high - low), 0, 1)
    light = np.clip((light - 0.5) * contrast + 0.5, 0, 1)

    # Reds, oranges and saturated yellows become the one spot colour.
    is_warm = ((hue < 52) | (hue > 330)).astype(float)
    amount = np.clip((saturation - warm[0]) / (warm[1] - warm[0]), 0, 1) * is_warm
    grey = mix(np.broadcast_to(BLACK, rgb.shape), PAPER, light)
    spot = mix(np.broadcast_to(BLACK, rgb.shape), ORANGE, np.clip(light * 6 - 0.2, 0, 1))
    spot = mix(spot, PAPER, np.clip((light - 0.86) * 4, 0, 1))
    out = grey + (spot - grey) * amount[..., None]

    # A 45 degree dot screen over the grey midtones, as in a printed duotone.
    y, x = np.mgrid[0:size[1], 0:size[0]]
    u, v = (x + y) / np.sqrt(2), (x - y) / np.sqrt(2)
    pitch = 7.0
    dots = (np.cos(2 * np.pi * u / pitch) + np.cos(2 * np.pi * v / pitch)) / 4 + 0.5
    printed = mix(np.broadcast_to(BLACK, rgb.shape), PAPER, np.clip((light - dots) * 3 + 0.5, 0, 1))
    midtone = np.clip(1 - np.abs(light - 0.5) / 0.3, 0, 1) * (1 - amount) * screen
    out = out + (printed - out) * midtone[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def grain(size=384, strength=10.5):
    """A tile of fine dark and light specks. strength 10.5 gives flat paper a spread near the
    reference's 5.8; the paper is set a little light because the dark specks pull it down."""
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
    levels = np.array([0, 3, 6, 9, 12, 16, 21, 27, 34])
    n = len(levels) - 1
    alpha = np.clip(np.abs(noise) * strength, 0, levels[-1])
    step = np.abs(alpha[..., None] - levels).argmin(axis=-1)
    index = np.where(step == 0, 0, np.where(noise < 0, step, step + n)).astype(np.uint8)
    image = Image.fromarray(index, mode="P")
    image.putpalette([0, 0, 0] * (n + 1) + [255, 255, 255] * n)
    return data_url(image, "PNG", transparency=bytes([*levels, *levels[1:]]), optimize=True)


class PathPen(BasePen):
    def __init__(self, glyph_set):
        super().__init__(glyph_set)
        self.commands = []

    def _write(self, command, *points):
        self.commands.append(command + " ".join(str(n) for x, y in points for n in (round(x), -round(y))))

    def _moveTo(self, p):
        self._write("M", p)

    def _lineTo(self, p):
        self._write("L", p)

    def _qCurveToOne(self, control, p):
        self._write("Q", control, p)

    def _curveToOne(self, first, second, p):
        self._write("C", first, second, p)

    def _closePath(self):
        self.commands.append("Z")


def face(fonts, characters):
    """Advance and outline per character, in 1000 units to the em, from the first font that has it."""
    glyphs = {}
    for font in fonts:
        cmap, glyph_set = font.getBestCmap(), font.getGlyphSet()
        scale = 1000 / font["head"].unitsPerEm
        for character in characters:
            name = cmap.get(ord(character))
            if name is None or character in glyphs:
                continue
            pen = PathPen(glyph_set)
            glyph_set[name].draw(pen)
            glyphs[character] = [round(font["hmtx"][name][0] * scale), " ".join(pen.commands), scale]
    missing = [c for c in characters if c not in glyphs]
    assert not missing, f"not in font: {missing}"
    return glyphs


def main():
    OUT.mkdir(exist_ok=True)
    art, sizes = {}, {}
    jobs = {
        "flames": ("met-73623.jpg", (0.10, 0.12, 0.90, 0.95), (960, 1180), {}),
        "carp": ("met-54158.jpg", (0.02, 0.0, 0.98, 1.0), (960, 1014), {}),
        "night": ("aic-196863.jpg", (0.07, 0.07, 0.94, 0.965), (960, 1180), {}),
        "smile": ("aic-152844.jpg", (0.08, 0.06, 0.90, 0.80), (560, 720), {}),
        "actor": ("met-37358.jpg", (0.20, 0.06, 0.88, 0.76), (540, 720), {"warm": (0.22, 0.45)}),
    }
    for key, (name, box, size, options) in jobs.items():
        art[key], sizes[key] = data_url(inked(name, box, size, **options), "JPEG", quality=78)
    art["grain"], sizes["grain"] = grain()
    print({k: f"{v // 1024} KB" for k, v in sizes.items()})

    # One family for everything: Rubik has Russian, Kazakh and the macrons of romanised Japanese.
    chars = "".join(chr(c) for c in [*range(32, 127), *range(0x410, 0x450)]) + "ЁёӘәҒғҚқҢңӨөҰұҮүҺһІіŌō’·—–…°“”"

    def at(weight):
        return instancer.instantiateVariableFont(TTFont(FONTS / "rubik.ttf"), {"wght": weight})

    faces = {str(weight): face([at(weight)], chars) for weight in (300, 500, 700, 900)}
    faces["wide"] = faces["900"]
    (OUT / "assets.json").write_text(json.dumps({"art": art, "faces": faces}, ensure_ascii=False))
    print((OUT / "assets.json").stat().st_size // 1024, "KB assets.json")


if __name__ == "__main__":
    main()
