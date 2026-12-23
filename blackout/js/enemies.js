import * as THREE from 'three';
import { V, boxes, cast, clear, path, cell, centre, grid, lightAt, HX, HZ } from './world.js';
import { Rig, darken } from './rig.js';
import { sfx } from './audio.js';
import { Ragdoll } from './ragdoll.js';
const R = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
export const TYPES = {
  rifleman: { hp: 100, speed: 3.9, range: [9, 20], burst: [3, 5], gap: .115, rest: [1, 1.9], dmg: [8, 12], acc: .42, tint: 0x6f7558, react: .55, name: 'Rifleman' },
  breacher: { hp: 135, speed: 5, range: [4, 8], burst: [5, 8], gap: .085, rest: [.7, 1.2], dmg: [6, 9], acc: .4, tint: 0x4b4f55, react: .4, name: 'Breacher' },
  marksman: { hp: 80, speed: 3.4, range: [18, 34], burst: [1, 1], gap: .2, rest: [2.2, 3.2], dmg: [26, 34], acc: .72, tint: 0x857a5c, react: 1.25, name: 'Marksman' },
};
const mats = {}; const _o = V(), _d = V(), _bq = new THREE.Quaternion();
export class Enemy {
  constructor(game, type, pos) {
    this.g = game; this.k = TYPES[type]; this.type = type; this.hp = this.k.hp; this.pos = pos.clone(); this.vel = V(); this.yaw = Math.random() * 6; this.path = []; this.dead = 0; this.think = R(0, .3); this.see = false; this.saw = 0; this.react = this.k.react; this.shots = 0; this.next = 0; this.rest = R(.5, 1.5); this.repos = R(3, 6); this.aim = 0; this.kick = 0; this.stepD = 0; this.flinch = 0; this.speed = 0; this.wounds = []; this.cut = []; this.gone = {}; this.hits = {}; this.gut = 0; this.arms = 0; this.lame = ''; this.down = false; this.low = 0;
    this.rig = new Rig(game.G.soldierGltf); this.rig.lost = {}; this.root = this.rig.root; mats[type] ??= darken(this.rig.root.getObjectByName('vanguard_Mesh').material, this.k.tint);
    this.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material = o.name.includes('visor') ? game.visorMat : mats[type]; } });
    this.gun = game.G.rifle.clone(true); this.gun.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.blob = new THREE.Mesh(game.blobGeo, game.blobMat); this.blob.rotation.x = -Math.PI / 2; game.scene.add(this.root, this.gun, this.blob); this.root.position.copy(this.pos);
    this.mix = new THREE.AnimationMixer(this.root); this.act = {}; for (const n of ['Idle', 'Walk', 'Run']) { const a = this.mix.clipAction(THREE.AnimationClip.findByName(game.G.soldierGltf.animations, n)); a.play(); a.time = Math.random(); a.setEffectiveWeight(n === 'Idle' ? 1 : 0); this.act[n] = a; } this.rig.curl('Right', .75, .55); this.rig.curl('Left', .7);
    this.gp = V(); this.gq = new THREE.Quaternion(); this.known = game.player.pos.clone();
    if (type === 'marksman') { this.laser = new THREE.Mesh(game.unitBeam, game.laserMat); this.laser.visible = false; this.laser.userData.noAO = true; game.scene.add(this.laser); }
  }
  eye(v = V()) { return v.set(this.pos.x, 1.58 - this.low, this.pos.z); }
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
    const all = []; for (const [part, side, a, c, r] of [['head', '', h.clone().setY(h.y + .05), h.clone().setY(h.y + .16), .135], ['chest', '', w('Spine2'), w('Spine1'), .2], ['belly', '', w('Spine1'), w('Hips'), .2], ['leg', 'Left', w('LeftUpLeg'), w('LeftFoot'), .115], ['leg', 'Right', w('RightUpLeg'), w('RightFoot'), .115], ['arm', 'Left', w('LeftArm'), w('LeftHand'), .085], ['arm', 'Right', w('RightArm'), w('RightHand'), .085]]) { if (this.gone[side + part]) continue; const t = capsule(o, d, a, c, r); if (t !== null && t < max) all.push({ t, part, side, e: this }); }
    all.sort((a, b) => a.t - b.t); best = all[0] || null; const hd = all.find(q => q.part === 'head'); if (hd && hd.t - best.t < .4) best = hd; if (best && best.part !== 'head') { const deep = all.find(q => q.part === 'head' || q.part === 'chest'); if (deep && deep.t - best.t < .45 && (best.part === 'arm' || deep.part === 'head' || deep.t - best.t < .06)) best = { ...deep, through: best }; } return best; // a round passes through an arm into the chest
  }
  alarm() { this.flinch = 1; this.known.copy(this.g.player.pos); this.saw = Math.max(this.saw, .2); if (Math.random() < .55 && this.repos > .6 && !this.down) { this.repos = R(1.4, 2.4); this.spot(false); } }
  fatal(part) { return part === 'head' || part === 'chest' || (part === 'belly' && this.gut > 0); }
  // only the head and chest kill at once. limbs burst and cripple, and the soldier keeps fighting
  shot(part, side, p, dir, big, force) {
    if (this.dead) return false; this.at = p.clone(); this.joltD = dir.clone(); const g = this.g.gore, b = this.rig.b, at = p.clone().addScaledVector(dir, .06), out = p.clone().addScaledVector(dir, .2), back = dir.clone().negate(); this.known.copy(this.g.player.pos);
    if (part === 'head') { const n = V().setFromMatrixPosition(b.Head.matrixWorld); this.off('Head'); this.stump(b.Neck, n, .062, V(0, 1, 0), 150); g.burst(n.clone().setY(n.y + .08), dir.clone().setY(dir.y + .25), 2.8, 13); this.bits(n, dir, 5); return this.die(dir, part, force); }
    if (part === 'chest') { this.open(b.Spine2, p, .03, back, 40); this.open(b.Spine2, p.clone().addScaledVector(dir, .27), big ? .095 : .07, dir, 130); g.burst(p, dir, big ? 2.6 : 2, big ? 11 : 7, .27); this.bits(p.clone().addScaledVector(dir, .27), dir, 2); return this.die(dir, part, force); }
    if (part === 'belly') { const last = this.gut > 0; this.gut++; this.open(b.Spine, p, .042, back, 60); this.open(b.Spine, out, .06, dir, 60); g.burst(p, dir, 1.6, 5, .24); if (last) return this.die(dir, part, force); this.alarm(); this.flinch = 1.8; return false; }
    const leg = part === 'leg', k = side + part, joint = b[side + (leg ? 'Leg' : 'ForeArm')], up = b[side + (leg ? 'UpLeg' : 'Arm')]; this.hits[k] = (this.hits[k] || 0) + (big ? 2 : 1);
    if (this.hits[k] >= 2 && !this.gone[k]) { this.gone[k] = 1; const n = V().setFromMatrixPosition(joint.matrixWorld); this.off(side + (leg ? 'Leg' : 'ForeArm')); if (!leg) this.rig.lost[side] = 1; this.stump(up, n, leg ? .058 : .045, n.clone().sub(V().setFromMatrixPosition(up.matrixWorld)).normalize(), 110); g.burst(n, dir, 2.3, 9); this.bits(n, dir, 3); } else { this.open(V().setFromMatrixPosition(joint.matrixWorld).y > p.y === leg ? joint : up, p.clone().addScaledVector(dir, .05), leg ? .062 : .048, back, 70); g.burst(p, dir, 1.4, 5, .13); this.bits(p, dir, 1); }
    if (leg) { this.lame = side; if (this.gone[k] || (this.hits.Leftleg && this.hits.Rightleg)) this.down = true; } else this.arms++; this.alarm(); this.flinch = 1.5; return false;
  }
  off(n) { this.cut.push(this.rig.b[n]); this.trim(); } trim() { for (const b of this.cut) b.scale.setScalar(.0006); }
  open(bone, p, s, dir, rate) { if (this.wounds.length > 7) return; this.wounds.push({ m: this.g.gore.wound(bone, p, s), dir: dir.clone(), rate, t: 0 }); }
  stump(bone, p, s, dir, rate) { const m = this.g.gore.wound(bone, p, s, true); m.quaternion.copy(bone.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir))); this.wounds.push({ m, dir: dir.clone(), rate, t: 0, stump: true }); }
  bits(p, dir, n) { for (let i = 0; i < n; i++) this.g.gore.chunk(p, dir, 1.6, R(.022, .05)); }
  bleed(dt) { for (const w of this.wounds) { w.t += dt; const long = w.stump ? 6 : 4, r = w.t < long ? w.rate * (1 - w.t / long) * (.35 + .65 * Math.max(0, Math.sin(w.t * 8.5))) : this.dead ? 0 : 5; if (r > .5) { w.m.getWorldPosition(_o); if (w.stump) _d.set(0, 1, 0).applyQuaternion(w.m.getWorldQuaternion(_bq)); else _d.copy(w.dir); this.g.gore.bleed(_o, _d, r, dt); } } }
  hurt(n, dir, part) { // explosions
    if (this.dead) return false; this.hp -= n; this.known.copy(this.g.player.pos); if (this.hp > 0) { this.joltD = dir.clone(); this.alarm(); return false; } this.at = null; const g = this.g.gore, b = this.rig.b, c = V().setFromMatrixPosition(b.Spine1.matrixWorld); g.burst(c, dir.clone().setY(.5), 2.8, 14); for (const [s, q, u] of [['Left', 'Leg', 'UpLeg'], ['Right', 'ForeArm', 'Arm'], ['Right', 'Leg', 'UpLeg']]) if (Math.random() < .62 && !this.cut.includes(b[s + q])) { const p = V().setFromMatrixPosition(b[s + q].matrixWorld); this.off(s + q); if (q === 'ForeArm') this.rig.lost[s] = 1; this.stump(b[s + u], p, .055, V(R(-1, 1), .4, R(-1, 1)).normalize(), 90); g.burst(p, dir, 1.6, 5); } return this.die(dir, part, 5.5);
  }
  die(dir, part, force = 2) {
    this.dead = .001; this.fall = { head: part === 'head' }; this.root.updateMatrixWorld(true); const c = V().setFromMatrixPosition(this.rig.b[part === 'head' ? 'Neck' : 'Spine2'].matrixWorld); this.rag = new Ragdoll(this.rig, this.vel, this.at || c, dir, force, part); if (this.down) this.rag.v.forEach(v => { v.y = 0; });
    this.gv = V(this.vel.x + dir.x * .9 + R(-.3, .3), R(.2, .8), this.vel.z + dir.z * .9 + R(-.3, .3)); this.gs = V(R(-1.6, 1.6), R(-1, 1), R(-1.6, 1.6)); if (this.laser) this.laser.visible = false; return true;
  }
  dispose() { this.g.scene.remove(this.root, this.gun, this.blob); if (this.laser) this.g.scene.remove(this.laser); this.root.traverse(o => o.isSkinnedMesh && o.skeleton.dispose()); }
  update(dt) {
    if (this.dead) return this.corpse(dt); const pl = this.g.player, k = this.k, eye = this.eye(_o), dist = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    // senses: darkness shortens how far they can see you
    if ((this.think -= dt) < 0) { this.think = .16 + Math.random() * .08; const lit = lightAt(pl.pos.x, pl.pos.z), far = (this.g.heat > 0 ? 60 : 9 + 34 * lit) * (pl.crouch ? .8 : 1); this.see = !pl.dead && dist < far && (clear(eye, pl.eye()) || clear(eye, pl.pos.clone().setY(pl.pos.y + .8))); if (this.see) { this.known.copy(pl.pos); this.lost = 0; } else { this.lost = (this.lost || 0) + .2; if (this.lost > 7 || this.g.heat > 2) { this.known.copy(pl.pos).add(V(R(-3, 3), 0, R(-3, 3))); this.lost = 3; } } }
    this.saw = this.see ? this.saw + dt : Math.max(0, this.saw - dt * 1.5);
    if ((this.repos -= dt) < 0 && !this.shots) { this.repos = R(3.5, 7); this.spot(true); } if (!this.path.length && !this.see && this.repos > 1.6) this.repos = R(.4, 1.6);
    // walk the path, keep apart from the others
    let want = 0; _d.set(0, 0, 0); const engaged = this.see && this.saw > .1, stop = (engaged && dist < k.range[1] && this.type !== 'breacher' && this.repos > 1.2 && !(this.flinch > .1)) || this.shots > 0 && this.type !== 'breacher';
    if (this.path.length && !stop) { const n = this.path[0]; _d.set(n.x - this.pos.x, 0, n.z - this.pos.z); if (_d.length() < .35) this.path.shift(); _d.normalize(); want = (engaged ? k.speed * .62 : k.speed) * (this.down ? .13 : this.lame ? .34 : this.gut ? .6 : 1); }
    for (const e of this.g.enemies) if (e !== this && !e.dead) { const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, l = Math.hypot(dx, dz); if (l < 1 && l > .01) { _d.x += dx / l * .7; _d.z += dz / l * .7; } }
    this.vel.x = damp(this.vel.x, _d.x * want, 7, dt); this.vel.z = damp(this.vel.z, _d.z * want, 7, dt); this.pos.addScaledVector(this.vel, dt); for (const b of boxes) if (!b.off && b.y0 < 1.5 && b.y1 > .3) push(this.pos, .36, b); this.speed = Math.hypot(this.vel.x, this.vel.z);
    if ((this.stepD += this.speed * dt) > 1.55) { this.stepD = 0; sfx.step(this.pos, 1.5); }
    // face and aim
    const look = this.see || this.saw > 0 || this.speed < .4, tx = look ? this.known.x - this.pos.x : this.vel.x, tz = look ? this.known.z - this.pos.z : this.vel.z, ty = Math.atan2(-tx, -tz); let dy = Math.atan2(Math.sin(ty - this.yaw), Math.cos(ty - this.yaw)); this.yaw += clamp(dy, -7 * dt, 7 * dt); this.aim = damp(this.aim, look && (this.see || this.saw > 0) ? 1 : .0, 7, dt);
    // shoot in bursts, after a human reaction time
    this.next -= dt; this.rest -= dt; this.kick = damp(this.kick, 0, 14, dt); this.flinch = Math.max(0, this.flinch - dt * 3);
    if (this.see && this.saw > this.react * (1 + this.arms * .5 + (this.down ? .4 : 0)) && this.rest < 0 && !this.shots && Math.abs(dy) < .35 && this.g.firing() < 3) { this.shots = Math.round(R(k.burst[0] - .4, k.burst[1] + .4)); this.next = 0; }
    if (this.shots > 0 && this.next < 0) { if (Math.abs(dy) < .5 && !this.flinch) this.fire(dist); this.shots--; this.next = k.gap; if (!this.shots) { this.rest = R(...k.rest); if (Math.random() < .4) this.repos = Math.min(this.repos, R(.1, .8)); } }
    this.low = damp(this.low, this.down ? .5 : 0, 5, dt); this.pose(dt); this.bleed(dt); if (this.laser) { const on = this.see && this.saw > .15 && this.rest < .9; this.laser.visible = on; if (on) { const m = this.muzzle(), t = pl.eye().setY(pl.eye().y - .22); this.g.beam(this.laser, m, t, .006 + .006 * Math.min(1, this.saw / this.react)); } }
  }
  pose(dt) {
    const sp = this.speed, run = clamp((sp - 2.2) / 1.6, 0, 1), walk = clamp(sp / 1.4, 0, 1) * (1 - run), a = this.act; a.Idle.setEffectiveWeight(Math.max(.001, 1 - run - walk)); a.Walk.setEffectiveWeight(walk); a.Run.setEffectiveWeight(run); a.Walk.timeScale = clamp(sp / 1.6, .6, 1.7); a.Run.timeScale = clamp(sp / 4.3, .6, 1.3);
    this.blob.position.set(this.pos.x, .02, this.pos.z); this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0); this.mix.update(dt); const b = this.rig.b; this.injured(b); const p = this.g.player.eye(), dy = p.y - .25 - 1.36 + this.low, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), pitch = clamp(Math.atan2(dy, d), -.6, .6) * this.aim;
    b.Spine1.rotation.x += -pitch * .5; if (this.flinch > 0 && this.joltD) { const f = Math.min(1, this.flinch), a = f * f * .34; lean(b.Spine, _d.set(this.joltD.z, 0, -this.joltD.x).normalize(), a * .5); lean(b.Spine2, _d, a * .6); } this.root.updateMatrixWorld(true);
    const ch = V().setFromMatrixPosition(b.Spine2.matrixWorld), yq = new THREE.Quaternion().setFromEuler(new THREE.Euler(lerp(-.62, pitch, this.aim), this.yaw + lerp(.5, 0, this.aim), lerp(.1, 0, this.aim), 'YXZ')), off = V(lerp(.05, .115, this.aim), lerp(-.13, .13, this.aim), lerp(-.27, -.31, this.aim) + this.kick * .04).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.yaw)); this.gp.copy(ch).add(off); this.gq.copy(yq); this.gun.position.copy(this.gp); this.gun.quaternion.copy(yq);
    holdGun(this.rig, this.gp, yq, this.yaw); const hq = b.Head; hq.rotation.z += .12 * this.aim;
  }
  injured(b) { // limping, kneeling, holding on
    if (this.down) { const k = clamp(this.low / .5, 0, 1), c = Math.sin(this.stepD * 4) * .16; this.root.position.y = -this.low * .96; for (const [s, q] of [['Left', 1], ['Right', -1]]) { this.rig.bend(s + 'UpLeg', .1 + c * q, k); this.rig.bend(s + 'Leg', 1.55, k); } b.Spine.rotation.x += .16 * k; }
    else if (this.lame) { const s = this.lame, w = Math.sin(this.act.Walk.time * 6), v = clamp(this.speed, 0, 1); this.rig.bend(s + 'UpLeg', .1 + w * .1 * v, .85); this.rig.bend(s + 'Leg', .3, .85); this.root.position.y = -.03 - Math.max(0, w) * .05 * v; lean(b.Hips, _d.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), (s === 'Left' ? -1 : 1) * (.05 + Math.max(0, w) * .08 * v)); b.Spine.rotation.x += .14; }
    if (this.gut) b.Spine.rotation.x += .2; this.trim();
  }
  muzzle() { return V(0, .026, -.66).applyQuaternion(this.gq).add(this.gp); }
  fire(dist) {
    const g = this.g, pl = g.player, m = this.muzzle(), lit = lightAt(pl.pos.x, pl.pos.z); this.kick = 1; g.flash(m, 1); sfx.rifle(this.pos, this.type === 'marksman' ? 1.25 : .85);
    let ch = this.k.acc * (this.arms ? .6 : 1) * (this.gut ? .75 : 1) * clamp(1.28 - dist / 42, .25, 1.1) * (.5 + .5 * lit) * g.difficulty; if (pl.sliding > 0) ch *= .3; else if (pl.speed > 5) ch *= .5; else if (pl.crouch) ch *= .85; const t = pl.eye(); t.y -= .3; const hit = Math.random() < ch && clear(m, t);
    if (!hit) t.add(V(R(-1, 1), R(-.4, .8), R(-1, 1)).normalize().multiplyScalar(R(.45, 1.3))); const d = t.clone().sub(m).normalize();
    if (hit) { g.tracer(m, t); g.hurtPlayer(R(...this.k.dmg), this.pos); } else { const h = cast(m, d, 90), e = h ? h.p : m.clone().addScaledVector(d, 80); g.tracer(m, e); if (h) g.impact(h, false); if (!h || h.t > dist) sfx.whiz(); }
  }
  corpse(dt) { // physics takes over at the moment of death
    this.dead += dt; this.bleed(dt); this.rag.update(dt); this.trim(); const h = this.rag.p[0]; this.pos.set(h.x, 0, h.z); this.blob.visible = this.dead < 16; this.blob.position.set(h.x, .02, h.z);
    if (h.y < .32 && !this.thud) { this.thud = 1; sfx.step(this.pos, 3); } if (!this.pooled && (this.rag.asleep || this.dead > 1.6)) { this.pooled = 1; const q = this.rag.p[this.fall.head ? 2 : 1]; this.g.gore.pool(q.x, q.z, R(1.5, 2.3)); }
    const g = this.gun; if (g.position.y > .036) { this.gv.y -= 9.8 * dt; g.position.addScaledVector(this.gv, dt); g.quaternion.premultiply(_bq.setFromAxisAngle(_d.copy(this.gs).normalize(), this.gs.length() * dt)); if (g.position.y <= .036) { g.position.y = .035; const y = Math.atan2(2 * (g.quaternion.w * g.quaternion.y), 1 - 2 * g.quaternion.y ** 2); g.rotation.set(0, y, Math.PI / 2, 'YXZ'); sfx.bounce(this.pos); } }
    if (this.dead > 16) { this.root.position.y -= dt * .3; g.position.y = -.1; } return this.dead < 18;
  }
}
const _lq = new THREE.Quaternion(), _lp = new THREE.Quaternion(); function lean(bone, axis, a) { bone.updateWorldMatrix(true, false); bone.parent.getWorldQuaternion(_lp); _lq.setFromAxisAngle(_a.copy(axis).applyQuaternion(_lp.invert()), a); bone.quaternion.premultiply(_lq); } const _a = V(); // rotate a bone about a world axis
const lerp = (a, b, k) => a + (b - a) * k; 
export function holdGun(rig, gp, gq, yaw) {
  const w = (x, y, z) => V(x, y, z).applyQuaternion(gq), at = (x, y, z) => w(x, y, z).add(gp), out = V(Math.cos(yaw), 0, -Math.sin(yaw));
  if (!rig.lost?.Right) rig.reach('Right', at(.032, -.075, .118), w(-.12, .02, -1), w(-1, -.1, .1), out.clone().multiplyScalar(.8).setY(-1)); if (!rig.lost?.Left) rig.reach('Left', at(-.055, -.05, -.17), w(.42, .22, -1), w(.55, 1, .1), out.clone().multiplyScalar(-.5).setY(-1));
}
export function push(p, r, b) { const x = clamp(p.x, b.x0, b.x1), z = clamp(p.z, b.z0, b.z1), dx = p.x - x, dz = p.z - z, d = dx * dx + dz * dz; if (d >= r * r) return false; if (d > 1e-8) { const l = Math.sqrt(d); p.x = x + dx / l * r; p.z = z + dz / l * r; } else { const e = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...e); if (m === e[0]) p.x = b.x0 - r; else if (m === e[1]) p.x = b.x1 + r; else if (m === e[2]) p.z = b.z0 - r; else p.z = b.z1 + r; } return true; }
function capsule(o, d, a, b, r) { // closest approach between a ray and a segment
  const u = b.clone().sub(a), w = o.clone().sub(a), B = d.dot(u), C = u.dot(u), D = d.dot(w), E = u.dot(w), den = C - B * B; let s = den < 1e-6 ? 0 : (E - B * D) / den; s = clamp(s, 0, 1); const t = B * s - D; if (t < 0) return null; const q = o.clone().addScaledVector(d, t).distanceToSquared(a.clone().addScaledVector(u, s)); return q < r * r ? t - Math.sqrt(r * r - q) : null;
}
