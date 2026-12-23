import * as THREE from 'three';
import * as SU from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const B = 'mixamorig';

/* ---------- carbine, built from simple bevelled parts and merged by material ---------- */
export function buildRifle(tex) {
  const mats = {
    metal: new THREE.MeshStandardMaterial({ color: 0x2a2c2e, metalness: .85, roughness: .46, roughnessMap: tex('metal_plate_arm') }), poly: new THREE.MeshStandardMaterial({ color: 0x1b1c1d, metalness: .05, roughness: .68 }),
    tan: new THREE.MeshStandardMaterial({ color: 0x5b5241, metalness: .08, roughness: .7 }), steel: new THREE.MeshStandardMaterial({ color: 0x6d6f70, metalness: 1, roughness: .3 }),
  };
  const bin = { metal: [], poly: [], tan: [], steel: [] }, mag = [];
  const add = (m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), Q().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); (Array.isArray(m) ? m : bin[m]).push(g); };
  const side = (pts, w, bev = .003) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -(w - bev * 2) / 2); g.rotateY(Math.PI / 2); return g; }; // drawn as [forward, up]
  const cyl = (r, l, n = 18, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, l, n); g.rotateX(-Math.PI / 2); return g; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  add('metal', side([[-.075, .012], [-.075, .047], [.135, .047], [.135, .008], [.05, .008], [.03, .012]], .034)); // upper
  add('metal', side([[-.07, .012], [.04, .012], [.045, .008], [.128, .008], [.125, -.038], [.066, -.045], [.052, -.02], [.0, -.022], [-.045, -.012], [-.07, .0]], .03)); // lower and magwell
  add('metal', cyl(.0155, .19), 0, .03, .165); // buffer tube
  add('poly', side([[-.265, .05], [-.13, .05], [-.13, .012], [-.185, .008], [-.24, -.062], [-.268, -.062]], .034, .005)); add('poly', box(.03, .115, .012), 0, -.006, .273);
  add('poly', side([[-.005, -.018], [-.05, -.014], [-.082, -.105], [-.078, -.115], [-.044, -.118], [-.036, -.108], [-.02, -.06]], .027, .006)); // grip
  add('metal', side([[.052, -.022], [.052, -.05], [.046, -.056], [-.002, -.056], [-.008, -.05], [-.008, -.045], [.0, -.049], [.044, -.049], [.047, -.045], [.047, -.022]], .01, .001)); add('steel', side([[.022, -.02], [.028, -.02], [.026, -.034], [.031, -.044], [.026, -.044], [.02, -.034]], .006, .001)); // guard, trigger
  add('tan', cyl(.0235, .29, 8), 0, .026, -.285, 0, 0, Math.PI / 8); // handguard
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) add('poly', box(.004, .011, .032), s * .0222, .026, -.17 - i * .044);
  for (let i = 0; i < 25; i++) add('metal', box(.021, .005, .0055), 0, .0535, .07 - i * .0205); add('metal', box(.0155, .008, .5), 0, .049, -.18); // top rail
  add('metal', cyl(.0088, .17), 0, .026, -.5); add('metal', cyl(.0125, .058, 12), 0, .026, -.6); for (let i = 0; i < 3; i++) add('steel', box(.026, .004, .006), 0, .03, -.588 - i * .013); // barrel, brake
  add('steel', box(.003, .016, .05), .0185, .031, -.035); add('metal', box(.012, .008, .018), 0, .044, .075); add('metal', box(.036, .006, .012), 0, .044, .083); // ejection port, charging handle
  add('steel', cyl(.004, .006, 10), -.019, -.004, .02, 0, Math.PI / 2); add('poly', box(.004, .006, .018), -.0185, -.004, .012);
  add('poly', side([[.0, 0], [.022, 0], [.026, -.06], [.012, -.066], [.004, -.06]], .022, .004), 0, .004, -.26); // fore grip
  // red dot sight
  add('metal', box(.026, .012, .055), 0, .062, .0); add('metal', cyl(.0205, .003, 24), 0, .0925, -.026); const ring = (r, z, l) => { const g = new THREE.CylinderGeometry(r, r, l, 28, 1, true); g.rotateX(Math.PI / 2); const h = new THREE.CylinderGeometry(r - .0024, r - .0024, l, 28, 1, true); h.rotateX(Math.PI / 2); h.scale(-1, 1, 1); add('metal', g, 0, .0925, z); add('metal', h, 0, .0925, z); const e = new THREE.RingGeometry(r - .0024, r, 28); add('metal', e, 0, .0925, z + l / 2); }; bin.metal.pop(); ring(.0205, 0, .055); add('metal', box(.012, .016, .03), 0, .07, 0); add('metal', cyl(.007, .012, 14), .024, .0925, 0, 0, Math.PI / 2);
  // magazine, separate so it can be dropped
  add(mag, side([[.062, 0], [.118, 0], [.121, -.05], [.133, -.105], [.146, -.146], [.092, -.158], [.078, -.11], [.066, -.055]], .021, .003)); for (let i = 0; i < 3; i++) add(mag, box(.0235, .004, .044), 0, -.055 - i * .033, -.1 - i * .008, -.16);
  const g = new THREE.Group(); for (const k in bin) { const m = new THREE.Mesh(mergeGeometries(bin[k].map(q => { for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n); return q; })), mats[k]); m.castShadow = true; g.add(m); }
  const mg = new THREE.Mesh(mergeGeometries(mag), mats.tan); mg.name = 'mag'; g.add(mg);
  return g;
}
/* cut one pistol out of the CC0 asset, which holds two pistols, two magazines and a round */
export function cutPistol(src) {
  let mesh; src.updateMatrixWorld(true); src.traverse(o => { if (o.isMesh) mesh = o; });
  const g = mesh.geometry.toNonIndexed(), p = g.attributes.position, v = V(), pos = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); pos.push(v.x, v.y, v.z); }
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), n = g.attributes.normal, u = g.attributes.uv, part = test => { const P = [], N = [], U = []; for (let i = 0; i < p.count; i += 3) { const cx = (pos[i * 3] + pos[i * 3 + 3] + pos[i * 3 + 6]) / 3, cy = (pos[i * 3 + 1] + pos[i * 3 + 4] + pos[i * 3 + 7]) / 3; if (!test(cx, cy)) continue; for (let k = i; k < i + 3; k++) { P.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); v.fromBufferAttribute(n, k).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(u.getX(k), u.getY(k)); } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.rotateY(Math.PI / 2); return q; };
  const G = new THREE.Group(), gun = part((x, y) => y < .092 && x > -.056 && !(x > .036 && x < .068 && y < -.002)), mag = part((x, y) => y < .092 && x < -.056); mag.computeBoundingBox(); const c = mag.boundingBox.getCenter(V()); mag.translate(-c.x, -c.y, -c.z);
  const a = new THREE.Mesh(gun, mesh.material), b = new THREE.Mesh(mag, mesh.material); b.name = 'mag'; b.position.set(0, -.005, .012); b.visible = false; G.add(a, b); return G;
}

// the bolt action asset, centred on its grip, without the loose cartridge lying under it
export function cutBolt(src) {
  const G = new THREE.Group(), v = V(); src.updateMatrixWorld(true); src.traverse(o => { if (!o.isMesh) return; const g = o.geometry.toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), P = [], N = [], U = [], q = [V(), V(), V()]; for (let i = 0; i < p.count; i += 3) { q.forEach((a, k) => a.fromBufferAttribute(p, i + k).applyMatrix4(o.matrixWorld)); const x = (q[0].x + q[1].x + q[2].x) / 3, y = (q[0].y + q[1].y + q[2].y) / 3; if (x > -.25 && x < -.14 && y < -.0455) continue; q.forEach((a, k) => { P.push(a.x + .3, a.y - .02, a.z); v.fromBufferAttribute(n, i + k).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(u.getX(i + k), u.getY(i + k)); }); } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); e.rotateY(Math.PI / 2); G.add(new THREE.Mesh(e, o.material)); }); return G;
}
/* ---------- soldier rig ---------- */
export function darken(mat, tint, sat = .25) { // turns the tan armour into worn dark kit
  const m = mat.clone(); m.color.set(tint); m.roughness = .72; m.metalness = .12; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP\nvec4 tc=texture2D(map,vMapUv);float tl=dot(tc.rgb,vec3(.3,.59,.11));tc.rgb=mix(vec3(tl),tc.rgb,${sat.toFixed(2)});diffuseColor*=tc;\n#endif`); }; m.customProgramCacheKey = () => 'dk' + sat; return m;
}
export class Rig {
  constructor(gltf, armsOnly) {
    this.root = SU.clone(gltf.scene); this.b = {}; this.root.updateMatrixWorld(true); this.rest = {}; this.fing = [];
    this.root.traverse(o => { if (o.isBone || o.name.startsWith(B)) { this.b[o.name.slice(B.length).replace(':', '')] = o; } });
    for (const s of ['Right', 'Left']) { this.rest[s] = this.b[s + 'Hand'].getWorldQuaternion(Q()); for (const f of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) for (let i = 1; i < 4; i++) { const o = this.b[s + 'Hand' + f + i]; if (!o) continue; const w = o.getWorldQuaternion(Q()).invert(), th = f === 'Thumb'; const ax = (th ? V(0, s === 'Right' ? -1 : 1, 0) : V(0, 0, s === 'Right' ? -1 : 1)).applyQuaternion(w); this.fing.push({ o, q: o.quaternion.clone(), ax, side: s, f, i }); } }
    // rest pose and which way each joint folds, measured from the skeleton itself
    this.base = {}; this.fold = {}; for (const n of ['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg']) { this.base[n] = this.b[n].quaternion.clone(); this.fold[n] = -Math.sign(V(1, 0, 0).applyQuaternion(this.b[n].getWorldQuaternion(Q())).x) || 1; }
    if (armsOnly) this.root.traverse(o => { if (o.isSkinnedMesh) this.cut(o); });
  }
  cut(m) { // keep only arm triangles for the first person view
    if (m.name.includes('visor')) { m.visible = false; return; }
    const keep = new Set(m.skeleton.bones.map((b, i) => /(ForeArm|Hand)/.test(b.name) ? i : -1)), g = m.geometry.clone(), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ok = i => { let w = 0; for (let k = 0; k < 4; k++) if (keep.has(si.getComponent(i, k))) w += sw.getComponent(i, k); return w > .6; }, id = g.index.array, out = [], gp = g.attributes.position; let mx = 0; for (let i = 0; i < gp.count; i++) mx = Math.max(mx, Math.abs(gp.getX(i))); const near = i => Math.abs(gp.getX(i)) > mx * .455; // drop the bulky elbow guard
    for (let i = 0; i < id.length; i += 3) if ([0, 1, 2].every(k => ok(id[i + k]) && near(id[i + k]))) out.push(id[i], id[i + 1], id[i + 2]); g.setIndex(out); m.geometry = g; m.frustumCulled = false;
  }
  bend(n, a, k = 1) { const f = this.fold[n] * (n.endsWith('UpLeg') ? -1 : 1); this.b[n].quaternion.slerp(_q.copy(this.base[n]).multiply(_q2.setFromAxisAngle(_x, a * f)), k); } // a > 0: thigh forward, shin back
  curl(side, amt, trigger = amt) { for (const f of this.fing) if (f.side === side) { const a = f.f === 'Thumb' ? .32 * amt : f.f === 'Index' ? trigger * (f.i === 1 ? .8 : 1) : amt; f.o.quaternion.copy(f.q).multiply(_q.setFromAxisAngle(f.ax, a)); } }
  // two bone IK: put a hand at a world position with fingers along F and palm facing P
  reach(side, pos, F, P, pole, bodyQ) {
    const A = this.b[side + 'Arm'], E = this.b[side + 'ForeArm'], W = this.b[side + 'Hand']; A.updateWorldMatrix(true, true);
    const a = wp(A, _a), e = wp(E, _e), w = wp(W, _w), l1 = a.distanceTo(e), l2 = e.distanceTo(w); _t.subVectors(pos, a); const d = Math.min(_t.length(), (l1 + l2) * .999), dir = _t.normalize().clone(), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, l1 * l1 - k * k));
    const pd = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), el = a.clone().addScaledVector(dir, k).addScaledVector(pd, hh), end = a.clone().addScaledVector(dir, d);
    turn(A, e.sub(a), el.clone().sub(a)); A.updateWorldMatrix(false, true); wp(E, _e); wp(W, _w); turn(E, _w.sub(_e), end.sub(_e)); E.updateWorldMatrix(false, true);
    const s = side === 'Right' ? 1 : -1; _m1.copy(basis(V(s, 0, 0), V(0, -1, 0))); _m2.copy(basis(F, P)); const R = Q().setFromRotationMatrix(_m2.multiply(_m1.transpose())); // rest to wanted
    const want = R.multiply(this.rest[side]); W.quaternion.copy(E.getWorldQuaternion(_q).invert().multiply(want)); W.updateWorldMatrix(false, true);
  }
}
const _q = Q(), _q2 = Q(), _x = V(1, 0, 0), _a = V(), _e = V(), _w = V(), _t = V(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), wp = (o, v) => v.setFromMatrixPosition(o.matrixWorld);
const basis = (f, p) => { const x = f.clone().normalize(), y = p.clone().addScaledVector(x, -p.dot(x)).normalize(); return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)); };
function turn(bone, from, to) { const r = Q().setFromUnitVectors(from.normalize(), to.normalize()), w = bone.getWorldQuaternion(Q()), pw = bone.parent.getWorldQuaternion(Q()).invert(); bone.quaternion.copy(pw.multiply(r.multiply(w))); }
