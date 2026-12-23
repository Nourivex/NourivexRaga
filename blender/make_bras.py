# SPDX-License-Identifier: GPL-3.0-or-later
"""Two opaque everyday bras for the adult female base body, built as their own parametric meshes.

  blender -b build/blend/female_ready.blend --python blender/make_bras.py -- [out_dir]

Writes clothing_bra_plunge_smooth.glb and clothing_bra_ribbed_full.glb and upserts their two entries in
clothing.json. Nothing else in out_dir is rebuilt and the .blend is never saved.

A vertex is bound to a body triangle (barycentric point + offset along the interpolated normal) on the female
shape, then re-evaluated on every body sample, so the 92 morph targets follow the body. The inner face of the
fabric is not modelled: every open edge is a turned hem (1.8 mm), which is what is visible of the thickness.
"""
import json
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "tools"))
import cc_textures as tex                                                          # noqa: E402
from glbutil import read_glb, write_glb, quantize_morphs, embed_textures, patch_materials  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(argv[0]) if argv else os.path.join(ROOT, "output")
TEXDIR = os.path.join(ROOT, "build", "textures")

SPECS = [
    dict(id="bra_plunge_smooth", style="plunge", primary="#1e2226", secondary="#2b3137", roughness=0.62,
         label={"da": "Glat plunge-bh", "en": "Smooth Plunge Bra", "id": "Bra Plunge Polos", "zh": "光面深V文胸"},
         band=0.020, drop=0.018, strap=0.009, pad=0.0022),
    dict(id="bra_ribbed_full", style="ribbed", primary="#b8a89a", secondary="#d6cabd", roughness=0.82,
         label={"da": "Rib-bh med fuld dækning", "en": "Ribbed Full-Coverage Bra", "id": "Bra Full-Coverage Rib",
                "zh": "罗纹全罩杯文胸"},
         band=0.034, drop=0.033, strap=0.019, pad=0.0022),
]
TOPS = ["tshirt", "tshirt_raga", "tshirt_plain", "shirt", "hoodie", "jacket", "dress", "trenchcoat",
        "jeans", "skirt", "shorts"]

OFF = 0.0038          # outer face above the skin
MIN_SKIN = 0.0032     # outer face never closer than this
HEM = 0.0018          # visible thickness of a turned edge

# --------------------------------------------------------------------------------------------------- body
body = bpy.data.objects["Body"]
rig = body.parent
assert rig and rig.type == "ARMATURE"
me = body.data
NV = len(me.vertices)


def coords(block):
    a = np.empty(NV * 3, np.float32)
    block.data.foreach_get("co", a)
    return a.reshape(-1, 3).astype(np.float64)


blocks = me.shape_keys.key_blocks
BASIS = coords(blocks[0])
DELTA = {b.name: coords(b) - BASIS for b in blocks[1:]}
base_glb, _ = read_glb(os.path.join(ROOT, "output", "base_body.glb"))
NAMES = next(m for m in base_glb["meshes"] if len(m.get("extras", {}).get("targetNames", [])) == 92)["extras"]["targetNames"]
assert len(NAMES) == 92 and set(NAMES) == set(DELTA), "blend shape keys differ from base_body.glb"

# weld the glTF seam splits, so normals are continuous
_, first, weld = np.unique(np.round(BASIS, 5), axis=0, return_index=True, return_inverse=True)
weld = weld.ravel()
TRIS = np.array([tuple(p.vertices) for p in me.polygons], np.int64)
assert TRIS.shape[1] == 3
group_names = [g.name for g in body.vertex_groups]
W = np.zeros((NV, len(group_names)))
for v in me.vertices:
    for e in v.groups:
        W[v.index, e.group] = e.weight
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)


def share(bones):
    return W[:, [group_names.index(b) for b in bones if b in group_names]].sum(1)


torso = share(["pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r", "neck_01",
               "breast_l", "breast_r"]) > 0.45
TT = TRIS[torso[TRIS].all(1)]
DESIGN = BASIS + DELTA["gender_female"]


def vnormals(P):
    fn = np.cross(P[TRIS[:, 1]] - P[TRIS[:, 0]], P[TRIS[:, 2]] - P[TRIS[:, 0]])
    acc = np.zeros((len(first), 3))
    for k in range(3):
        np.add.at(acc, weld[TRIS[:, k]], fn)
    acc /= np.maximum(np.linalg.norm(acc, axis=1), 1e-12)[:, None]
    return acc[weld]


def bvh_of(P):
    return BVHTree.FromPolygons([Vector(p) for p in P], TT.tolist())


D_BVH = bvh_of(DESIGN)
D_N = vnormals(DESIGN)
# normals must point outward (front of the chest faces -Y)
front = np.where(torso & (np.abs(DESIGN[:, 0]) < 0.03) & (DESIGN[:, 1] < np.median(DESIGN[torso, 1])))[0]
assert D_N[front, 1].mean() < 0

bones = {b.name: np.array(rig.matrix_world @ b.head_local) for b in rig.data.bones}
SH = float(bones["upperarm_l"][2])
chest = torso & (DESIGN[:, 0] > 0.04) & (DESIGN[:, 0] < 0.17) & (DESIGN[:, 2] < SH - 0.08) & (DESIGN[:, 2] > SH - 0.3)
NIP = DESIGN[chest][np.argmin(DESIGN[chest, 1])]
dc = np.linalg.norm(DELTA["breast_cup_max"], axis=1)
ring = torso & (dc > 0.21 * dc.max()) & (D_N[:, 1] < 0)
Z_UNDER = float(DESIGN[ring, 2].min())
band_y = DESIGN[torso & (np.abs(DESIGN[:, 2] - Z_UNDER) < 0.02), 1]
CY = float((band_y.min() + band_y.max()) / 2)
TH_N = float(np.degrees(np.arctan2(NIP[0], -(NIP[1] - CY))))
Z_N = float(NIP[2])
print("BRA landmarks nipple", NIP.round(3), "theta", round(TH_N, 1), "underbust", round(Z_UNDER, 3), "cy", round(CY, 3))


def outer_hit(origin, direction, reach=0.6):
    """Outermost torso surface along the ray (start outside, look back)."""
    d = Vector(direction).normalized()
    hit = D_BVH.ray_cast(Vector(origin) + d * reach, -d, reach)
    return None if hit[0] is None else (np.array(hit[0]), hit[2])


def bind(points):
    """Nearest torso triangle of each design point: (vertex ids (n, 3), barycentric weights (n, 3))."""
    idx, bw = [], []
    for p in points:
        loc, _, fi, _ = D_BVH.find_nearest(Vector(p))
        tri = TT[fi]
        a, b, c = DESIGN[tri]
        v0, v1, v2 = b - a, c - a, np.array(loc) - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01
        v = (d11 * d20 - d01 * d21) / den if den else 0.0
        w = (d00 * d21 - d01 * d20) / den if den else 0.0
        u = np.clip([1 - v - w, v, w], 0, 1)
        idx.append(tri)
        bw.append(u / u.sum())
    return np.array(idx), np.array(bw)


def on_skin(P, N, b):
    idx, w = b
    p = (w[:, :, None] * P[idx]).sum(1)
    n = (w[:, :, None] * N[idx]).sum(1)
    return p, n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


def push_out(bvh, pts, dmin, reach=0.03):
    """Move points closer than dmin to the skin (or inside it) out to dmin."""
    out = pts.copy()
    dmin = np.broadcast_to(dmin, len(pts))
    for i, p in enumerate(pts):
        loc, nor, _, dist = bvh.find_nearest(Vector(p), 0.08)
        if loc is None:
            continue
        v = p - np.array(loc)
        n = np.array(nor)
        signed = v @ n
        if signed < dmin[i] and dist < reach:
            out[i] = p + n * (dmin[i] - signed)
    return out


def body_shape(weights):
    """Body positions for slider weights, correctives included (as the viewer mixes them)."""
    P = BASIS.copy()
    for name in NAMES:
        if name.startswith("corr_"):
            a, b = name[5:].split("__")
            w = weights.get(a, 0) * weights.get(b, 0)
        else:
            w = weights.get(name, 0)
        if w:
            P = P + DELTA[name] * w
    return P


# --------------------------------------------------------------------------------------------------- padding
_E = np.unique(np.sort(weld[np.vstack([TRIS[:, [0, 1]], TRIS[:, [1, 2]], TRIS[:, [2, 0]]])], axis=1), axis=0)
_E = _E[_E[:, 0] != _E[:, 1]]
_I, _J = np.concatenate([_E[:, 0], _E[:, 1]]), np.concatenate([_E[:, 1], _E[:, 0]])
_DEG = np.maximum(np.bincount(_I, minlength=len(first)), 1)[:, None]
_mirror = NIP * np.array([-1.0, 1.0, 1.0])
_dist = np.minimum(np.linalg.norm(DESIGN - NIP, axis=1), np.linalg.norm(DESIGN - _mirror, axis=1))
PAD_MASK = (np.clip((0.068 - _dist) / 0.028, 0, 1) * torso)[first]


def padded(P):
    """The body with the breast moulded smooth: fine detail removed, then lifted so it stays outside the skin."""
    Q = P[first].copy()
    act = np.where(PAD_MASK > 0)[0]
    sel = PAD_MASK[_I] > 0
    local = np.zeros(len(first), np.int64)
    local[act] = np.arange(len(act))
    ei, ej, deg = local[_I[sel]], _J[sel], _DEG[act, 0]
    for _ in range(140):
        avg = np.stack([np.bincount(ei, weights=Q[ej, k], minlength=len(act)) for k in range(3)], 1) / deg[:, None]
        Q[act] += 0.7 * PAD_MASK[act, None] * (avg - Q[act])
    N = vnormals(P)[first]
    lift = np.maximum(((P[first] - Q) * N).sum(1), 0.0)
    D = DESIGN[first][act]                   # widen: flat top over the peak, gentle falloff around it
    fall = np.clip((0.058 - np.linalg.norm(D[:, None, :] - D[None, :, :], axis=2)) / 0.033, 0, 1)
    lift[act] = (fall * lift[act][None, :]).max(1)
    for _ in range(8):
        acc = np.bincount(_I, weights=lift[_J], minlength=len(first))
        lift = 0.4 * lift + 0.6 * acc / _DEG[:, 0]
    Q = Q + N * (lift * np.minimum(1.0, PAD_MASK * 3))[:, None]
    return Q[weld]


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# --------------------------------------------------------------------------------------------------- outline
def curve(points):
    xs, ys = (np.array(a, float) for a in zip(*points))
    h, d = np.diff(xs), np.diff(ys) / np.diff(xs)
    m = np.concatenate([[0.0], (d[:-1] + d[1:]) / 2, [0.0]])
    m[1:-1][d[:-1] * d[1:] <= 0] = 0.0
    for k in range(len(d)):
        m[k:k + 2] = np.clip(m[k:k + 2], -3 * abs(d[k]), 3 * abs(d[k]))

    def f(th):
        x = min(abs(th), xs[-1])
        k = int(np.clip(np.searchsorted(xs, x, side="right") - 1, 0, len(h) - 1))
        t = (x - xs[k]) / h[k]
        return float((1 + 2 * t) * (1 - t) ** 2 * ys[k] + t * (1 - t) ** 2 * h[k] * m[k]
                     + t * t * (3 - 2 * t) * ys[k + 1] + t * t * (t - 1) * h[k] * m[k + 1])
    return f


def outline(s):
    zb = Z_UNDER - s["drop"]
    band_top = zb + s["band"]
    t = TH_N
    if s["style"] == "plunge":
        top = curve([(0, band_top + 0.008), (5, band_top + 0.015), (0.45 * t, Z_N - 0.010), (0.75 * t, Z_N + 0.028),
                     (t, Z_N + 0.056), (t + 13, Z_N + 0.046), (75, Z_N - 0.004), (98, band_top + 0.030), (140, band_top + 0.012),
                     (180, band_top + 0.010)])
    else:
        top = curve([(0, Z_N - 0.012), (0.5 * t, Z_N + 0.040), (t, Z_N + 0.078), (t + 15, Z_N + 0.064),
                     (78, Z_N + 0.014), (100, band_top + 0.040), (140, band_top + 0.022), (180, band_top + 0.020)])
    return zb, band_top, top


def columns():
    half = list(np.arange(0, 12, 3.0)) + list(np.arange(12, 80, 3.5)) + list(np.arange(80, 100, 6.0)) + list(np.arange(100, 180, 11.5)) + [180.0]
    half = sorted(set(half + [round(TH_N, 2)]))
    half = [h for h in half if h == round(TH_N, 2) or abs(h - TH_N) > 1.5]
    return [-h for h in half[::-1][1:-1]] + half          # closed loop, -180 (= 180) once


ROWS_BAND = [0.0, 0.5, 0.92, 1.08]           # fraction of the band height; the last two make the seam step
ROWS_CUP = 9


def push_radial(bvh, pts, margin=0.002, reach=0.12):
    """Where the body overlaps itself (a sagging fold) the nearest surface is the wrong one: a point below the nipple
    that is inside the torso moves out, away from the spine axis, past the outermost skin."""
    out = pts.copy()
    for i, p in enumerate(pts):
        if p[2] > Z_N + 0.02:
            continue
        d = np.array([p[0], p[1] - CY, 0.0])
        d /= max(np.linalg.norm(d), 1e-9)
        start = p - d * margin
        hit = bvh.ray_cast(Vector(start + d * reach), Vector(-d), reach)     # outermost skin, seen from outside
        if hit[0] is not None and (np.array(hit[0]) - start) @ d > 0:
            out[i] = np.array(hit[0]) + d * margin
    return out


def morph_deltas(evaluate, neutral, depenetrate=True):
    """The 92 deltas. The viewer adds deltas linearly, while the fit is not linear. Sliders that have a gender
    corrective are sampled as usual (on the neutral body, the corrective makes the female body exact). The breast
    sliders have none, and these bras are worn by the female body: their delta is measured on it."""
    def fit(*on):
        return evaluate(body_shape(dict.fromkeys(on, 1)))
    female = fit("gender_female")
    zero = np.zeros_like(neutral)
    deltas, worn = {}, {}                        # worn[x] = effect of slider x on the female body
    for name in NAMES:
        if name.startswith("corr_"):
            continue
        if name.startswith(("look_", "blink")):
            deltas[name] = worn[name] = zero
        elif name.startswith("gender_"):
            deltas[name] = fit(name) - neutral
        else:
            worn[name] = fit("gender_female", name) - female
            deltas[name] = fit(name) - neutral if "corr_gender_female__" + name in NAMES else worn[name]
    for name in NAMES:
        if not name.startswith("corr_"):
            continue
        a, b = name[5:].split("__")
        if a.startswith("gender_"):
            deltas[name] = fit(a, b) - neutral - deltas[a] - deltas[b]
        else:
            deltas[name] = fit("gender_female", a, b) - female - worn[a] - worn[b]

    def settle(target, *on, reach=0.03, radial=False, margin=0.002):
        """Push what the viewer's linear sum leaves inside this body out, into one corrective (outward only)."""
        w = dict.fromkeys(on, 1)
        garment = neutral.copy()
        for name in NAMES:
            if name.startswith("corr_"):
                x, y = name[5:].split("__")
                k = w.get(x, 0) * w.get(y, 0)
            else:
                k = w.get(name, 0)
            if k:
                garment += deltas[name] * k
        bvh = bvh_of(body_shape(w))
        moved = push_out(bvh, garment, 0.001, reach)
        if radial:
            moved = push_radial(bvh, moved, margin)
        deltas[target] = deltas[target] + moved - garment

    if not depenetrate:
        return deltas
    for _ in range(2):
        for x in ("weight_min", "weight_max"):
            for y in ("muscle_min", "muscle_max"):
                settle("corr_%s__%s" % (x, y), x, y)
                settle("corr_%s__%s" % (x, y), "gender_female", x, y)
        low = ("gender_female", "breast_cup_max", "breast_firm_min", "bdet_breast_height_decr")
        for more in ((), ("bdet_breast_dist_incr",), ("bdet_breast_dist_incr", "bdet_breast_point_incr")):
            settle("corr_breast_cup_max__breast_firm_min", *low, *more)
    # the sagging fold of an old, soft, large breast: only under the breast, pushed in the corrective that is active
    # for old + soft alone. The viewer adds it linearly, so a few passes.
    for _ in range(4):
        settle("corr_breast_firm_min__age_old", "gender_female", "breast_cup_max", "age_old", "breast_firm_min",
               reach=0.06, radial=True)
    for _ in range(3):
        settle("bdet_breast_dist_decr", "gender_female", "breast_cup_max", "bdet_breast_dist_decr", reach=0.04, radial=True)
    for _ in range(2):
        for target in ("dyn_breast_back", "dyn_breast_down"):
            settle(target, "gender_female", "breast_cup_max", target, reach=0.04, radial=True)
        settle("corr_breast_cup_max__muscle_max", "breast_cup_max", "muscle_max", reach=0.04)
    return deltas


# --------------------------------------------------------------------------------------------------- mesh
SHARED = {}          # apex positions of the shell at the shape being evaluated (the shell runs before the straps)


class Mesh:
    def __init__(self):
        self.faces, self.uvs, self.n = [], [], 0
        self.parts = []                       # (start, count, design points, evaluator)

    def add(self, count):
        s = self.n
        self.n += count
        return s

    def quad(self, ids, uv):
        self.faces.append(list(ids))
        self.uvs.extend(uv)


def shell(mesh, s):
    zb, band_top, ztop = outline(s)
    TH = columns()
    nc = len(TH)
    design, rows_z = [], []
    for th in TH:
        r = np.radians(th)
        d = np.array([np.sin(r), -np.cos(r), 0.0])
        top = max(ztop(th), band_top + 0.008)
        zs = [zb + f * s["band"] for f in ROWS_BAND]
        lo = zs[-1]
        zs += [lo + (top - lo) * (k / ROWS_CUP) for k in range(1, ROWS_CUP + 1)]
        col = []
        for z in zs:
            hit = outer_hit((0, CY, z), d)
            assert hit is not None, (th, z)
            col.append(hit[0])
        design.append(col)
        rows_z.append(zs)
    nr = len(rows_z[0])
    design = np.array(design)                 # (nc, nr, 3)
    rows_z = np.array(rows_z)
    # one smoothing pass along the edge rows, so the outline is not faceted by the body triangles
    b = bind(design.reshape(-1, 3))
    gid = np.arange(nc * nr).reshape(nc, nr)
    off = np.full((nc, nr), OFF)
    off[:, 1] += 0.0005                       # elastic band stands a little proud
    off[:, 2] += 0.0005
    off[:, 3] -= 0.0004                       # seam groove above the band
    weight = np.zeros(nr)
    weight[:4] = 0.25
    weight[4:] = 1.0
    thg = np.array(TH)[:, None] * np.ones((1, nr))
    cup_zone = np.clip(1 - (np.abs(thg) - 70) / 20, 0, 1) * weight[None, :]
    d2 = (np.abs(thg) - TH_N) ** 2 / 22.0 ** 2 + (rows_z - Z_N) ** 2 / 0.040 ** 2
    off = off + s["pad"] * np.exp(-d2) * cup_zone

    start = mesh.add(nc * nr)
    lip = {}
    for end, row, sign in (("lo", 0, -1.0), ("hi", nr - 1, 1.0)):
        lip[end] = (mesh.add(nc), mesh.add(nc), row, sign)

    # UVs: u = arc length around (metric), v = height
    mid = design[:, 3]
    seg = np.linalg.norm(np.diff(np.vstack([mid, mid[:1]]), axis=0), axis=1)
    arc = np.concatenate([[0], np.cumsum(seg)])
    circ = float(arc[-1])
    u = arc / circ
    zmin, zmax = float(rows_z.min()), float(rows_z.max())
    V0, V1 = 0.02, 0.70
    v = V0 + (rows_z - zmin) / (zmax - zmin) * (V1 - V0)
    for i in range(nc):
        j = (i + 1) % nc
        ua, ub = u[i], u[i + 1]
        for k in range(nr - 1):
            mesh.quad((start + gid[i, k], start + gid[j, k], start + gid[j, k + 1], start + gid[i, k + 1]),
                      [(ua, v[i, k]), (ub, v[j, k]), (ub, v[j, k + 1]), (ua, v[i, k + 1])])
        for end, (l1, l2, row, sign) in lip.items():
            va, vb = v[i, row], v[j, row]
            dv = 0.006 * sign
            rows = [(start + gid[i, row], start + gid[j, row], va, vb), (l1 + i, l1 + j, va + dv / 2, vb + dv / 2),
                    (l2 + i, l2 + j, va + dv, vb + dv)]
            for (p, q, vp, vq), (r_, t_, vr, vt) in zip(rows, rows[1:]):
                ids, uv = (p, q, t_, r_), [(ua, vp), (ub, vq), (ub, vt), (ua, vr)]
                if sign < 0:
                    ids, uv = ids[::-1], uv[::-1]
                mesh.quad(ids, uv)

    out_side = np.where(np.arange(nc)[:, None] >= 0, 1.0, 1.0)

    ci = int(np.argmin(np.abs(np.array(TH) - round(TH_N, 2))))
    cm = int(np.argmin(np.abs(np.array(TH) + round(TH_N, 2))))
    c0 = int(np.argmin(np.abs(np.array(TH))))

    breast = np.where(torso & (dc > 0.2 * dc.max()) & (D_N[:, 1] < 0.2))[0]
    band_ref = gid[c0, 2]
    front_w = np.clip((125 - np.abs(np.array(TH))) / 45, 0, 1)

    def rest_on_outline(P, bvh, p, n):
        """A large breast hangs over the band: lower the band under it and lay the rows on the outer silhouette."""
        hang = (p[band_ref][2] - P[breast, 2].min()) - (DESIGN[b[0][band_ref], 2] @ b[1][band_ref]
                                                       - DESIGN[breast, 2].min())
        mix = float(smoothstep(0.006, 0.025, hang))
        if mix == 0:
            return p, n
        p, n = p.reshape(nc, nr, 3).copy(), n.reshape(nc, nr, 3).copy()
        cy = float(p[:, 0, 1].min() + p[:, 0, 1].max()) / 2
        for i in range(nc):
            drop = (hang + 0.008) * front_w[i] * mix
            if drop <= 0:
                continue
            z = p[i, :, 2]
            lo, hi = z[0] - drop, z[-1]
            zn = lo + (hi - lo) * (z - z[0]) / max(z[-1] - z[0], 1e-6)
            for k in range(nr):
                d = np.array([p[i, k, 0], p[i, k, 1] - cy, 0.0])
                d = Vector(d / np.linalg.norm(d))
                o = Vector((0.0, cy, zn[k]))
                hit = bvh.ray_cast(o + d * 0.6, -d, 0.6)
                if hit[0] is not None:
                    p[i, k] = p[i, k] * (1 - mix) + np.array(hit[0]) * mix
                    n[i, k] = n[i, k] * (1 - mix) + np.array(hit[1]) * mix
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        return p.reshape(-1, 3), n.reshape(-1, 3)

    def evaluate(P, N, bvh):
        p, n = on_skin(P, N, b)
        p, n = rest_on_outline(P, bvh, p, n)
        p = (p + n * off.reshape(-1, 1)).reshape(nc, nr, 3)
        n = n.reshape(nc, nr, 3)
        start_p = p.copy()
        for step in range(40):                # taut membrane resting on the padding (rows above the band seam)
            avg = (np.roll(p, 1, 0) + np.roll(p, -1, 0)) / 4
            up = np.concatenate([p[:, 1:], p[:, -1:]], 1)
            dn = np.concatenate([p[:, :1], p[:, :-1]], 1)
            avg += (up + dn) / 4
            p[:, 4:-1] += 0.6 * (avg - p)[:, 4:-1]
            p = push_out(bvh, p.reshape(-1, 3), MIN_SKIN, 0.07).reshape(nc, nr, 3)
        keep = np.zeros(nc, bool)
        keep[[ci, cm, c0]] = True
        for _ in range(3):
            for row in (nr - 1, nr - 2):
                q = (np.roll(p[:, row], 1, 0) + 2 * p[:, row] + np.roll(p[:, row], -1, 0)) / 4
                p[:, row] = np.where(keep[:, None], p[:, row], q)
        flat = push_out(bvh, p.reshape(-1, 3), MIN_SKIN)
        p = flat.reshape(nc, nr, 3)
        res = {start: flat}
        for side, col_i in ((1, ci), (-1, cm)):   # where the strap starts: just under the apex, and the apex itself
            SHARED[side] = [p[col_i, -2] + n[col_i, -2] * 0.0012, p[col_i, -1] + n[col_i, -1] * 0.0014]
        for end, (l1, l2, row, sign) in lip.items():
            inward = 1 if row == 0 else -2
            tang = p[:, row] - p[:, row + inward if row == 0 else row - 1]
            tang /= np.maximum(np.linalg.norm(tang, axis=1), 1e-9)[:, None]
            res[l1] = push_out(bvh, p[:, row] + tang * 0.0009 - n[:, row] * 0.0007, MIN_SKIN - 0.0006)
            res[l2] = push_out(bvh, p[:, row] + tang * 0.0004 - n[:, row] * HEM, 0.0017)
        return res

    bind_of = list(zip(b[0], b[1]))
    owners = {start + gid[i, k]: bind_of[gid[i, k]] for i in range(nc) for k in range(nr)}
    for end, (l1, l2, row, sign) in lip.items():
        for i in range(nc):
            owners[l1 + i] = owners[l2 + i] = bind_of[gid[i, row]]
    mesh.parts.append((owners, evaluate))
    # anchors for straps and trims
    info = dict(TH=TH, design=design, circ=circ, zmin=zmin, zmax=zmax, V0=V0, V1=V1, ztop=ztop, band_top=band_top,
                zb=zb, apex={1: gid[ci, nr - 1], -1: gid[cm, nr - 1]}, centre=gid[c0, nr - 1], start=start)
    return info


def strap(mesh, s, info, side):
    """Ribbon from the cup apex over the shoulder to the back band."""
    apex = info["design"].reshape(-1, 3)[info["apex"][side]]
    zb = info["zb"]
    r = np.radians(152.0)
    back_z = info["ztop"](152.0) - 0.006
    back = outer_hit((0, CY, back_z), (side * np.sin(r), -np.cos(r), 0))[0]
    zp = SH - 0.075
    phi = lambda p: np.arctan2(p[2] - zp, -(p[1] - CY))
    a0, a1 = phi(apex), phi(back) % (2 * np.pi)
    n = 30
    path = []
    for t in np.linspace(0, 1, n):
        ang = a0 + (a1 - a0) * t
        x = np.interp(t, [0, 0.45, 0.7, 1], [apex[0], side * 0.078, side * 0.074, back[0]])
        hit = outer_hit((x, CY, zp), (0, -np.cos(ang), np.sin(ang)))
        path.append(hit[0] if hit else path[-1])
    path = np.array(path)
    for _ in range(3):
        path[1:-1] = (path[:-2] + 2 * path[1:-1] + path[2:]) / 4
    b = bind(path)
    half = s["strap"] / 2
    section = [(-1.0, -HEM), (-0.96, 0.0), (0.0, 0.0004), (0.96, 0.0), (1.0, -HEM)]
    m = len(section)
    start = mesh.add(n * m)
    lift = np.full(n, 0.0046)
    lift[:3] = 0.0046

    seg = np.linalg.norm(np.diff(path, axis=0), axis=1)
    u = np.concatenate([[0], np.cumsum(seg)]) / info["circ"]
    v0 = 0.76 if side > 0 else 0.86
    vs = [v0 + 0.07 * k / (m - 1) for k in range(m)]
    for i in range(n - 1):
        for k in range(m - 1):
            ids = [start + i * m + k, start + i * m + k + 1, start + (i + 1) * m + k + 1, start + (i + 1) * m + k]
            uv = [(u[i], vs[k]), (u[i], vs[k + 1]), (u[i + 1], vs[k + 1]), (u[i + 1], vs[k])]
            mesh.quad(ids, uv)

    def frames(P, N, bvh):
        p, nn = on_skin(P, N, b)
        p = push_out(bvh, p + nn * lift[:, None], lift)
        for _ in range(4):
            q = p.copy()
            q[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
            p = p + nn * np.maximum(((q - p) * nn).sum(1), 0)[:, None]
        d = SHARED[side][1] - p[1]                       # sewn to the cup at every shape
        for k, f in ((2, 0.8), (3, 0.55), (4, 0.3), (5, 0.12)):
            p[k] = p[k] + d * f
        p[1] = SHARED[side][1]
        p[0] = p[1] + (p[1] - p[2]) * 0.45
        t = np.gradient(p, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        sd = np.cross(t, nn)
        sd /= np.linalg.norm(sd, axis=1)[:, None]
        up = np.cross(sd, t)
        up *= np.sign((up * nn).sum(1))[:, None]
        return p, t, sd, up

    def evaluate(P, N, bvh):
        p, t, sd, up = frames(P, N, bvh)
        pts = np.stack([p + sd * (half * a) + up * h for a, h in section], 1).reshape(-1, 3)
        return {start: push_out(bvh, pts, 0.0018)}

    bind_of = list(zip(b[0], b[1]))
    owners = {start + i * m + k: bind_of[i] for i in range(n) for k in range(m)}
    mesh.parts.append((owners, evaluate))
    # face winding outward
    for _, fn in mesh.parts[:1]:
        fn(DESIGN, D_N, D_BVH)
    p, t, sd, up = frames(DESIGN, D_N, D_BVH)
    if np.dot(np.cross(sd[10], t[10]), up[10]) < 0:
        for f_i in range(len(mesh.faces) - (n - 1) * (m - 1), len(mesh.faces)):
            a = sum(len(f) for f in mesh.faces[:f_i])
            mesh.faces[f_i].reverse()
            mesh.uvs[a:a + 4] = mesh.uvs[a:a + 4][::-1]
    return frames, bind_of


HW_UV = (0.93, 0.945)        # (u, v) patch for hardware: secondary colour


def torus(mesh, ring_r, tube_r, squash, nu=10, nv=4, phase=0.0):
    """Returns local coords (x, y, z = out) of a (flattened) ring and appends its faces."""
    start = mesh.add(nu * nv)
    pts = []
    for i in range(nu):
        a = 2 * np.pi * i / nu + phase
        for j in range(nv):
            c = 2 * np.pi * j / nv
            rr = ring_r + tube_r * np.cos(c)
            pts.append((rr * np.cos(a), rr * np.sin(a) * squash, tube_r * np.sin(c)))
    for i in range(nu):
        for j in range(nv):
            q = [start + i * nv + j, start + ((i + 1) % nu) * nv + j,
                 start + ((i + 1) % nu) * nv + (j + 1) % nv, start + i * nv + (j + 1) % nv]
            mesh.quad(q, [HW_UV] * 4)
    return start, np.array(pts)


def strap_hardware(mesh, s, strap_data):
    frames, bind_of = strap_data
    half = s["strap"] / 2
    for at, ring_r, squash, nu, phase in ((3, half * 0.95, 0.62, 10, 0.0), (8, half * 1.55, 0.55, 4, np.pi / 4)):
        start, local = torus(mesh, ring_r, 0.0015, squash, nu=nu, phase=phase)

        def evaluate(P, N, bvh, start=start, local=local, at=at):
            p, t, sd, up = frames(P, N, bvh)
            return {start: p[at] + up[at] * 0.0017 + local[:, :1] * sd[at] + local[:, 1:2] * t[at]
                    + local[:, 2:] * up[at]}

        mesh.parts.append(({start + i: bind_of[at] for i in range(len(local))}, evaluate))


def charm(mesh, info):
    """Small ring and faceted drop under the centre of the neckline."""
    anchor = info["design"].reshape(-1, 3)[info["centre"]] - np.array([0, 0, 0.004])
    b = bind([anchor])
    r0, ring_local = torus(mesh, 0.0035, 0.0009, 1.0, nu=10)
    prof = [(0.0006, -0.0035), (0.0030, -0.0085), (0.0048, -0.0135), (0.0032, -0.0180), (0.0006, -0.0200)]
    ns = 8
    r1 = mesh.add(len(prof) * ns)
    drop = []
    for rad, y in prof:
        for i in range(ns):
            a = 2 * np.pi * i / ns
            drop.append((rad * np.cos(a), y, 0.55 * rad * np.sin(a)))
    for k in range(len(prof) - 1):
        for i in range(ns):
            q = [r1 + k * ns + i, r1 + k * ns + (i + 1) % ns, r1 + (k + 1) * ns + (i + 1) % ns, r1 + (k + 1) * ns + i]
            mesh.quad(q[::-1], [HW_UV] * 4)
    local = np.vstack([ring_local, np.array(drop)])
    ids = [r0 + i for i in range(len(ring_local))] + [r1 + i for i in range(len(drop))]

    def evaluate(P, N, bvh):
        p, n = on_skin(P, N, b)
        n = n[0]
        out = push_out(bvh, p + n * (OFF + 0.001), OFF + 0.001)[0] + n * 0.0035
        up = np.array([0.0, 0.0, 1.0]) - n * n[2]
        up /= np.linalg.norm(up)
        sd = np.cross(up, n)
        pts = out + 1.45 * (local[:, :1] * sd + local[:, 1:2] * up + local[:, 2:] * n)
        return {r0: pts[:len(ring_local)], r1: pts[len(ring_local):]}

    mesh.parts.append(({i: (b[0][0], b[1][0]) for i in ids}, evaluate))


# --------------------------------------------------------------------------------------------------- textures
def textures(s, info, W_=1024, H_=512, k=0.5):
    u = (np.arange(W_) + 0.5) / W_
    v = (np.arange(H_) + 0.5) / H_
    U, Vv = np.meshgrid(u, v)
    circ, zmin, zmax, V0, V1 = (info[x] for x in ("circ", "zmin", "zmax", "V0", "V1"))
    X = U * circ
    Z = zmin + (Vv - V0) / (V1 - V0) * (zmax - zmin)
    # theta of each u from the mid row
    TH = np.array(info["TH"] + [info["TH"][0] + 360])
    mid = info["design"][:, 3]
    seg = np.linalg.norm(np.diff(np.vstack([mid, mid[:1]]), axis=0), axis=1)
    uu = np.concatenate([[0], np.cumsum(seg)]) / circ
    th = (np.interp(U, uu, TH) + 180) % 360 - 180
    ztop = np.vectorize(info["ztop"])(th[0])[None, :]
    ztop = np.maximum(ztop, info["band_top"] + 0.008)
    d_top = ztop - Z
    shell_px = Vv < 0.73
    strap_px = (Vv >= 0.74) & (Vv < 0.95) & ~((U > 0.9) & (Vv > 0.935))
    hw = (U > 0.9) & (Vv > 0.935)

    rng = np.random.default_rng(len(s["id"]))
    noise = rng.standard_normal((H_, W_))
    noise = noise - tex.blur(noise, 2)
    noise /= noise.std() + 1e-6
    sm = lambda d, w=0.0007: np.clip(0.5 - d / w, 0, 1)      # 1 where d < 0, antialiased

    L = k * (1 + 0.012 * noise)
    sec = np.zeros((H_, W_))
    height = 0.000008 * noise
    band = shell_px & (Z < info["band_top"])
    seam = np.abs(Z - info["band_top"])
    if s["style"] == "plunge":
        sec[band] = 1.0
        height = height + np.where(band, 0.00006 * np.cos(2 * np.pi * Z / 0.0022), 0)
        L = L * (1 - 0.10 * sm(seam - 0.0006) * shell_px)
        L = np.where(strap_px, k * (1 + 0.008 * noise), L)
        sec[strap_px] = 1.0
    else:
        period = 0.0046
        rib = np.cos(2 * np.pi * X / period)
        ribbed = (shell_px & ~band) | strap_px
        L = np.where(ribbed | band, k * (1 + 0.075 * rib + 0.008 * noise), L)
        height = height + np.where(ribbed, 0.00022 * rib, 0) + np.where(band, 0.00014 * rib, 0)
        # zigzag stitching on both sides of the band seam
        for dz in (0.006, -0.008):
            zz = Z - (info["band_top"] + dz) - 0.0016 * (np.abs((X / 0.007) % 1 - 0.5) * 4 - 1)
            st = sm(np.abs(zz) - 0.0005) * shell_px
            L = L * (1 - 0.16 * st)
            height -= 0.0002 * st
        # opaque lace trim along the top of the cups: scalloped lower border, rows of eyelets
        cups = shell_px & ~band & (np.abs(th) < TH_N + 24)
        depth = 0.019 + 0.0038 * np.abs(np.sin(np.pi * X / 0.0125))
        lace = sm(d_top - depth) * cups
        sec = np.maximum(sec, lace)
        eye = sm(np.hypot(((X / 0.0125) % 1 - 0.5) * 0.0125, d_top - 0.0155) - 0.0017) * cups
        dot = sm(np.hypot(((X / 0.0062) % 1 - 0.5) * 0.0062, d_top - 0.0055) - 0.0010) * cups
        flower = np.hypot(((X / 0.0125 + 0.5) % 1 - 0.5) * 0.0125, d_top - 0.0105)
        petal = sm(np.abs(flower - 0.0028) - 0.0007) * cups
        L = np.where(lace > 0.5, k * (1 + 0.008 * noise), L)
        L = L * (1 - 0.28 * eye) * (1 - 0.2 * dot) * (1 + 0.09 * petal)
        height += lace * 0.0003 - 0.0004 * eye - 0.0003 * dot + 0.00025 * petal
        sec[strap_px] = 0.35
    L = np.where(hw, k * 1.05, L)
    height = np.where(hw, 0, height)
    sec = np.where(hw, 1.0, sec)

    mpx, mpy = circ / W_, (zmax - zmin) / (V1 - V0) / H_
    gx = np.gradient(height, axis=1) / mpx
    gy = np.gradient(height, axis=0) / mpy
    nrm = np.stack([-gx * 0.8, -gy * 0.8, np.ones_like(gx)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)

    base = os.path.join(TEXDIR, "cloth_%s" % s["id"])
    sv = tex.l2s(np.clip(L, 0, 1))
    albedo = tex.save(np.stack([sv, sv, sv], -1), base + "_albedo.jpg", quality=76)
    mask = tex.save(sec[::2, ::2], base + "_mask.png")
    normal = tex.save((nrm * 0.5 + 0.5)[::2, :], base + "_normal.jpg", quality=68)
    return albedo, mask, normal, 1.0 / k


def material(name, albedo, normal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    for path, data in ((albedo, False), (normal, True)):
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(path, check_existing=False)
        if data:
            node.image.colorspace_settings.name = "Non-Color"
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nt.links.new(node.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        else:
            nt.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


# --------------------------------------------------------------------------------------------------- cover zones
def top_surfaces(catalog):
    """Per garment on top of the bra: (zone bit, [BVH on neutral, BVH on female])."""
    out = {}
    for it in catalog["items"]:
        if it["id"] not in TOPS:
            continue
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, it["file"]))
        new = [o for o in bpy.data.objects if o not in before]
        o = next(o for o in new if o.type == "MESH" and o.data.shape_keys)
        kb = o.data.shape_keys.key_blocks
        n = len(o.data.vertices)

        def arr(block):
            a = np.empty(n * 3, np.float32)
            block.data.foreach_get("co", a)
            return a.reshape(-1, 3).astype(np.float64)
        polys = [tuple(p.vertices) for p in o.data.polygons]
        neutral = arr(kb[0])
        female = arr(kb["gender_female"])
        bit = 0
        for z in it["hidesBodyZones"][:1]:
            bit = catalog["bodyZones"][z]
        out[it["id"]] = (bit, [BVHTree.FromPolygons([Vector(p) for p in P], polys) for P in (neutral, female)])
        for o in new:
            bpy.data.objects.remove(o, do_unlink=True)
    return out


def cover(obj_pos, obj_normals, tops):
    zone = np.zeros(len(obj_pos[0]), np.int64)
    counts = {}
    for gid, (bit, trees) in tops.items():
        hit = np.ones(len(zone), bool)
        for P, N, tree in zip(obj_pos, obj_normals, trees):
            for i in np.where(hit)[0]:
                h = tree.ray_cast(Vector(P[i] - N[i] * 0.002), Vector(N[i]), 0.08)
                hit[i] = h[0] is not None
        zone[hit] |= bit
        counts[gid] = int(hit.sum())
    return zone, counts


def export_garment(s, name, m, neutral, deltas, weights, tops, albedo, mask, normal, gain):
    obj = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = rig
    obj.matrix_parent_inverse = body.matrix_parent_inverse.copy()
    obj.matrix_basis = body.matrix_basis.copy()
    obj.modifiers.new("Armature", "ARMATURE").object = rig

    # skin weights interpolated from the Body, at most 4 per vertex
    groups = {}
    for i in range(len(neutral)):
        top = np.argsort(-weights[i])[:4]
        top = top[weights[i][top] > 1e-4]
        for gi in top:
            gn = group_names[gi]
            if gn not in groups:
                groups[gn] = obj.vertex_groups.new(name=gn)
            groups[gn].add([i], float(weights[i][gi] / weights[i][top].sum()), "REPLACE")

    obj.shape_key_add(name="Basis", from_mix=False)
    for key in NAMES:
        sk = obj.shape_key_add(name=key, from_mix=False)
        sk.slider_min, sk.slider_max = 0.0, 1.0
        sk.data.foreach_set("co", (neutral + deltas[key]).astype(np.float32).ravel())

    # _CCZONE: which garments worn over the bra cover each vertex
    positions = [neutral, neutral + deltas["gender_female"]]
    normals = []
    for P in positions:
        m.vertices.foreach_set("co", P.astype(np.float32).ravel())
        m.update()
        normals.append(np.array([tuple(v.normal) for v in m.vertices]))
    m.vertices.foreach_set("co", neutral.astype(np.float32).ravel())
    m.update()
    zone, counts = cover(positions, normals, tops)
    m.attributes.new("_CCZONE", "FLOAT", "POINT").data.foreach_set("value", zone.astype(np.float32))

    m.materials.append(material(name, albedo, normal))
    lin = tex.hex_to_lin(s["primary"]) * gain
    spec = {name: {"baseColorFactor": [float(min(1, c)) for c in lin] + [1.0], "roughness": s["roughness"],
                   "metallic": 0.0, "doubleSided": True, "normalScale": 1.0,
                   "extras": {"tint": {"gain": gain, "default": s["primary"], "secondaryDefault": s["secondary"]}},
                   "extraTextures": {"ccMask": mask}}}

    path = os.path.join(OUT, "clothing_%s.glb" % s["id"])
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    rig.hide_set(False)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_morph=True,
                              export_skins=True, export_animations=False, export_apply=False, export_yup=True,
                              export_image_format="AUTO", export_morph_normal=False, export_attributes=True)
    g, b = read_glb(path)
    patch_materials(g, spec)
    b = embed_textures(g, b, spec)
    b = quantize_morphs(g, b)
    write_glb(path, g, b)
    unique = len(np.unique(np.round(neutral, 6), axis=0))
    bpy.data.objects.remove(obj, do_unlink=True)
    return path, (unique, counts)


# --------------------------------------------------------------------------------------------------- build
def build(s, tops):
    mesh = Mesh()
    info = shell(mesh, s)
    straps = [strap(mesh, s, info, side) for side in (1, -1)]
    if s["style"] == "ribbed":
        for sd in straps:
            strap_hardware(mesh, s, sd)
        charm(mesh, info)

    fan = np.array([(f[0], f[1], f[2]) for f in mesh.faces] + [(f[0], f[2], f[3]) for f in mesh.faces])
    sample = np.array([[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]])

    covered = np.where(torso & ((PAD_MASK[weld] > 0) | ((dc > 0.02 * dc.max()) & (D_N[:, 1] < 0.45))))[0]

    def skin_through(P, out):
        """Breast skin vertices lying outside the fabric: [(face corners, lift needed, direction)]."""
        N = vnormals(P)
        shell_tree = BVHTree.FromPolygons([Vector(p) for p in out], fan.tolist())
        found = []
        for i in covered:
            n = Vector(N[i])
            hit = shell_tree.ray_cast(Vector(P[i]) + n * 0.0006, -n, 0.055)
            if hit[0] is not None:
                found.append((fan[hit[2]], hit[3] - 0.0006 + 0.0012, N[i]))
        return found

    def evaluate(P, stats=None):
        skin = bvh_of(P)
        Q = padded(P)
        N, bvh = vnormals(Q), bvh_of(Q)
        out = np.zeros((mesh.n, 3))
        for _, fn in mesh.parts:
            for at, pts in fn(Q, N, bvh).items():
                out[at:at + len(pts)] = pts
        out = push_out(skin, out, 0.0017, 0.07)
        # faces must not cut the skin between their vertices: lift the corners of any face that does
        for attempt in range(7):
            corners = out[fan]
            pts = np.einsum("sk,fkd->fsd", sample, corners).reshape(-1, 3)
            need = push_out(skin, pts, 0.0012, 0.05) - pts
            through = skin_through(P, out)
            bad = np.where(np.linalg.norm(need, axis=1) > 1e-6)[0]
            if stats is not None and attempt == 0:
                stats["before"] = len(through)
            if not len(bad) and not through:
                break
            move = np.zeros_like(out)
            size = np.zeros(mesh.n)
            for i in bad:
                d = np.linalg.norm(need[i])
                for v in fan[i // len(sample)]:
                    if d > size[v]:
                        size[v], move[v] = d, need[i]
            for tri, amount, n in through:
                for v in tri:
                    if amount > size[v]:
                        size[v], move[v] = amount, n * amount
            out = out + move * 1.1
        if stats is not None:
            stats["after"] = len(skin_through(P, out))
        return out

    neutral = evaluate(BASIS)
    for label, shape in (("neutral", {}), ("female", {"gender_female": 1}),
                         ("female_cup_max", {"gender_female": 1, "breast_cup_max": 1})):
        st = {}
        evaluate(body_shape(shape), st)
        print("BRA %s skin vertices outside the fabric on %s: before %d after %d" % (s["id"], label, st["before"], st["after"]))
    deltas = morph_deltas(evaluate, neutral)

    name = "Cloth_" + s["id"]
    m = bpy.data.meshes.new(name)
    m.from_pydata(neutral.tolist(), [], mesh.faces)
    m.polygons.foreach_set("use_smooth", np.ones(len(mesh.faces), bool))
    m.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(mesh.uvs, np.float32).ravel())
    m.update()
    owners = {}
    for o, _ in mesh.parts:
        owners.update(o)
    assert len(owners) == mesh.n
    weights = np.array([owners[i][1] @ W[owners[i][0]] for i in range(mesh.n)])
    albedo, mask, normal, gain = textures(s, info)
    path, (unique, counts) = export_garment(s, name, m, neutral, deltas, weights, tops, albedo, mask, normal, gain)
    print("BRA %s verts %d faces %d bytes %d" % (s["id"], mesh.n, len(mesh.faces), os.path.getsize(path)))
    what = "%d-vertex, %d-face %s bra" % (mesh.n, len(mesh.faces), "wireless plunge" if s["style"] == "plunge"
                                          else "ribbed full-coverage")
    return {"id": s["id"], "file": os.path.basename(path), "mesh": name, "label": s["label"], "slot": "bra",
            "occupies": ["bra"], "conflicts": [], "layer": 0, "hidesBodyZones": [] if s["style"] == "plunge" else ["bra"],
            "colors": {"primary": s["primary"], "secondary": s["secondary"]}, "bytes": os.path.getsize(path),
            "vertices": unique, "license": "project-original",
            "source": "project-original: %s built as its own parametric mesh by blender/make_bras.py "
                      "(no third-party asset)" % what,
            "projectOriginal": "whole mesh (%s) generated by blender/make_bras.py, fitted to the body surface" % what,
            "sex": "female", "collidesAsLayer": False, "coveredBy": counts}


if __name__ == "__main__":
    cat_path = os.path.join(OUT, "clothing.json")
    with open(cat_path, encoding="utf-8") as fh:
        catalog = json.load(fh)
    for ob in list(bpy.data.objects):             # only Body and its rig are needed
        if ob not in (body, rig):
            ob.hide_set(True)
    surfaces = top_surfaces(catalog)
    for spec_ in SPECS:
        item = build(spec_, surfaces)
        ids = [i["id"] for i in catalog["items"]]
        if item["id"] in ids:
            catalog["items"][ids.index(item["id"])] = item
        else:
            catalog["items"].insert(ids.index("bra") + 1 if spec_ is SPECS[0] else ids.index(SPECS[0]["id"]) + 1, item)
    with open(cat_path, "w", encoding="utf-8") as fh:
        json.dump(catalog, fh, indent=1)
    print("BRA done")
