// All sound is synthesised. Shots are layered: crack + body + thump + mechanism + outdoor tail.
let ac, out, wet, buf, on = true; const loops = {}; const ear = { x: 0, z: 0, yaw: 0 };
export const listener = ear;
export function startAudio() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); const sr = ac.sampleRate;
  out = ac.createGain(); out.gain.value = on ? .8 : 0; const c = ac.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 7; c.attack.value = .002; out.connect(c).connect(ac.destination);
  const ir = ac.createBuffer(2, sr * 2.4, sr);
  for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 3.4) * .6; } for (const e of [.09, .17, .31, .46]) { const n = (e + k * .013) * sr | 0; for (let i = 0; i < 900; i++) d[n + i] += (Math.random() * 2 - 1) * .8 * (1 - i / 900) * (1 - e); } }
  wet = ac.createConvolver(); wet.buffer = ir; const wg = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; wg.gain.value = .5; wet.connect(lp).connect(wg).connect(out);
  buf = ac.createBuffer(1, sr * 2, sr); const n = buf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  loop('rain', 'highpass', 1500, .4, .055); loop('rainLow', 'lowpass', 420, .5, .09); loop('fire', 'bandpass', 300, 1, 0);
  const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = 49; o2.type = 'square'; o2.frequency.value = 73.7; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(out); o.start(); o2.start(); loops.gen = g;
}
export const setSound = v => { on = v; if (out) out.gain.value = v ? .8 : 0; };
export const suspend = v => ac && (v ? ac.suspend() : ac.resume());
function loop(name, type, f, q, v) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = v; s.connect(b).connect(g).connect(out); s.start(); loops[name] = g; }
export const setLoop = (n, v) => loops[n] && loops[n].gain.setTargetAtTime(v, ac.currentTime, .2);
// place: {x,z} in the world, or null for sounds in your own hands
function route(node, w, place) {
  let v = 1, end = node;
  if (place) {
    const dx = place.x - ear.x, dz = place.z - ear.z, d = Math.hypot(dx, dz); v = 1 / (1 + d * .085);
    const p = ac.createStereoPanner(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.value = Math.max(900, 15000 / (1 + d * .16)); g.gain.value = v;
    p.pan.value = d < .5 ? 0 : Math.max(-.9, Math.min(.9, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d)); node.connect(f).connect(g).connect(p); end = p;
  }
  end.connect(out); if (w) { const s = ac.createGain(); s.gain.value = w * (place ? 1.4 : 1); end.connect(s).connect(wet); }
}
export function noise({ f = 1000, to = f, q = .7, type = 'bandpass', v = .3, a = .001, d = .1, w = .2, at = 0, place = null }) {
  if (!ac) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + a + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); s.connect(b).connect(g); route(g, w, place); s.start(t, Math.random()); s.stop(t + a + d + .02);
}
export function tone({ f = 100, to = f, type = 'sine', v = .3, a = .001, d = .15, w = .1, at = 0, place = null }) {
  if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + a + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); o.connect(g); route(g, w, place); o.start(t); o.stop(t + a + d + .02);
}
const r = (a, b) => a + Math.random() * (b - a), click = (f, v, at = 0) => { noise({ f, q: 5, v, d: .035, at, w: .1 }); tone({ f: f * .32, to: f * .2, type: 'square', v: v * .18, d: .025, at, w: 0 }); };
export const sfx = {
  rifle(place = null, v = 1) {
    const k = r(.94, 1.06);
    noise({ f: 5200 * k, to: 1500, type: 'highpass', v: .55 * v, d: .055, w: .7, place }); noise({ f: 1500 * k, to: 340, q: .5, v: .95 * v, d: .13, w: 1, place });
    tone({ f: 165 * k, to: 44, v: .95 * v, d: .13, w: .4, place }); noise({ f: 420, to: 130, q: .6, v: .35 * v, a: .02, d: .55, w: 1, place }); if (!place) click(3100, .13, .045);
  },
  pistol(place = null) { const k = r(.95, 1.05); noise({ f: 3600 * k, to: 1100, type: 'highpass', v: .5, d: .05, w: .6, place }); noise({ f: 1100 * k, to: 260, q: .5, v: .9, d: .12, w: .9, place }); tone({ f: 210 * k, to: 60, v: .7, d: .11, w: .3, place }); if (!place) click(2500, .15, .05); },
  sniper() { noise({ f: 6200, to: 1200, type: 'highpass', v: .75, d: .08, w: 1 }); noise({ f: 1100, to: 180, q: .4, v: 1.3, d: .24, w: 1 }); tone({ f: 130, to: 30, v: 1.3, d: .26, w: .5 }); noise({ f: 360, to: 90, q: .5, v: .6, a: .03, d: 1.3, w: 1 }); }, rack() { click(1500, .4); noise({ f: 1500, to: 900, q: 3, v: .25, d: .1, at: .1 }); click(1900, .45, .32); click(1300, .4, .42); },
  flesh(place, big) { noise({ f: 900, to: 160, q: .8, v: big ? .95 : .6, d: big ? .26 : .13, w: .3, place }); tone({ f: 140, to: 48, v: big ? .7 : .4, d: .14, w: .1, place }); for (let i = 0; i < (big ? 9 : 4); i++) noise({ f: r(500, 1700), to: r(200, 500), q: 4, v: .3, d: .05, at: r(.03, .4), w: .2, place }); if (big) for (let i = 0; i < 3; i++) noise({ f: 2600, q: 5, v: .4, d: .025, at: i * .022, place }); },
  slowIn() { tone({ f: 210, to: 34, v: .6, a: .02, d: 1.1, w: .6 }); noise({ f: 2600, to: 160, q: .8, v: .28, a: .05, d: 1, w: .6 }); }, fly(d) { noise({ f: 260, to: 1500, q: 2.4, v: .5, a: d * .8, d: .18, w: .5 }); tone({ f: 52, to: 74, v: .35, a: d * .7, d: .3, w: .2 }); }, slowHit() { tone({ f: 74, to: 22, v: 1.3, d: 1.5, w: .7 }); noise({ f: 700, to: 70, q: .5, v: .9, d: .9, w: .7 }); for (let i = 0; i < 12; i++) noise({ f: r(260, 800), to: r(120, 260), q: 5, v: .32, d: .12, at: r(.05, 1.5), w: .3 }); },
  boom(place) { noise({ f: 900, to: 60, q: .4, v: 1.6, d: 1.1, w: 1, place }); tone({ f: 95, to: 24, v: 1.5, d: .9, w: .6, place }); noise({ f: 4000, to: 700, type: 'highpass', v: .5, d: .25, w: .8, place }); for (let i = 0; i < 9; i++) noise({ f: r(1500, 4500), q: 6, v: .12, d: .05, at: r(.3, 1.4), w: .5, place }); },
  dry() { click(2200, .3); },
  magOut() { click(1500, .35); noise({ f: 900, to: 500, v: .2, d: .12, at: .03 }); }, magIn() { click(1100, .45); click(1900, .3, .05); }, bolt() { noise({ f: 2300, q: 3, v: .3, d: .07 }); click(1700, .45, .1); }, swap() { noise({ f: 1400, to: 700, v: .12, d: .13 }); click(2000, .16, .14); },
  ads() { noise({ f: 1800, to: 900, v: .05, d: .08, w: 0 }); },
  step(place = null, v = 1) { noise({ f: r(260, 380), to: 110, v: .26 * v, d: .07, w: .15, place }); noise({ f: r(2200, 3400), to: 1300, q: .8, v: .07 * v, d: .1, at: .015, w: .1, place }); },
  land() { tone({ f: 90, to: 40, v: .4, d: .12 }); sfx.step(); }, slide() { noise({ f: 1300, to: 380, v: .3, a: .04, d: .6 }); },
  hit() { tone({ f: 1850, to: 1300, type: 'triangle', v: .2, d: .035, w: 0 }); noise({ f: 5200, q: 3, v: .14, d: .025, w: 0 }); }, head() { sfx.hit(); tone({ f: 2900, to: 2500, v: .22, d: .13, w: .1, at: .01 }); },
  kill() { tone({ f: 780, to: 560, type: 'triangle', v: .24, d: .09, at: .05, w: .05 }); tone({ f: 130, to: 60, v: .35, d: .13, at: .05, w: 0 }); },
  impact(place, metal) { if (metal) { tone({ f: r(1400, 3300), to: r(900, 1300), type: 'triangle', v: .13, d: .2, w: .6, place }); noise({ f: 3600, q: 2, v: .3, d: .05, place }); } else { noise({ f: 1500, to: 400, v: .42, d: .09, w: .4, place }); } if (Math.random() < .14) tone({ f: r(2600, 3600), to: 700, v: .1, a: .01, d: .45, w: .9, place }); },
  whiz() { noise({ f: 5200, to: 900, q: 5, v: .4, a: .01, d: .13, w: .2 }); }, hurt() { tone({ f: 120, to: 48, v: .6, d: .15, w: 0 }); noise({ f: 700, to: 200, v: .4, d: .1, w: 0 }); }, heart() { tone({ f: 56, to: 36, v: .55, d: .12, w: 0 }); tone({ f: 48, to: 32, v: .4, d: .13, at: .2, w: 0 }); },
  shell() { tone({ f: r(3800, 5200), to: r(3000, 3700), type: 'triangle', v: .035, d: .08, w: .25 }); }, glass(place) { for (let i = 0; i < 9; i++) tone({ f: r(2500, 7000), to: r(2000, 4000), type: 'triangle', v: .09, d: .12, at: r(0, .22), w: .7, place }); noise({ f: 5000, v: .4, d: .15, place }); },
  pin() { click(3600, .3); click(2600, .2, .12); }, bounce(place) { tone({ f: 900, to: 500, type: 'triangle', v: .2, d: .06, place }); noise({ f: 1800, q: 3, v: .2, d: .04, place }); }, supply() { click(1300, .3); click(1700, .3, .09); click(2100, .25, .18); },
  radio(up = true) { for (const [i, f] of (up ? [720, 960] : [620, 420]).entries()) tone({ f, type: 'square', v: .05, d: .08, at: i * .1, w: .2 }); noise({ f: 1900, q: 1.5, v: .1, d: .35, at: .2, w: .1 }); }, thunder() { noise({ f: 170, to: 45, q: .4, v: .9, a: .5, d: 3.4, w: 1, type: 'lowpass' }); },
};
