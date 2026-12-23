// The bullet camera: muzzle close up, chase the round, then watch it land.
import * as THREE from 'three';
import { V, cast } from './world.js';
const { clamp, lerp, smoothstep } = THREE.MathUtils, UP = V(0, 1, 0);
export class KillCam {
  constructor(scene, cam) {
    this.scene = scene; this.cam = cam; this.on = false; const copper = new THREE.MeshStandardMaterial({ color: 0xc8743a, metalness: 1, roughness: .22 }), prof = [[0, .034], [.0009, .0325], [.0021, .028], [.0033, .021], [.0041, .013], [.0043, .006], [.0043, -.006], [.0036, -.012], [0, -.012]].reverse().map(p => new THREE.Vector2(...p));
    this.b = new THREE.Group(); const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), copper); m.rotation.x = -Math.PI / 2; const band = new THREE.Mesh(new THREE.TorusGeometry(.0043, .0003, 6, 24), copper); this.spin = new THREE.Group(); this.spin.add(m, band); for (let i = 0; i < 6; i++) { const g = new THREE.Mesh(new THREE.BoxGeometry(.0006, .0004, .011), new THREE.MeshStandardMaterial({ color: 0x5b2f16, metalness: .8, roughness: .5 })); const a = i / 6 * 6.283; g.position.set(Math.cos(a) * .0043, Math.sin(a) * .0043, 0); g.rotation.z = a + Math.PI / 2; this.spin.add(g); } this.b.add(this.spin); this.b.scale.setScalar(2.1); this.b.visible = false; this.b.userData.live = true; scene.add(this.b); // live: keep the level builder from merging it into the scenery
    const rm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { a: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float a;void main(){float r=length(u-.5)*2.;float k=smoothstep(.62,.94,r)*smoothstep(1.,.95,r);gl_FragColor=vec4(.86,.92,1.,k*a);}' }), pg = new THREE.PlaneGeometry(1, 1);
    this.rings = Array.from({ length: 7 }, () => { const r = new THREE.Mesh(pg, rm.clone()); r.visible = false; r.t = 9; scene.add(r); return r; }); this.ri = 0;
  }
  // o: from, to, dir, gun (a model whose muzzle sits at `muzzle`), hit() applies the damage, follow() returns the point to watch
  start(o) {
    Object.assign(this, o); this.on = true; this.phase = 0; this.t = 0; this.dist = o.from.distanceTo(o.to); this.ringAt = .3; this.fly = clamp(.55 + this.dist * .034, .65, 1.55); this.side = V().crossVectors(o.dir, UP).normalize(); const room = s => { const h = cast(o.to.clone().addScaledVector(o.dir, -.3), this.side.clone().multiplyScalar(s), 2.4); return h ? h.t : 2.4; }; if (room(-1) > room(1)) this.side.negate(); this.wide = clamp(Math.max(room(1), .5) - .2, .45, 1.65);
    this.q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(o.from, o.to, UP)); this.gun.quaternion.copy(this.q); this.gun.position.copy(o.from).sub(V(...o.muzzle).applyQuaternion(this.q)); this.gun.visible = true; this.scene.add(this.gun); this.b.quaternion.copy(this.q); this.b.visible = true; this.cam.near = .012; document.body.classList.add('cine'); this.place(o.from);
  }
  place(p) { this.b.position.copy(p); }
  skip() { if (this.phase < 2) this.impact(); else this.end(); }
  impact() { this.phase = 2; this.t = 0; this.b.visible = false; this.gun.removeFromParent(); this.hit(); this.look = this.to.clone(); }
  end() { this.on = false; this.b.visible = false; this.gun.removeFromParent(); this.rings.forEach(r => { r.visible = false; }); this.cam.near = .05; document.body.classList.remove('cine'); this.done?.(); }
  view(p, look, fov, solid = look) { const d = p.clone().sub(solid), L = d.length(), h = cast(solid, d.divideScalar(L), L + .12); this.pos = h ? solid.clone().addScaledVector(d, Math.max(.12, h.t - .12)) : p; this.pos.y = Math.max(.08, this.pos.y); this.tgt = look; this.fov = fov; }
  update(dt) { // returns how fast the world should run
    this.t += dt; this.spin.rotation.z += dt * 26; for (const r of this.rings) if (r.visible) { r.t += dt; r.scale.setScalar(.04 + r.t * .5); r.material.uniforms.a.value = Math.max(0, .55 - r.t * .75); if (r.t > .74) r.visible = false; }
    const { from, dir, side } = this;
    if (this.phase === 0) { const k = this.t / .95, p = from.clone().addScaledVector(dir, -.02 + .5 * k * k); this.place(p); this.view(from.clone().addScaledVector(side, .27).addScaledVector(dir, .2 + k * .12).addScaledVector(UP, .05), from.clone().addScaledVector(dir, .02 + k * .2), 40); if (k >= 1) { this.phase = 1; this.t = 0; } return .07; }
    if (this.phase === 1) { const k = clamp(this.t / this.fly, 0, 1), e = k * k * (1.6 - .6 * k), at = .48 + (this.dist - .5) * e, p = from.clone().addScaledVector(dir, at); this.place(p); if (at > this.ringAt) { this.ringAt = at + Math.max(.22, this.dist / 26); const r = this.rings[this.ri = (this.ri + 1) % 7]; r.position.copy(p); r.quaternion.copy(this.q); r.visible = true; r.t = 0; } const s = smoothstep(k, .5, 1); this.view(p.clone().addScaledVector(dir, lerp(-.3, -.22, s)).addScaledVector(side, lerp(.055, .3, s)).addScaledVector(UP, lerp(.045, .06, s)), p.clone().addScaledVector(dir, lerp(.5, .16, s)), lerp(52, 40, s), p); if (k >= 1) this.impact(); return .03; }
    const t = this.t, w = this.follow?.() || this.to; this.look.lerp(w, 1 - Math.exp(-dt * 5)); const c = this.look; this.view(c.clone().addScaledVector(side, this.wide).addScaledVector(dir, lerp(.75, .1, clamp(t / 2.3, 0, 1))).addScaledVector(UP, lerp(.02, .3, clamp(t / 2.3, 0, 1))), c, lerp(46, 40, clamp(t, 0, 1))); if (t > 2.35) this.end(); return t < .7 ? .085 : lerp(.085, .5, clamp((t - .7) / 1.6, 0, 1));
  }
  apply() { const c = this.cam; if (!this.pos) return; c.position.copy(this.pos); c.up.set(0, 1, 0); c.lookAt(this.tgt); c.fov = this.fov; c.updateProjectionMatrix(); }
}
