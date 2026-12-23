import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { V, boxes, barrels, supplies, lamps, cast, clear, cell, grid, buildNav, buildWorld, lightAt, HX, HZ } from './world.js';
import { buildRifle, cutPistol, Rig, darken } from './rig.js';
import { Enemy, TYPES, push } from './enemies.js';
import { startAudio, setSound, suspend, setLoop, listener, sfx } from './audio.js';

const $ = id => document.getElementById(id), { clamp, damp, lerp } = THREE.MathUtils, R = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- limits that keep the game light ---------- */
const QUALITY = { low: { px: .75, fps: 30, rain: 250 }, med: { px: 1, fps: 60, rain: 500 }, high: { px: 1.5, fps: 60, rain: 900 } };
const MAX = { alive: 5, parts: 220, decals: 48, tracers: 10, shells: 12, nades: 4 };
let quality = 'med', scale = 1;

const canvas = $('cv'); let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch { $('info').textContent = 'This browser could not start 3D graphics. In Chrome, turn on hardware acceleration in Settings, System.'; $('go').textContent = 'Unavailable'; throw Error('WebGL unavailable'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.75; renderer.autoClear = false;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; // drawn once, not every frame
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(74, 1, .05, 160), hands = new THREE.Scene(), hcam = new THREE.PerspectiveCamera(54, 1, .01, 5);
scene.fog = new THREE.FogExp2(0x4a545c, .013); cam.rotation.order = 'YXZ';
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, QUALITY[quality].px) * scale); renderer.setSize(w, h, false); cam.aspect = hcam.aspect = w / h; cam.updateProjectionMatrix(); hcam.updateProjectionMatrix(); if (state !== 'play' && ready) draw(); }

const moon = new THREE.DirectionalLight(0xb4cbe6, 2.7); moon.position.set(22, 34, 16); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -40, right: 40, top: 36, bottom: -36, near: 1, far: 90 }); moon.shadow.normalBias = .06; moon.shadow.bias = -.0004; scene.add(moon);
const pool = [0, 1, 2].map(() => { const l = new THREE.SpotLight(0xffb765, 0, 20, 1.12, .75, 1.6); scene.add(l, l.target); return l; }); // three live lamps follow the player around the map
const blast = new THREE.PointLight(0xffb060, 0, 16, 1.8); scene.add(blast);
const hSun = new THREE.DirectionalLight(0xc4d4e6, 1.5), hLamp = new THREE.DirectionalLight(0xffc27a, 0), hFlash = new THREE.PointLight(0xffa850, 0, 3); hSun.position.set(.6, 1, .5); hLamp.position.set(-.2, 1, -.4); hFlash.position.set(.05, 0, -.8); hands.add(hSun, hLamp, hFlash);

/* ---------- loading ---------- */
const TL = new THREE.TextureLoader(), cache = {}; let todo = 0, done = 0, ready = false, state = 'load';
const tick = p => { todo++; return p.then(v => { done++; $('go').textContent = `Loading ${Math.round(done / todo * 100)}%`; return v; }); };
const waits = []; const tex = (n, srgb) => { if (!cache[n]) { let ok; waits.push(tick(new Promise((r, j) => { ok = r; cache[n] = TL.load(`assets/${n}.jpg`, r, undefined, () => j(Error(n))); }))); const t = cache[n]; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; } return cache[n]; };
const dot = (n, fn) => { const c = document.createElement('canvas'); c.width = c.height = n; fn(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const soft = (c, n, stops) => { const q = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); stops.forEach(([p, s]) => q.addColorStop(p, s)); c.fillStyle = q; c.fillRect(0, 0, n, n); };
const flashTex = dot(128, (c, n) => { soft(c, n, [[0, 'rgba(255,250,225,1)'], [.18, 'rgba(255,205,120,.9)'], [.5, 'rgba(255,120,30,.22)'], [1, 'rgba(255,90,0,0)']]); c.translate(n / 2, n / 2); for (let i = 0; i < 7; i++) { c.rotate(TAU / 7 + .2); c.fillStyle = 'rgba(255,225,160,.75)'; c.beginPath(); c.moveTo(-5, 0); c.lineTo(0, -n * (.3 + (i % 3) * .08)); c.lineTo(5, 0); c.fill(); } });
const holeTex = dot(32, (c, n) => { soft(c, n, [[0, 'rgba(4,4,4,1)'], [.24, 'rgba(10,10,10,.95)'], [.4, 'rgba(120,118,112,.55)'], [1, 'rgba(110,108,100,0)']]); }), blobTex = dot(64, (c, n) => soft(c, n, [[0, 'rgba(0,0,0,.75)'], [.5, 'rgba(0,0,0,.4)'], [1, 'rgba(0,0,0,0)']]));


const player = { pos: V(0, 0, 22), vel: V(), yaw: 0, pitch: 0, hp: 100, dead: false, crouch: false, sliding: 0, speed: 0, ground: true, h: 1.62, hurtT: 9, kick: 0, eye() { return V(this.pos.x, this.pos.y + this.h, this.pos.z); } };
const game = window.game = {
  scene, player, enemies: [], G: {}, heat: 0, difficulty: .8, wave: 0, left: 0, wait: 0, kills: 0, heads: 0, shots: 0, hits: 0, time: 0,
  blobGeo: new THREE.PlaneGeometry(1.5, 1.5), blobMat: new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  unitBeam: new THREE.BoxGeometry(1, 1, 1), laserMat: new THREE.MeshBasicMaterial({ color: 0xff2a1c, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), visorMat: new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: .12, metalness: .6 }),
  beam(m, a, b, w) { m.position.addVectors(a, b).multiplyScalar(.5); m.lookAt(b); m.scale.set(w, w, a.distanceTo(b)); }, firing() { return this.enemies.filter(e => !e.dead && e.shots > 0).length; },
};
const G = game.G;

/* ---------- pooled effects ---------- */
const PN = MAX.parts, pd = Array.from({ length: PN }, () => ({ l: 0 })), pg = new THREE.BufferGeometry(); let pi = 0;
pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3).fill(-99), 3)); pg.setAttribute('c', new THREE.BufferAttribute(new Float32Array(PN * 4), 4)); pg.setAttribute('s', new THREE.BufferAttribute(new Float32Array(PN), 1));
const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { k: { value: 500 } }, vertexShader: 'attribute vec4 c;attribute float s;uniform float k;varying vec4 q;void main(){q=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(220.,s*k/max(.2,-p.z));gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec4 q;void main(){float a=smoothstep(.5,.08,length(gl_PointCoord-.5));gl_FragColor=q*a;}' });
const points = new THREE.Points(pg, pm); points.frustumCulled = false; scene.add(points);
function puff(p, o) { const q = pd[pi]; pi = (pi + 1) % PN; Object.assign(q, { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, g: 0, drag: 1, l: 1, m: o.l || 1, s: .1, grow: 0, r: 1, gr: 1, b: 1, a: 1, add: false }, o); }
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), tracers = Array.from({ length: MAX.tracers }, () => { const m = new THREE.Mesh(game.unitBeam, tracerMat); m.visible = false; m.t = 9; scene.add(m); return m; }); let ti = 0;
game.tracer = (a, b) => { const m = tracers[ti = (ti + 1) % tracers.length]; m.a = a.clone(); m.d = b.clone().sub(a); m.len = m.d.length(); m.d.normalize(); m.t = 0; m.visible = true; };
const decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(.11, .11), new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), MAX.decals); decals.frustumCulled = false; decals.count = 0; scene.add(decals); let di = 0; const dm = new THREE.Object3D();
const shells = new THREE.InstancedMesh(new THREE.CylinderGeometry(.004, .004, .034, 6), new THREE.MeshStandardMaterial({ color: 0xc79a45, metalness: 1, roughness: .3 }), MAX.shells), sd = Array.from({ length: MAX.shells }, () => ({ p: V(0, -9, 0), v: V(), l: 0, r: 0 })); shells.frustumCulled = false; scene.add(shells); let si = 0;
const flashes = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.visible = false; s.t = 0; scene.add(s); return s; }); let fi = 0;
game.flash = (p, k = 1) => { const s = flashes[fi = (fi + 1) % 3]; s.position.copy(p); s.scale.setScalar(R(.5, .8) * k); s.material.rotation = R(0, 6); s.visible = true; s.t = .045; blast.position.copy(p); blast.color.set(0xffb060); blast.intensity = Math.max(blast.intensity, 22 * k); };
game.impact = (h, mine) => {
  const metal = h.box?.metal; for (let i = 0; i < (metal ? 6 : 3); i++) puff(h.p, { vx: h.n.x * 2 + R(-2, 2), vy: h.n.y * 2 + R(0, 2.6), vz: h.n.z * 2 + R(-2, 2), g: 9, l: R(.12, .3), s: .022, r: 1.6, gr: 1, b: .45, add: true });
  puff(h.p, { vx: h.n.x * .9, vy: h.n.y * .9 + .3, vz: h.n.z * .9, l: .55, s: .16, grow: .9, r: .34, gr: .34, b: .33, a: .5 }); if (!h.box) puff(h.p, { vy: 2.2, g: 9, l: .35, s: .13, grow: .4, r: .5, gr: .55, b: .6, a: .45 });
  if (!h.box?.barrel) { dm.position.copy(h.p).addScaledVector(h.n, .004); dm.lookAt(h.p.clone().add(h.n)); dm.rotateZ(R(0, 6)); dm.scale.setScalar(R(.7, 1.2)); dm.updateMatrix(); decals.setMatrixAt(di, dm.matrix); di = (di + 1) % MAX.decals; decals.count = Math.max(decals.count, di || MAX.decals); decals.instanceMatrix.needsUpdate = true; } if (mine || Math.random() < .4) sfx.impact(h.p, metal);
};
const rainN = QUALITY.high.rain, rg = new THREE.BufferGeometry(); { const p = new Float32Array(rainN * 6), e = new Float32Array(rainN * 2); for (let i = 0; i < rainN; i++) { const x = R(0, 24), y = R(0, 14), z = R(0, 24); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; } rg.setAttribute('position', new THREE.BufferAttribute(p, 3)); rg.setAttribute('e', new THREE.BufferAttribute(e, 1)); }
const rm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, o: { value: V() } }, vertexShader: 'attribute float e;uniform float t;uniform vec3 o;varying float a;varying vec3 w;void main(){vec3 p=position;p.y-=t*15.;p.x+=t*1.2;p=mod(p-o,vec3(24.,14.,24.))-vec3(12.,6.,12.)+o;p+=e*vec3(-.035,.42,0.);w=p;a=.24*(1.-length(p.xz-o.xz)/13.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'varying float a;varying vec3 w;void main(){if(w.y<0.||(w.x>-28.&&w.x<-10.&&w.z>-20.&&w.z<4.&&w.y<5.5))discard;gl_FragColor=vec4(.72,.8,.88,max(0.,a));}' });
const rain = new THREE.LineSegments(rg, rm); rain.frustumCulled = false; scene.add(rain);

/* ---------- weapons ---------- */
const WEAPONS = [
  { name: 'M4 carbine', mag: 30, res: 150, rpm: 750, auto: true, dmg: 34, head: 2.8, kick: [.0125, .006], spread: .017, hip: [.115, -.165, -.43], sight: .0925, adsZ: -.3, reload: 2.1, snd: 'rifle', muzzle: [0, .026, -.66], eject: [.03, .03, -.03], fov: 50 },
  { name: 'Service pistol', mag: 12, res: 60, rpm: 420, auto: false, dmg: 42, head: 2.6, kick: [.019, .008], spread: .013, hip: [.09, -.17, -.4], sight: .0835, adsZ: -.36, reload: 1.6, snd: 'pistol', muzzle: [0, .058, -.2], eject: [.02, .07, 0], fov: 60 },
];
let wi = 0, W = null, arms = null; const keys = {}, mouse = { fire: false, aim: false }; let ads = 0, nextShot = 0, reloadT = 0, swapT = 0, gunKick = 0, gunRise = 0, sway = V(), bob = 0, bloomS = 0, stepD = 0, nades = [], nadeN = 2, throwT = 0, fell = 0;
const setAmmo = () => WEAPONS.forEach(w => { w.ammo = w.mag; w.left = w.res; });
const dirOf = (y, p) => V(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
function swap(i) { if (i === wi || swapT > 0 || state !== 'play') return; swapT = .5; swap.to = i; reloadT = 0; sfx.swap(); }
function reload() { if (reloadT || swapT > 0 || W.ammo === W.mag || !W.left) return; reloadT = .0001; reload.s = 0; sfx.magOut(); }
function shoot() {
  if (reloadT || swapT > 0 || throwT > 0) return; if (W.ammo <= 0) { sfx.dry(); nextShot = .25; mouse.fire = false; reload(); return; }
  W.ammo--; nextShot = 60 / W.rpm; game.shots++; game.heat = 3; sfx[W.snd](); const o = player.eye(), y = player.yaw, p = player.pitch, sp = (W.spread * (1 + player.speed * .16) * (player.ground ? 1 : 2) + bloomS) * (1 - ads * .94) * (player.crouch ? .75 : 1), a = R(0, 6.283), r = Math.sqrt(Math.random()) * sp, d = dirOf(y + Math.cos(a) * r, p + Math.sin(a) * r);
  bloomS = Math.min(.03, bloomS + .005); player.pitch = clamp(p + W.kick[0] * (ads > .5 ? .72 : 1), -1.5, 1.5); player.kick += W.kick[0] * .55; player.yaw += R(-1, 1) * W.kick[1]; gunKick = 1; gunRise += .5;
  flash.visible = true; flash.t = .035; flash.material.rotation = R(0, 6); flash.scale.setScalar(R(.16, .26)); hFlash.intensity = 1.3; const right = V(Math.cos(y), 0, -Math.sin(y)), mz = o.clone().addScaledVector(d, .9).addScaledVector(right, .09 * (1 - ads)); mz.y -= .07; blast.position.copy(mz); blast.color.set(0xffb060); blast.intensity = 20;
  const q = sd[si = (si + 1) % MAX.shells]; q.p.copy(o).addScaledVector(d, .75).addScaledVector(right, .16); q.p.y -= .1; q.v.copy(right).multiplyScalar(R(1.6, 2.6)).add(player.vel); q.v.y = R(1.4, 2.3); q.l = 2.5; q.r = R(0, 6);
  // what did it hit: a lamp, a soldier or the world
  const h = cast(o, d, 150); let far = h ? h.t : 150, lamp = null, best = null; for (const l of lamps) if (l.on) { const c = V(l.x, l.y, l.z).sub(o), t = c.dot(d); if (t > 0 && t < far + .45 && c.lengthSq() - t * t < .07) { lamp = l; far = t; } }
  for (const e of game.enemies) if (!e.dead) { const q = e.hitTest(o, d, far); if (q && (!best || q.t < best.t)) best = q; } if (best) { lamp = null; far = best.t; } const end = o.clone().addScaledVector(d, far); if (Math.random() < .5) game.tracer(mz, end);
  if (best) hitEnemy(best.e, W.dmg * (best.part === 'head' ? W.head : best.part === 'limb' ? .75 : 1) * clamp(1.15 - far / 90, .6, 1), d, best.part, end); else if (lamp) { lamp.on = false; lamp.bulb.visible = lamp.c.visible = false; sfx.glass(lamp); for (let i = 0; i < 12; i++) puff(V(lamp.x, lamp.y, lamp.z), { vx: R(-2, 2), vy: R(-1, 2), vz: R(-2, 2), g: 9, l: R(.3, .7), s: .03, r: 1.8, gr: 1.4, b: .8, add: true }); say('Light out. They see less in the dark.', 2); } else if (h) { game.impact(h, true); if (h.box?.barrel) hurtBarrel(h.box.barrel, W.dmg); }
}
function hitEnemy(e, n, d, part, p) {
  if (p) { game.hits++; for (let i = 0; i < 4; i++) puff(p, { vx: d.x * 1.5 + R(-.8, .8), vy: R(0, 1.2), vz: d.z * 1.5 + R(-.8, .8), g: 4, l: R(.25, .5), s: R(.06, .13), grow: .35, r: .2, gr: .02, b: .015, a: .75 }); } const dead = e.hurt(n, d, part); mark(dead); part === 'head' ? sfx.head() : sfx.hit();
  if (dead) { game.kills++; if (part === 'head') game.heads++; sfx.kill(); const f = document.createElement('div'); f.textContent = `${TYPES[e.type].name} down${part === 'head' ? ', headshot' : ''}`; $('feed').prepend(f); while ($('feed').children.length > 4) $('feed').lastChild.remove(); setTimeout(() => f.remove(), 4000); hud(); }
}
function mark(kill) { const h = $('hit'); h.classList.toggle('kill', kill); h.style.opacity = 1; mark.t = kill ? .3 : .13; }
function boom(p, r = 5.5, n = 150) {
  sfx.boom(p); blast.position.copy(p).setY(p.y + 1); blast.color.set(0xff9040); blast.intensity = 260; shake = Math.max(shake, clamp(1.4 - p.distanceTo(player.pos) / 16, 0, 1)); game.heat = 3;
  for (let i = 0; i < 14; i++) puff(p, { vx: R(-2, 2), vy: R(.6, 2.6), vz: R(-2, 2), drag: 1.4, l: R(1.2, 2.4), s: R(.8, 1.4), grow: 1.2, r: .15, gr: .145, b: .14, a: .5 }); for (let i = 0; i < 16; i++) puff(p, { vx: R(-3, 3), vy: R(1, 5), vz: R(-3, 3), drag: 3, l: R(.25, .55), s: R(.7, 1.3), grow: 2, r: 2.2, gr: .85, b: .2, add: true }); for (let i = 0; i < 20; i++) puff(p, { vx: R(-8, 8), vy: R(2, 9), vz: R(-8, 8), g: 9, l: R(.4, 1), s: .05, r: 2, gr: 1.1, b: .4, add: true });
  const q = p.clone().setY(Math.max(p.y, .5)); for (const e of game.enemies) if (!e.dead) { const c = V(e.pos.x, 1, e.pos.z), d = c.distanceTo(q); if (d < r && clear(q, c)) hitEnemy(e, n * (1.25 - d / r), c.sub(q).normalize(), 'boom'); } const d = player.eye().distanceTo(q); if (d < r && clear(q, player.eye())) game.hurtPlayer(95 * (1 - d / r), p); for (const b of barrels) if (b.hp > 0 && Math.hypot(b.x - p.x, b.z - p.z) < r) b.fuse = R(.12, .35);
}
function hurtBarrel(b, n) { if (b.hp <= 0) return; b.hp -= n; if (b.hp <= 0) { b.box.off = true; b.e.visible = false; buildNav(); renderer.shadowMap.needsUpdate = true; boom(V(b.x, .5, b.z)); } }
function throwNade() { if (nadeN <= 0 || throwT > 0 || reloadT || nades.length >= MAX.nades) return; nadeN--; throwT = .55; sfx.pin(); const d = dirOf(player.yaw, player.pitch + .16), m = new THREE.Mesh(nadeGeo, nadeMat); m.position.copy(player.eye()).addScaledVector(d, .4); scene.add(m); nades.push({ m, v: d.multiplyScalar(14).add(player.vel), t: 2.3 }); hud(); }
const nadeGeo = new THREE.SphereGeometry(.045, 10, 8), nadeMat = new THREE.MeshStandardMaterial({ color: 0x39402c, roughness: .6, metalness: .3 });
game.hurtPlayer = (n, from) => { if (player.dead || state !== 'play') return; player.hp -= n; player.hurtT = 0; sfx.hurt(); shake = Math.max(shake, .25); const a = Math.atan2(from.x - player.pos.x, -(from.z - player.pos.z)) + player.yaw; $('dir').style.transform = `rotate(${a}rad)`; $('dir').style.opacity = 1; dirT = 1; if (player.hp <= 0) { player.hp = 0; player.dead = true; fell = 0; mouse.fire = false; } };

const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })); flash.visible = false;
const reticle = new THREE.Mesh(new THREE.CircleGeometry(.0011, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, .35, .2), transparent: true, depthTest: false }));
const gp = V(), gq = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
function poseHands(dt) {
  const sprint = keys.ShiftLeft && player.speed > 5 && !mouse.aim && !mouse.fire && !reloadT ? 1 : 0; poseHands.s = damp(poseHands.s || 0, sprint, 9, dt); const s = poseHands.s, a = ads * ads * (3 - 2 * ads), m = clamp(player.speed / 6, 0, 1) * (player.ground ? 1 : .2);
  gunKick = damp(gunKick, 0, 17, dt); gunRise = damp(gunRise, 0, 11, dt); sway.x = damp(sway.x, 0, 9, dt); sway.y = damp(sway.y, 0, 9, dt); const bx = Math.sin(bob) * .011 * m * (1 - a * .85), by = -Math.abs(Math.cos(bob)) * .013 * m * (1 - a * .85), br = Math.sin(game.time * 1.5) * .0016 * (1 - a * .7);
  const sw = swapT > 0 ? Math.sin(clamp(1 - Math.abs(swapT - .25) / .25, 0, 1) * 1.57) : 0, th = throwT > 0 ? Math.sin(throwT / .55 * 3.14) : 0; let rt = 0, hx = 0, hy = 0, hz = 0, magY = 0; if (reloadT) { const k = reloadT / W.reload; rt = Math.min(1, Math.min(k, 1 - k) * 7); const out = clamp((k - .14) / .2, 0, 1), back = clamp((k - .46) / .22, 0, 1), y = out * (1 - back); magY = -y * .3; hx = y * -.04; hy = magY; hz = y * .06; }
  gp.set(lerp(W.hip[0], 0, a) + bx + sway.x * .05 - s * .02, lerp(W.hip[1], -W.sight, a) + by + br - sway.y * .04 - s * .03 - sw * .28 - th * .06 - rt * .015, lerp(W.hip[2], W.adsZ, a) + gunKick * lerp(.045, .022, a)); eu.set(gunRise * .035 * (1 - a * .75) + sway.y * .05 - s * .22 - sw * .7 + rt * .1, -sway.x * .08 + s * .75 + rt * .1, sway.x * .1 + s * .12 - rt * .38 + bx * .8 * (1 - a)); gq.setFromEuler(eu); W.view.position.copy(gp); W.view.quaternion.copy(gq);
  const mag = W.view.getObjectByName('mag'); if (mag) { mag.position.y = W.magY + magY; if (wi) mag.visible = reloadT > 0 && magY < -.02; } const at = (x, y, z) => V(x, y, z).applyQuaternion(gq).add(gp), w = (x, y, z) => V(x, y, z).applyQuaternion(gq); arms.root.updateMatrixWorld(true);
  if (wi === 0) { arms.reach('Right', at(.03, -.078, .125), w(-.1, .05, -1), w(-1, -.12, .1), V(.7, -1, .1)); const k = clamp(rt, 0, 1), L = at(lerp(-.052, -.03, k), -.052, -.16), Mg = at(-.045 + hx, -.13 + hy, -.05 + hz); L.lerp(Mg, k); arms.reach('Left', L, w(lerp(.4, .5, k), lerp(.25, .75, k), -1), w(lerp(.55, .9, k), lerp(1, .2, k), .1), V(-.12, -1, .25)); }
  else { arms.reach('Right', at(.024, -.02, .13), w(-.06, .08, -1), w(-1, -.05, 0), V(.7, -1, .1)); arms.reach('Left', at(-.055 + hx, -.045 + hy, .1 + hz), w(.32, .08, -1), w(1, .15, .15), V(-.7, -1, .1)); }
  reticle.visible = wi === 0 && a > .55; hLamp.intensity = Math.max(0, lightAt(player.pos.x, player.pos.z) - .16) * 2.3;
}

/* ---------- player ---------- */
let shake = 0, dirT = 0, msgT = 0, jumpBuf = 0;
function movePlayer(dt) {
  const p = player; if (p.dead) { fell += dt; p.h = damp(p.h, .25, 5, dt); p.vel.set(0, 0, 0); if (fell > 2) finish(false); return; }
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); const l = Math.hypot(f, r) || 1, s = Math.sin(p.yaw), c = Math.cos(p.yaw), run = keys.ShiftLeft && f > 0 && !p.crouch && !mouse.aim; f /= l; r /= l;
  const sp = p.crouch ? 2.3 : mouse.aim ? 2.8 : run ? 6.7 : 4.5; if (p.sliding > 0) { p.sliding -= dt; p.vel.x *= Math.exp(-dt * 1.7); p.vel.z *= Math.exp(-dt * 1.7); } else { const k = p.ground ? 11 : 2.5; p.vel.x = damp(p.vel.x, (-s * f + c * r) * sp, k, dt); p.vel.z = damp(p.vel.z, (-c * f - s * r) * sp, k, dt); }
  if (jumpBuf > 0) { jumpBuf -= dt; if (p.ground) { p.vel.y = 5.2; p.ground = false; p.crouch = false; p.sliding = 0; jumpBuf = 0; } } p.vel.y -= 15 * dt; const foot = p.pos.y; p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt; p.pos.y += p.vel.y * dt; let floor = 0; const tall = p.crouch ? 1.15 : 1.75;
  for (const b of boxes) { if (b.off) continue; const over = p.pos.x > b.x0 - .28 && p.pos.x < b.x1 + .28 && p.pos.z > b.z0 - .28 && p.pos.z < b.z1 + .28; if (b.y1 <= foot + .5) { if (over) floor = Math.max(floor, b.y1); } else if (b.y0 < p.pos.y + tall) push(p.pos, .34, b); }
  p.pos.x = clamp(p.pos.x, -HX + .4, HX - .4); p.pos.z = clamp(p.pos.z, -HZ + .4, HZ - .4); if (p.pos.y <= floor + .001 || (p.ground && p.vel.y <= 0 && p.pos.y - floor < .35)) { if (!p.ground && p.vel.y < -4) { sfx.land(); shake = Math.max(shake, .12); } p.pos.y = floor > p.pos.y ? Math.min(floor, p.pos.y + dt * 7) : floor; p.vel.y = 0; p.ground = true; } else p.ground = false;
  p.speed = Math.hypot(p.vel.x, p.vel.z); p.h = damp(p.h, p.sliding > 0 ? .8 : p.crouch ? 1.02 : 1.62, 12, dt); if (p.ground && !(p.sliding > 0)) { bob += p.speed * dt * 1.75; if ((stepD += p.speed * dt) > (run ? 2.15 : 1.65)) { stepD = 0; sfx.step(null, p.crouch ? .4 : run ? 1.2 : .8); } }
  p.hurtT += dt; if (p.hurtT > 4.5 && p.hp < 100) p.hp = Math.min(100, p.hp + 26 * dt); p.kick = damp(p.kick, 0, 8, dt); const back = p.kick * Math.min(1, 7 * dt); if (!mouse.fire) p.pitch -= back; // recoil settles
  for (const q of supplies) { q.cd -= dt; q.e.visible = q.cd <= 0; if (q.cd <= 0 && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 1.7) { const need = WEAPONS.some(w => w.left < w.res) || nadeN < 2; if (need) { q.cd = 25; WEAPONS.forEach(w => { w.left = w.res; }); nadeN = 2; sfx.supply(); say('Ammunition restocked', 1.6); } } }
}
function crouch() { const p = player; if (p.dead) return; if (!p.crouch && p.speed > 5.6 && p.ground) { p.sliding = .75; const k = 9 / p.speed; p.vel.x *= k; p.vel.z *= k; sfx.slide(); } p.crouch = !p.crouch; }

/* ---------- waves ---------- */
const SPAWNS = [[0, -23], [27, 0], [-27, 13], [28, -17], [-6, -22.5], [27, 22], [-27, 22], [-13, 1.5]], SIZES = [3, 5, 6, 8, 10];
function nextWave() { game.wave++; game.left = SIZES[game.wave - 1]; game.spawnT = 0; game.difficulty = .62 + game.wave * .09; sfx.radio(); say(`Wave ${game.wave} of 5`, 2.6); }
function spawn() { const eye = player.eye(), ok = SPAWNS.map(([x, z]) => V(x, 0, z)).filter(p => p.distanceTo(player.pos) > 13 && !grid[cell(p.x, p.z)]).sort((a, b) => (clear(eye, a.clone().setY(1.5)) ? 1 : 0) - (clear(eye, b.clone().setY(1.5)) ? 1 : 0) || Math.random() - .5); if (!ok.length) return; const w = game.wave, r = Math.random(), type = w > 2 && r < .2 && !game.enemies.some(e => !e.dead && e.type === 'marksman') ? 'marksman' : w > 1 && r < .48 ? 'breacher' : 'rifleman'; const e = new Enemy(game, type, ok[0]); e.spot(true); game.enemies.push(e); game.left--; }
function waves(dt) {
  if (player.dead) return; if (game.wait > 0) { if ((game.wait -= dt) <= 0) nextWave(); return; } const alive = game.enemies.filter(e => !e.dead).length; if (game.left > 0 && alive < Math.min(MAX.alive, 2 + game.wave) && (game.spawnT -= dt) < 0) { spawn(); game.spawnT = R(.6, 1.6); }
  if (!game.left && !alive && game.wave) { if (game.wave >= 5) { game.endT = (game.endT || 0) + dt; if (game.endT > 1.8) finish(true); } else { game.wait = 7; sfx.radio(false); say('Area clear. Restock before the next wave.', 3); } }
}
function say(s, t = 2) { $('msg').textContent = s; $('msg').style.opacity = 1; msgT = t; }
const shown = {}; const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
function hud() { put('mag', W.ammo); put('res', `/ ${W.left}`); put('gun', `${W.name}, grenades ${nadeN}`); put('wn', game.wave ? `Wave ${game.wave}` : 'Get ready'); const n = game.left + game.enemies.filter(e => !e.dead).length; put('wl', game.wait > 0 ? `Next wave in ${Math.ceil(game.wait)}` : `${n} hostile${n === 1 ? '' : 's'} left`); }

/* ---------- frame ---------- */
let gm = null, lastCross = -1; game.debug = { step: d => update(d), draw: () => draw(), info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tex: renderer.info.memory.textures, geo: renderer.info.memory.geometries, scale, slow }) };
function update(dt) {
  game.time += dt; game.heat = Math.max(0, game.heat - dt); movePlayer(dt); if (state !== 'play') return; ads = damp(ads, mouse.aim && !reloadT && swapT <= 0 && !player.dead ? 1 : 0, 14, dt); nextShot -= dt; bloomS = Math.max(0, bloomS - dt * .06); throwT -= dt;
  if (swapT > 0) { const a = swapT; swapT -= dt; if (a > .25 && swapT <= .25) { W.view.visible = false; wi = swap.to; W = WEAPONS[wi]; W.view.visible = true; W.view.add(flash); flash.position.set(...W.muzzle); } } if (reloadT) { reloadT += dt; const k = reloadT / W.reload; if (k > .66 && reload.s === 0) { reload.s = 1; sfx.magIn(); } if (k > .82 && reload.s === 1) { reload.s = 2; sfx.bolt(); const n = Math.min(W.mag - W.ammo, W.left); W.ammo += n; W.left -= n; } if (k >= 1) reloadT = 0; }
  if (mouse.fire && nextShot <= 0 && !player.dead) { shoot(); if (!W.auto) mouse.fire = false; } waves(dt); if (state !== 'play') return;
  game.enemies = game.enemies.filter(e => { const keep = e.update(dt); if (keep === false) { e.dispose(); return false; } return true; }); for (const b of barrels) if (b.fuse > 0 && (b.fuse -= dt) <= 0) hurtBarrel(b, 999);
  nades = nades.filter(n => { n.t -= dt; n.v.y -= 12 * dt; const L = n.v.length() * dt, h = L > 1e-4 ? cast(n.m.position, n.v.clone().normalize(), L + .06) : null; if (h) { const k = n.v.dot(h.n); n.v.addScaledVector(h.n, -1.45 * k).multiplyScalar(.62); if (Math.abs(k) > 1.2) sfx.bounce(n.m.position); } else n.m.position.addScaledVector(n.v, dt); if (n.t <= 0) { boom(n.m.position.clone()); scene.remove(n.m); return false; } return true; });
  // effects
  const P = pg.attributes.position.array, C = pg.attributes.c.array, S = pg.attributes.s.array; for (let i = 0; i < PN; i++) { const q = pd[i]; if (q.l <= 0) { S[i] = 0; P[i * 3 + 1] = -99; continue; } q.l -= dt; const e = Math.exp(-q.drag * dt); q.vx *= e; q.vz *= e; q.vy = q.vy * e - q.g * dt; q.x += q.vx * dt; q.y = Math.max(.01, q.y + q.vy * dt); q.z += q.vz * dt; q.s += q.grow * dt; const a = clamp(q.l / q.m, 0, 1) * q.a; P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; C[i * 4] = q.r * a; C[i * 4 + 1] = q.gr * a; C[i * 4 + 2] = q.b * a; C[i * 4 + 3] = q.add ? 0 : a; S[i] = q.s; } for (const k of ['position', 'c', 's']) pg.attributes[k].needsUpdate = true;
  for (const m of tracers) if (m.visible) { m.t += dt * 260; if (m.t > m.len) m.visible = false; else game.beam(m, m.a.clone().addScaledVector(m.d, m.t), m.a.clone().addScaledVector(m.d, Math.min(m.len, m.t + 5)), .016); } for (const s of flashes) if (s.visible && (s.t -= dt) < 0) s.visible = false; if (flash.visible && (flash.t -= dt) < 0) flash.visible = false; blast.intensity = damp(blast.intensity, 0, 20, dt); hFlash.intensity = damp(hFlash.intensity, 0, 26, dt);
  sd.forEach((q, i) => { if (q.l > 0) { q.l -= dt; q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt); q.r += dt * 14; if (q.p.y < .01 && q.v.y < 0) { if (q.v.y < -1) sfx.shell(); q.p.y = .01; q.v.y *= -.3; q.v.x *= .5; q.v.z *= .5; } } dm.position.copy(q.p); dm.rotation.set(q.r, q.r * .7, 1.2); dm.scale.setScalar(q.l > 0 ? 1 : 0); dm.updateMatrix(); shells.setMatrixAt(i, dm.matrix); }); shells.instanceMatrix.needsUpdate = true;
  // the nearest lit lamps get the three real lights
  const near = lamps.filter(l => l.on).sort((a, b) => Math.hypot(a.x - player.pos.x, a.z - player.pos.z) - Math.hypot(b.x - player.pos.x, b.z - player.pos.z)); pool.forEach((l, i) => { const n = near[i]; if (!n) { l.intensity = 0; return; } l.position.set(n.x, n.y, n.z); l.target.position.set(n.x, 0, n.z); l.color.set(n.col); l.intensity = n.power * (n.flick && !calm ? (Math.sin(game.time * 23) + Math.sin(game.time * 7.3) > 1.5 ? .45 : 1) : 1); });
  rm.uniforms.t.value = game.time % 1000; if (gm.userData.t) gm.userData.t.value = game.time % 1000; shake = damp(shake, 0, 5, dt); const j = calm ? 0 : shake * .035; cam.position.copy(player.eye()); cam.rotation.set(player.pitch + R(-j, j), player.yaw + R(-j, j), player.dead ? Math.min(.6, fell) : 0); rm.uniforms.o.value.copy(cam.position); const fv = lerp(74 + (keys.ShiftLeft && player.speed > 5.5 ? 5 : 0), W.fov, ads); if (Math.abs(cam.fov - fv) > .05) { cam.fov = damp(cam.fov, fv, 14, dt); cam.updateProjectionMatrix(); } pm.uniforms.k.value = renderer.domElement.height / (2 * Math.tan(cam.fov * .00873)); poseHands(dt);
  listener.x = player.pos.x; listener.z = player.pos.z; listener.yaw = player.yaw; const inside = player.pos.x < -10 && player.pos.x > -28 && player.pos.z > -20 && player.pos.z < 4; setLoop('rain', inside ? .02 : .055); setLoop('rainLow', inside ? .13 : .09); setLoop('gen', .05 * clamp(1 - Math.min(Math.hypot(player.pos.x + 11.6, player.pos.z - 6), Math.hypot(player.pos.x - 15.5, player.pos.z + 18)) / 10, 0, 1));
  if ((game.thT = (game.thT ?? 14) - dt) < 0) { game.thT = R(22, 45); sfx.thunder(); } if (player.hp < 40 && (game.hb = (game.hb || 0) - dt) < 0) { sfx.heart(); game.hb = .8; }
  // interface, touched only when it changes
  hud(); if (shown.hp !== Math.round(player.hp)) { shown.hp = Math.round(player.hp); $('hp').style.width = shown.hp + '%'; $('blood').style.opacity = clamp(1 - player.hp / 85, 0, .95); } const gap = Math.round(5 + (W.spread * (1 + player.speed * .16) + bloomS) * 620), hide = ads > .5 || player.dead; if (lastCross !== (hide ? -2 : gap)) { lastCross = hide ? -2 : gap; $('cross').style.opacity = hide ? 0 : .85; $('cross').children[0].style.cssText = `left:${gap}px;top:-1px;width:9px;height:2px`; $('cross').children[1].style.cssText = `left:${-gap - 9}px;top:-1px;width:9px;height:2px`; $('cross').children[2].style.cssText = `top:${gap}px;left:-1px;width:2px;height:9px`; $('cross').children[3].style.cssText = `top:${-gap - 9}px;left:-1px;width:2px;height:9px`; }
  if (mark.t > 0 && (mark.t -= dt) <= 0) $('hit').style.opacity = 0; if (dirT > 0) { dirT -= dt; $('dir').style.opacity = Math.max(0, dirT); } if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0;
}
function draw() { renderer.clear(); renderer.render(scene, cam); if (W && state !== 'menu' && !player.dead) { renderer.clearDepth(); renderer.render(hands, hcam); } }

// The loop only exists while you play. Paused, hidden or unfocused means no work at all.
let raf = 0, last = 0, slow = 0, bad = 0, seen = 0;
function frame(now) {
  raf = 0; if (state !== 'play') return; raf = requestAnimationFrame(frame); const min = 1000 / QUALITY[quality].fps, gap = now - last; if (gap < min - 2) return; last = now; update(Math.min(gap / 1000, .05)); if (state !== 'play') return; draw();
  if (++seen > 40) { slow = lerp(slow, gap, .04); if (slow > min * 1.45) { if (scale > .55) { scale = Math.max(.5, scale - .17); slow = min; seen = 0; size(); } else if (slow > 65 && (bad += gap) > 3000) { bad = 0; pause('This computer is running very slowly, so the game paused itself. Close some tabs or choose Low graphics, then continue.'); } } else bad = 0; }
}
const stats = () => `Kills ${game.kills}, headshots ${game.heads}, accuracy ${game.shots ? Math.round(game.hits / game.shots * 100) : 0}%.`;
function menu(title, text, go, again) { $('menu').hidden = false; $('menu').querySelector('h1').textContent = title; $('info').textContent = text; $('go').textContent = go; $('go').disabled = false; $('again').hidden = !again; $('hud').hidden = true; }
function release() { for (const k in keys) keys[k] = false; mouse.fire = mouse.aim = false; }
function pause(text) { if (state !== 'play') return; state = 'pause'; cancelAnimationFrame(raf); raf = 0; release(); suspend(true); menu('Paused', text || `Wave ${game.wave || 1} of 5. ${stats()}`, 'Continue', true); if (document.pointerLockElement) document.exitPointerLock(); }
function finish(won) { state = 'end'; cancelAnimationFrame(raf); raf = 0; release(); setTimeout(() => state === 'end' && suspend(true), 1500); $('msg').style.opacity = 0; if (document.pointerLockElement) document.exitPointerLock(); menu(won ? 'Compound held' : 'You were killed', won ? `All five waves are down. ${stats()}` : `You reached wave ${game.wave || 1} of 5. ${stats()}`, 'Play again', false); }
function reset() {
  game.enemies.forEach(e => e.dispose()); game.enemies = []; nades.forEach(n => scene.remove(n.m)); nades = []; Object.assign(game, { wave: 0, left: 0, wait: 3, kills: 0, heads: 0, shots: 0, hits: 0, heat: 0, endT: 0 }); Object.assign(player, { yaw: 0, pitch: 0, hp: 100, dead: false, crouch: false, sliding: 0, speed: 0, h: 1.62, kick: 0, hurtT: 9 }); player.pos.set(0, 0, 22); player.vel.set(0, 0, 0); setAmmo(); nadeN = 2; reloadT = swapT = throwT = ads = 0; pd.forEach(q => { q.l = 0; }); decals.count = di = 0; tracers.forEach(m => { m.visible = false; }); supplies.forEach(s => { s.cd = 0; });
  WEAPONS[1].view.visible = false; wi = 0; W = WEAPONS[0]; W.view.visible = true; W.view.add(flash); flash.position.set(...W.muzzle); lamps.forEach(l => { l.on = l.bulb.visible = l.c.visible = true; }); barrels.forEach(b => { b.hp = 60; b.fuse = 0; b.box.off = false; b.e.visible = true; }); buildNav(); renderer.shadowMap.needsUpdate = true; $('feed').textContent = '';
}
let free = false; // true when the frame refuses pointer lock: the mouse still turns the view
async function play(fresh) { if (!ready || state === 'play') return; startAudio(); suspend(false); if (fresh) reset(); $('menu').hidden = true; $('hud').hidden = false; state = 'play'; last = performance.now(); slow = 1000 / QUALITY[quality].fps; seen = bad = 0; document.activeElement?.blur(); if (!raf) raf = requestAnimationFrame(frame); if (fresh) say('Hold the compound', 2.5); try { await canvas.requestPointerLock(); free = false; } catch { free = true; } }
$('go').onclick = () => play(state !== 'pause'); $('again').onclick = () => { state = 'menu'; play(true); };
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && state === 'play' && !free) pause(); });
addEventListener('blur', () => pause()); document.addEventListener('visibilitychange', () => document.hidden && pause());
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); state = 'lost'; cancelAnimationFrame(raf); raf = 0; menu('Graphics stopped', 'The browser stopped the 3D view, usually because memory is low. Close some tabs, then reload this page.', 'Reload the page', false); $('go').onclick = () => location.reload(); });
addEventListener('mousemove', e => { if (state !== 'play' || player.dead || (!document.pointerLockElement && !free)) return; const k = .00022 * $('sens').value * lerp(1, .6, ads), x = clamp(e.movementX, -250, 250), y = clamp(e.movementY, -250, 250); player.yaw -= x * k; player.pitch = clamp(player.pitch - y * k, -1.5, 1.5); sway.x = clamp(sway.x - x * .006, -1, 1); sway.y = clamp(sway.y - y * .006, -1, 1); });
addEventListener('mousedown', e => { if (state !== 'play' || e.target.closest?.('button')) return; if (e.button === 0) mouse.fire = true; if (e.button === 2) { mouse.aim = true; sfx.ads(); } }); addEventListener('mouseup', e => { if (e.button === 0) mouse.fire = false; if (e.button === 2) mouse.aim = false; }); addEventListener('contextmenu', e => state === 'play' && e.preventDefault()); addEventListener('wheel', () => state === 'play' && swap(1 - wi), { passive: true });
addEventListener('keydown', e => { if (state !== 'play' || e.metaKey || e.ctrlKey) return; if (e.code === 'Escape') return pause(); if (/^(Key[WASDRCG]|Arrow|Space|Shift|Digit[12])/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = true; if (player.dead) return; if (e.code === 'KeyR') reload(); if (e.code === 'KeyC') crouch(); if (e.code === 'Space') jumpBuf = .12; if (e.code === 'KeyG') throwNade(); if (e.code === 'Digit1') swap(0); if (e.code === 'Digit2') swap(1); }); addEventListener('keyup', e => { keys[e.code] = false; });
$('q').onchange = e => { quality = e.target.value; scale = 1; rg.setDrawRange(0, QUALITY[quality].rain * 2); size(); }; $('snd').onclick = e => { const v = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', v); e.target.textContent = v ? 'Sound on' : 'Sound off'; setSound(v); }; addEventListener('resize', size);

(async () => {
  const L = new GLTFLoader(), names = 'concrete_road_barrier_02 barrel_03 wooden_military_crate old_military_crate ammo_box covered_car metal_jerrycan_green street_lamp_01 portable_generator old_tyre utility_box_02 cement_bag industrial_wall_lamp service_pistol soldier'.split(' ');
  const [sky, ...gl] = await Promise.all([tick(TL.loadAsync('assets/sky.jpg')), ...names.map(n => tick(L.loadAsync(`assets/${n}.glb`)))]); names.forEach((n, i) => { G[n] = gl[i].scene; }); G.soldierGltf = gl[names.indexOf('soldier')];
  sky.mapping = THREE.EquirectangularReflectionMapping; sky.colorSpace = THREE.SRGBColorSpace; const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromEquirectangular(sky).texture; pmrem.dispose(); scene.background = sky; scene.backgroundIntensity = .4; scene.environment = hands.environment = env; scene.environmentIntensity = .85; hands.environmentIntensity = .6;
  gm = buildWorld(scene, G, tex).ground; buildNav(); G.rifle = buildRifle(tex); G.pistol = cutPistol(G.service_pistol); await Promise.all(waits);
  WEAPONS[0].view = G.rifle.clone(true); WEAPONS[1].view = G.pistol; for (const w of WEAPONS) { w.magY = w.view.getObjectByName('mag').position.y; hands.add(w.view); w.view.traverse(o => { o.frustumCulled = false; }); } reticle.position.set(0, .0925, -.03); WEAPONS[0].view.add(reticle);
  arms = new Rig(G.soldierGltf, true); const am = darken(G.soldierGltf.scene.getObjectByName('vanguard_Mesh').material, 0x737a5e); arms.root.traverse(o => { if (o.isSkinnedMesh) o.material = am; }); arms.root.position.set(.02, -1.64, -.16); arms.curl('Right', 1.05, .6); arms.curl('Left', .95); hands.add(arms.root);
  // meet every soldier type once now, so nothing has to be prepared mid-fight
  G.soldierGltf.scene.updateMatrixWorld(true); for (const t of ['rifleman', 'breacher', 'marksman']) { const e = new Enemy(game, t, V(0, 0, 12)); e.pose(.01); if (e.laser) e.laser.visible = true; game.enemies.push(e); } cam.position.set(0, 1.6, 20); flash.visible = true; W = WEAPONS[0]; for (const m of [...tracers, ...flashes]) m.visible = true; decals.count = 1; renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam); renderer.render(hands, hcam); flash.visible = false; for (const m of [...tracers, ...flashes]) m.visible = false;
  reset(); rg.setDrawRange(0, QUALITY[quality].rain * 2); cam.position.set(7, 2.1, 21); cam.rotation.set(-.02, .42, 0); state = 'menu'; ready = true; size(); $('go').textContent = 'Start'; $('go').disabled = false; $('go').focus();
})().catch(e => { console.error(e); $('info').textContent = location.protocol === 'file:' ? 'This game loads 3D files, so it needs a local server. In a terminal, run python3 -m http.server in this folder, then open localhost:8000.' : 'Some game files did not load. Check your connection and reload the page.'; $('go').textContent = 'Not loaded'; });
