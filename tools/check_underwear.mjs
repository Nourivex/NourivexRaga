// SPDX-License-Identifier: GPL-3.0-or-later
// Skin clipping of the underwear only, no rendering, a few seconds. A vertex counts when it is more than TOL (2 mm)
// inside the body. "visible" leaves out skin the viewer hides under the garment (_CCZONE); "all" counts every skin.
//   node tools/check_underwear.mjs [--quick | --all] [id ...]      (--quick: the worst slider combinations, default)
import * as C from './cloth_check.mjs';

const args = process.argv.slice(2), all = args.includes('--all');
const D = C.loadAll();
const ids = args.filter(a => !a.startsWith('--'));
const list = ids.length ? ids : ['bra_plunge_smooth', 'bra_ribbed_full', 'panty_ribbed_full', 'panty_smooth_low'].filter(i => D.garments[i]);
const QUICK = [
  ['gender_female', 'breast_cup_max', 'age_old', 'breast_firm_min'],
  ['gender_female', 'breast_cup_max', 'bdet_breast_dist_decr'],
  ['gender_female', 'weight_max', 'muscle_min'],
  ['gender_female', 'weight_min', 'muscle_max'],
];
const shapes = all
  ? C.shapes(D.names).filter(s => s.name.includes('gender_female') || !s.name.includes('gender_male'))
  : QUICK.map(l => ({ name: l.join('+'), w: C.combo(D.names, l) }));
const bodies = shapes.map(s => { const body = C.morphed(D.body, s.w); return { ...s, body, normals: C.vertexNormals(body, D.bodyIdx) }; });
let failed = false;
for (const id of list) {
  const mask = C.hiddenMask(D.catalog, [id]), keep = D.zone.map(z => (z & mask) === 0);
  const rows = bodies.map(b => {
    const pts = C.morphed(D.garments[id].prim, b.w);
    const v = C.countInside(pts, b.body, b.normals, keep, C.TOL, null, D.bodyIdx);
    const a = C.countInside(pts, b.body, b.normals, null, C.TOL, null, D.bodyIdx);
    return { name: b.name, n: v.n, mm: +(-v.worst * 1000).toFixed(1), allN: a.n, allMm: +(-a.worst * 1000).toFixed(1) };
  }).sort((x, y) => y.n - x.n || y.mm - x.mm);
  const bad = rows.filter(r => r.n > 5);
  failed ||= bad.length > 0;
  console.log(`${id}: ${bad.length ? 'FAIL' : 'OK'} (${rows.length} shapes, ${D.garments[id].prim.pos.length} verts)`);
  for (const r of rows.slice(0, all ? 6 : rows.length))
    console.log(`  ${String(r.n).padStart(4)} visible ${String(r.mm).padStart(5)} mm | ${String(r.allN).padStart(4)} all ${String(r.allMm).padStart(5)} mm  ${r.name}`);
}
process.exit(failed ? 1 : 0);
