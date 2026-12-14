# Turns the renders from scene.js into what the game downloads: an empty room, plus one picture holding
# every sealed box cut out together with its own shadow (the shadow = empty room minus room with boxes).
import json, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out, scale = sys.argv[1], sys.argv[2], float(sys.argv[3]); data = {}
load = lambda f: np.asarray(Image.open(f"{src}/{f}.png").convert("RGB")).astype(np.float32) / 255
for t in ["garage", "storage", "shipping", "vault"]:
    data[t] = {}
    for v in ["tall", "wide"]:
        info = json.load(open(f"{src}/{t}_{v}.json")); A, B = load(f"{t}_{v}_empty"), load(f"{t}_{v}_boxes"); masks = [load(f"{t}_{v}_mask{i}")[..., 0] for i in range(len(info["shut"]))]
        Image.fromarray((A * 255).astype(np.uint8)).save(f"{out}/room-{t}-{v}.webp", quality=80, method=6)
        la, lb = nd.gaussian_filter(A.mean(2), 1.5), nd.gaussian_filter(B.mean(2), 1.5); dark = np.clip(1 - lb / np.maximum(la, 0.02), 0, 1); dark = np.clip((dark - 0.03) * 1.08, 0, 0.92)
        dist = np.stack([nd.distance_transform_edt(m < 0.5) for m in masks]); own = dist.argmin(0); reach = 70 * scale; dark *= np.clip((reach - dist.min(0)) / (reach * 0.4), 0, 1)
        union = np.max(masks, 0); ox, oy = info["view"]["side"], info["view"]["up"]; cut = []
        for i, m in enumerate(masks):
            sh = np.where((own == i), dark, 0) * (1 - union); al = m + (1 - m) * sh; ys, xs = np.where(al > 0.02); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            rgb = B * (m / np.maximum(al, 1e-3))[..., None]; px = np.dstack([rgb, al])[y0:y1, x0:x1]; my, mx = np.where(m > 0.5)
            cut.append((Image.fromarray((np.clip(px, 0, 1) * 255).astype(np.uint8), "RGBA"), [x0, y0, x1 - x0, y1 - y0], [mx.min(), my.min(), mx.max() - mx.min() + 1, my.max() - my.min() + 1]))
        W, H = sum(c[0].width + 4 for c in cut), max(c[0].height for c in cut); sheet = Image.new("RGBA", (W, H)); x = 0; r = lambda n: round(float(n) / scale, 1)
        for i, (im, box, hit) in enumerate(cut):
            sheet.paste(im, (x, 0)); info["shut"][i].update(box=[r(box[0]) - ox, r(box[1]) - oy, r(box[2]), r(box[3])], hit=[r(hit[0]) - ox, r(hit[1]) - oy, r(hit[2]), r(hit[3])], at=r(x)); x += im.width + 4
        sheet.save(f"{out}/boxes-{t}-{v}.webp", quality=84, method=6); info["sheet"] = [r(W), r(H)]; data[t][v] = info
        for s in info["shut"]: s["box"] = [round(q, 1) for q in s["box"]]; s["hit"] = [round(q, 1) for q in s["hit"]]
json.dump(data, open(sys.argv[4], "w"), separators=(",", ":"))
