import sys
from PIL import Image, ImageDraw, ImageFont
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGBA")
ov = Image.new("RGBA", im.size, (0,0,0,0))
d = ImageDraw.Draw(ov)
try:
    f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 11)
except OSError:
    f = ImageFont.load_default()
# repere : coin interieur haut-gauche du plan = (72,148), 1 m = 100 px
X0, Y0, S = 72, 148, 100
def m(x, y): return (X0 + x*S, Y0 + y*S)
items = [
    # (label, x m, y m, largeur m, profondeur m)
    ("Bureau\n1,4 × 0,7", 1.1, 0.06, 1.4, 0.7),   # sous la fenetre du bureau
    ("Établi\n0,7 × 1,5", 2.7, 0.06, 0.7, 1.5),   # contre la cloison droite du bureau
    ("Lampe",            10.45, 0.1, 0.4, 0.4),   # angle du sejour
    ("Clim",              9.0, 5.72, 0.9, 0.24),  # split mural, mur bas du sejour
    ("Lave-\nlinge",      5.14, 5.34, 0.6, 0.6),   # SDB, angle bas-droit
    ("Frigo",             7.34, 3.06, 0.6, 0.65),  # cuisine, angle haut-droit
]
for label, x, y, w, h in items:
    a, b = m(x, y), m(x+w, y+h)
    d.rectangle([a, b], fill=(160,160,160,150), outline=(220,220,220,255), width=2)
    cx, cy = (a[0]+b[0])/2, (a[1]+b[1])/2
    d.multiline_text((cx, cy), label, font=f, fill=(255,255,255,255), anchor="mm", align="center")
Image.alpha_composite(im, ov).convert("RGB").save(dst)
