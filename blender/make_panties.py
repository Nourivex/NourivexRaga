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
         label={"da": "Rib-trusser med blonde", "en": "Ribbed Hipster Panty", "id": "Celana Dalam Rib Renda",
                "zh": "罗纹蕾丝低腰内裤"}),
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


# waist and leg lines by distance from the midline: (|x|, height). Waist heights are above the pelvis joint, leg
# heights above the crotch; front and back meet at the side, where waist minus leg is the width of the side strap.
CUTS = {
    "smooth": dict(                       # low-rise bikini / cheeky, 2.2 cm sides
        top_front=[(0, -0.012), (0.05, -0.005), (0.10, 0.004), (0.15, 0.008)],
        top_back=[(0, 0.022), (0.08, 0.018), (0.15, 0.008)],
        leg_front=[(0, -0.012), (0.022, -0.006), (0.038, 0.030), (0.070, 0.078), (0.110, 0.114), (0.150, 0.138)],
        leg_back=[(0, -0.012), (0.022, -0.005), (0.040, 0.030), (0.070, 0.072), (0.110, 0.112), (0.150, 0.138)]),
    "ribbed": dict(                       # mid-low hipster, 4 cm sides
        top_front=[(0, 0.040), (0.08, 0.044), (0.15, 0.048)],
        top_back=[(0, 0.058), (0.08, 0.056), (0.15, 0.048)],
        leg_front=[(0, -0.012), (0.022, -0.006), (0.040, 0.028), (0.070, 0.080), (0.110, 0.130), (0.150, 0.160)],
        leg_back=[(0, -0.012), (0.025, -0.006), (0.045, 0.020), (0.075, 0.060), (0.110, 0.118), (0.150, 0.160)]),
}


def fields(style, pts):
    """Metres inside the waist edge and inside the leg edge, at any point of the body."""
    cut = {k: np.vectorize(mb.curve(v))(np.abs(pts[:, 0])) for k, v in CUTS[style].items()}
    back = mb.smoothstep(CY - 0.035, CY + 0.035, pts[:, 1])
    top = ZP + cut["top_front"] * (1 - back) + cut["top_back"] * back
    leg = Z_CROTCH + cut["leg_front"] * (1 - back) + cut["leg_back"] * back
    return top - pts[:, 2], pts[:, 2] - leg


def hip_mesh():
    """The hip triangles of the body split in four (flat, so still on the body): points as (triangle, weights)."""
    keep = legs & (z > Z_CROTCH - 0.08) & (z < ZP + 0.11)
    hips = mb.TRIS[keep[mb.TRIS].all(1)]
    key, points, tris = {}, [], []

    def point(k, t, w):
        if k not in key:
            key[k] = len(points)
            points.append((t, np.array(w, float)))
        return key[k]

    for t, tri in enumerate(hips):
        ids = [int(mb.weld[v]) for v in tri]
        corner = [point((i, i), t, np.eye(3)[k]) for k, i in enumerate(ids)]
        mids = [point(tuple(sorted((ids[k], ids[(k + 1) % 3]))), t, (np.eye(3)[k] + np.eye(3)[(k + 1) % 3]) / 2)
                for k in range(3)]
        a, b, c = corner
        ab, bc, ca = mids
        for sub in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)):
            tris.append((t, sub))
    return hips, points, tris


def clip(style):
    """Sub-triangles inside both edge lines. Returns body vertex ids (n, 3), weights (n, 3) and faces."""
    hips, points, tris = hip_mesh()

    def local(i, t):
        """Weights of point i in the corners of body triangle t."""
        ti, w = points[i]
        if ti == t:
            return w
        out = np.zeros(3)
        for k in range(3):
            if w[k] > 0:
                out[[int(mb.weld[v]) for v in hips[t]].index(int(mb.weld[hips[ti][k]]))] += w[k]
        return out

    pos = np.array([w @ mb.DESIGN[hips[t]] for t, w in points])
    f = np.minimum(*fields(style, pos))
    key, nodes, faces = {}, [], []

    def node(k, t, w):
        if k not in key:
            key[k] = len(nodes)
            nodes.append((hips[t], w))
        return key[k]

    for t, sub in tris:
        if not (f[list(sub)] > 0).any():
            continue
        poly = []
        for k in range(3):
            i, j = sub[k], sub[(k + 1) % 3]
            if f[i] >= 0:
                poly.append(node((i, i), t, local(i, t)))
            if f[i] * f[j] < 0:
                lo, hi = sorted((i, j))
                u = float(np.clip(f[lo] / (f[lo] - f[hi]), 0.08, 0.92))
                poly.append(node((lo, hi), t, (1 - u) * local(lo, t) + u * local(hi, t)))
        for k in range(1, len(poly) - 1):
            face = (poly[0], poly[k], poly[k + 1])
            if len(set(face)) == 3:
                faces.append(face)
    return np.array([n[0] for n in nodes]), np.array([n[1] for n in nodes]), faces


def stretch(ids, bw, faces, boundary):
    """What fabric does and a skin copy does not: the edges run in smooth lines, and the cloth spans the folds
    instead of following them. Returns the new binding and the offset of every node from the skin."""
    bvh = mb.BVHTree.FromPolygons([mb.Vector(p) for p in mb.DESIGN], mb.TRIS.tolist())
    N = mb.D_N

    def rebind(points):
        out_ids, out_w = [], []
        for p in points:
            loc, _, fi, _ = bvh.find_nearest(mb.Vector(p))
            tri = mb.TRIS[fi]
            a, b, c = mb.DESIGN[tri]
            v0, v1, v2 = b - a, c - a, np.array(loc) - a
            d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
            den = d00 * d11 - d01 * d01
            v = (d11 * d20 - d01 * d21) / den
            w = (d00 * d21 - d01 * d20) / den
            u = np.clip([1 - v - w, v, w], 0, 1)
            out_ids.append(tri)
            out_w.append(u / u.sum())
        return np.array(out_ids), np.array(out_w)

    pos = mb.on_skin(mb.DESIGN, N, (ids, bw))[0]
    n = len(pos)
    ring = [set() for _ in range(n)]
    edge = [set() for _ in range(n)]
    for face in faces:
        for i in range(3):
            a, b = face[i], face[(i + 1) % 3]
            ring[a].add(b)
            ring[b].add(a)
    for a, b in boundary:
        edge[a].add(b)
        edge[b].add(a)
    rim = [i for i in range(n) if edge[i]]
    for _ in range(12):                                      # smooth the edge lines
        q = pos.copy()
        for i in rim:
            q[i] = 0.5 * pos[i] + 0.5 * pos[list(edge[i])].mean(0)
        ids, bw = rebind(q)
        pos = mb.on_skin(mb.DESIGN, N, (ids, bw))[0]
    base, normal = mb.on_skin(mb.DESIGN, N, (ids, bw))
    off = np.full(n, OFF)
    off[rim] = EDGE
    pos = base + normal * off[:, None]
    inner = [i for i in range(n) if not edge[i]]
    for _ in range(60):                                      # taut membrane, never closer to the skin than off
        for i in inner:
            pos[i] = pos[i] + 0.7 * (pos[list(ring[i])].mean(0) - pos[i])
        for i in rim:                                        # the elastic spans the cleft at the middle too
            if abs(pos[i, 0]) < 0.035 and pos[i, 2] > ZP - 0.05:
                pos[i] = pos[i] + 0.7 * (pos[list(edge[i])].mean(0) - pos[i])
        pos = mb.push_out(bvh, pos, off, 0.03)
    ids, bw = rebind(pos)
    base, normal = mb.on_skin(mb.DESIGN, N, (ids, bw))
    off = np.maximum(((pos - base) * normal).sum(1), EDGE)
    return ids, bw, off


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
        band = sm(dt - 0.007)                              # flat elastic waistband
        hem = sm(np.minimum(dl, dt) - 0.003)
        sec = np.maximum(band, hem)
        height = height + 0.00018 * band + 0.00010 * hem
        L = L * (1 - 0.14 * sm(np.abs(dt - 0.0075) - 0.0007) - 0.10 * sm(np.abs(dl - 0.0035) - 0.0006))
    else:
        rib = np.cos(2 * np.pi * xm / 0.0046)
        L = k * (1 + 0.075 * rib + 0.008 * noise)
        height = height + 0.00022 * rib
        for d, depth in ((dt, 0.008), (dl, 0.006)):        # opaque lace: scalloped border and eyelets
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
    ids, bw, faces = clip(s["style"])
    count = {}
    for face in faces:
        for i in range(3):
            e = (face[i], face[(i + 1) % 3])
            count.setdefault(tuple(sorted(e)), []).append(e)
    boundary = [v[0] for v in count.values() if len(v) == 1]
    ids, bw, off = stretch(ids, bw, faces, boundary)
    bind = (ids, bw)
    nodes = bw                                               # one row per node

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
    d_top, d_leg = fields(s["style"], mb.on_skin(mb.DESIGN, mb.D_N, bind)[0])

    name = "Cloth_" + s["id"]
    m = bpy.data.meshes.new(name)
    m.from_pydata(neutral.tolist(), [], faces)
    m.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
    m.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uv, np.float32).ravel())
    m.update()
    albedo, mask, normal, gain = paint(s, faces, uv, d_top, d_leg, np.array(X))
    wv = np.einsum("ik,ikg->ig", bind[1], mb.W[bind[0]])
    path, unique = mb.export_garment(s, name, m, neutral, deltas, wv, tops, albedo, mask, normal, gain)
    print("PANTY %s verts %d faces %d bytes %d" % (s["id"], len(nodes), len(faces), os.path.getsize(path)))
    kind = "ribbed lace-trim hipster" if s["style"] == "ribbed" else "smooth low-rise bikini"
    what = "%d-vertex, %d-face %s" % (len(nodes), len(faces), kind)
    return {"id": s["id"], "file": os.path.basename(path), "mesh": name, "label": s["label"], "slot": "underwear",
            "occupies": ["underwear"], "conflicts": [], "layer": 0, "hidesBodyZones": [],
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


if __name__ == "__main__":
    main()
