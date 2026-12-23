import * as THREE from 'three';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const boxes = [];          // solid boxes: {x0,y0,z0,x1,y1,z1,metal,barrel}
export const lamps = [], barrels = [], supplies = [];
export const HX = 30, HZ = 25;
const solid = (x, y, z, w, h, d, o = {}) => { const b = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, ...o }; boxes.push(b); return b; };

// ray against every solid box, with the surface normal
export function cast(o, d, max = 200, skip) {
  let best = max, hit = null;
  for (const b of boxes) {
    if (b.off || b === skip) continue; let a = -1e9, e = 1e9, ax = 0;
    for (let i = 0; i < 3; i++) { const p = i === 0 ? o.x : i === 1 ? o.y : o.z, v = i === 0 ? d.x : i === 1 ? d.y : d.z, lo = i === 0 ? b.x0 : i === 1 ? b.y0 : b.z0, hi = i === 0 ? b.x1 : i === 1 ? b.y1 : b.z1; if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) { a = 1e9; break; } continue; } const t1 = (lo - p) / v, t2 = (hi - p) / v, n = Math.min(t1, t2), f = Math.max(t1, t2); if (n > a) { a = n; ax = i; } if (f < e) e = f; }
    if (a > .0005 && a <= e && a < best) { best = a; hit = { t: a, box: b, n: V(ax === 0 ? -Math.sign(d.x) : 0, ax === 1 ? -Math.sign(d.y) : 0, ax === 2 ? -Math.sign(d.z) : 0) }; }
  }
  if (d.y < -1e-6) { const t = -o.y / d.y; if (t > 0 && t < best) { best = t; hit = { t, box: null, n: V(0, 1, 0) }; } }
  if (hit) hit.p = o.clone().addScaledVector(d, best); return hit;
}
const _d = V(); export function clear(a, b) { _d.subVectors(b, a); const L = _d.length(); const h = cast(a, _d.clone().divideScalar(L), L - .05); return !h; }

/* ---------- navigation: A* on a one metre grid ---------- */
const NX = HX * 2, NZ = HZ * 2; export const grid = new Uint8Array(NX * NZ);
export const cell = (x, z) => { const i = Math.floor(x + HX), j = Math.floor(z + HZ); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
export const centre = c => V(c % NX - HX + .5, 0, (c / NX | 0) - HZ + .5);
export function buildNav() { for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = i - HX + .5, z = j - HZ + .5, m = .42; grid[j * NX + i] = boxes.some(b => !b.off && b.y0 < 1.5 && b.y1 > .3 && x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) ? 1 : 0; } }
export function path(from, to) {
  let s = cell(from.x, from.z), g = cell(to.x, to.z); if (s < 0 || g < 0) return []; if (grid[g]) return [];
  const cost = new Float32Array(NX * NZ).fill(1e9), prev = new Int32Array(NX * NZ).fill(-1), open = [[0, s]]; cost[s] = 0; const gx = g % NX, gz = g / NX | 0; let n = 0;
  while (open.length && n++ < 2600) {
    let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i; const c = open[k][1]; open[k] = open[open.length - 1]; open.pop(); if (c === g) break; const x = c % NX, z = c / NX | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue; const q = b * NX + a; if (grid[q] || (dx && dz && (grid[z * NX + a] || grid[b * NX + x]))) continue; const w = cost[c] + (dx && dz ? 1.414 : 1); if (w < cost[q]) { cost[q] = w; prev[q] = c; open.push([w + Math.hypot(a - gx, b - gz), q]); } }
  }
  if (prev[g] < 0) return []; const r = []; for (let c = g; c !== s && c >= 0; c = prev[c]) r.push(centre(c)); return r.reverse();
}

let gt; const glowTex = () => { if (gt) return gt; const c = document.createElement('canvas'); c.width = c.height = 64; const k = c.getContext('2d'), q = k.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.2, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); k.fillStyle = q; k.fillRect(0, 0, 64, 64); return gt = new THREE.CanvasTexture(c); };
/* ---------- the compound ---------- */
export function buildWorld(scene, G, tex) {
  const std = (name, rep, o = {}) => { const m = new THREE.MeshStandardMaterial({ map: tex(name + '_Diffuse', true), normalMap: tex(name + '_nor_gl'), roughnessMap: tex(name + '_arm'), metalnessMap: tex(name + '_arm'), aoMap: tex(name + '_arm'), roughness: 1, metalness: 1, ...o }); m.userData.rep = rep; return m; };
  const M = { wall: std('concrete_wall_007', 3.4, { roughness: .8, color: 0xa9adb0 }), brick: std('factory_brick', 2.6, { roughness: .85, color: 0xb5aaa4 }), roof: std('corrugated_iron_02', 2.4, { roughness: .7, color: 0x9aa0a4 }), rust: std('rusty_metal_02', 1.6, { roughness: .8 }), plate: std('metal_plate', 1.5, { roughness: .7, color: 0x8b9094 }), floor: std('concrete_wall_007', 3, { roughness: .55, color: 0x6f7376 }) };
  const cont = [0xb5463a, 0x3f73a8, 0x6d8a5c, 0xc58a3e, 0x8d979c].map(c => std('container_side', 2.45, { color: c, roughness: .62, metalness: .15 }));
  const mesh = (w, h, d, m, x, y, z, cs = true) => { // box with UVs in metres so textures never stretch
    const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, k = m.userData.rep || 1, s = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < 24; i++) { const f = s[i / 4 | 0]; u.setXY(i, u.getX(i) * f[0] / k + x * .37, u.getY(i) * f[1] / k); }
    const e = new THREE.Mesh(g, m); e.position.set(x, y + h / 2, z); e.castShadow = cs; e.receiveShadow = true; scene.add(e); return e;
  };
  const block = (x, y, z, w, h, d, m, o) => { mesh(w, h, d, m, x, y, z); solid(x, y, z, w, h, d, o); };

  // wet ground: puddles are smooth, dark and flat, so lamps and sky reflect in them
  const gm = std('worn_asphalt', 1, { color: 0xa5a8ac }); for (const k of ['map', 'normalMap', 'roughnessMap']) { }
  gm.onBeforeCompile = s => {
    s.uniforms.uT = gm.userData.t = { value: 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vG; uniform float uT; float pud;
float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
vec2 rip(vec2 p){vec2 c=floor(p),f=fract(p)-.5;float r=hh(c),t=fract(uT*1.1+r);vec2 o=f-(vec2(hh(c+3.1),hh(c+7.7))-.5)*.5;float d=length(o);return o/(d+.001)*sin((d-t*.45)*70.)*smoothstep(.05,.0,abs(d-t*.45))*(1.-t);}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\npud=smoothstep(.52,.66,nn(vG*.23)*.62+nn(vG*.7+9.)*.28+nn(vG*3.1)*.1);diffuseColor.rgb*=mix(.62,.3,pud);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor*.62,.05,pud);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{vec2 r=(rip(vG*2.3)+rip(vG*3.7+5.))*.16*pud;normal=normalize(mix(normal,nonPerturbedNormal,pud*.95)+(viewMatrix*vec4(r.x,0.,-r.y,0.)).xyz);}');
  };
  const pg = new THREE.PlaneGeometry(140, 140), pu = pg.attributes.uv; for (let i = 0; i < pu.count; i++) pu.setXY(i, pu.getX(i) * 40, pu.getY(i) * 40);
  const ground = new THREE.Mesh(pg, gm); ground.userData.live = true; ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // perimeter
  for (const [x, z, w, d] of [[0, -HZ - .25, HX * 2 + 1, .5], [0, HZ + .25, HX * 2 + 1, .5], [-HX - .25, 0, .5, HZ * 2], [HX + .25, 0, .5, HZ * 2]]) { block(x, 0, z, w, 4.2, d, M.wall); mesh(w + .12, .16, d + .12, M.plate, x, 4.2, z, false); }
  const dark = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 1 });
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = 58 + (i * 37 % 23), h = 7 + (i * 53 % 17); mesh(8 + i * 7 % 9, h, 7 + i * 5 % 8, dark, Math.cos(a) * r, 0, Math.sin(a) * r, false); }

  // warehouse, open on two sides
  const WX0 = -28, WX1 = -10, WZ0 = -20, WZ1 = 4, h = 5.4, t = .35;
  block((WX0 + WX1) / 2, 0, WZ0, WX1 - WX0, h, t, M.brick); block(WX0, 0, (WZ0 + WZ1) / 2, t, h, WZ1 - WZ0, M.brick);
  for (const [a, b] of [[WX0, -21.5], [-17, WX1]]) block((a + b) / 2, 0, WZ1, b - a, h, t, M.brick); block(-19.25, 3.4, WZ1, 4.5, h - 3.4, t, M.brick);
  for (const [a, b] of [[WZ0, -12.5], [-8, -3], [1, WZ1]]) block(WX1, 0, (a + b) / 2, t, h, b - a, M.brick); block(WX1, 3.4, -10.25, t, h - 3.4, 4.5, M.brick); block(WX1, 0, -1, t, 1.05, 4, M.brick); block(WX1, 2.5, -1, t, h - 2.5, 4, M.brick);
  block(-19, h, -8, 18.8, .18, 24.8, M.roof, { metal: true }); mesh(17.6, .02, 23.6, M.floor, -19, .005, -8, false);
  for (const x of [-23, -15]) for (const z of [-14, -3]) block(x, 0, z, .32, h, .32, M.rust, { metal: true }); for (const z of [-14, -8, -3]) mesh(17.6, .28, .18, M.rust, -19, h - .3, z, false);
  for (const [x, z] of [[-21.65, WZ1 + .02], [-16.85, WZ1 + .02]]) mesh(.2, 3.4, .5, M.plate, x, 0, z);

  // shipping containers
  const box20 = (x, z, along, ci, y = 0) => {
    const L = 6.06, w = 2.44, H = 2.59, m = cont[ci], W = along ? w : L, D = along ? L : w; mesh(W - .1, H - .12, D - .1, m, x, y + .06, z); solid(x, y, z, W, H, D, { metal: true });
    const fr = m.clone(); fr.map = null; fr.normalMap = null; fr.color.multiplyScalar(.55); for (const a of [-1, 1]) { for (const b of [-1, 1]) mesh(.13, H, .13, fr, x + a * (W / 2 - .065), y, z + b * (D / 2 - .065)); for (const yy of [0, H - .13]) { mesh(W, .13, .13, fr, x, y + yy, z + a * (D / 2 - .065)); mesh(.13, .13, D, fr, x + a * (W / 2 - .065), y + yy, z); } }
    for (const o of [-.75, -.28, .28, .75]) { const e = L / 2 + .02; mesh(.035, H - .35, .035, M.plate, along ? x + o : x + e, y + .17, along ? z + e : z + o, false); }
  };
  box20(4, -12, 1, 0); box20(12, -5, 0, 1); box20(19, -14, 1, 2); box20(19, -14, 1, 4, 2.59); box20(21.5, 7, 0, 3); box20(-5, 10, 0, 2); box20(9, 13.5, 1, 1); box20(25.5, -21, 0, 0); box20(25.5, -21, 0, 1, 2.59); box20(-22, 16, 0, 4);

  // props
  const tints = {};
  const put = (name, x, z, ry = 0, y = 0, o = {}) => { const e = G[name].clone(true); e.position.set(x, y, z); e.rotation.y = ry; if (o.s) e.scale.multiplyScalar(o.s); e.traverse(m => { if (m.isMesh) { m.castShadow = o.cast !== false; m.receiveShadow = true; if (o.tint) { const k = m.material.uuid + o.tint; if (!tints[k]) { tints[k] = m.material.clone(); tints[k].color.set(o.tint); if (name === 'cement_bag') tints[k].map = null; } m.material = tints[k]; } } }); scene.add(e); if (o.box) { const q = Math.abs(Math.sin(ry)) > .7; e.userData.box = solid(x, y, z, q ? o.box[2] : o.box[0], o.box[1], q ? o.box[0] : o.box[2], { metal: o.metal }); } return e; };
  const P2 = Math.PI / 2, BR = { box: [1.56, 1.05, .5] };
  for (const [x, z, r] of [[0, 3, .03], [1.75, 3.05, -.03], [-9, 14.8, .02], [14, 2, P2], [14, 3.7, P2 + .03], [-3, -17, .02], [-1.2, -17, -.02], [25, -6, .02], [26.8, -6, 0], [4, 19, .04], [5.8, 19.1, -.03], [-14, 8.4, P2]]) put('concrete_road_barrier_02', x, z, r, 0, BR);
  const bag = (x, z, n, along) => { for (let r = 0; r < 4; r++) for (let i = 0; i < n - r % 2; i++) { const o = (i - (n - 1) / 2 + (r % 2) * .5) * .68; for (const s of [-.21, .21]) put('cement_bag', x + (along ? s : o), z + (along ? o : s), (along ? 0 : P2) + Math.sin(i * 7 + r * 3 + s) * .09, r * .165, { cast: r === 3, tint: 0x8d8468 }); } solid(x, 0, z, along ? .92 : n * .68, .74, along ? n * .68 : .92); };
  bag(-3, -8.5, 4, false); bag(9, 5.5, 3, true); bag(-14, -8, 3, true); bag(17, 15, 4, false);
  put('covered_car', -4.5, -3, .06, 0, { box: [1.75, 1.35, 4.3] }); put('covered_car', 25, 15.5, P2 + .05, 0, { box: [1.75, 1.35, 4.3] });
  for (const [x, z, r, y] of [[-25.6, -17, 0, 0], [-24.3, -17, .06, 0], [-25, -17, .03, .46], [-12.6, -17.8, P2, 0], [-26.5, 0, P2, 0], [12.2, 10, .1, 0], [2.6, -20, .05, 0], [-20.4, -8, 0, 0], [-20.4, -8, .08, .46], [-19, -8.05, .02, 0]]) put('wooden_military_crate', x, z, r, y, { box: [1.24, .46, .52] });
  put('old_military_crate', -24, -10, .2); put('old_military_crate', 7, -20, -.3); put('portable_generator', -11.6, 6, .3, 0, { box: [.8, .58, .56], metal: true }); put('portable_generator', 15.5, -18, 0, 0, { box: [.8, .58, .56], metal: true });
  put('utility_box_02', 1.2, -24.2, 0, 0, { box: [.92, 1.12, .43], metal: true }); put('utility_box_02', -27.3, 10, P2, 0, { box: [.92, 1.12, .43], metal: true }); put('metal_jerrycan_green', -11, 7, .5, .13); put('metal_jerrycan_green', 16.3, -17.2, 1.2, .13);
  for (const [x, z, n] of [[-8.8, 5.6, 3], [28, 3, 4]]) for (let i = 0; i < n; i++) { const e = put('old_tyre', x, z, i * .4, .09 + i * .165); e.rotation.x = P2; } solid(-8.8, 0, 5.6, .6, .5, .6); solid(28, 0, 3, .6, .66, .6);
  for (const [x, z] of [[1.5, -8.6], [2.1, -8.1], [15.7, -5], [22.3, -12], [-7, 3.5], [-25.5, -4], [12, 17.6], [20, 12]]) { const e = put('barrel_03', x, z, x * 3, 0, { tint: 0xb23a26, box: [.62, .93, .62], metal: true }); const b = { e, box: e.userData.box, x, z, hp: 60 }; e.userData.live = true; b.box.barrel = b; barrels.push(b); }
  for (const [x, z] of [[-9.2, 16.5], [-9, -15.5], [27, -10]]) put('barrel_03', x, z, x, 0, { box: [.62, .93, .62], metal: true });
  for (const [x, z] of [[-3, 21.5], [-23, -7], [22, -3]]) { const e = new THREE.Group(); for (let i = 0; i < 4; i++) { const a = G.ammo_box.clone(true); a.position.set((i % 3 - 1) * .13, i === 3 ? .19 : 0, 0); a.scale.multiplyScalar(1.25); e.add(a); } e.position.set(x, 0, z); e.userData.live = true; scene.add(e); supplies.push({ e, x, z, cd: 0 }); }

  // lamps you can shoot out. dark areas make you harder to see
  const cone = new THREE.ConeGeometry(1, 1, 28, 1, true); cone.translate(0, -.5, 0);
  const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(0xffd9a0) } }, vertexShader: 'varying float h;varying vec3 n,e;void main(){h=-position.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;varying float h;varying vec3 n,e;void main(){float a=pow(abs(dot(normalize(n),normalize(e))),2.2)*pow(1.-h,1.5)*.3;gl_FragColor=vec4(c*a,a);}' });
  const lamp = (x, y, z, warm, power, R, model) => {
    const col = warm ? 0xffb765 : 0xcfe2ff; // light itself comes from a small shared pool, see main.js
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(warm ? .2 : .13, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(7) })); bulb.position.set(x, y, z); bulb.userData.live = true; scene.add(bulb);
    const c = new THREE.Mesh(cone, cm); c.position.set(x, y, z); c.userData.live = c.userData.noAO = true; c.scale.set(y * 1.05, y, y * 1.05); scene.add(c); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .8 })); halo.scale.setScalar(2.1); bulb.add(halo); halo.scale.setScalar(2.1); lamps.push({ x, y, z, R, col, bulb, c, on: true, power, flick: model === 'bad' });
  };
  for (const [x, z] of [[-1.5, 7], [15.5, -9.5], [7.5, -20.5], [16, 19.5]]) { put('street_lamp_01', x, z, 0, 0, { box: [.3, 3.9, .3], metal: true }); lamp(x, 3.42, z, true, 90, 9); }
  for (const [x, z] of [[-23.5, -8.5], [-15, -8.5]]) { mesh(.03, 1, .03, M.plate, x, 4.3, z, false); mesh(.5, .12, .5, M.plate, x, 4.3, z, false); lamp(x, 4.22, z, false, 80, 9, x < -20 ? 'bad' : ''); }
  // perimeter wall lamps glow but cast no light, which keeps the frame rate up
  for (const [x, z, r] of [[-12, 24.98, Math.PI], [24, 24.98, Math.PI], [-29.98, 9, P2], [29.98, -14, -P2], [12, -24.98, 0]]) { put('industrial_wall_lamp', x, z, r, 2.9, { s: 1.6, cast: false }); }
  bake(scene); return { ground: gm, M };
}
export const lightAt = (x, z) => { let v = .16; for (const l of lamps) if (l.on) v += Math.max(0, 1 - Math.hypot(l.x - x, l.z - z) / l.R); return Math.min(1, v); };

// merge everything that never moves, so hundreds of props cost a few dozen draw calls
function bake(scene) {
  scene.updateMatrixWorld(true); const bins = new Map(), gone = [];
  const walk = o => { if (o.userData.live) return; if (o.isMesh && !o.isInstancedMesh && !o.material.transparent) { const k = o.material.uuid + o.castShadow; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(o); gone.push(o); } o.children.forEach(walk); }; scene.children.forEach(walk);
  const v = V(), nm = new THREE.Matrix3();
  for (const list of bins.values()) {
    let n = 0; for (const o of list) n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let k = 0;
    for (const o of list) { const g = o.geometry, ix = g.index, p = g.attributes.position, nn = g.attributes.normal, u = g.attributes.uv, c = ix ? ix.count : p.count; nm.getNormalMatrix(o.matrixWorld); for (let i = 0; i < c; i++, k++) { const q = ix ? ix.getX(i) : i; v.fromBufferAttribute(p, q).applyMatrix4(o.matrixWorld).toArray(P, k * 3); v.fromBufferAttribute(nn, q).applyMatrix3(nm).normalize().toArray(N, k * 3); if (u) { U[k * 2] = u.getX(q); U[k * 2 + 1] = u.getY(q); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); const m = new THREE.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = true; scene.add(m);
  }
  gone.forEach(o => o.parent.remove(o));
}
