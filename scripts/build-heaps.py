# Fills the four auction rooms with clutter, cut out of our own paintings.
# Run from the project folder:  pip install pillow numpy && python scripts/build-heaps.py
# Makes public/scenes/heap-<room>.webp (transparent, laid over room-<room>.jpg) and the sealed-*.webp mystery containers.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
P = "public/scenes/"
Y, S, I = "auction-yard.jpg", "storage-inside.jpg", "shop-interior.jpg"
src = {f: Image.open(P + f).convert("RGB") for f in (Y, S, I)}
def rect(a, b, c, d): return [(a, b), (c, b), (c, d), (a, d)]
CUT = {  # name: (painting, outline drawn by hand)
  "tower": (Y, [(396,763),(411,756),(441,754),(453,764),(454,797),(471,798),(473,852),(479,855),(499,860),(499,867),(512,871),(511,930),(461,940),(422,926),(412,923),(381,907),(380,850),(383,848),(382,798),(396,797)]),
  "crate": (Y, [(422,866),(436,862),(430,843),(446,836),(459,863),(473,852),(479,855),(499,860),(499,867),(512,871),(511,930),(461,940),(422,926)]),
  "lamp": (Y, [(462,709),(489,709),(503,749),(480,751),(480,780),(478,783),(478,850),(474,850),(474,783),(472,779),(473,751),(449,749)]),
  "tarp": (Y, [(520,748),(540,742),(555,742),(565,752),(580,780),(609,800),(609,812),(600,813),(592,850),(580,853),(579,868),(570,884),(560,898),(552,888),(543,882),(530,884),(512,872),(512,860),(506,835),(480,818),(482,800),(497,785),(508,762)]),
  "basket": (Y, [(522,918),(533,912),(535,900),(543,891),(552,892),(560,905),(563,915),(562,958),(556,962),(540,963),(531,955)]),
  "satchelbox": (Y, [(179,1168),(240,1156),(258,1172),(262,1195),(279,1208),(279,1278),(199,1301),(174,1268),(172,1208),(178,1200)]),
  "bike": (S, [(148,783),(168,778),(166,690),(180,676),(217,668),(216,621),(300,619),(322,616),(365,606),(364,553),(372,549),(432,549),(430,562),(433,598),(445,598),(455,598),(455,535),(440,531),(456,499),(474,498),(500,478),(535,468),(560,474),(584,498),(592,500),(626,533),(612,536),(600,533),(600,598),(640,600),(645,650),(690,690),(704,699),(728,735),(745,785),(746,905),(600,905),(600,812),(342,783),(217,826),(217,888),(150,893)]),
  "cardbox": (S, [(440,531),(456,499),(590,498),(626,534),(612,536),(598,533),(596,598),(456,598),(455,534)]),
  "covered": (S, [(325,239),(445,222),(455,217),(535,211),(612,208),(617,385),(627,378),(629,450),(590,465),(480,470),(340,480),(333,440),(328,400)]),
  "lantern": (S, [(207,372),(229,372),(234,396),(238,440),(242,478),(196,478),(199,440),(203,396)]),
  "rope": (S, [(160,455),(176,453),(188,480),(192,530),(188,570),(184,578),(183,640),(178,640),(178,582),(160,592),(146,570),(139,530),(142,490)]),
  "cabinet": (I, [(512,318),(606,292),(606,212),(668,212),(668,272),(718,256),(718,180),(766,176),(767,830),(720,838),(512,812)]),
  "case": (I, [(423,828),(532,815),(660,832),(656,768),(662,744),(690,744),(700,790),(698,836),(730,840),(668,860),(666,1040),(640,1058),(430,1058),(424,980)]),
  "redlamp": (I, [(712,668),(767,666),(767,855),(726,855),(744,838),(731,800),(744,752),(692,738)]),
  "amp": (I, rect(260, 912, 360, 997)),
}
def cut(name):
    f, pts = CUT[name]; xs, ys = zip(*pts); box = (min(xs), min(ys), max(xs), max(ys))
    im = src[f].crop(box); k = 4; m = Image.new("L", (im.width*k, im.height*k))
    ImageDraw.Draw(m).polygon([((x-box[0])*k, (y-box[1])*k) for x, y in pts], fill=255)
    m = m.resize(im.size, Image.LANCZOS).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.7))
    im = im.convert("RGBA"); im.putalpha(m); return im
K = 2.5; W, H = 600, 290  # the heap is drawn for a 600 x 290 room; phones see the middle 343
def grade(im, rgb, sat=1.0, con=1.0):
    a = np.array(im).astype(float); g = a[..., :3].mean(2, keepdims=True)
    c = (g + (a[..., :3] - g) * sat); c = (c - 70) * con + 70
    a[..., :3] = np.clip(c * np.array(rgb), 0, 255); return Image.fromarray(a.astype("uint8"))
def compose(jobs):
    out = Image.new("RGBA", (int(W*K), int(H*K)))
    for name, cx, base, w, *opt in jobs:
        o = opt[0] if opt else {}
        im = grade(cut(name), o.get("rgb", (1, 1, 1)), o.get("sat", 1), o.get("con", 1))
        if o.get("flip"): im = im.transpose(Image.FLIP_LEFT_RIGHT)
        im = im.resize((round(w*K), round(w*K*im.height/im.width)), Image.LANCZOS)
        if im.width > CUTW(name): im = im.filter(ImageFilter.UnsharpMask(2.2, 70, 2))
        x, y = round(cx*K - im.width/2), round(base*K - im.height)
        # a soft shadow where it touches whatever is behind and below it
        sh = Image.new("RGBA", out.size); sm = Image.new("L", out.size); sm.paste(im.getchannel("A"), (x + 8, y + 5)); sm = sm.filter(ImageFilter.GaussianBlur(9)).point(lambda v: int(v * .55))
        if not o.get("wall"): ImageDraw.Draw(sm).ellipse((x + im.width*.02, base*K - 12, x + im.width*.98, base*K + 14), fill=150); sm = sm.filter(ImageFilter.GaussianBlur(5))
        sh.paste((8, 4, 2, 255), (0, 0, *out.size), sm); out = Image.alpha_composite(out, sh)
        layer = Image.new("RGBA", out.size); layer.paste(im, (x, y)); out = Image.alpha_composite(out, layer)
    # things further from the bulb sit in the dark
    a = np.array(out).astype(float); yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    r = np.hypot((xx/K - W/2) / 235, (yy/K - 90) / 250); a[..., :3] *= (.52 + .62 * np.exp(-r**2 * .9))[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
def CUTW(n): xs = [p[0] for p in CUT[n][1]]; return max(xs) - min(xs)
warm, blue, cool = {"rgb": (1.2, 1.08, .92)}, {"rgb": (1.12, 1.1, 1.08)}, {"rgb": (1.1, 1.1, 1.12), "sat": .85}
day = {"rgb": (1.28, 1.14, 1.0)}
f = lambda d, **k: {**d, **k}
box = {"rgb": (1.45, 1.32, 1.1)}
ROOMS = {
  "garage": [("rope", 152, 126, 24, f(warm, wall=1)), ("covered", 70, 150, 92, f(warm, wall=1)), ("covered", 520, 148, 88, f(warm, wall=1, flip=1)), ("lantern", 456, 106, 20, f(warm, wall=1)),
    ("tower", 50, 226, 118, warm), ("tarp", 128, 224, 104, warm), ("tower", 500, 224, 118, f(warm, flip=1)), ("bike", 296, 230, 290, warm), ("tarp", 572, 236, 104, warm),
    ("cardbox", 250, 230, 94, box), ("cardbox", 336, 232, 98, f(box, flip=1)), ("crate", 180, 230, 70, warm), ("satchelbox", 408, 230, 72, f(day, flip=1)), ("satchelbox", 62, 250, 74, day), ("basket", 216, 232, 28, warm), ("crate", 520, 246, 76, warm)],
  "storage": [("lantern", 152, 104, 20, f(warm, wall=1)), ("covered", 300, 138, 108, f(warm, wall=1)), ("covered", 60, 150, 90, f(warm, wall=1)), ("rope", 520, 126, 24, f(warm, wall=1)),
    ("lamp", 250, 222, 58, warm), ("tarp", 310, 224, 136, warm), ("lamp", 372, 214, 56, warm), ("tower", 196, 226, 134, warm), ("tower", 428, 224, 130, f(warm, flip=1)),
    ("tarp", 78, 230, 122, f(warm, flip=1)), ("tower", 548, 228, 128, warm), ("cardbox", 312, 230, 88, box), ("crate", 120, 238, 70, warm), ("satchelbox", 492, 240, 74, f(day, flip=1)), ("basket", 262, 232, 30, warm), ("satchelbox", 28, 250, 76, day)],
  "shipping": [("covered", 168, 138, 84, f(blue, wall=1)), ("rope", 440, 120, 24, f(blue, wall=1)), ("lantern", 236, 100, 20, f(blue, wall=1)),
    ("tower", 340, 214, 130, blue), ("tower", 152, 222, 132, blue), ("lamp", 400, 212, 58, blue), ("tower", 462, 224, 138, f(blue, flip=1)), ("tarp", 250, 224, 138, blue), ("tarp", 386, 226, 104, f(blue, flip=1)),
    ("tarp", 64, 228, 130, blue), ("tower", 560, 226, 128, blue), ("cardbox", 318, 230, 84, box), ("satchelbox", 178, 236, 76, day), ("crate", 438, 234, 72, f(blue, flip=1)), ("cardbox", 92, 242, 88, f(box, flip=1)), ("crate", 26, 246, 76, blue)],
  "vault": [("cabinet", 190, 222, 104, f(cool, flip=1)), ("cabinet", 414, 222, 104, cool), ("cabinet", 84, 226, 106, f(cool, flip=1)), ("cabinet", 520, 226, 106, cool),
    ("covered", 302, 132, 92, f(cool, wall=1)), ("amp", 258, 224, 56, cool), ("case", 312, 228, 138, f(cool, sat=1)), ("redlamp", 222, 226, 34, cool), ("satchelbox", 150, 238, 70, day), ("crate", 450, 238, 70, f(cool, flip=1))],
}
if __name__ == "__main__":
    for name, jobs in ROOMS.items(): compose(jobs).save(P + f"heap-{name}.webp", quality=84, method=6)
    for name in ("cardbox", "covered"):
        im = grade(cut(name), {"cardbox": (1.5, 1.38, 1.15), "covered": (1.55, 1.42, 1.2)}[name], 1.1, 1.1)
        im.thumbnail((300, 300), Image.LANCZOS); im.save(P + f"sealed-{name}.webp", quality=88)
