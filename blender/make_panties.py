# SPDX-License-Identifier: GPL-3.0-or-later
"""Two opaque panties for the adult female base body, matching the bras of make_bras.py.

  blender -b build/blend/female_ready.blend --python blender/make_panties.py -- [out_dir]

The mesh is its own garment made from the hip area of the body: the body triangles inside a region field are clipped
along its zero line, so every face lies in the plane of one body triangle, offset outward. Morph targets and skin
weights are interpolated from the body vertices of each node. Writes the two GLBs and upserts clothing.json.
"""
import json
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_bras as mb                                                             # noqa: E402
from make_bras import tex                                                          # noqa: E402

SPECS = [
    dict(id="panty_ribbed_full", style="ribbed", primary="#b8a89a", secondary="#d6cabd", roughness=0.82,
         label={"da": "Rib-trusser med blonde", "en": "Ribbed Full Panty", "id": "Celana Dalam Rib Renda",
                "zh": "罗纹蕾丝高腰内裤"}),
    dict(id="panty_smooth_low", style="smooth", primary="#1e2226", secondary="#2b3137", roughness=0.62,
         label={"da": "Glat lav trusse", "en": "Smooth Low-Rise Bikini", "id": "Bikini Low-Rise Polos",
                "zh": "光面低腰比基尼内裤"}),
]
OFF = 0.0030      # fabric above the skin
EDGE = 0.0022     # open edges
U_R = 0.15        # radius used to turn the angle around the hips into metres

P = mb.DESIGN
x, y, z = P[:, 0], P[:, 1], P[:, 2]
legs = mb.share(["pelvis", "spine_01", "thigh_l", "thigh_r"]) > 0.6
ZP, CY = float(mb.bones["pelvis"][2]), float(mb.bones["pelvis"][1])
mid = (np.abs(x) < 0.012) & legs & (z > mb.bones["calf_l"][2] + 0.1) & (z < ZP)
Z_CROTCH = float(z[mid].min())


def fields(style):
    """Metres inside the waist edge and inside the leg edge, per body vertex."""
    back = mb.smoothstep(CY - 0.02, CY + 0.06, y)
    ax = np.abs(x)
    if style == "ribbed":                 # mid-high rise, fuller seat
        top, side, drop = ZP + 0.078 + 0.008 * back, ZP - 0.040, 0.050
    else:                                 # low rise, high leg
        top, side, drop = ZP + 0.026 + 0.012 * back, ZP - 0.005, 0.028
    slope = (side - (Z_CROTCH - 0.004)) / (0.16 - 0.035)
    leg = Z_CROTCH - 0.012 + slope * np.clip(ax - 0.035, 0, None) - drop * back * mb.smoothstep(0.03, 0.09, ax)
    return top - z, z - leg


def clip(f):
    """Body triangles inside f > 0. Nodes are (a, b, t) on a body edge; faces are node triangles."""
    f = f.copy()
    tris = mb.TRIS
    for tri in tris:                                        # snap near-zero crossings: no slivers
        for a, b in ((0, 1), (1, 2), (2, 0)):
            i, j = tri[a], tri[b]
            if f[i] * f[j] < 0:
                t = f[i] / (f[i] - f[j])
                if t < 0.2:
                    f[i] = 0.0
                elif t > 0.8:
                    f[j] = 0.0
    key, nodes, faces = {}, [], []

    def node(a, b, t):
        wa, wb = int(mb.weld[a]), int(mb.weld[b])
        if wa > wb:
            a, b, t, wa, wb = b, a, 1.0 - t, wb, wa
        k = (wa, wb, 0 if wa == wb else 1)
        if k not in key:
            key[k] = len(nodes)
            nodes.append((a, b, t))
        return key[k]

    for tri in tris:
        fv = f[tri]
        if not (fv > 0).any():
            continue
        poly = []
        for k in range(3):
            a, b = int(tri[k]), int(tri[(k + 1) % 3])
            if f[a] >= 0:
                poly.append(node(a, a, 0.0))
            if f[a] * f[b] < 0:
                poly.append(node(a, b, float(f[a] / (f[a] - f[b]))))
        for k in range(1, len(poly) - 1):
            t = (poly[0], poly[k], poly[k + 1])
            if len(set(t)) == 3:
                faces.append(t)
    return nodes, faces


def paint(s, faces, uv, d_top, d_leg, X, size=(512, 512)):
    """Albedo / mask / normal, painted per texel from the distance to the two edges."""
    H, W = size
    maps = np.zeros((H, W, 3))
    maps[..., 0] = maps[..., 1] = 1.0
    for k, tri in enumerate(faces):
        q = uv[3 * k:3 * k + 3] * (W, H)
        lo = np.maximum(np.floor(q.min(0) - 2).astype(int), 0)
        hi = np.minimum(np.ceil(q.max(0) + 2).astype(int), (W - 1, H - 1))
        if (hi < lo).any():
            continue
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
        a, b, c = q
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9:
            continue
        w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
        w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
        w = np.stack([w0, w1, 1 - w0 - w1], -1)
        ins = (w > -0.08).all(-1)
        vals = np.stack([d_top[list(tri)], d_leg[list(tri)], X[3 * k:3 * k + 3]], 1)
        maps[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1][ins] = (w @ vals)[ins]
    dt, dl, xm = maps[..., 0], maps[..., 1], maps[..., 2]
    noise = np.random.default_rng(len(s["id"])).standard_normal((H, W))
    noise = noise - tex.blur(noise, 2)
    noise /= noise.std() + 1e-6
    sm = lambda d, w=0.0008: np.clip(0.5 - d / w, 0, 1)
    k = 0.5
    L = k * (1 + 0.012 * noise)
    sec = np.zeros((H, W))
    height = 0.000008 * noise
    if s["style"] == "smooth":
        band = sm(dt - 0.013)                              # flat elastic waistband
        hem = sm(np.minimum(dl, dt) - 0.004)
        sec = np.maximum(band, hem)
        height = height + 0.00018 * band + 0.00010 * hem
        L = L * (1 - 0.14 * sm(np.abs(dt - 0.0135) - 0.0007) - 0.10 * sm(np.abs(dl - 0.0045) - 0.0006))
    else:
        rib = np.cos(2 * np.pi * xm / 0.0046)
        L = k * (1 + 0.075 * rib + 0.008 * noise)
        height = height + 0.00022 * rib
        for d, depth in ((dt, 0.011), (dl, 0.008)):        # opaque lace: scalloped border and eyelets
            lace = sm(d - depth - 0.0028 * np.abs(np.sin(np.pi * xm / 0.0110)))
            eye = sm(np.hypot(((xm / 0.0110) % 1 - 0.5) * 0.0110, d - depth * 0.68) - 0.0014)
            dot = sm(np.hypot(((xm / 0.0055) % 1 - 0.5) * 0.0055, d - depth * 0.28) - 0.0009)
            L = np.where(lace > 0.5, k * (1 + 0.008 * noise), L) * (1 - 0.28 * eye) * (1 - 0.2 * dot)
            sec = np.maximum(sec, lace)
            height = height + 0.0003 * lace - 0.0004 * eye - 0.0003 * dot
    gx_ = np.gradient(height, axis=1) / (2 * np.pi * U_R / W)
    gy_ = np.gradient(height, axis=0) / (0.45 / H)
    nrm = np.stack([-gx_ * 0.8, -gy_ * 0.8, np.ones_like(gx_)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    base = os.path.join(mb.TEXDIR, "cloth_%s" % s["id"])
    sv = tex.l2s(np.clip(L, 0, 1))
    return (tex.save(np.stack([sv, sv, sv], -1), base + "_albedo.jpg", quality=80),
            tex.save(sec, base + "_mask.png"),
            tex.save((nrm * 0.5 + 0.5), base + "_normal.jpg", quality=72), 1.0 / k)


def build(s, tops):
    f_top, f_leg = fields(s["style"])
    f = np.minimum(f_top, f_leg)
    f[~legs] = -1.0
    nodes, faces = clip(f)
    a = np.array([n[0] for n in nodes])
    b = np.array([n[1] for n in nodes])
    t = np.array([n[2] for n in nodes])
    bind = (np.stack([a, b, a], 1), np.stack([1 - t, t, np.zeros_like(t)], 1))
    count = {}
    for face in faces:
        for i in range(3):
            e = (face[i], face[(i + 1) % 3])
            count[tuple(sorted(e))] = count.get(tuple(sorted(e)), []) + [e]
    boundary = [v[0] for v in count.values() if len(v) == 1]
    off = np.full(len(nodes), OFF)
    off[np.unique(np.array(boundary))] = EDGE
    at = mb.on_skin(mb.DESIGN, mb.D_N, bind)[0]
    off[(np.abs(at[:, 0]) < 0.02) & (at[:, 2] < Z_CROTCH + 0.02)] = EDGE    # narrow fold: thinner, or the sides cross

    def evaluate(Pb):
        p, n = mb.on_skin(Pb, mb.vnormals(Pb), bind)
        return p + n * off[:, None]

    neutral = evaluate(mb.BASIS)
    deltas = mb.morph_deltas(evaluate, neutral, depenetrate=False)

    # UVs: angle around the hips / height, the crotch unfolded with the depth
    design = evaluate(mb.DESIGN)
    unfold = np.clip(1 - (design[:, 2] - Z_CROTCH) / 0.06, 0, 1)
    th = np.arctan2(design[:, 0], -(design[:, 1] - CY))
    hgt = design[:, 2] + unfold * (np.abs(design[:, 1] - CY) - 0.08)
    uv, X = [], []
    for face in faces:
        a3 = th[list(face)]
        if a3.max() - a3.min() > np.pi:
            a3 = np.where(a3 < 0, a3 + 2 * np.pi, a3)
        for i, ang in zip(face, a3):
            uv.append((0.04 + 0.92 * (ang + np.pi) / (2 * np.pi), 0.05 + 0.9 * (hgt[i] - (ZP - 0.28)) / 0.42))
            X.append(ang * U_R)
    uv = np.clip(np.array(uv), 0.0, 1.0)
    d_top, _ = mb.on_skin(np.stack([f_top] * 3, 1), mb.D_N, bind)
    d_leg, _ = mb.on_skin(np.stack([f_leg] * 3, 1), mb.D_N, bind)

    name = "Cloth_" + s["id"]
    m = bpy.data.meshes.new(name)
    m.from_pydata(neutral.tolist(), [], faces)
    m.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
    m.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uv, np.float32).ravel())
    m.update()
    albedo, mask, normal, gain = paint(s, faces, uv, d_top[:, 0], d_leg[:, 0], np.array(X))
    wv = np.einsum("ik,ikg->ig", bind[1], mb.W[bind[0]])
    path, unique = mb.export_garment(s, name, m, neutral, deltas, wv, tops, albedo, mask, normal, gain)
    print("PANTY %s verts %d faces %d bytes %d" % (s["id"], len(nodes), len(faces), os.path.getsize(path)))
    kind = "ribbed lace-trim mid-rise panty" if s["style"] == "ribbed" else "smooth low-rise bikini"
    what = "%d-vertex, %d-face %s" % (len(nodes), len(faces), kind)
    return {"id": s["id"], "file": os.path.basename(path), "mesh": name, "label": s["label"], "slot": "underwear",
            "occupies": ["underwear"], "conflicts": [], "layer": 0, "hidesBodyZones": ["underwear_f"],
            "colors": {"primary": s["primary"], "secondary": s["secondary"]}, "bytes": os.path.getsize(path),
            "vertices": unique[0], "license": "project-original",
            "source": "project-original: %s generated from the body surface by blender/make_panties.py "
                      "(no third-party asset)" % what,
            "projectOriginal": "whole mesh (%s) generated from the body surface by blender/make_panties.py" % what,
            "sex": "female", "adultOnly": True, "collidesAsLayer": False, "coveredBy": unique[1]}


def main():
    cat_path = os.path.join(mb.OUT, "clothing.json")
    with open(cat_path, encoding="utf-8") as fh:
        catalog = json.load(fh)
    for ob in list(bpy.data.objects):
        if ob not in (mb.body, mb.rig):
            ob.hide_set(True)
    tops = mb.top_surfaces(catalog)
    after = "panties"
    for spec in SPECS:
        item = build(spec, tops)
        ids = [i["id"] for i in catalog["items"]]
        if item["id"] in ids:
            catalog["items"][ids.index(item["id"])] = item
        else:
            catalog["items"].insert(ids.index(after) + 1, item)
        after = item["id"]
    with open(cat_path, "w", encoding="utf-8") as fh:
        json.dump(catalog, fh, indent=1)
    print("PANTY done")


main()
