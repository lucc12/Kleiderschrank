// Der Raum: Wand, Auszug mit Kleiderstange, Boden und Figur. Kennt keine Bedienelemente, nur Zustände und Kameras.
import * as THREE from '../vendor/three.js';
import { ladeForm, stoffMaterial, schattenMaterial, stoffUniformen, faerbe } from './stoff.js';
import { hexLch, lchHex, kontrast } from './farbe.js';
import { unten } from './daten.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), RAD = Math.PI / 180;
const klemm = (x, a, b) => Math.min(b, Math.max(a, x)), glatt = (a, b, x) => { const t = klemm((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const naeher = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const STANGE = 1.955, FOKUS = .80, H0 = .79, H1 = 2.16, S0 = .035, S1 = .765, ABST = .066, SPREIZ = .255, FACH = .29, TIEF = .31, SPOT = V(1.0, 0, 2.15), SOHLE = .028;
const lage = k => k * ABST + SPREIZ * Math.tanh(k * 1.7);
const QBODEN = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0)));
// Anordnung am Boden: u nach rechts, v nach oben (Meter), Drehung in Grad, Höhe der Lage
const LEGE = {
  oben: { u: -.05, v: .80, r: 3, h: .034 }, jacke: { u: .10, v: .86, r: -7, h: .012 }, hose: { u: .045, v: .235, r: -2.5, h: .002 },
  schuh: { u: -.345, v: -.60, r: 9, h: 0 }, kopf: { u: -.42, v: .015, r: -14, h: 0 },
};

export class Buehne {
  constructor(canvas, basis = './') {
    this.basis = basis; this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap;
    this.szene = new THREE.Scene(); this.kam = new THREE.PerspectiveCamera(26, 1, .1, 30);
    this.himmel = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.75); this.szene.add(this.himmel);
    const l = this.licht = new THREE.DirectionalLight(0xffffff, 1.95); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 7; l.shadow.blurSamples = 14; l.shadow.bias = -.0006; l.shadow.normalBias = .004;
    Object.assign(l.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: .5, far: 8 }); this.szene.add(l, l.target);
    this.teile = new Map(); this.modus = 'zu'; this.offen = 0; this.offenZ = 0; this.offenV = 0; this.f = 0; this.fz = 0; this.fv = 0; this.f2 = 0; this.f2z = 0; this.f2v = 0; this.ebene = 0;
    this.auszug = 0; this.zeit = 0; this.wach = 2; this.rand = { oben: 64, unten: 250 }; this.dreh = -.42; this.drehV = 0; this.koerperY = -2.1; this.outfit = {};
    this.farbe = new THREE.Color(); this.ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches; this.melde = () => { };
    this.kz = null; this.kstand = null; this.baueRaum(); this.raumfarbe(lchHex(.79, .022, 215), true); this.groesse();
    new ResizeObserver(() => this.groesse()).observe(canvas.parentElement);
  }
  baueRaum() {
    const mat = (f = 1, x = {}) => { const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...x }); m.userData.f = f; return m; };
    this.raumMat = []; const M = (f, x) => { const m = mat(f, x); this.raumMat.push(m); return m; };
    const s = this.szene, wand = M(1), boden = M(1), innen = M(.44), front = M(1.0), holz = M(.86), griff = M(.42);
    this.bodenMat = boden;
    // Weiche Verschattung der Raumkanten, damit Wand und Boden nicht wie flache Flächen wirken
    const kante = (m, code) => m.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <aomap_fragment>', `float kk=${code};reflectedLight.indirectDiffuse*=kk;reflectedLight.directDiffuse*=mix(1.,kk,.6);reflectedLight.directSpecular*=0.;`); };
    kante(wand, '1.-.20*exp(-vWp.y/.16)-.12*exp(-vWp.y/.6)-.05*smoothstep(1.2,3.2,vWp.y)'); kante(boden, '1.-.16*exp(-vWp.x/.16)-.12*exp(-vWp.x/.7)-.05*smoothstep(1.,4.,length(vWp.xz-vec2(1.,1.2)))');
    const mesh = (g, m, wirft = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = wirft; return o; };
    const b = mesh(new THREE.PlaneGeometry(16, 16), boden); b.rotation.x = -Math.PI / 2; b.position.set(7.9, 0, 0); s.add(b);
    // Wand mit zwei Öffnungen in der Ebene x = 0: oben der Kleiderauszug, unten die Schuhschublade
    const eck = (P, a, b, c, d) => { P.moveTo(a, c); P.lineTo(a, d); P.lineTo(b, d); P.lineTo(b, c); P.closePath(); return P; }, f = .004;
    const w = eck(new THREE.Shape(), -8, 8, 0, 5); for (const [u, o] of [[H0, H1], [S0, S1]]) w.holes.push(eck(new THREE.Path(), -TIEF - f, TIEF + f, u - f, o + f));
    const wm = mesh(new THREE.ShapeGeometry(w), wand); wm.rotation.y = Math.PI / 2; s.add(wm);
    for (const [u, o] of [[H0, H1], [S0, S1]]) { const k = mesh(new THREE.BoxGeometry(2.4, o - u + 2 * f, TIEF * 2 + 2 * f), innen); k.material.side = THREE.BackSide; k.position.set(-1.202, (u + o) / 2, 0); s.add(k); }
    const rueck = mesh(new THREE.PlaneGeometry(16, 6), wand); rueck.position.set(7.9, 3, -2.9); s.add(rueck);
    // Fronten mit eingelassenem Griff
    const frontplatte = (gruppe, u, o, gx, gy, gh, quer) => {
      const F = eck(new THREE.Shape(), -TIEF, TIEF, u, o), g = new THREE.Path(), r = .016;
      if (quer) { g.absarc(gx + gh, gy, r, -Math.PI / 2, Math.PI / 2, false); g.absarc(gx - gh, gy, r, Math.PI / 2, Math.PI * 1.5, false); } else { g.absarc(gx, gy + gh, r, 0, Math.PI, false); g.absarc(gx, gy - gh, r, Math.PI, Math.PI * 2, false); } g.closePath(); F.holes.push(g);
      const p = mesh(new THREE.ExtrudeGeometry(F, { depth: .034, bevelEnabled: true, bevelSize: .0016, bevelThickness: .0016, bevelSegments: 2, curveSegments: 20 }), front, true); p.rotation.y = Math.PI / 2; p.position.x = -.036; gruppe.add(p);
      const h = mesh(new THREE.PlaneGeometry(quer ? gh * 2 + .06 : .06, quer ? .06 : gh * 2 + .06), griff); h.rotation.y = Math.PI / 2; h.position.set(-.030, gy, -gx); gruppe.add(h);
    };
    const z = this.zug = new THREE.Group(); s.add(z); frontplatte(z, H0, H1, -.235, 1.30, .12, false);
    const st = mesh(new THREE.CylinderGeometry(.0125, .0125, 3.4, 20), M(.62, { roughness: .5 }), true); st.rotation.z = Math.PI / 2; st.position.set(-1.73, STANGE, 0); z.add(st);
    const y = this.lade = new THREE.Group(); s.add(y); frontplatte(y, S0, S1, 0, .655, .075, true);
    const ab = mesh(new THREE.BoxGeometry(3, .018, TIEF * 2 - .03), holz, true); ab.position.set(-1.535, .075, 0); y.add(ab);
    for (const k of [1, -1]) { const l = mesh(new THREE.BoxGeometry(3, .045, .010), holz, true); l.position.set(-1.535, .10, k * (TIEF - .02)); y.add(l); }
    // Bügel
    const P = [[0, -.004, 0], [.045, -.010, 0], [.10, -.026, .002], [.155, -.046, .006], [.200, -.068, .012]].map(p => V(...p)), kurve = new THREE.CatmullRomCurve3([...P.slice(1).reverse().map(p => V(-p.x, p.y, p.z)), ...P]);
    this.buegelG = new THREE.TubeGeometry(kurve, 40, .0105, 10); this.buegelM = M(.70, { roughness: .7 }); this.hakenM = M(.40, { roughness: .4 });
    const hk = []; for (let i = 0; i <= 14; i++) { const a = -.35 * Math.PI + i / 14 * 1.42 * Math.PI; hk.push(V(-Math.cos(a) * .0 , .10 + Math.sin(a) * .021, Math.cos(a) * .021)); } hk.unshift(V(0, 0, 0), V(0, .055, .004)); hk[2].z *= .6;
    this.hakenG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, .05, 0), V(0, .076, .004), V(0, .083, .017), V(0, .100, .0215), V(0, .116, .012), V(0, .1195, 0), V(0, .113, -.014), V(0, .103, -.0185)]), 40, .0023, 7);
    this.klammerG = new THREE.BoxGeometry(.36, .010, .010); this.klipG = new THREE.BoxGeometry(.030, .044, .020);
    // Figur
    this.figur = new THREE.Group(); this.figur.position.set(SPOT.x, SOHLE, SPOT.z); s.add(this.figur); this.koerperM = M(.93, { roughness: .92 });
  }
  raumfarbe(hex, sofort) {
    this.rf = hex; this.zielF = new THREE.Color(hex); if (sofort) this.farbe.copy(this.zielF); this.wach = 1.5;
    const hell = '#fbfaf6', c = hexLch(hex), dunkel = lchHex(.21, .025, c.h); const t = kontrast(hex, dunkel) > kontrast(hex, hell) ? dunkel : hell;
    this.melde('tinte', { tinte: t, raum: hex, dunkel: t === dunkel });
  }
  groesse() {
    const p = this.canvas.parentElement, w = p.clientWidth || 1, h = p.clientHeight || 1; this.w = w; this.h = h;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, w < 700 ? 2.25 : 2)); this.r.setSize(w, h, false); this.kam.aspect = w / h; this.wach = 1;
  }
  async ladeKoerper() {
    const f = await ladeForm('body', this.basis), g = f.g, u = stoffUniformen(f), m = this.koerperM;
    m.onBeforeCompile = s => {
      s.uniforms.uS = u.uS; s.uniforms.uC = u.uC; this.fussweg = s.uniforms.uFuss = this.fuss = { value: 0 };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 nA,aoO;uniform vec3 uC;uniform float uS;varying float vA0;varying vec2 vYk;vec3 okt(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);return normalize(v);}')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=okt(nA.xy);').replace('#include <begin_vertex>', 'vec3 transformed=position.xyz*uS+uC;vA0=aoO.x;vYk=transformed.yz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA0;varying vec2 vYk;uniform float uFuss;').replace('#include <color_fragment>', 'if(vYk.x<uFuss||(uFuss>0.&&vYk.x<.125&&vYk.y>.050))discard;')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vA0;reflectedLight.directDiffuse*=mix(1.,vA0,.4);reflectedLight.directSpecular*=.5;');
    };
    const k = this.koerper = new THREE.Mesh(g, m); k.frustumCulled = false; k.receiveShadow = true; k.castShadow = true; k.customDepthMaterial = schattenMaterial(u); this.figur.add(k);
  }
  async nimm(t) {
    let e = this.teile.get(t.id);
    if (e && e.art !== t.art) { this.entferne(t.id); e = null; }
    if (e) { e.t = t; faerbe(e.u, t); this.wach = 1; return e; }
    const form = await ladeForm(t.art, this.basis), u = stoffUniformen(form); faerbe(u, t);
    const m = new THREE.Mesh(form.g, stoffMaterial(form, u)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = schattenMaterial(u); this.szene.add(m);
    const low = unten(t.art); let b = null;
    if (!low) {
      b = new THREE.Group(); const hose = ['pants', 'shorts'].includes(t.art);
      const k = (g, mt) => { const o = new THREE.Mesh(g, mt); o.castShadow = true; o.receiveShadow = true; b.add(o); return o; };
      k(this.hakenG, this.hakenM).position.y = hose ? .03 : 0; if (hose) { k(this.klammerG, this.hakenM).position.y = .032; for (const x of [-.155, .155]) k(this.klipG, this.hakenM).position.set(x, .008, 0); } else k(this.buegelG, this.buegelM);
      b.children[0].scale.y = hose ? .75 : 1; this.szene.add(b);
    }
    e = { t, art: t.art, form, u, m, b, low, rang: 0, r: null, a: 0, av: 0, c: 0, cv: 0, x: null, xv: 0, gier: 90 + (Math.sin(this.teile.size * 12.9) * 5), wo: 'stange', p: V(0, 0, 0), q: new THREE.Quaternion(), w: V(1, 0, 0), flug: null, zieh: 0, los: 0 };
    this.teile.set(t.id, e); this.wach = 1; return e;
  }
  entferne(id) { const e = this.teile.get(id); if (!e) return; this.szene.remove(e.m); if (e.b) this.szene.remove(e.b); e.m.material.dispose(); this.teile.delete(id); this.wach = 1; }
  ordne(ob, un) {
    this.oben = ob; this.unten = un; const setz = (l) => l.forEach((t, i) => { const e = this.teile.get(t.id); if (!e) return; e.rang = i; if (e.r == null) e.r = i; });
    setz(ob); setz(un); this.fz = klemm(this.fz, 0, Math.max(0, ob.length - 1)); this.f2z = klemm(this.f2z, 0, Math.max(0, un.length - 1)); this.wach = 1;
  }
  // ---------- Kameras ----------
  kamera(modus) {
    const { w, h } = this, ob = this.rand.oben, un = this.rand.unten, hu = Math.max(120, h - ob - un), schmal = w / hu < 1.05;
    const R = (z, az, ne, bw, bh) => { const mpp = Math.max(bw / (w * .96), bh / hu); return { x: z.x, y: z.y, z: z.z, az: az * RAD, ne: ne * RAD, d: mpp * h / 2 / Math.tan(this.kam.fov / 2 * RAD), oy: h / 2 - (ob + hu / 2), ox: ((this.seite ?? .5) - .5) * w }; };
    if (modus === 'zu') return R(V(0, 1.12, 0), 90, 1.5, schmal ? .96 : 1.2, 2.34);
    if (modus === 'stange') { const nahe = (this.oben || []).slice(Math.max(0, Math.round(this.fz) - 7), Math.round(this.fz) + 6), l = nahe.some(t => t.art === 'pants') ? 1.27 : .94; this.kl = this.kl == null ? l : naeher(this.kl, l, 5, this.dt || .016); return R(V(FOKUS - .015, STANGE + .05 - this.kl / 2, 0), 33, 3.5, .84, this.kl); }
    if (modus === 'unten') return R(V(FOKUS, .20, .0), 14, 11, .46, .42);
    if (modus === 'boden') return R(V(SPOT.x - .03, .02, SPOT.z), 90, 86, 1.17, 1.74);
    if (modus === 'figur') return R(V(SPOT.x, .945, SPOT.z), 90, 4, .98, 1.98);
  }
  fokusTeil() { const l = this.oben || [], t = l[Math.round(klemm(this.fz, 0, l.length - 1))]; return t && this.teile.get(t.id); }
  setze(modus) { this.modus = modus; this.wach = 2; if (modus !== 'zu' && this.offenZ < 1) this.offenZ = 1; }
  // ---------- Outfits ----------
  zeige(outfit, wo, staffel = true) {
    const neu = new Set(Object.values(outfit).filter(Boolean).map(t => t.id)); let k = 0;
    for (const e of this.teile.values()) if (e.wo !== 'stange' && !neu.has(e.t.id)) this.fliege(e, 'stange', null, 0);
    for (const s of wo === 'figur' ? ['schuh', 'hose', 'oben', 'jacke', 'kopf'] : ['hose', 'jacke', 'oben', 'schuh', 'kopf']) { const t = outfit[s]; if (!t) continue; const e = this.teile.get(t.id); if (!e) continue; const da = e.wo === wo && e.slot === s; e.slot = s; if (!da) this.fliege(e, wo, s, staffel ? .11 * k++ : 0); }
    this.outfit = outfit; this.wach = 3;
  }
  fliege(e, wo, slot, warte) {
    e.flug = { t: -(this.ruhig ? 0 : warte), d: this.ruhig ? .01 : wo === 'figur' ? 1.15 : 1.05, p: e.p.clone(), q: e.q.clone(), w: e.w.clone(), von: e.wo }; if (e.wo === 'stange') { e.av += 1.6; e.cv += 1; } e.wo = wo; e.zieh = 0; if (slot) e.slot = slot;
  }
  zielPose(e, out) {
    const p = out.p, q = out.q;
    if (e.wo === 'stange') {
      const low = e.low; p.set(e.x + (low ? 0 : (e.a) * .10), low ? .0845 : STANGE - .107, low ? .03 : 0); q.setFromAxisAngle(V(0, 1, 0), e.gw * RAD); out.w.set(1, 0, 0);
    } else if (e.wo === 'boden') {
      const l = LEGE[e.slot], hoch = e.t.art === 'shorts' ? .0 : 0; p.set(SPOT.x - l.v + hoch, l.h + (e.slot === 'oben' ? (this.outfit.jacke ? .044 : -.014) : 0), SPOT.z - l.u - e.zieh); q.copy(QBODEN).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), (l.r - e.zieh * 22) * RAD)); out.w.set(0, 1, 0);
      if (e.zieh) p.y += Math.min(.12, Math.abs(e.zieh) * .35);
    } else { p.set(SPOT.x, SOHLE, SPOT.z); q.setFromAxisAngle(V(0, 1, 0), Math.PI / 2 + this.dreh); out.w.set(0, 0, 1); }
    return out;
  }
  // ---------- Zeitschritt ----------
  schritt(dt) {
    this.dt = dt; this.zeit += dt; let e2 = 0; const ob = this.oben || [], un = this.unten || [];
    // Feder für das Öffnen
    if (!this.greift) { const k = 34, c = 10.5; this.offenV += ((this.offenZ - this.offen) * k - this.offenV * c) * dt; this.offen += this.offenV * dt; if (Math.abs(this.offenZ - this.offen) < .0004 && Math.abs(this.offenV) < .002) { this.offen = this.offenZ; this.offenV = 0; } }
    e2 += Math.abs(this.offenV);
    for (const [f, z, v] of [['f', 'fz', 'fv'], ['f2', 'f2z', 'f2v']]) if (!this.greift || this.modus === 'zu') { const w = 9.5; this[v] += (-2 * w * this[v] - w * w * (this[f] - this[z])) * dt; this[f] += this[v] * dt; if (Math.abs(this[f] - this[z]) < .0006 && Math.abs(this[v]) < .004) { this[f] = this[z]; this[v] = 0; } e2 += Math.abs(this[v]); }
    this.ebene = naeher(this.ebene, this.modus === 'unten' ? 1 : 0, 5, dt); if (Math.abs(this.ebene - (this.modus === 'unten' ? 1 : 0)) > .002) e2 += .1;
    const E1 = FOKUS + lage(this.f) + .70, E2 = FOKUS + this.f2 * FACH + .24, auf = klemm(this.offen, 0, 1.06);
    this.auszug = E1 * auf; this.zug.position.x = this.auszug; this.schub = E2 * glatt(0, 1, this.ebene); this.lade.position.x = this.schub;
    // Kleidung auf der Stange: Massenpendel mit nachlaufendem Saum
    for (const e of this.teile.values()) {
      e.r = e.r == null ? e.rang : naeher(e.r, e.rang, 7, dt); if (Math.abs(e.r - e.rang) > .003) e2 += .1; else e.r = e.rang;
      const off = e.low ? this.f2 * FACH + .24 + (e.r - this.f2) * FACH : lage(this.f) + .70 + lage(e.r - this.f), x = (e.low ? this.schub : this.auszug) - off;
      if (e.x == null) e.x = x; const nv = (x - e.x) / dt, acc = klemm((nv - e.xv) / dt, -26, 26); e.xv = nv; e.x = x;
      if (!e.low) {
        const st = e.t.art === 'jacket' ? .7 : e.t.art === 'tee' ? 1.15 : 1; for (let i = 0; i < 2; i++) { const h = dt / 2; e.av += (-26 * e.a - 3.1 * e.av - acc * .62 * st) * h; e.a += e.av * h; e.cv += (-60 * (e.c - e.a) - 4.2 * e.cv) * h; e.c += e.cv * h; } e.a = klemm(e.a, -.34, .34); e.c = klemm(e.c, -.5, .5); if (Math.abs(e.av) + Math.abs(e.cv) > .006) e2 += .1;
      }
      const nah = this.modus === 'zu' ? 0 : Math.exp(-(((e.r - (e.low ? this.f2 : this.f)) / .5) ** 2)) * glatt(.7, 1, this.offen) * (this.modus === 'boden' || this.modus === 'figur' ? 0 : 1); e.nah = nah;
      const ziel = e.low ? 14 + 10 * nah : e.gier + (33 - e.gier) * nah; e.gw = e.gw == null ? ziel : naeher(e.gw, ziel, 9, dt); if (Math.abs(e.gw - ziel) > .05) e2 += .05;
      const sicht = e.x > -.16 || e.wo !== 'stange' || !!e.flug, z = this.zielPose(e, this._z ||= { p: V(), q: new THREE.Quaternion(), w: V() }); let flat = 0;
      if (e.flug) {
        const F = e.flug; F.t += dt; const t = klemm(F.t / F.d, 0, 1), k = t * t * t * (t * (6 * t - 15) + 10); e.p.lerpVectors(F.p, z.p, k); const bogen = Math.sin(Math.PI * k), rein = F.von === 'stange' || e.wo === 'stange';
        e.p.y += bogen * (rein ? .16 : .22); if (rein) e.p.x += bogen * .25; e.q.slerpQuaternions(F.q, z.q, glatt(.05, .95, k)); e.w.lerpVectors(F.w, z.w, glatt(.12, .88, k)); flat = bogen * (e.low ? 0 : .10); if (F.t >= F.d) { e.flug = null; if (e.wo === 'stange') { e.av += .9; } } e2 += 1;
      } else { e.p.copy(z.p); e.q.copy(z.q); e.w.copy(z.w); }
      e.m.visible = sicht; e.m.position.copy(e.p); e.m.quaternion.copy(e.q); const U = e.u; U.uW.value.copy(e.w); U.uFlat.value = flat; U.uT.value = this.zeit;
      const g = e.gw * RAD, cx = Math.cos(g), sx = Math.sin(g), s1 = e.a * .9, s2 = (e.c - e.a) * .55 + e.a * .12; if (!e.low) { U.uSw1.value.set(cx * s1, 0, sx * s1); U.uSw2.value.set(cx * s2, 0, sx * s2); }
      U.uBias.value = e.w.z > .5 ? { schuh: .004, hose: .006, oben: .016, jacke: .062, kopf: .012 }[e.slot] : e.w.y > .3 ? { schuh: .05, hose: 0, oben: .085, jacke: .03, kopf: .05 }[e.slot] : 0;
      if (e.b) { e.b.visible = e.x > -.16; e.b.position.set(e.x, STANGE, 0); e.b.rotation.set(0, e.gw * RAD, 0); const o = e.b; o.position.y -= .107; o.position.x += e.a * .10; o.rotateOnWorldAxis(V(0, 0, 1), e.a); }
    }
    // Figur wächst aus dem Boden
    const ky = this.modus === 'figur' ? 0 : -2.1; this.koerperY = naeher(this.koerperY, ky, ky ? 5.5 : 4.2, dt); if (Math.abs(this.koerperY - ky) > .002) e2 += .2; else this.koerperY = ky;
    if (this.koerper) { this.koerper.position.y = this.koerperY; this.koerper.visible = this.koerperY > -1.95; this.figur.rotation.y = Math.PI / 2 + this.dreh; if (this.fuss) this.fuss.value = !this.outfit.schuh ? -9 : this.outfit.hose?.art === 'shorts' && this.outfit.schuh.art !== 'boot' ? .068 : .125; }
    if (!this.greift) { this.dreh += this.drehV * dt; this.drehV *= Math.exp(-2.6 * dt); if (Math.abs(this.drehV) > .01) e2 += .1; }
    // Kamera
    let z = this.kamera(this.modus); if (this.modus === 'zu' || this.offen < .999) { const a = this.kamera('zu'), b = this.kamera(this.modus === 'zu' ? 'stange' : this.modus), k = glatt(.04, .96, this.offen); z = {}; for (const n in a) z[n] = a[n] + (b[n] - a[n]) * k; }
    if (!this.k) { this.k = { ...z }; this.kv = Object.fromEntries(Object.keys(z).map(n => [n, 0])); }
    const om = this.modus === 'zu' || this.greift ? 16 : 4.9, n0 = 2; for (let i = 0; i < n0; i++) for (const n in z) { const h = dt / n0; this.kv[n] += (-2 * om * this.kv[n] - om * om * (this.k[n] - z[n])) * h; this.k[n] += this.kv[n] * h; e2 += Math.abs(this.kv[n]) * (n[0] === 'o' ? .002 : .5); }
    const K = this.k, cn = Math.cos(K.ne), sn = Math.sin(K.ne), sa = Math.sin(K.az), ca = Math.cos(K.az);
    this.kam.position.set(K.x + K.d * cn * sa, K.y + K.d * sn, K.z + K.d * cn * ca); this.kam.up.set(-sn * sa, cn, -sn * ca); this.kam.lookAt(K.x, K.y, K.z); this.kam.setViewOffset(this.w, this.h, -K.ox, K.oy, this.w, this.h); this.kam.updateMatrixWorld();
    const L = this.licht; L.target.position.set(K.x, Math.min(K.y, 1.2), K.z); L.position.set(K.x + 1.7, L.target.position.y + 3.1, K.z + 2.0);
    // Raumfarbe
    const df = Math.abs(this.farbe.r - this.zielF.r) + Math.abs(this.farbe.g - this.zielF.g) + Math.abs(this.farbe.b - this.zielF.b); if (df > .001) { this.farbe.lerp(this.zielF, 1 - Math.exp(-4.2 * dt)); e2 += .1; }
    for (const m of this.raumMat) m.color.copy(this.farbe).multiplyScalar(m.userData.f); this.himmel.groundColor.copy(this.farbe).lerp(new THREE.Color(1, 1, 1), .35);
    this.szene.background = this.farbe;
    this.wach = e2 > .012 || this.greift ? Math.max(this.wach, .35) : this.wach - dt; return this.wach > 0;
  }
  zeichne() { this.r.render(this.szene, this.kam); }
  start() {
    // Auflösung senken, wenn das Gerät nicht hinterherkommt
    let n = 0, sum = 0; const mess = dt => { sum += dt; if (++n < 45) return; if (sum / n > .026 && this.r.getPixelRatio() > 1.1) { this.r.setPixelRatio(Math.max(1, this.r.getPixelRatio() - .4)); this.r.setSize(this.w, this.h, false); } n = sum = 0; };
    let t0 = 0; const lauf = t => { if (this.halt) return; requestAnimationFrame(lauf); const dt = Math.min(.034, (t - t0) / 1000 || .016); t0 = t; if (this.wach > 0) { this.schritt(dt); this.zeichne(); this.melde('bild'); mess(dt); } }; requestAnimationFrame(lauf);
  }
  // Bildschirmpunkt eines Punktes am Boden bzw. umgekehrt
  punkt(u, v) { const p = V(SPOT.x - v, .03, SPOT.z - u).project(this.kam); return [(p.x + 1) / 2 * this.w, (1 - p.y) / 2 * this.h]; }
  triff(px, py) {
    const a = V(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.kam).sub(this.kam.position), t = (.03 - this.kam.position.y) / a.y, x = this.kam.position.x + a.x * t, z = this.kam.position.z + a.z * t, u = SPOT.z - z, v = SPOT.x - x;
    const kiste = { kopf: [-.12, .12, -.14, .14], schuh: [-.15, .15, -.17, .17], oben: [-.42, .42, -.72, .02], jacke: [-.46, .46, -.72, .04], hose: [-.29, .29, -1.05, .02] };
    for (const s of ['kopf', 'schuh', 'oben', 'jacke', 'hose']) { if (!this.outfit[s]) continue; const l = LEGE[s], k = kiste[s], hoehe = this.outfit[s].art === 'shorts' ? -.52 : k[2]; if (u > l.u + k[0] && u < l.u + k[1] && v > l.v + hoehe && v < l.v + k[3]) return s; } return null;
  }
  meterProPixel() { return this.k.d * 2 * Math.tan(this.kam.fov / 2 * RAD) / this.h; }
}
export { LEGE };
