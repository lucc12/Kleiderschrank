// Bedienung: verbindet Raum, Outfit-Logik und Texte.
import { Buehne, LEGE } from './buehne.js';
import { ARTEN, MUSTER, STOFFNAME, BEISPIEL, ANLAESSE, LAUNEN, unten } from './daten.js';
import { KARTE, farbName, hexLch, lchHex } from './farbe.js';
import * as stil from './stil.js';

const $ = i => document.getElementById(i), eur = v => v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const SPEICHER = 'auszug.v1', tag = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };

// ---------- Zustand ----------
const lade = () => { try { return JSON.parse(localStorage.getItem(SPEICHER)); } catch { return null; } };
const monatsmittel = [1, 2, 5, 9, 14, 17, 19, 19, 15, 10, 5, 2]; // grobe Mittelwerte für Deutschland als Startwert
const Z = Object.assign({ teile: BEISPIEL.map(t => ({ ...t })), ctx: { anlass: 'uni', grad: monatsmittel[new Date().getMonth()], laune: 'ruhig' }, ordnung: 'art', stand: tag() }, lade() || {});
{ const d = tag() - Z.stand; if (d > 0) { for (const t of Z.teile) if (t.vorTagen != null) t.vorTagen += d; Z.stand = tag(); } }
const sichere = () => { try { localStorage.setItem(SPEICHER, JSON.stringify({ teile: Z.teile, ctx: Z.ctx, ordnung: Z.ordnung, stand: Z.stand })); } catch { /* privater Modus: läuft ohne Speichern */ } };

let modus = 'zu', outfit = null, wertung = null, liste = [], platz = 0, fest = {}, tauschListe = {}, luecken = [], ob = [], un = [], entwurf = null, original = null, zurueck = null, bereit = false, eingetragen = null, gelernt = false;
let B; try { B = new Buehne($('bild')); } catch (e) { $('hinweis').textContent = 'Dieser Browser zeigt keine 3D-Inhalte an (WebGL fehlt).'; throw e; }
window.auszug = { B, Z };

// ---------- Reihenfolge an der Stange ----------
const ORDNUNG = { art: 'nach Art', farbe: 'nach Farbe', getragen: 'nach Tragen' };
const ART_REIHE = ['jacket', 'hoodie', 'knit', 'shirt', 'tee', 'pants', 'shorts', 'sneaker', 'boot', 'beanie'];
function sortiert(l) {
  const a = [...l], F = t => { const c = hexLch(t.farbe); return c.C < .03 ? 1000 + c.L * 100 : (c.h + 330) % 360; };
  if (Z.ordnung === 'art') a.sort((x, y) => ART_REIHE.indexOf(x.art) - ART_REIHE.indexOf(y.art));
  if (Z.ordnung === 'farbe') a.sort((x, y) => F(x) - F(y));
  if (Z.ordnung === 'getragen') a.sort((x, y) => y.getragen - x.getragen);
  return a;
}
async function raeume(halten) {
  const alt = luecken.map(l => l.t.id); luecken = Z.teile.length >= 5 ? stil.luecken(Z.teile) : []; luecken.forEach((l, i) => l.t.id = `luecke-${i}`);
  for (const i of alt) if (!luecken.some(l => l.t.id === i)) B.entferne(i);
  ob = [...sortiert(Z.teile.filter(t => !unten(t.art))), ...luecken.filter(l => !unten(l.t.art)).map(l => l.t)]; un = [...sortiert(Z.teile.filter(t => unten(t.art))), ...luecken.filter(l => unten(l.t.art)).map(l => l.t)];
  if (entwurf && !original) (unten(entwurf.art) ? un : ob).push(entwurf);
  for (const t of [...ob, ...un]) await B.nimm(t);
  B.ordne(ob, un); if (halten) waehle(halten, true); baueLeiste();
}
const reihe = () => modus === 'unten' ? un : ob, stelle = () => Math.round(modus === 'unten' ? B.f2z : B.fz), aktuell = () => reihe()[stelle()];
function waehle(t, sofort) { const i = ob.indexOf(t), k = un.indexOf(t); if (i >= 0) { B.fz = i; if (sofort) B.f = i; } if (k >= 0) { B.f2z = k; if (sofort) B.f2 = k; } B.wach = 1; }

// ---------- Raumfarbe: kuratierte Töne, gewählt nach Farbwinkel zum Teil. Helle Teile hängen in tiefen Räumen, dunkle in hellen ----------
const HELL = [[.80, .018, 210], [.79, .045, 20], [.85, .058, 95], [.79, .042, 130], [.77, .050, 62], [.80, .038, 225], [.80, .042, 170]];
const TIEF = [[.43, .055, 205], [.46, .095, 35], [.44, .050, 150], [.39, .060, 345], [.41, .065, 265], [.49, .085, 72]];
function raumFuer(ts) {
  const t = ts.reduce((a, b) => (hexLch(b.farbe).C > hexLch(a.farbe).C + .02 ? b : a)), c = hexLch(t.farbe), i = [...t.id].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 7);
  const hell = ts.reduce((a, x) => a + hexLch(x.farbe).L, 0) / ts.length, P = hell > .6 ? TIEF : HELL, w = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const r = c.C < .035 ? P[i % P.length] : [...P].sort((a, b) => { const f = p => Math.abs(w(p[2], c.h) - 140) + (w(p[2], c.h) < 45 ? 200 : 0); return f(a) - f(b); })[i % 3];
  return lchHex(...r);
}
B.melde = (art, d) => {
  if (art === 'tinte') { const r = document.documentElement.style; r.setProperty('--tinte', d.tinte); r.setProperty('--raum', d.raum); document.querySelector('meta[name=theme-color]').content = d.raum; }
  if (art === 'bild') { if (modus === 'zu') $('start').style.setProperty('--auf', Math.min(1, Math.max(0, B.offen)).toFixed(3)); if (modus === 'boden') stelleSchilder(); }
};

// ---------- Texte ----------
const zuletzt = t => t.vorTagen == null ? 'noch nie getragen' : `${t.getragen}-mal getragen, zuletzt ${t.vorTagen === 0 ? 'heute' : t.vorTagen === 1 ? 'gestern' : `vor ${t.vorTagen} Tagen`}`;
const beschreibe = t => `${t.muster === 'uni' || t.muster === 'denim' ? '' : MUSTER[t.muster][0].toUpperCase() + MUSTER[t.muster].slice(1) + ', '}${farbName(t.farbe)}, ${STOFFNAME[t.stoff]}. ${zuletzt(t)[0].toUpperCase() + zuletzt(t).slice(1)}.${t.preis && t.getragen ? ` Bisher ${eur(t.preis / t.getragen)} pro Tragen.` : ''}`;
function partnerText(p) { const n = { oben: 'Oberteilen', hose: 'Hosen', jacke: 'Jacken' }, a = Object.entries(p.partner).filter(([, v]) => v[1]).map(([k, v]) => `${v[0]} von ${v[1]} ${n[k]}`); return a.length > 1 ? a.slice(0, -1).join(', ') + ' und ' + a.at(-1) : a[0] || ''; }
const satz = () => `Für <button type="button" data-s="anlass">${ANLAESSE[Z.ctx.anlass].name}</button> bei <button type="button" data-s="grad" aria-expanded="${!$('grade').hidden}">${Z.ctx.grad} Grad</button>, <button type="button" data-s="laune">${LAUNEN[Z.ctx.laune]}</button>.`;
const knopf = (id, text, haupt) => `<button type="button" id="k-${id}" class="${haupt ? 'anhaenger' : 'leise'}">${text}</button>`;

function zeigeText() {
  const T = (a, b, s, k) => { if ($('titel').textContent !== a) $('titel').textContent = a; $('zeile').textContent = b; if ($('satz').innerHTML !== s) $('satz').innerHTML = s; $('tun').innerHTML = k; };
  if (modus === 'stange' || modus === 'unten') {
    const t = aktuell(); if (!t) return T('Noch leer', 'Lege dein erstes Teil an.', '', knopf('neu', 'Neues Teil', 1)); const l = luecken.find(x => x.t === t);
    if (l) T(`${t.name} in ${farbName(t.farbe)}`, `Fehlt dir: ergibt ${l.p.neu} neue Kombinationen und passt zu ${partnerText(l.p)}.`, '', knopf('pruefen', 'Genauer ansehen', 1) + ebenenKnopf());
    else T(t.name, beschreibe(t), '', knopf('dazu', 'Outfit dazu', 1) + knopf('aendern', 'Ändern') + ebenenKnopf());
    B.raumfarbe(raumFuer([t]));
  }
  if (modus === 'boden') {
    if (!outfit) return T('Dafür reicht es noch nicht', 'Ein Outfit braucht mindestens ein Oberteil, eine Hose und Schuhe.', '', knopf('neu', 'Neues Teil', 1));
    T(stil.urteil(wertung.p), stil.begruende(outfit, wertung, Z.ctx).slice(0, 2).join(' '), satz(), knopf('anziehen', 'Anziehen', 1) + knopf('anderes', 'Anderes Outfit')); B.raumfarbe(raumFuer([outfit.jacke, outfit.oben, outfit.hose].filter(Boolean)));
  }
  if (modus === 'figur') {
    if (!outfit) return setze('boden'); const o = outfit; T(o.jacke ? `${o.jacke.name} über ${o.oben.name}` : `${o.oben.name} und ${o.hose.name}`, eingetragen ? 'Für heute eingetragen. Diese Teile werden in den nächsten Tagen seltener vorgeschlagen.' : 'Zieh nach links oder rechts, um die Figur zu drehen.', '', (eingetragen ? knopf('zurueck', 'Rückgängig', 1) : knopf('tragen', 'Heute tragen', 1)) + knopf('ablegen', 'Ablegen'));
  }
  requestAnimationFrame(miss);
}
const ebenenKnopf = () => knopf('ebene', modus === 'unten' ? 'Kleidung' : 'Schuhe');

function baueLeiste() {
  const l = reihe(), lang = { pants: 34, shorts: 20, jacket: 27, tee: 23, shirt: 27, sneaker: 11, boot: 17, beanie: 13 }; $('leiste').className = modus === 'unten' ? 'stehend' : '';
  $('leiste').innerHTML = l.map(t => `<i class="${t.luecke ? 'fehlt' : ''}" style="--c:${t.farbe};--l:${lang[t.art] || 25}px"></i>`).join(''); markiere();
}
function markiere() { const i = stelle(), k = $('leiste').children; for (let j = 0; j < k.length; j++) k[j].classList.toggle('an', i === j); const t = aktuell(); $('leiste').setAttribute('aria-valuenow', i + 1); $('leiste').setAttribute('aria-valuemin', 1); $('leiste').setAttribute('aria-valuemax', k.length); $('leiste').setAttribute('aria-valuetext', t ? `${t.name}, ${farbName(t.farbe)}` : ''); }
function miss() {
  const h = innerHeight, breit = innerWidth >= 1000, k = $('app').getBoundingClientRect();
  if (breit) { B.rand = modus === 'zu' ? { oben: 30, unten: 150 } : { oben: modus === 'boden' ? 84 : 56, unten: modus === 'stange' || modus === 'neu' ? 84 : 36 }; B.seite = modus === 'zu' ? .5 : modus === 'boden' ? .66 : .71; } else { const e = modus === 'zu' ? $('start') : modus === 'neu' ? $('form') : $('info'), r = e.getBoundingClientRect(); B.rand = { oben: modus === 'zu' ? 24 : modus === 'boden' ? 84 : 52, unten: Math.max(80, k.bottom - r.top + (modus === 'zu' ? -6 : 8)) }; B.seite = .5; } B.wach = Math.max(B.wach, .5);
}

// ---------- Ansichten ----------
const WEGE = { stange: 'Stange', boden: 'Boden', figur: 'Figur', luecken: 'Lücken' };
function baueWege() { const an = modus === 'neu' ? '' : modus === 'unten' ? 'stange' : modus === 'stange' && aktuell()?.luecke ? 'luecken' : modus; $('wege').innerHTML ||= Object.entries(WEGE).map(([k, v]) => `<button type="button" data-w="${k}">${v}</button>`).join(''); for (const b of $('wege').children) b.dataset.w === an ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
function setze(m) {
  const vor = modus; modus = m; document.body.dataset.modus = m; const zu = m === 'zu', neu = m === 'neu'; $('info').hidden = zu || neu; $('wege').hidden = zu || neu; $('form').hidden = !neu; $('neu').hidden = neu; $('leiste').hidden = !['stange', 'unten'].includes(m); $('grade').hidden = true; if (m !== 'figur') eingetragen = null;
  B.setze(neu ? (unten(entwurf.art) ? 'unten' : 'stange') : m); if (zu) B.offenZ = 0;
  if (['stange', 'unten', 'neu', 'zu'].includes(m) && ['boden', 'figur'].includes(vor)) B.zeige({}, 'stange');
  if (m === 'boden' || m === 'figur') { if (!outfit) schlageVor(); else B.zeige(outfit, m); }
  if (m === 'stange' || m === 'unten') baueLeiste(); baueWege(); baueSchilder(); if (!zu && !neu) zeigeText(); miss();
}
function schlageVor(f = {}, weiter) {
  fest = f; tauschListe = {}; if (!weiter) platz = 0; liste = stil.rangliste(Z.teile, Z.ctx, fest); if (!liste.length) { outfit = null; B.zeige({}, 'boden'); return; }
  const e = liste[platz % liste.length]; outfit = e.o; wertung = e.b; B.zeige(outfit, modus === 'figur' ? 'figur' : 'boden');
}
function wechsle(slot, r) {
  const l = tauschListe[slot] ||= stil.tausch(Z.teile, Z.ctx, outfit, slot).map(e => e.o[slot]); if (l.length < 2) return B.zeige(outfit, 'boden');
  const i = Math.max(0, l.findIndex(t => (t?.id || '') === (outfit[slot]?.id || ''))), n = l[(i + r + l.length) % l.length]; for (const s in tauschListe) if (s !== slot) delete tauschListe[s];
  outfit = { ...outfit, [slot]: n }; wertung = stil.bewerte(outfit, Z.ctx); gelernt = true; B.zeige(outfit, 'boden'); baueSchilder(); zeigeText();
}
const SCHILD = { oben: [-.56, .99, 0], jacke: [.56, .99, 1], hose: [.56, -.42, 1], schuh: [-.56, -.345, 0], kopf: [-.56, .20, 0] }, PFEIL = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M1 4.5h10.5M8.5 1.5l3 3-3 3M13 9.5H2.5M5.500 6.500l-3 3 3 3"/></svg>';
function baueSchilder() {
  const el = $('schilder'); if (modus !== 'boden' || !outfit) { el.innerHTML = ''; return; }
  el.innerHTML = stil.SLOTS.filter(s => outfit[s] || Z.teile.some(t => stil.slotVon(t) === s)).map(s => { const t = outfit[s], r = SCHILD[s][2]; return `<button type="button" data-t="${s}" class="${r ? 'r' : ''}" aria-label="${t ? esc(t.name) + ' tauschen' : s === 'jacke' ? 'Jacke dazu' : 'Mütze dazu'}">${r ? '' : t ? PFEIL : ''}<span>${t ? esc(t.name) : s === 'jacke' ? 'Jacke dazu' : 'Mütze dazu'}</span>${r && t ? PFEIL : ''}</button>`; }).join(''); stelleSchilder();
}
function stelleSchilder() { for (const b of $('schilder').children) { const [u, v, r] = SCHILD[b.dataset.t], p = B.punkt(u, v), w = b.offsetWidth; let x = r ? p[0] - w : p[0]; x = Math.min(innerWidth - w - 14, Math.max(14, x)); b.style.transform = `translate(${x.toFixed(1)}px,${(p[1] - 22).toFixed(1)}px)`; } }

// ---------- Teil anlegen, ändern, Kauf prüfen ----------
let nr = 0;
async function oeffneForm(t, vorgabe) {
  zurueck = modus === 'zu' ? 'stange' : ['boden', 'figur'].includes(modus) ? 'stange' : modus; original = t && !t.luecke ? { ...t } : null;
  entwurf = original ? t : { id: `neu-${Date.now()}-${nr++}`, art: 'hoodie', name: '', farbe: '#3f5a45', farbe2: '#e9e4d8', muster: 'uni', stoff: 'fleece', preis: 0, getragen: 0, vorTagen: null, ...(t ? { art: t.art, farbe: t.farbe, farbe2: t.farbe2, stoff: t.stoff, name: t.name === ARTEN[t.art].name ? '' : t.name } : {}), entwurf: true }; if (vorgabe) Object.assign(entwurf, vorgabe);
  entwurf.imMonat ||= ARTEN[entwurf.art].imMonat; await raeume(entwurf); setze('neu'); baueForm(); formNeu(true);
}
function baueForm() {
  const p = (a, b) => `aria-pressed="${a === b}"`;
  $('form').innerHTML = `<div class="reihe" data-r="art">${Object.entries(ARTEN).map(([k, v]) => `<button type="button" data-v="${k}" ${p(k, entwurf.art)}>${v.name}</button>`).join('')}</div>
  <div class="reihe farben" data-r="farbe">${KARTE.map(([n, h]) => `<button type="button" data-v="${h}" style="--c:${h}" aria-label="${n}" title="${n}" ${p(h, entwurf.farbe)}></button>`).join('')}<label>Eigene<input id="f-eigen" type="color" value="${entwurf.farbe}" aria-label="Eigene Farbe"></label></div>
  <div class="reihe" data-r="muster">${Object.entries(MUSTER).map(([k, v]) => `<button type="button" data-v="${k}" ${p(k, entwurf.muster)}>${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>
  <div class="felder"><label>Name<input id="f-name" maxlength="28" value="${esc(entwurf.name)}" placeholder="${ARTEN[entwurf.art].name}"></label><label>Preis in €<input id="f-preis" inputmode="decimal" value="${entwurf.preis || ''}" placeholder="0"></label><label>Mal im Monat<input id="f-monat" inputmode="numeric" value="${entwurf.imMonat}"></label></div>
  <output id="f-urteil"></output><div class="zeilentun">${original ? knopf('speichern', 'Fertig', 1) + knopf('weg', 'Aussortieren') : knopf('aufhaengen', 'Gehört mir', 1) + knopf('abbrechen', 'Doch nicht')}</div>`;
}
async function formNeu(farbeAuch) {
  const e = entwurf, s = ARTEN[e.art]; e.stoff = e.muster === 'denim' ? 'denim' : e.muster === 'karo' && e.art === 'shirt' ? 'flanell' : ['pants', 'shorts'].includes(e.art) ? 'twill' : e.stoff && original && original.art === e.art && original.muster === e.muster ? original.stoff : s.stoff;
  const hell = hexLch(e.farbe).L > .6; if (!original || e.farbe !== original.farbe || e.muster !== original.muster) e.farbe2 = e.muster === 'denim' ? '#c58a3e' : e.muster === 'karo' ? (hell ? '#3a4152' : '#1d2026') : e.muster === 'streifen' ? (hell ? '#1f2940' : '#eeeae0') : ['sneaker', 'boot'].includes(e.art) ? '#3b3d40' : '#efebe0';
  await B.nimm(e); for (const r of $('form').querySelectorAll('.reihe')) { const k = r.dataset.r; for (const b of r.querySelectorAll('button')) { b.setAttribute('aria-pressed', b.dataset.v === e[k]); if (k === 'muster') b.hidden = e.art === 'boot' || e.art === 'sneaker' ? b.dataset.v !== 'uni' : b.dataset.v === 'denim' ? !['pants', 'shorts', 'jacket', 'shirt'].includes(e.art) : false; } }
  $('f-name').placeholder = s.name; if (farbeAuch) B.raumfarbe(raumFuer([e])); const p = stil.pruefe(Z.teile, e, e.imMonat), a = [];
  if (stil.slotVon(e) === 'kopf') a.push('Mützen zählen nicht als eigene Kombination.'); else a.push(original ? `Steckt in <b>${p.neu} guten Kombinationen</b> und passt zu ${partnerText(p)}.` : p.neu ? `Ergibt <b>${p.neu} neue Kombinationen</b> und passt zu ${partnerText(p)}.` : 'Ergibt mit deinem Schrank <b>keine gute neue Kombination</b>.');
  if (p.doppelt) a.push(`${p.doppelt.name} in ${farbName(p.doppelt.farbe)} hast du schon fast genauso.`); if (p.proTragen) a.push(`Bei ${e.imMonat}-mal im Monat kostet einmal Tragen nach zwei Jahren ${eur(p.proTragen)}.`);
  $('f-urteil').innerHTML = a.map(x => x.replace(p.doppelt?.name || '\u0000', esc(p.doppelt?.name || ''))).join(' '); miss();
}
async function schliesseForm(behalten) {
  const e = entwurf, war = original; if (war && behalten === 'weg') { Z.teile = Z.teile.filter(t => t !== e); B.entferne(e.id); outfit = null; }
  else if (behalten) { e.name = (e.name || '').trim() || ARTEN[e.art].name; delete e.entwurf; if (!war) Z.teile.push(e); outfit = null; await B.nimm(e); } else if (!war) B.entferne(e.id);
  entwurf = original = null; sichere(); await raeume(); const da = behalten && behalten !== 'weg' ? e : null; if (da) waehle(da); setze(da ? (unten(e.art) ? 'unten' : 'stange') : zurueck === 'neu' ? 'stange' : zurueck);
}

// ---------- Eingaben ----------
document.addEventListener('click', async ev => {
  const b = ev.target.closest('button'); if (!b || !bereit && b.id !== 'oeffnen') return; const id = b.id;
  if (b.dataset.w) { const w = b.dataset.w; if (w === 'luecken') { const i = ob.findIndex(t => t.luecke); if (i < 0) return; if (modus !== 'stange') setze('stange'); springe(i); } else { if (w === 'stange' && modus === 'stange' && aktuell()?.luecke) springe(0); setze(w); } return; }
  if (b.dataset.t) return wechsle(b.dataset.t, 1);
  if (b.dataset.s === 'grad') { $('grade').hidden = !$('grade').hidden; $('grad').value = Z.ctx.grad; b.setAttribute('aria-expanded', !$('grade').hidden); return miss(); }
  if (b.dataset.s) { const s = b.dataset.s, k = Object.keys(s === 'anlass' ? ANLAESSE : LAUNEN); Z.ctx[s] = k[(k.indexOf(Z.ctx[s]) + 1) % k.length]; sichere(); schlageVor(fest); baueSchilder(); zeigeText(); $('satz').querySelector(`[data-s=${s}]`)?.focus({ preventScroll: true }); return; }
  const r = b.closest('.reihe')?.dataset.r; if (r) { entwurf[r] = b.dataset.v; if (r === 'art') { if (!original && entwurf.name === 'Chino') entwurf.name = $('f-name').value = ''; if (['boot', 'sneaker'].includes(entwurf.art) || (entwurf.muster === 'denim' && !['pants', 'shorts', 'jacket', 'shirt'].includes(entwurf.art))) entwurf.muster = 'uni'; entwurf.imMonat = ARTEN[entwurf.art].imMonat; $('f-monat').value = entwurf.imMonat; await raeume(entwurf); B.setze(unten(entwurf.art) ? 'unten' : 'stange'); } return formNeu(r === 'farbe'); }
  if (id === 'oeffnen') return auf(); if (id === 'marke') return setze('zu'); if (id === 'neu' || id === 'k-neu') return oeffneForm();
  const t = aktuell();
  if (id === 'k-dazu') { modus = 'boden'; schlageVor({ [stil.slotVon(t)]: t }); modus = 'stange'; return setze('boden'); }
  if (id === 'k-aendern' || id === 'k-pruefen') return oeffneForm(t); if (id === 'k-ebene') return setze(modus === 'unten' ? 'stange' : 'unten');
  if (id === 'k-anziehen') return setze('figur'); if (id === 'k-ablegen') return setze('boden');
  if (id === 'k-anderes') { platz++; schlageVor(fest, true); baueSchilder(); return zeigeText(); }
  if (id === 'k-tragen') { eingetragen = stil.teile(outfit).map(x => [x, x.getragen, x.vorTagen]); for (const x of stil.teile(outfit)) { x.getragen++; x.vorTagen = 0; } sichere(); return zeigeText(); }
  if (id === 'k-zurueck') { for (const [x, g, v] of eingetragen) { x.getragen = g; x.vorTagen = v; } eingetragen = null; sichere(); return zeigeText(); }
  if (id === 'k-aufhaengen' || id === 'k-speichern') return schliesseForm(true); if (id === 'k-abbrechen') return schliesseForm(false); if (id === 'k-weg') return schliesseForm('weg');
});
$('grad').addEventListener('input', e => { Z.ctx.grad = +e.target.value; $('satz').querySelector('[data-s=grad]').textContent = `${Z.ctx.grad} Grad`; });
$('grad').addEventListener('change', () => { sichere(); schlageVor(fest); baueSchilder(); const o = !$('grade').hidden; zeigeText(); $('grade').hidden = !o; });
$('form').addEventListener('submit', e => e.preventDefault());
$('form').addEventListener('input', e => { const i = e.target.id, v = e.target.value; if (i === 'f-name') entwurf.name = v; if (i === 'f-preis') { entwurf.preis = Math.max(0, parseFloat(v.replace(',', '.')) || 0); formNeu(); } if (i === 'f-monat') { entwurf.imMonat = Math.min(31, Math.max(1, parseInt(v) || 1)); formNeu(); } if (i === 'f-eigen') { entwurf.farbe = v; formNeu(true); } });

function springe(i) { const l = reihe(), n = Math.min(l.length - 1, Math.max(0, i)); if (modus === 'unten') B.f2z = n; else B.fz = n; B.wach = 1; nachSprung(); }
let letzte = null; function nachSprung() { const t = aktuell(); if (t === letzte) return; letzte = t; markiere(); baueWege(); zeigeText(); }
function auf() { if (!bereit) return; B.offenZ = 1; letzte = null; setze('stange'); }

let zug = null;
$('raum').addEventListener('pointerdown', e => { if (zug || modus === 'neu') return; $('raum').setPointerCapture(e.pointerId); const r = $('raum').getBoundingClientRect(); zug = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, t: e.timeStamp, v: 0, weit: 0, f: B.f, f2: B.f2, o: B.offen, slot: modus === 'boden' && outfit ? B.triff(e.clientX - r.left, e.clientY - r.top) : null }; if (modus !== 'boden') B.greift = true; B.wach = 1; });
$('raum').addEventListener('pointermove', e => {
  if (!zug || e.pointerId !== zug.id) return; const dx = e.clientX - zug.x, dy = e.clientY - zug.y, dt = Math.max(1, e.timeStamp - zug.t); zug.v = .7 * zug.v + .3 * (e.clientX - zug.lx) / dt; zug.weit = Math.max(zug.weit, Math.hypot(dx, dy)); const step = e.clientX - zug.lx; zug.lx = e.clientX; zug.t = e.timeStamp;
  if (modus === 'zu') { if (!bereit) return; B.offen = Math.min(1, Math.max(0, zug.o + Math.hypot(dx, dy) / (Math.min(innerWidth, innerHeight) * .62))); B.offenZ = B.offen; }
  if (modus === 'stange') { B.f = weich(zug.f + dx / 50, ob.length - 1); B.fz = Math.round(Math.min(ob.length - 1, Math.max(0, B.f))); nachSprung(); }
  if (modus === 'unten') { B.f2 = weich(zug.f2 + dx / 150, un.length - 1); B.f2z = Math.round(Math.min(un.length - 1, Math.max(0, B.f2))); nachSprung(); }
  if (modus === 'figur') { B.dreh += step * .0095; B.drehV = zug.v * 9.5; }
  if (modus === 'boden' && zug.slot) { const t = B.teile.get(outfit[zug.slot].id); if (t && !t.flug) { t.zieh = dx * B.meterProPixel(); B.wach = 1; } }
});
const weich = (x, m) => x < 0 ? x * .3 : x > m ? m + (x - m) * .3 : x;
function los(e) {
  if (!zug || e.pointerId !== zug.id) return; const z = zug, dx = e.clientX - z.x, dy = e.clientY - z.y, tipp = z.weit < 7; zug = null; B.greift = false; B.wach = 1;
  if (modus === 'zu') { if (tipp || B.offen > .2) auf(); else B.offenZ = 0; return; }
  if (modus === 'stange' || modus === 'unten') {
    if (tipp) { const r = (e.clientX - innerWidth * B.seite) / innerWidth; if (Math.abs(r) > .2) springe(stelle() + (r < 0 ? 1 : -1)); else if (!aktuell()?.luecke) $('k-dazu')?.click(); return; }
    if (Math.abs(dy) > 70 && Math.abs(dy) > Math.abs(dx) * 1.6) { if (dy < 0 && modus === 'stange') return setze('unten'); if (dy > 0 && modus === 'unten') return setze('stange'); }
    springe(Math.round((modus === 'unten' ? B.f2 + z.v * .9 : B.f + z.v * 3.2)));
  }
  if (modus === 'boden' && z.slot) { const t = B.teile.get(outfit[z.slot].id); if (tipp || Math.abs(dx) > 46) wechsle(z.slot, dx < 0 ? -1 : 1); else if (t) { t.wo = 'zurueck'; B.zeige(outfit, 'boden', false); } }
}
$('raum').addEventListener('pointerup', los); $('raum').addEventListener('pointercancel', los);
{ let an = false; const L = $('leiste'), g = e => { const r = L.getBoundingClientRect(); springe(Math.floor((e.clientX - r.left - 4) / (r.width - 8) * reihe().length)); }; L.addEventListener('pointerdown', e => { an = true; L.setPointerCapture(e.pointerId); g(e); }); L.addEventListener('pointermove', e => an && g(e)); L.addEventListener('pointerup', () => an = false); L.addEventListener('pointercancel', () => an = false); }
$('raum').addEventListener('wheel', e => { if (modus !== 'stange' && modus !== 'unten') return; e.preventDefault(); rad += e.deltaX + e.deltaY; if (Math.abs(rad) > 40) { springe(stelle() + Math.sign(rad)); rad = 0; } }, { passive: false }); let rad = 0;
addEventListener('keydown', e => { if (e.target.matches('input')) return; const r = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (modus === 'zu' && (e.key === 'Enter' || e.key === ' ') && e.target === document.body) return auf(); if (e.key === 'Escape') { if (modus === 'neu') return schliesseForm(original ? true : false); if (modus !== 'zu') return setze('zu'); } if (!r) return; if (modus === 'stange' || modus === 'unten') { e.preventDefault(); springe(stelle() + (e.target === $('leiste') ? -r : r)); } if (modus === 'figur') { B.drehV = -r * 2.2; B.wach = 1; } });
addEventListener('resize', miss);
// Export der Teileliste als Tabelle
addEventListener('claude:export', e => e.detail?.setRows?.('#leiste', Z.teile.map(t => ({ Teil: t.name, Farbe: farbName(t.farbe), Stoff: STOFFNAME[t.stoff], Getragen: t.getragen, Preis: t.preis }))));

// ---------- Start ----------
(async () => {
  setze('zu'); B.start(); const arten = [...new Set(Z.teile.map(t => t.art))]; let n = 0; const alle = arten.length + 1, zaehl = () => $('hinweis').textContent = `Kleidung wird eingeräumt, ${Math.round(++n / alle * 100)} %`; const { ladeForm } = await import('./stoff.js');
  try { await Promise.all([B.ladeKoerper().then(zaehl), ...arten.map(a => ladeForm(a, './').then(zaehl))]); await raeume(); bereit = true; $('hinweis').textContent = 'Zieh den Schrank auf'; B.wach = 1; window.fertig = 1;
    // Ein halb ausgefülltes neues Teil übersteht das Neuladen bei einer neuen Version
    const hot = window.claude?.hot; hot?.snapshot?.(() => modus === 'neu' && !original ? { entwurf } : {}); const d = await Promise.race([new Promise(r => hot?.ready ? hot.ready(r) : r(hot?.data)), new Promise(r => setTimeout(r, 400))]); if (d?.entwurf) { B.offenZ = 1; await oeffneForm(null, d.entwurf); } }
  catch (e) { $('hinweis').textContent = 'Die Kleidung konnte nicht geladen werden. Lade die Seite neu.'; console.error(e); }
})();
