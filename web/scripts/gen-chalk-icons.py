"""Gera os ícones "giz" a partir da arte enviada pela Gabi (scripts/assets/giz-base.jpg).

Recolore só o fundo (pixels saturados), preservando a textura de giz e o "G" creme.
Uso:  python3 web/scripts/gen-chalk-icons.py
Os ids precisam bater com CHALK_ICONS em shared/src/themes.ts (o teste themes.test.ts confere os arquivos).
"""
import colorsys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
BASE = ROOT / 'assets' / 'giz-base.jpg'
OUT = ROOT.parent / 'public' / 'icons'

# Fundo da arte original (mediana medida na imagem): #C65448 → h 0,016 · s 0,63 · v 0,78
SRC_S, SRC_V = 0.63, 0.78

# Cores-alvo do fundo: tons fechados e pastéis. None = mantém a arte original.
TARGETS = {
    'giz-terracota': None,
    'giz-cereja': '#8E3A3A',
    'giz-rose': '#B5737B',
    'giz-malva': '#8C6A7F',
    'giz-musgo': '#6B7048',
    'giz-marrom': '#7A5240',
}

SIZES = [('192', 192), ('512', 512), ('maskable-512', 512), ('apple-touch-icon', 180)]


def hex_to_hsv(h):
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return colorsys.rgb_to_hsv(r, g, b)


def recolor(img, target):
    if target is None:
        return img.copy()
    th, ts, tv = hex_to_hsv(target)
    out = img.copy()
    src, dst = img.load(), out.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b = (c / 255 for c in src[x, y])
            h, s, v = colorsys.rgb_to_hsv(r, g, b)
            # Peso: 0 no "G" creme (pouco saturado), 1 no fundo terracota.
            w = min(1.0, max(0.0, (s - 0.25) / 0.30))
            if w == 0:
                continue
            nr, ng, nb = colorsys.hsv_to_rgb(th, min(1.0, s * ts / SRC_S), min(1.0, v * tv / SRC_V))
            dst[x, y] = tuple(round(255 * (o * (1 - w) + n * w)) for o, n in ((r, nr), (g, ng), (b, nb)))
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    base = Image.open(BASE).convert('RGB')
    for icon_id, target in TARGETS.items():
        art = recolor(base, target)
        for suffix, size in SIZES:
            art.resize((size, size), Image.LANCZOS).save(OUT / f'{icon_id}-{suffix}.png', optimize=True)
        print('gerado', icon_id)


if __name__ == '__main__':
    main()
