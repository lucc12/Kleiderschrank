// Aufruf: node test/stil.test.mjs
import assert from 'node:assert/strict';
import { BEISPIEL as B } from '../js/daten.js';
import * as S from '../js/stil.js';
import { hexLch, lchHex, farbName, kontrast } from '../js/farbe.js';
const T = Object.fromEntries(B.map(t => [t.id, t])), ctx = (anlass, grad, laune = 'ruhig') => ({ anlass, grad, laune });

for (const h of ['#8a5a34', '#2c4fa3', '#f1f0eb', '#1b1b1d']) { const c = hexLch(h); assert.ok(Math.abs(hexLch(lchHex(c.L, c.C, c.h)).L - c.L) < .01, 'Farbumrechnung hin und zurück'); }
assert.equal(farbName('#a9aaa8'), 'Hellgrau'); assert.ok(kontrast('#000000', '#ffffff') > 20.9);

const kalt = S.rangliste(B, ctx('uni', 0))[0].o, warm = S.rangliste(B, ctx('stadt', 30))[0].o;
assert.ok(kalt.jacke, 'bei 0 Grad gehört eine Jacke dazu'); assert.equal(warm.hose.art, 'shorts'); assert.ok(!warm.jacke && !warm.kopf);
const fest = S.rangliste(B, ctx('uni', 8), { oben: T.b08 }); assert.ok(fest.length && fest.every(e => e.o.oben === T.b08), 'gewähltes Teil bleibt im Outfit');
const r = S.rangliste(B, ctx('uni', 8)); assert.ok(r.every((e, i) => !i || e.b.p <= r[i - 1].b.p), 'Rangliste ist sortiert');
const zwei = { oben: T.b08, hose: { ...T.b14, muster: 'karo' }, schuh: T.b16, jacke: null, kopf: null }; assert.ok(S.stil(zwei) < S.stil({ ...zwei, hose: T.b14 }), 'zwei Muster werden schlechter bewertet');

const vorher = S.guteOutfits(B), neu = { id: 'x', art: 'pants', name: 'Chino', farbe: '#8d8260', farbe2: '#fff', muster: 'uni', stoff: 'twill', preis: 60 }, p = S.pruefe(B, neu);
assert.equal(S.guteOutfits([...B, neu]) - vorher, p.neu, 'gezählte neue Kombinationen stimmen mit der Vollzählung überein');
assert.equal(S.pruefe(B, { ...T.b11, id: 'y' }).doppelt?.id, 'b11', 'Dublette wird erkannt');
assert.equal(S.pruefe(B, neu, 5).proTragen, 60 / 120);
const l = S.luecken(B); assert.equal(l.length, 3); assert.equal(new Set(l.map(x => S.slotVon(x.t))).size, 3, 'Vorschläge verteilen sich auf verschiedene Plätze');
console.log(`Alle Prüfungen bestanden. ${vorher} gute Kombinationen im Beispielschrank, Vorschläge: ${l.map(x => `${x.t.name} in ${farbName(x.t.farbe)} (+${x.p.neu})`).join(', ')}`);
