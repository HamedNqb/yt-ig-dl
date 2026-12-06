from PIL import Image, ImageDraw
from pathlib import Path

out = Path(__file__).parent

def make(size, name, pad=0):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # gradient background
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * size)
            r = int(139 + (34 - 139) * t)
            g = int(92 + (211 - 92) * t)
            b = int(246 + (238 - 246) * t)
            d.point((x, y), fill=(r, g, b, 255))
    # rounded corners via mask
    radius = int(size * (0.22 if pad == 0 else 0.5))
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    img.putalpha(mask)

    # download arrow
    cx, cy = size / 2, size / 2
    inset = size * (0.24 if pad == 0 else 0.30)
    w = size * 0.055
    top = cy - inset * 0.75
    bottom = cy + inset * 0.45
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((cx - w / 2, top, cx + w / 2, bottom), radius=w / 2, fill=(255, 255, 255, 255))
    ah = inset * 0.45
    aw = inset * 0.52
    d.polygon([(cx - aw, bottom - ah * 0.55), (cx + aw, bottom - ah * 0.55), (cx, bottom + ah * 0.45)],
              fill=(255, 255, 255, 255))
    img.save(out / name)
    print(name)

for s in (192, 512):
    make(s, f"icon-{s}.png")
make(512, "maskable-512.png", pad=1)
make(180, "apple-touch-icon.png")
