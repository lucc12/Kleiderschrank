// Outfit-Bewertung und Kaufberatung. Reine Funktionen ohne Oberfläche, damit sie sich einzeln testen lassen.
import { hexLch, winkel, abstand, KARTE, farbName } from './farbe.js';
import { ARTEN, ANLAESSE } from './daten.js';

const glocke = (x, s) => Math.exp(-.5 * (x / s) ** 2);
const merk = new Map();
const lch = f => merk.get(f) || (merk.set(f, hexLch(f)), merk.get(f));
export const slotVon = t => ARTEN[t.art].slot;
export const SLOTS = ['oben', 'jacke', 'hose', 'schuh', 'kopf'];
export const teile = o => SLOTS.map(s => o[s]).filter(Boolean);
export const schluessel = o => SLOTS.map(s => o[s]?.id || '-').join('|');

// Neutral sind unbunte Farben, Denim, Navy und gedeckte Erdtöne: Sie lassen sich praktisch frei kombinieren.
export function neutral(t) {
  const c = lch(t.farbe);
  return c.C < .035 || t.muster === 'denim' || (c.L < .33 && c.C < .06) || (c.L < .4 && c.h > 30 && c.h < 110 && c.C < .07) || (c.h > 50 && c.h < 105 && c.C < .065);
}
const FLAECHE = { oben: 1, jacke: 1, hose: .9, schuh: .35, kopf: .4 };

export function farbe(o) {
  const ts = teile(o), bunt = ts.filter(t => !neutral(t));
  let p = 1, art = 'neutral', paar = null;
  if (bunt.length === 1) { p = 1; art = 'akzent'; paar = [bunt[0]]; }
  if (bunt.length > 1) {
    let sum = 0, g = 0, min = 2;
    for (let i = 0; i < bunt.length; i++) for (let j = i + 1; j < bunt.length; j++) {
      const a = lch(bunt[i].farbe), b = lch(bunt[j].farbe), d = winkel(a.h, b.h);
      const w = Math.min(FLAECHE[slotVon(bunt[i])], FLAECHE[slotVon(bunt[j])]);
      let q, k;
      if (d < 28) { q = 1; k = 'ton'; } else if (d < 62) { q = .84; k = 'nachbar'; } else if (d < 135) { q = .42; k = 'streit'; } else { q = .8; k = 'gegen'; }
      if (a.C > .1 && b.C > .1 && k !== 'ton') q -= .12;
      sum += q * w; g += w;
      if (q < min) { min = q; art = k; paar = [bunt[i], bunt[j]]; }
    }
    p = .6 * sum / g + .4 * min;
    if (bunt.length > 2) p -= .1 * (bunt.length - 2);
  }
  return { p: Math.max(0, p), art, paar, bunt: bunt.length };
}
export function helligkeit(o) {
  const a = lch((o.jacke || o.oben).farbe).L, b = lch(o.hose.farbe).L, d = Math.abs(a - b);
  const gleich = winkel(lch((o.jacke || o.oben).farbe).h, lch(o.hose.farbe).h) < 30 || (neutral(o.jacke || o.oben) && neutral(o.hose));
  const p = d > .2 ? 1 : d < .07 ? (gleich ? .82 : .6) : .72 + (d - .07) * 2.1;
  let innen = 1;
  if (o.jacke) innen = Math.abs(lch(o.jacke.farbe).L - lch(o.oben.farbe).L) > .1 ? 1 : .8;
  return { p: p * innen, d };
}
const formVon = t => ARTEN[t.art].form + (t.stoff === 'denim' ? -.6 : 0) + (t.stoff === 'twill' ? .8 : 0) + (t.stoff === 'flanell' ? -1.8 : 0);
export function form(o) {
  const f = teile(o).map(formVon), m = f.reduce((a, b) => a + b) / f.length;
  const s = Math.sqrt(f.reduce((a, b) => a + (b - m) ** 2, 0) / f.length);
  return { p: glocke(Math.max(0, s - .9), 1.1), mittel: m };
}
export const muster = o => { const n = teile(o).filter(t => ['streifen', 'karo'].includes(t.muster)).length; return n > 1 ? .45 : 1; };
export const waerme = o => teile(o).reduce((a, t) => a + ARTEN[t.art].waerme, 0);
export const bedarf = grad => Math.min(10.2, Math.max(1.5, 1.7 + (24 - grad) * .36));

// Stilwert ohne Wetter und Anlass, 0..1
export function stil(o) {
  const f = farbe(o), h = helligkeit(o), r = form(o);
  return f.p ** 1.0 * h.p ** .7 * r.p ** .7 * muster(o);
}
export function bewerte(o, ctx) {
  const f = farbe(o), h = helligkeit(o), r = form(o), an = ANLAESSE[ctx.anlass], ts = teile(o);
  const wd = waerme(o) - bedarf(ctx.grad), w = glocke(wd, wd > 0 ? 1.9 : 1.5);
  const rob = ts.reduce((a, t) => a + ARTEN[t.art].robust, 0) / ts.length;
  const a = glocke(r.mittel - an.form, 1.5) * (an.robust > .8 ? .35 + .65 * Math.min(1, rob / .72) : 1);
  const l = ctx.laune === 'mutig' ? (f.bunt === 0 ? .62 : f.art === 'gegen' || f.art === 'nachbar' ? 1.08 : f.art === 'ton' ? 1 : .94) : (f.bunt === 0 ? 1.04 : f.bunt === 1 ? 1 : f.art === 'ton' ? 1 : .84);
  const alt = ts.map(t => t.vorTagen == null ? 30 : Math.min(30, t.vorTagen)), fr = .9 + .1 * Math.min(1, alt.reduce((x, y) => x + y) / alt.length / 10);
  const p = stil(o) ** .8 * w ** .9 * a ** .6 * l * fr;
  return { p: Math.min(1, p), farbe: f, hell: h, form: r, warm: w, warmDiff: wd, anlass: a };
}
const mitArtikel = { tee: 'das T-Shirt', shirt: 'das Hemd', knit: 'der Strick', hoodie: 'der Hoodie', jacket: 'die Jacke', pants: 'die Hose', shorts: 'die Shorts', sneaker: 'die Sneaker', boot: 'die Boots', beanie: 'die Mütze' };
export const der = t => mitArtikel[t.art];
const gross = s => s[0].toUpperCase() + s.slice(1);
const plural = t => ['shorts', 'sneaker', 'boot'].includes(t.art);

export function urteil(p) { return p > .8 ? 'Passt sehr gut' : p > .64 ? 'Passt gut' : p > .48 ? 'Geht in Ordnung' : p > .3 ? 'Passt nur bedingt' : 'Passt eher nicht'; }
export function begruende(o, b, ctx) {
  const s = [], [x, y] = b.farbe.paar || [];
  if (b.farbe.art === 'neutral') s.push('Alle Farben sind neutral und kombinieren sich von selbst.');
  if (b.farbe.art === 'akzent') s.push(`${gross(der(x))} in ${farbName(x.farbe)} ${plural(x) ? 'sind' : 'ist'} der einzige Farbakzent, der Rest bleibt neutral.`);
  if (b.farbe.art === 'ton') s.push(`${gross(der(x))} und ${der(y)} gehören zur selben Farbfamilie.`);
  if (b.farbe.art === 'nachbar') s.push(`${farbName(x.farbe)} und ${farbName(y.farbe)} sind Nachbarfarben, das wirkt warm und stimmig.`);
  if (b.farbe.art === 'gegen') s.push(`${farbName(x.farbe)} gegen ${farbName(y.farbe)}: ein klarer Komplementärkontrast.`);
  if (b.farbe.art === 'streit') s.push(`${farbName(x.farbe)} und ${farbName(y.farbe)} konkurrieren, tausche eins davon gegen etwas Neutrales.`);
  if (muster(o) < 1) s.push('Zwei Muster gleichzeitig wirken unruhig.');
  if (b.hell.p < .75) s.push('Oben und unten sind fast gleich hell, etwas mehr Kontrast würde helfen.');
  if (b.warmDiff < -1.6) s.push(`Für ${ctx.grad} Grad ist das zu dünn.`);
  else if (b.warmDiff > 2.2) s.push(`Für ${ctx.grad} Grad ist das zu warm.`);
  else s.push(`Die Schichten passen zu ${ctx.grad} Grad.`);
  if (b.anlass < .55) s.push(`Für ${ANLAESSE[ctx.anlass].name} ist es ${b.form.mittel > ANLAESSE[ctx.anlass].form ? 'etwas zu fein' : 'etwas zu leger'}.`);
  return s;
}

const nach = (liste, s) => liste.filter(t => slotVon(t) === s);
export function* alle(liste, fest = {}) {
  const S = s => fest[s] ? [fest[s]] : nach(liste, s), ob = S('oben'), ho = S('hose'), sc = S('schuh');
  const ja = fest.jacke ? [fest.jacke] : [null, ...nach(liste, 'jacke')], ko = fest.kopf ? [fest.kopf] : [null, ...nach(liste, 'kopf')];
  for (const oben of ob) for (const hose of ho) for (const schuh of sc) for (const jacke of ja) for (const kopf of ko) {
    if (hose.art === 'shorts' && (kopf || schuh.art === 'boot')) continue;
    yield { oben, hose, schuh, jacke, kopf };
  }
}
export function rangliste(liste, ctx, fest = {}, n = 24) {
  const r = [];
  for (const o of alle(liste, fest)) r.push({ o, b: bewerte(o, ctx) });
  r.sort((a, b) => b.b.p - a.b.p);
  // Vielfalt: dasselbe Oberteil darf nicht die ersten Plätze füllen
  const z = {}, aus = [];
  for (const e of r) { const k = e.o.oben.id + e.o.hose.id; if ((z[k] = (z[k] || 0) + 1) <= 1) aus.push(e); if (aus.length >= n) break; }
  return aus;
}
// Alternativen für einen Platz im Outfit, beste zuerst
export function tausch(liste, ctx, o, slot) {
  const k = nach(liste, slot).map(t => ({ ...o, [slot]: t }));
  if (slot === 'jacke' || slot === 'kopf') k.push({ ...o, [slot]: null });
  return k.map(q => ({ o: q, b: bewerte(q, ctx) })).sort((a, b) => b.b.p - a.b.p);
}

export const GUT = .74;
// Gute Kombinationen aus Oberteil, Hose, Schuhen und optional Jacke (Mützen zählen nicht mit)
export function guteOutfits(liste, fest = {}) {
  let n = 0; const l = liste.filter(t => slotVon(t) !== 'kopf');
  for (const o of alle(l, fest)) if (stil(o) >= GUT) n++;
  return n;
}
export function pruefe(liste, t, imMonat = ARTEN[t.art].imMonat) {
  const s = slotVon(t), neu = s === 'kopf' ? null : guteOutfits(liste.filter(x => x.id !== t.id), { [s]: t });
  const gleiche = liste.filter(x => x.art === t.art && x.id !== t.id).map(x => ({ t: x, d: abstand(x.farbe, t.farbe) + (x.muster !== t.muster && [x.muster, t.muster].some(m => ['streifen', 'karo'].includes(m)) ? .12 : 0) })).sort((a, b) => a.d - b.d);
  const partner = {};
  for (const p of ['oben', 'hose', 'jacke']) if (p !== s && s !== 'kopf') {
    const l = nach(liste, p); partner[p] = [l.filter(x => { for (const o of alle(liste.filter(q => slotVon(q) !== 'kopf'), { [s]: t, [p]: x })) if (stil(o) >= GUT) return true; return false; }).length, l.length];
  }
  return { neu, doppelt: gleiche[0]?.d < .075 ? gleiche[0].t : null, partner, proTragen: t.preis > 0 ? t.preis / (imMonat * 24) : null };
}
const ERLAUBT = {
  jacket: ['Grau', 'Anthrazit', 'Schwarz', 'Sand', 'Khaki', 'Oliv', 'Navy', 'Kobalt', 'Bordeaux'],
  pants: ['Ecru', 'Hellgrau', 'Grau', 'Anthrazit', 'Schwarz', 'Sand', 'Khaki', 'Dunkelbraun', 'Oliv', 'Navy'],
  boot: ['Schwarz', 'Dunkelbraun', 'Tabak', 'Sand'], sneaker: ['Weiß', 'Schwarz', 'Grau', 'Sand', 'Navy'],
};
export function luecken(liste, n = 3) {
  const k = [];
  for (const art of ['jacket', 'pants', 'knit', 'shirt', 'tee', 'boot', 'sneaker', 'hoodie']) {
    if (!['oben', 'hose', 'schuh'].every(s => s === ARTEN[art].slot || nach(liste, s).length)) continue;
    for (const [fn, farbe] of KARTE) {
      if (ERLAUBT[art] && !ERLAUBT[art].includes(fn)) continue;
      const t = { id: `luecke-${art}`, art, name: art === 'pants' ? 'Chino' : ARTEN[art].name, farbe, farbe2: '#cfc8b8', muster: 'uni', stoff: art === 'pants' ? 'twill' : ARTEN[art].stoff, preis: 0, luecke: true };
      const p = pruefe(liste, t); if (p.doppelt) continue;
      // Seltene Arten und Abstand zu vorhandenen Farben zählen mit, sonst gewinnt immer Schwarz
      const eigene = liste.filter(x => x.art === art), nah = Math.min(.5, ...eigene.map(x => abstand(x.farbe, farbe)));
      k.push({ t, p, wert: p.neu * (.6 + nah * 1.6) / (1 + .25 * eigene.length) });
    }
  }
  k.sort((a, b) => b.wert - a.wert);
  const aus = [], a = new Set(), f = [];
  for (const e of k) { if (a.has(ARTEN[e.t.art].slot) || f.some(x => abstand(x, e.t.farbe) < .12)) continue; a.add(ARTEN[e.t.art].slot); f.push(e.t.farbe); aus.push(e); if (aus.length === n) break; }
  return aus;
}
