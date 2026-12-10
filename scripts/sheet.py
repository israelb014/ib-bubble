# Contact sheet of QA screenshots: python3 scripts/sheet.py <outfile> <files...>
import sys
from PIL import Image, ImageDraw
out, files = sys.argv[1], sys.argv[2:]
W = 780
tiles = []
for f in files:
    im = Image.open(f).convert('RGB')
    h = int(im.height * W / im.width)
    im = im.resize((W, h), Image.LANCZOS)
    t = Image.new('RGB', (W, h + 22), (0, 0, 0))
    t.paste(im, (0, 22))
    ImageDraw.Draw(t).text((6, 4), f.split('/')[-1], fill=(255, 255, 0))
    tiles.append(t)
cols = 2
rows = (len(tiles) + cols - 1) // cols
rh = [max(t.height for t in tiles[r * cols:(r + 1) * cols]) for r in range(rows)]
sheet = Image.new('RGB', (W * cols + 10, sum(rh) + 5 * rows), (40, 40, 40))
y = 0
for r in range(rows):
    for c in range(cols):
        i = r * cols + c
        if i < len(tiles): sheet.paste(tiles[i], (c * (W + 10), y))
    y += rh[r] + 5
sheet.save(out)
