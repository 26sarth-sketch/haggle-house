# Makes the game's rooms, mystery chest and clean item cut-outs from our own painted pictures.
# Run once from the project folder:  pip install pillow numpy scipy && python scripts/build-art.py
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
P = "public/"
rng = np.random.default_rng(7)
img = lambda f: Image.open(P + f).convert("RGB")
N = 1000  # room pictures are N x N

# 1. Holes: white left inside handles, rings and gaps becomes transparent (chosen by hand: file -> points)
HOLES = {
  "items/mug": [(198,113)], "items/necklace": [(119,123)], "items/ring": [(128,152)], "items/teaset": [(49,103),(229,179)],
  "items/sword": [(149,123),(98,145)], "items/crown": [(55,107),(201,105)], "items/lamp": [(145,40),(179,124),(126,152)],
  "items/flowerpot": [(137,67),(184,82),(194,78)], "items/pocketwatch": [(175,73)], "items/console": [(126,195),(104,198)],
  "items/telescope": [(148,175),(114,176)], "items/typewriter": [(140,203),(79,195),(38,172),(113,193)], "chars/priya": [(218,124),(72,219),(92,173)],
  "chars/tiffany": [(248,222),(88,176)],
}
def clean(f, pts):
    im = Image.open(P + f + ".png").convert("RGBA"); a = np.array(im).astype(float)
    white = a[..., :3].min(2)
    core, _ = nd.label((white >= 246) & (a[..., 3] > 200))
    hole = np.zeros(white.shape, bool)
    for x, y in pts:
        win = core[max(0, y-14):y+15, max(0, x-14):x+15]; ids = win[win > 0]
        if f.endswith("necklace") or f.endswith("ring"): ids = np.array([np.argmax(np.bincount(core[core > 0]))])
        if len(ids): hole |= core == np.bincount(ids).argmax()
    if not hole.any(): return
    # the soft edge: fade pixels next to the hole by how white they still are
    ring = nd.binary_dilation(hole, iterations=2) & ~hole
    alpha = a[..., 3].copy(); alpha[hole] = 0
    k = np.clip((255 - white) / 90, 0, 1); alpha[ring] = np.minimum(alpha[ring], k[ring] * 255)
    dark = ring & (k > 0.05)
    for c in range(3): a[..., c][dark] = np.clip((a[..., c][dark] - 255 * (1 - k[dark])) / k[dark], 0, 255)
    a[..., 3] = alpha
    Image.fromarray(a.astype("uint8")).save(P + f + ".png", optimize=True)
for f, pts in HOLES.items(): clean(f, pts)
# ...and a hair is trimmed off every outline, so no white fringe shows on dark backgrounds
import glob
for f in glob.glob(P + "items/*.png") + glob.glob(P + "chars/*.png"):
    a = np.array(Image.open(f).convert("RGBA")).astype(float); solid = a[..., 3] > 128
    pad = np.pad(solid, 2, mode="edge"); inner = nd.binary_erosion(pad, iterations=2 if "chars" in f else 1, border_value=1)[2:-2, 2:-2]
    near = nd.distance_transform_edt(~inner, return_indices=True)[1]
    a[..., :3] = a[near[0], near[1], :3]  # edge pixels take the colour just inside them
    a[..., 3] = np.minimum(a[..., 3], np.clip(nd.gaussian_filter(inner.astype(float), .7, mode="nearest") * 1.25, 0, 1) * 255)
    Image.fromarray(a.astype("uint8")).save(f, optimize=True)

# 2. The mystery chest, cut out of the storage painting
src = img("scenes/storage-inside.jpg"); s = np.array(src).astype(float)
for y in range(905, 1108):                       # a suitcase hides the corner: continue the dark side planks
    for x in range(538, 602): s[y, x] = s[y - int((x-538)*0.12), 516 + (x - 538) % 22] * (0.92 - (x-538)/64*0.25)
poly = [(219,826),(330,785),(372,783),(598,811),(600,906),(598,1050),(541,1102),(440,1092),(288,1058),(222,1042),(222,902),(216,896),(217,878),(222,876)]
m = Image.new("L", (768*3, 1376*3)); ImageDraw.Draw(m).polygon([(x*3, y*3) for x, y in poly], fill=255)
m = m.resize((768, 1376), Image.LANCZOS)
chest = Image.fromarray(np.clip(s * 1.12 + 4, 0, 255).astype("uint8")); chest.putalpha(m)
chest = chest.crop((210, 776, 606, 1108)); chest.thumbnail((300, 300), Image.LANCZOS); chest.save(P + "scenes/chest.png", optimize=True)

# 3. The four rooms: each is its own painted wall texture, folded into a box and lit by one bulb
def noise(h, w, scales):
    t = np.zeros((h, w))
    for sc, k in scales:
        g = rng.standard_normal((h // sc + 3, w // sc + 3)); z = nd.zoom(g, sc, order=3)[:h, :w]; t += k * z
    return t
def mirror(t, nx, ny):
    row = np.concatenate([t if i % 2 == 0 else t[:, ::-1] for i in range(nx)], 1)
    return np.concatenate([row if i % 2 == 0 else row[::-1] for i in range(ny)], 0)
def flat(t, r=60):  # take the painting's own lighting out, keep the brush marks
    t = t.astype(float); low = np.stack([nd.gaussian_filter(t[..., c], r) for c in range(3)], 2); return t - low + t.mean((0, 1))
def tint(t, rgb, sat=0.35):
    g = t.mean(2, keepdims=True); g = g / g.mean(); return np.clip(g * np.array(rgb) * (1 - sat) + t / t.mean() * np.mean(rgb) * sat, 0, 255)
door = lambda n: np.array(img(f"scenes/door-{n}.jpg")).astype(float)
counter = np.array(img("scenes/shop-interior.jpg")).astype(float)[1245:1370]
walls = {
  "garage": tint(nd.zoom(flat(counter, 40), (3, 1.2, 1), order=1), (158, 112, 72), .5),
  "storage": tint(np.rot90(flat(door("storage")[20:320, 60:640])), (196, 128, 78), .45),
  "shipping": tint(flat(door("shipping")[70:215, 75:235]), (74, 118, 152), .55),
  "vault": tint(flat(door("garage")[55:440, 75:630], 80), (112, 120, 132), .1),
}
fl = np.array(src).astype(float)[1120:1250, 235:505]
concrete = mirror(flat(nd.zoom(fl, (2.4, 2.4, 1), order=1), 13), 3, 4)
floors = {"garage": (126, 106, 88), "storage": (134, 120, 104), "shipping": (120, 92, 64), "vault": (92, 94, 102)}
K = N / 400; X0, X1, Y0, Y1 = 78*K, 322*K, 46*K, 250*K
def warp(tex, quad):  # quad: screen corners for the texture's TL, TR, BR, BL
    h, w = tex.shape[:2]; a, b = [], []
    for (x, y), (u, v) in zip(quad, [(0, 0), (w-1, 0), (w-1, h-1), (0, h-1)]):
        a += [[x, y, 1, 0, 0, 0, -u*x, -u*y], [0, 0, 0, x, y, 1, -v*x, -v*y]]; b += [u, v]
    im = Image.fromarray(np.clip(tex, 0, 255).astype("uint8")).transform((N, N), Image.PERSPECTIVE, np.linalg.solve(np.array(a, float), np.array(b, float)), Image.BICUBIC)
    mk = Image.new("L", (N, N)); ImageDraw.Draw(mk).polygon([tuple(p) for p in quad], fill=255)
    return np.array(im).astype(float), np.array(mk) > 0
yy, xx = np.mgrid[0:N, 0:N].astype(float)
for name, wall in walls.items():
    wide = mirror(wall, 3 if name == "shipping" else 2 if name == "storage" else 1, 1)
    out = np.zeros((N, N, 3)); lit = np.ones((N, N))
    parts = [
      (wide * 0.55, [(0, 0), (N, 0), (X1, Y0), (X0, Y0)], .62), (wide, [(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)], 1.0),
      (wide, [(0, 0), (X0, Y0), (X0, Y1), (0, N)], .74), (wide, [(X1, Y0), (N, 0), (N, N), (X1, Y1)], .74),
      (tint(concrete, floors[name], .25), [(X0, Y1), (X1, Y1), (N, N), (0, N)], 1.0)]
    for tex, quad, k in parts:
        im, mk = warp(tex, quad); out[mk] = im[mk]; lit[mk] = k
    # where surfaces meet it gets darker
    edge = Image.new("L", (N, N)); d = ImageDraw.Draw(edge)
    d.rectangle((X0, Y0, X1, Y1), outline=255, width=7)
    for p, q in [((0, 0), (X0, Y0)), ((N, 0), (X1, Y0)), ((0, N), (X0, Y1)), ((N, N), (X1, Y1))]: d.line([p, q], fill=255, width=7)
    e = np.array(edge).astype(float) / 255
    ao = nd.gaussian_filter(e, 4) * 1.1 + nd.gaussian_filter(e, 22) * 1.5 + nd.gaussian_filter(e, 60) * 1.6
    lit *= 1 - np.clip(ao, 0, .62)
    # one warm bulb high in the middle, a pool of light on the floor, dark corners
    r = np.hypot((xx - N/2) / 520, (yy - 150) / 560); pool = np.exp(-(((xx - N/2) / 380) ** 2 + ((yy - 800) / 150) ** 2))
    light = .28 + 1.15 * np.exp(-(r ** 2) * 1.05) + .5 * pool
    light *= 1 + .05 * noise(N, N, [(120, .7), (40, .3)])
    warm = np.stack([light * 1.10, light * .98, light * .80 + .04], 2)
    out = out * lit[..., None] * warm
    glow = np.exp(-np.hypot(xx - N/2, yy - 78) / 70)[..., None] * np.array([255, 190, 100]) * .75
    out = 255 * (1 - np.exp(-np.clip(out * 1.12 + glow, 0, None) / 205))  # soft highlights, like film
    out = out + noise(N, N, [(2, 1.6), (5, 1.6)])[..., None]
    pic = Image.fromarray(np.clip(out, 0, 255).astype("uint8")); d = ImageDraw.Draw(pic)
    d.line([(N/2, 0), (N/2, 58)], fill=(18, 11, 7), width=5); d.rectangle((N/2-9, 52, N/2+9, 68), fill=(30, 20, 12))
    b = Image.new("RGB", (N, N)); ImageDraw.Draw(b).ellipse((N/2-15, 64, N/2+15, 98), fill=(255, 232, 170))
    b = np.array(b).astype(float); b = b + np.array(Image.fromarray(b.astype("uint8")).filter(ImageFilter.GaussianBlur(16))) * 1.2
    Image.fromarray(np.clip(np.array(pic) + b, 0, 255).astype("uint8")).save(P + f"scenes/room-{name}.jpg", quality=82, optimize=True, progressive=True)
