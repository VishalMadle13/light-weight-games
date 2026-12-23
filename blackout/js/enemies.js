import * as THREE from 'three';
import { V, boxes, cast, clear, path, cell, centre, grid, lightAt, HX, HZ } from './world.js';
import { Rig, darken } from './rig.js';
import { sfx } from './audio.js';
const R = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
export const TYPES = {
  rifleman: { hp: 100, speed: 3.9, range: [9, 20], burst: [3, 5], gap: .115, rest: [1, 1.9], dmg: [8, 12], acc: .42, tint: 0x6f7558, react: .55, name: 'Rifleman' },
  breacher: { hp: 135, speed: 5, range: [4, 8], burst: [5, 8], gap: .085, rest: [.7, 1.2], dmg: [6, 9], acc: .4, tint: 0x4b4f55, react: .4, name: 'Breacher' },
  marksman: { hp: 80, speed: 3.4, range: [18, 34], burst: [1, 1], gap: .2, rest: [2.2, 3.2], dmg: [26, 34], acc: .72, tint: 0x857a5c, react: 1.25, name: 'Marksman' },
};
const mats = {}; const _o = V(), _d = V();
export class Enemy {
  constructor(game, type, pos) {
    this.g = game; this.k = TYPES[type]; this.type = type; this.hp = this.k.hp; this.pos = pos.clone(); this.vel = V(); this.yaw = Math.random() * 6; this.path = []; this.dead = 0; this.think = R(0, .3); this.see = false; this.saw = 0; this.react = this.k.react; this.shots = 0; this.next = 0; this.rest = R(.5, 1.5); this.repos = R(3, 6); this.aim = 0; this.kick = 0; this.stepD = 0; this.flinch = 0; this.speed = 0;
    this.rig = new Rig(game.G.soldierGltf); this.root = this.rig.root; mats[type] ??= darken(this.rig.root.getObjectByName('vanguard_Mesh').material, this.k.tint);
    this.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material = o.name.includes('visor') ? game.visorMat : mats[type]; } });
    this.gun = game.G.rifle.clone(true); this.gun.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.blob = new THREE.Mesh(game.blobGeo, game.blobMat); this.blob.rotation.x = -Math.PI / 2; game.scene.add(this.root, this.gun, this.blob); this.root.position.copy(this.pos);
    this.mix = new THREE.AnimationMixer(this.root); this.act = {}; for (const n of ['Idle', 'Walk', 'Run']) { const a = this.mix.clipAction(THREE.AnimationClip.findByName(game.G.soldierGltf.animations, n)); a.play(); a.time = Math.random(); a.setEffectiveWeight(n === 'Idle' ? 1 : 0); this.act[n] = a; } this.rig.curl('Right', .75, .55); this.rig.curl('Left', .7);
    this.gp = V(); this.gq = new THREE.Quaternion(); this.known = game.player.pos.clone();
    if (type === 'marksman') { this.laser = new THREE.Mesh(game.unitBeam, game.laserMat); this.laser.visible = false; this.laser.userData.noAO = true; game.scene.add(this.laser); }
  }
  eye(v = V()) { return v.set(this.pos.x, 1.58, this.pos.z); }
  spot(attack) { // choose somewhere useful to go
    const t = this.known.clone(); t.y = 1.4; let best = null, bs = -1e9; const [r0, r1] = this.k.range;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.283, r = attack ? R(2, 16) : R(3, 11), wide = attack && i % 3 === 0, cx = wide ? this.known.x : this.pos.x, cz = wide ? this.known.z : this.pos.z, x = clamp(cx + Math.cos(a) * (wide ? R(r0, r1) : r), -HX + 1, HX - 1), z = clamp(cz + Math.sin(a) * (wide ? R(r0, r1) : r), -HZ + 1, HZ - 1), c = cell(x, z); if (c < 0 || grid[c]) continue;
      const p = centre(c), d = Math.hypot(p.x - t.x, p.z - t.z), los = clear(p.clone().setY(1.55), t); let s = -Math.hypot(p.x - this.pos.x, p.z - this.pos.z) * .22; s += attack ? (los ? 7 : -3) : (los ? -8 : 6); s -= d < r0 ? (r0 - d) * 1.2 : d > r1 ? (d - r1) * .6 : 0;
      for (const n of [1, -1, 60, -60]) if (grid[c + n]) { s += 1.6; break; } for (const e of this.g.enemies) if (e !== this && !e.dead) { const q = e.goal || e.pos; if (Math.hypot(q.x - p.x, q.z - p.z) < 3.5) s -= 4; } if (s > bs) { bs = s; best = p; }
    }
    if (best) { const w = path(this.pos, best); if (w.length) { this.path = w; this.goal = best; } }
  }
  hitTest(o, d, max) { // ray against capsules that follow the skeleton
    if (Math.abs((this.pos.x - o.x) * d.z - (this.pos.z - o.z) * d.x) > 1.4) return null; const b = this.rig.b, w = n => V().setFromMatrixPosition(b[n].matrixWorld); let best = null; const h = w('Head');
    for (const [n, a, c, r] of [['head', h.clone().setY(h.y + .05), h.clone().setY(h.y + .16), .135], ['body', w('Spine2'), w('Hips'), .235], ['limb', w('LeftUpLeg'), w('LeftFoot'), .12], ['limb', w('RightUpLeg'), w('RightFoot'), .12], ['limb', w('LeftArm'), w('LeftForeArm'), .09], ['limb', w('RightArm'), w('RightForeArm'), .09]]) { const t = capsule(o, d, a, c, r); if (t !== null && t < max && (!best || t < best.t || (n === 'head' && t < best.t + .2))) best = { t, part: n, e: this }; } return best;
  }
  hurt(n, dir, part) {
    if (this.dead) return false; this.hp -= n; this.flinch = 1; this.known.copy(this.g.player.pos); this.saw = Math.max(this.saw, .2); if (this.hp <= 0) { this.die(dir, part); return true; } if (Math.random() < .55 && this.repos > .6) { this.repos = R(1.4, 2.4); this.spot(false); } return false;
  }
  die(dir, part) { this.dead = .001; this.fall = { yaw: this.yaw, ax: V(dir.z, 0, -dir.x).normalize(), k: R(.9, 1.2), side: R(-.35, .35), leg: R(.2, .9), head: part === 'head' }; this.slide = V(dir.x, 0, dir.z).multiplyScalar(part === 'boom' ? 4 : 1.3); this.gv = V(dir.x + R(-1, 1), R(1.4, 2.4), dir.z + R(-1, 1)); this.gs = V(R(-5, 5), R(-3, 3), R(-5, 5)); if (this.laser) this.laser.visible = false; sfx.step(this.pos, 2.5); }
  dispose() { this.g.scene.remove(this.root, this.gun, this.blob); if (this.laser) this.g.scene.remove(this.laser); this.root.traverse(o => o.isSkinnedMesh && o.skeleton.dispose()); }
  update(dt) {
    if (this.dead) return this.corpse(dt); const pl = this.g.player, k = this.k, eye = this.eye(_o), dist = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    // senses: darkness shortens how far they can see you
    if ((this.think -= dt) < 0) { this.think = .16 + Math.random() * .08; const lit = lightAt(pl.pos.x, pl.pos.z), far = (this.g.heat > 0 ? 60 : 9 + 34 * lit) * (pl.crouch ? .8 : 1); this.see = !pl.dead && dist < far && (clear(eye, pl.eye()) || clear(eye, pl.pos.clone().setY(pl.pos.y + .8))); if (this.see) { this.known.copy(pl.pos); this.lost = 0; } else { this.lost = (this.lost || 0) + .2; if (this.lost > 7 || this.g.heat > 2) { this.known.copy(pl.pos).add(V(R(-3, 3), 0, R(-3, 3))); this.lost = 3; } } }
    this.saw = this.see ? this.saw + dt : Math.max(0, this.saw - dt * 1.5);
    if ((this.repos -= dt) < 0 && !this.shots) { this.repos = R(3.5, 7); this.spot(true); } if (!this.path.length && !this.see && this.repos > 1.6) this.repos = R(.4, 1.6);
    // walk the path, keep apart from the others
    let want = 0; _d.set(0, 0, 0); const engaged = this.see && this.saw > .1, stop = (engaged && dist < k.range[1] && this.type !== 'breacher' && this.repos > 1.2 && !(this.flinch > .1)) || this.shots > 0 && this.type !== 'breacher';
    if (this.path.length && !stop) { const n = this.path[0]; _d.set(n.x - this.pos.x, 0, n.z - this.pos.z); if (_d.length() < .35) this.path.shift(); _d.normalize(); want = engaged ? k.speed * .62 : k.speed; }
    for (const e of this.g.enemies) if (e !== this && !e.dead) { const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, l = Math.hypot(dx, dz); if (l < 1 && l > .01) { _d.x += dx / l * .7; _d.z += dz / l * .7; } }
    this.vel.x = damp(this.vel.x, _d.x * want, 7, dt); this.vel.z = damp(this.vel.z, _d.z * want, 7, dt); this.pos.addScaledVector(this.vel, dt); for (const b of boxes) if (!b.off && b.y0 < 1.5 && b.y1 > .3) push(this.pos, .36, b); this.speed = Math.hypot(this.vel.x, this.vel.z);
    if ((this.stepD += this.speed * dt) > 1.55) { this.stepD = 0; sfx.step(this.pos, 1.5); }
    // face and aim
    const look = this.see || this.saw > 0 || this.speed < .4, tx = look ? this.known.x - this.pos.x : this.vel.x, tz = look ? this.known.z - this.pos.z : this.vel.z, ty = Math.atan2(-tx, -tz); let dy = Math.atan2(Math.sin(ty - this.yaw), Math.cos(ty - this.yaw)); this.yaw += clamp(dy, -7 * dt, 7 * dt); this.aim = damp(this.aim, look && (this.see || this.saw > 0) ? 1 : .0, 7, dt);
    // shoot in bursts, after a human reaction time
    this.next -= dt; this.rest -= dt; this.kick = damp(this.kick, 0, 14, dt); this.flinch = Math.max(0, this.flinch - dt * 3);
    if (this.see && this.saw > this.react && this.rest < 0 && !this.shots && Math.abs(dy) < .35 && this.g.firing() < 3) { this.shots = Math.round(R(k.burst[0] - .4, k.burst[1] + .4)); this.next = 0; }
    if (this.shots > 0 && this.next < 0) { if (Math.abs(dy) < .5 && !this.flinch) this.fire(dist); this.shots--; this.next = k.gap; if (!this.shots) { this.rest = R(...k.rest); if (Math.random() < .4) this.repos = Math.min(this.repos, R(.1, .8)); } }
    this.pose(dt); if (this.laser) { const on = this.see && this.saw > .15 && this.rest < .9; this.laser.visible = on; if (on) { const m = this.muzzle(), t = pl.eye().setY(pl.eye().y - .22); this.g.beam(this.laser, m, t, .006 + .006 * Math.min(1, this.saw / this.react)); } }
  }
  pose(dt) {
    const sp = this.speed, run = clamp((sp - 2.2) / 1.6, 0, 1), walk = clamp(sp / 1.4, 0, 1) * (1 - run), a = this.act; a.Idle.setEffectiveWeight(Math.max(.001, 1 - run - walk)); a.Walk.setEffectiveWeight(walk); a.Run.setEffectiveWeight(run); a.Walk.timeScale = clamp(sp / 1.6, .6, 1.7); a.Run.timeScale = clamp(sp / 4.3, .6, 1.3);
    this.blob.position.set(this.pos.x, .02, this.pos.z); this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0); this.mix.update(dt); const b = this.rig.b, p = this.g.player.eye(), dy = p.y - .25 - 1.36, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), pitch = clamp(Math.atan2(dy, d), -.6, .6) * this.aim;
    b.Spine1.rotation.x += -pitch * .5 - this.flinch * .22; b.Spine2.rotation.y += .0; this.root.updateMatrixWorld(true);
    const ch = V().setFromMatrixPosition(b.Spine2.matrixWorld), yq = new THREE.Quaternion().setFromEuler(new THREE.Euler(lerp(-.62, pitch, this.aim), this.yaw + lerp(.5, 0, this.aim), lerp(.1, 0, this.aim), 'YXZ')), off = V(lerp(.05, .115, this.aim), lerp(-.13, .13, this.aim), lerp(-.27, -.31, this.aim) + this.kick * .04).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.yaw)); this.gp.copy(ch).add(off); this.gq.copy(yq); this.gun.position.copy(this.gp); this.gun.quaternion.copy(yq);
    holdGun(this.rig, this.gp, yq, this.yaw); const hq = b.Head; hq.rotation.z += .12 * this.aim;
  }
  muzzle() { return V(0, .026, -.66).applyQuaternion(this.gq).add(this.gp); }
  fire(dist) {
    const g = this.g, pl = g.player, m = this.muzzle(), lit = lightAt(pl.pos.x, pl.pos.z); this.kick = 1; g.flash(m, 1); sfx.rifle(this.pos, this.type === 'marksman' ? 1.25 : .85);
    let ch = this.k.acc * clamp(1.28 - dist / 42, .25, 1.1) * (.5 + .5 * lit) * g.difficulty; if (pl.sliding > 0) ch *= .3; else if (pl.speed > 5) ch *= .5; else if (pl.crouch) ch *= .85; const t = pl.eye(); t.y -= .3; const hit = Math.random() < ch && clear(m, t);
    if (!hit) t.add(V(R(-1, 1), R(-.4, .8), R(-1, 1)).normalize().multiplyScalar(R(.45, 1.3))); const d = t.clone().sub(m).normalize();
    if (hit) { g.tracer(m, t); g.hurtPlayer(R(...this.k.dmg), this.pos); } else { const h = cast(m, d, 90), e = h ? h.p : m.clone().addScaledVector(d, 80); g.tracer(m, e); if (h) g.impact(h, false); if (!h || h.t > dist) sfx.whiz(); }
  }
  corpse(dt) { // no canned death clip: the body tips away from the shot and the limbs go slack
    this.dead += dt; this.blob.visible = this.dead < 8; this.blob.position.set(this.pos.x, .02, this.pos.z); const f = this.fall, t = clamp(this.dead / .62, 0, 1), e = t * t * (1.9 - .9 * t); this.slide.multiplyScalar(Math.exp(-dt * 4)); this.pos.addScaledVector(this.slide, dt); for (const b of boxes) if (!b.off && b.y0 < 1 && b.y1 > .3) push(this.pos, .5, b);
    if (this.dead < 1.4) {
      this.act.Idle.setEffectiveWeight(1); this.act.Walk.setEffectiveWeight(0); this.act.Run.setEffectiveWeight(0); this.mix.update(0); const b = this.rig.b, s = Math.sin(Math.min(1, t * 1.2) * 1.57); b.LeftUpLeg.rotation.x += f.leg * s * .8; b.LeftLeg.rotation.x -= f.leg * s * 1.3; b.RightUpLeg.rotation.x += (1 - f.leg) * s * .5; b.RightLeg.rotation.x -= (1 - f.leg) * s; b.LeftArm.rotation.z += s * .8; b.RightArm.rotation.z -= s * .9; b.Spine.rotation.z += f.side * s; b.Head.rotation.x += s * .4;
      const q = new THREE.Quaternion().setFromAxisAngle(f.ax, e * 1.53); this.root.quaternion.copy(q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), f.yaw))); this.root.position.copy(this.pos); this.root.position.y = Math.sin(e * 1.57) * .13; if (this.dead > .6 && !this.thud) { this.thud = 1; sfx.step(this.pos, 3); }
    }
    if (this.gun.position.y > .04) { this.gv.y -= 9.8 * dt; this.gun.position.addScaledVector(this.gv, dt); this.gun.rotation.x += this.gs.x * dt; this.gun.rotation.y += this.gs.y * dt; this.gun.rotation.z += this.gs.z * dt; if (this.gun.position.y <= .04) { this.gun.position.y = .035; this.gun.rotation.set(0, Math.random() * 6, 1.57); sfx.bounce(this.pos); } }
    if (this.dead > 8) { this.root.position.y -= dt * .3; this.gun.position.y = -.1; } return this.dead < 10;
  }
}
const lerp = (a, b, k) => a + (b - a) * k;
export function holdGun(rig, gp, gq, yaw) {
  const w = (x, y, z) => V(x, y, z).applyQuaternion(gq), at = (x, y, z) => w(x, y, z).add(gp), out = V(Math.cos(yaw), 0, -Math.sin(yaw));
  rig.reach('Right', at(.032, -.075, .118), w(-.12, .02, -1), w(-1, -.1, .1), out.clone().multiplyScalar(.8).setY(-1)); rig.reach('Left', at(-.055, -.05, -.17), w(.42, .22, -1), w(.55, 1, .1), out.clone().multiplyScalar(-.5).setY(-1));
}
export function push(p, r, b) { const x = clamp(p.x, b.x0, b.x1), z = clamp(p.z, b.z0, b.z1), dx = p.x - x, dz = p.z - z, d = dx * dx + dz * dz; if (d >= r * r) return false; if (d > 1e-8) { const l = Math.sqrt(d); p.x = x + dx / l * r; p.z = z + dz / l * r; } else { const e = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...e); if (m === e[0]) p.x = b.x0 - r; else if (m === e[1]) p.x = b.x1 + r; else if (m === e[2]) p.z = b.z0 - r; else p.z = b.z1 + r; } return true; }
function capsule(o, d, a, b, r) { // closest approach between a ray and a segment
  const u = b.clone().sub(a), w = o.clone().sub(a), B = d.dot(u), C = u.dot(u), D = d.dot(w), E = u.dot(w), den = C - B * B; let s = den < 1e-6 ? 0 : (E - B * D) / den; s = clamp(s, 0, 1); const t = B * s - D; if (t < 0) return null; const q = o.clone().addScaledVector(d, t).distanceToSquared(a.clone().addScaledVector(u, s)); return q < r * r ? t - Math.sqrt(r * r - q) : null;
}
