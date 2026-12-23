// A light ragdoll: 16 points joined by rods. It simulates at a fixed rate and blends between steps,
// so it stays smooth in slow motion, and it goes to sleep once the body has settled.
import * as THREE from 'three';
import { V, boxes } from './world.js';
const Q = () => new THREE.Quaternion(), H = 1 / 100, UP = V(0, 1, 0);
const PT = ['Hips', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'], I = Object.fromEntries(PT.map((n, i) => [n, i]));
const RAD = [.13, .15, .09, .1, .09, .055, .045, .09, .055, .045, .1, .07, .06, .1, .07, .06], MASS = [4, 4, 2, 1.6, 1.6, 1, .7, 1.6, 1, .7, 2.6, 1.7, 1.1, 2.6, 1.7, 1.1];
const RODS = [['Hips', 'Spine2'], ['Spine2', 'Neck'], ['Neck', 'Head'], ['Neck', 'LeftArm'], ['Neck', 'RightArm'], ['Spine2', 'LeftArm'], ['Spine2', 'RightArm'], ['LeftArm', 'RightArm'], ['Hips', 'LeftUpLeg'], ['Hips', 'RightUpLeg'], ['LeftUpLeg', 'RightUpLeg'], ['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot']];
const SOFT = [['LeftArm', 'LeftUpLeg', .82, 1.08], ['RightArm', 'RightUpLeg', .82, 1.08], ['LeftArm', 'RightUpLeg', .84, 1.08], ['RightArm', 'LeftUpLeg', .84, 1.08], ['Neck', 'Hips', .86, 1.02], ['Head', 'Spine2', .8, 1.02], ['LeftLeg', 'Spine2', .74, 1.2], ['RightLeg', 'Spine2', .74, 1.2], ['LeftLeg', 'RightLeg', .55, 2.6], ['LeftFoot', 'RightFoot', .4, 4]]; // spine and neck may bend, within limits
const FOLD = [['LeftUpLeg', 'LeftFoot', 'LeftLeg', .6], ['RightUpLeg', 'RightFoot', 'RightLeg', .6], ['LeftArm', 'LeftHand', 'LeftForeArm', .42], ['RightArm', 'RightHand', 'RightForeArm', .42]];
const _a = V(), _b = V(), _c = V(), _q = Q(), _m = new THREE.Matrix4();
const frame = (right, up) => { const x = _a.copy(right).normalize(), z = _b.copy(x).cross(up).normalize(), y = _c.copy(z).cross(x); return Q().setFromRotationMatrix(_m.makeBasis(x, y, z)); };
export class Ragdoll {
  constructor(rig, vel, hit, dir, force, part) {
    this.b = rig.b; this.p = PT.map(n => { const o = V().setFromMatrixPosition(rig.b[n].matrixWorld); if (n === 'Head') o.addScaledVector(V(0, 1, 0).applyQuaternion(rig.b.Head.getWorldQuaternion(Q())), .12); return o; }); this.o = this.p.map(v => v.clone()); this.v = this.p.map(() => vel.clone()); this.acc = 0; this.still = 0; this.asleep = false; this.age = 0;
    const len = (a, b) => this.p[I[a]].distanceTo(this.p[I[b]]); this.rods = RODS.map(([a, b]) => [I[a], I[b], len(a, b)]); this.soft = SOFT.map(([a, b, lo, hi]) => [I[a], I[b], len(a, b) * lo, len(a, b) * hi]); this.fold = FOLD.map(([a, b, m, k]) => [I[a], I[b], (len(a, m) + len(m, b)) * k, I[m]]);
    // push: strongest where the round landed, fading with distance along the body
    if (part === 'boom') this.v.forEach((v, i) => v.addScaledVector(dir, force * (.5 + Math.random() * .25)).add(V((Math.random() - .5) * 1.6, 1.1 + Math.random() * .9, (Math.random() - .5) * 1.6)));
    else this.p.forEach((p, i) => { const d = p.distanceTo(hit), k = Math.exp(-d * d * 9); this.v[i].addScaledVector(dir, force * (i === 12 || i === 15 ? 0 : i > 9 ? .05 : .14 + .72 * k)); });
    // remember the exact pose at the moment of death, so nothing snaps
    this.r0 = Object.fromEntries(Object.entries(this.b).map(([n, b]) => [n, b.getWorldQuaternion(Q())])); this.fp = this.pelvis(this.p).invert(); this.fc = this.chest(this.p).invert(); this.d0 = {}; for (const [n, a, c] of LIMBS) this.d0[n] = this.p[I[c]].clone().sub(this.p[I[a]]).normalize();
    this.face = V(0, 0, -1).applyQuaternion(rig.root.quaternion).applyQuaternion(this.pelvis(this.p).invert()); // which way the front of the hips points
  }
  pelvis(p) { return frame(_a.subVectors(p[13], p[10]), V().subVectors(p[1], p[0])); }
  chest(p) { return frame(_a.subVectors(p[7], p[4]), V().subVectors(p[2], p[1])); }
  pull(a, b, want, k = 1) { const p = this.p, dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, dz = p[b].z - p[a].z, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, wa = 1 / MASS[a], wb = 1 / MASS[b], s = (l - want) / l * k / (wa + wb); p[a].x += dx * s * wa; p[a].y += dy * s * wa; p[a].z += dz * s * wa; p[b].x -= dx * s * wb; p[b].y -= dy * s * wb; p[b].z -= dz * s * wb; }
  step() {
    const { p, o, v } = this; for (let i = 0; i < 16; i++) { o[i].copy(p[i]); v[i].y -= 9.8 * H; v[i].multiplyScalar(.996); p[i].addScaledVector(v[i], H); }
    for (let n = 0; n < 9; n++) {
      for (const [a, b, l] of this.rods) this.pull(a, b, l); for (const [a, b, lo, hi] of this.soft) { const l = p[a].distanceTo(p[b]); if (l < lo) this.pull(a, b, lo, .6); else if (l > hi) this.pull(a, b, hi, .6); } for (const [a, b, lo] of this.fold) if (p[a].distanceTo(p[b]) < lo) this.pull(a, b, lo, .5);
      if (n % 3 === 0) { const f = _c.copy(this.face).applyQuaternion(this.pelvis(p)).clone(); for (const [a, b, , m] of this.fold) { if (m !== 11 && m !== 14) continue; const t = MASS[a] + MASS[b] + MASS[m], w = _a.addVectors(p[a], p[b]).multiplyScalar(-.5).add(p[m]).dot(f); if (w < 0) { p[m].addScaledVector(f, -w * .5 * (MASS[a] + MASS[b]) / t); p[a].addScaledVector(f, w * .5 * MASS[m] / t); p[b].addScaledVector(f, w * .5 * MASS[m] / t); } } } // knees only fold one way
      for (let i = 0; i < 16; i++) { const q = p[i], r = RAD[i]; let floor = 0; for (const b of this.near) { if (b.off || q.x < b.x0 - r || q.x > b.x1 + r || q.z < b.z0 - r || q.z > b.z1 + r || q.y > b.y1 + r || q.y < b.y0) continue; if (o[i].y >= b.y1 - .04) { floor = Math.max(floor, b.y1); continue; } const e = [q.x - b.x0 + r, b.x1 + r - q.x, q.z - b.z0 + r, b.z1 + r - q.z], m = Math.min(...e); if (m === e[0]) q.x = b.x0 - r; else if (m === e[1]) q.x = b.x1 + r; else if (m === e[2]) q.z = b.z0 - r; else q.z = b.z1 + r; } if (q.y < floor + r) { q.y = floor + r; const g = i === 12 || i === 15 ? .7 : .34; q.x += (o[i].x - q.x) * g; q.z += (o[i].z - q.z) * g; } }
    }
    let e = 0; for (let i = 0; i < 16; i++) { v[i].subVectors(p[i], o[i]).divideScalar(H); const s = v[i].length(); if (s > 9) v[i].multiplyScalar(9 / s); e = Math.max(e, s); } this.age += H; this.still = e < .16 ? this.still + H : 0; if (this.still > .35 || this.age > 6) this.asleep = true;
  }
  update(dt) {
    if (this.asleep) return; this.acc += dt; if (this.acc >= H) { const h = this.p[0]; this.near = boxes.filter(b => !b.off && h.x > b.x0 - 2 && h.x < b.x1 + 2 && h.z > b.z0 - 2 && h.z < b.z1 + 2); } let n = 0; while (this.acc >= H && n++ < 6) { this.acc -= H; this.step(); } if (n >= 6) this.acc = 0;
    const k = this.acc / H; this.x ??= this.p.map(() => V()); this.x.forEach((q, i) => q.lerpVectors(this.o[i], this.p[i], this.age ? k : 0)); this.apply(this.x);
  }
  set(n, w) { const b = this.b[n]; b.quaternion.copy(b.parent.getWorldQuaternion(_q).invert().multiply(w)); b.updateWorldMatrix(false, false); }
  apply(p) { // turn the points back into bones
    const b = this.b, dp = this.pelvis(p).multiply(this.fp), dc = this.chest(p).multiply(this.fc), D = { Hips: dp, Spine2: dc }; b.Hips.position.copy(b.Hips.parent.worldToLocal(_a.copy(p[0]))); this.set('Hips', dp.clone().multiply(this.r0.Hips));
    this.set('Spine', dp.clone().slerp(dc, .34).multiply(this.r0.Spine)); this.set('Spine1', dp.clone().slerp(dc, .68).multiply(this.r0.Spine1)); this.set('Spine2', dc.clone().multiply(this.r0.Spine2)); b.LeftShoulder.updateWorldMatrix(false, false); b.RightShoulder.updateWorldMatrix(false, false);
    for (const [n, a, c, from] of LIMBS) { const base = D[from], want = _b.subVectors(p[I[c]], p[I[a]]).normalize(), now = _c.copy(this.d0[n]).applyQuaternion(base), d = Q().setFromUnitVectors(now, want).multiply(base); D[n] = d; this.set(n, d.clone().multiply(this.r0[n])); }
  }
}
const LIMBS = [['Neck', 'Neck', 'Head', 'Spine2'], ['LeftArm', 'LeftArm', 'LeftForeArm', 'Spine2'], ['LeftForeArm', 'LeftForeArm', 'LeftHand', 'LeftArm'], ['RightArm', 'RightArm', 'RightForeArm', 'Spine2'], ['RightForeArm', 'RightForeArm', 'RightHand', 'RightArm'], ['LeftUpLeg', 'LeftUpLeg', 'LeftLeg', 'Hips'], ['LeftLeg', 'LeftLeg', 'LeftFoot', 'LeftUpLeg'], ['RightUpLeg', 'RightUpLeg', 'RightLeg', 'Hips'], ['RightLeg', 'RightLeg', 'RightFoot', 'RightUpLeg']];
