// Farbrechnung im OKLCH-Raum: Abstände und Winkel entsprechen dort ungefähr der Wahrnehmung.
export const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const gam = v => v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055;

export function hexLab(hex) {
  const [r, g, b] = hexRgb(hex).map(lin);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .808675766 * s];
}
export function hexLch(hex) {
  const [L, a, b] = hexLab(hex);
  return { L, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 };
}
export function lchRgb(L, C, h) {
  for (let c = C; ; c -= .004) {
    const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180);
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    const o = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
    if (c <= 0 || o.every(v => v > -.0005 && v < 1.0005)) return o.map(v => gam(Math.min(1, Math.max(0, v))));
  }
}
export const rgbHex = c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
export const lchHex = (L, C, h) => rgbHex(lchRgb(L, C, h));
export const winkel = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
export function abstand(a, b) { const p = hexLab(a), q = hexLab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
export function kontrast(a, b) { const y = h => { const [r, g, c] = hexRgb(h).map(lin); return .2126 * r + .7152 * g + .0722 * c; }; const p = y(a), q = y(b); return (Math.max(p, q) + .05) / (Math.min(p, q) + .05); }

// Farbkarte: Namen für die Auswahl und zum Benennen eigener Farben
export const KARTE = [
  ['Weiß', '#f1f0eb'], ['Ecru', '#e2d9c5'], ['Hellgrau', '#b9bab8'], ['Grau', '#7d7f80'], ['Anthrazit', '#3b3d40'], ['Schwarz', '#1b1b1d'],
  ['Sand', '#c4ae88'], ['Khaki', '#8d8260'], ['Tabak', '#8a5a34'], ['Dunkelbraun', '#4a3226'], ['Oliv', '#565a38'], ['Moosgrün', '#3f5a45'],
  ['Flaschengrün', '#1f3d33'], ['Salbei', '#93a68f'], ['Hellblau', '#a9c3dc'], ['Indigo', '#2b3a57'], ['Navy', '#1f2940'], ['Kobalt', '#2c4fa3'],
  ['Bordeaux', '#5f1f2c'], ['Ziegelrot', '#a8432f'], ['Rost', '#b8622d'], ['Senf', '#c79a3a'], ['Altrosa', '#c6929a'], ['Flieder', '#9f93bd'],
];
export const farbName = hex => (hexLch(hex).C < .022 ? KARTE.filter(k => hexLch(k[1]).C < .022) : KARTE).reduce((b, k) => { const d = abstand(hex, k[1]); return d < b[0] ? [d, k[0]] : b; }, [9, ''])[1];
