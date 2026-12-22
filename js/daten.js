// Arten von Kleidungsstücken. waerme in willkürlichen Punkten (Heuristik), form 0 = sportlich bis 10 = förmlich, robust 0..1
export const ARTEN = {
  tee:     { name: 'T-Shirt',  slot: 'oben',  waerme: 1.0, form: 2.5, robust: .5, stoff: 'jersey',  imMonat: 4 },
  shirt:   { name: 'Hemd',     slot: 'oben',  waerme: 1.7, form: 6.0, robust: .4, stoff: 'oxford',  imMonat: 3 },
  knit:    { name: 'Strickpullover', slot: 'oben', waerme: 3.6, form: 5.0, robust: .3, stoff: 'strick', imMonat: 4 },
  hoodie:  { name: 'Hoodie',   slot: 'oben',  waerme: 3.4, form: 1.5, robust: .7, stoff: 'fleece',  imMonat: 5 },
  jacket:  { name: 'Jacke',    slot: 'jacke', waerme: 3.2, form: 3.5, robust: .9, stoff: 'canvas',  imMonat: 8 },
  pants:   { name: 'Hose',     slot: 'hose',  waerme: 1.7, form: 3.8, robust: .8, stoff: 'canvas',  imMonat: 7 },
  shorts:  { name: 'Shorts',   slot: 'hose',  waerme: .3,  form: 1.5, robust: .5, stoff: 'canvas',  imMonat: 3 },
  sneaker: { name: 'Sneaker',  slot: 'schuh', waerme: .4,  form: 2.5, robust: .4, stoff: 'leder',   imMonat: 10 },
  boot:    { name: 'Chelsea Boots', slot: 'schuh', waerme: .9, form: 5.0, robust: .8, stoff: 'leder', imMonat: 8 },
  beanie:  { name: 'Mütze',    slot: 'kopf',  waerme: .9,  form: 1.8, robust: .8, stoff: 'rippe',   imMonat: 6 },
};
export const MUSTER = { uni: 'einfarbig', streifen: 'gestreift', karo: 'kariert', melange: 'meliert', denim: 'Denim' };
export const STOFFNAME = { jersey: 'Jersey', oxford: 'Oxford', strick: 'Grobstrick', fleece: 'Sweat', canvas: 'Baumwoll-Canvas', denim: 'Denim', leder: 'Leder', rippe: 'Rippstrick', flanell: 'Flanell', twill: 'Twill' };
export const unten = art => ['schuh', 'kopf'].includes(ARTEN[art].slot);

// Beispielschrank
const T = (id, art, name, farbe, x = {}) => ({ id, art, name, farbe, farbe2: '#f1f0eb', muster: 'uni', stoff: ARTEN[art].stoff, preis: 0, getragen: 0, vorTagen: null, beispiel: true, ...x });
export const BEISPIEL = [
  T('b01', 'jacket', 'Arbeitsjacke', '#8a5a34', { preis: 119, getragen: 41, vorTagen: 3, farbe2: '#2f2118' }),
  T('b02', 'jacket', 'Overshirt', '#2f4538', { stoff: 'twill', preis: 85, getragen: 18, vorTagen: 9, farbe2: '#17211b' }),
  T('b03', 'hoodie', 'Hoodie', '#a9aaa8', { muster: 'melange', preis: 60, getragen: 52, vorTagen: 2, farbe2: '#f1f0eb' }),
  T('b04', 'hoodie', 'Hoodie', '#5f1f2c', { preis: 55, getragen: 23, vorTagen: 12, farbe2: '#e9d9cf' }),
  T('b05', 'knit', 'Strickpullover', '#e2d9c5', { preis: 79, getragen: 14, vorTagen: 6 }),
  T('b06', 'knit', 'Strickpullover', '#c7892f', { preis: 65, getragen: 7, vorTagen: 21 }),
  T('b07', 'shirt', 'Oxfordhemd', '#a9c3dc', { preis: 49, getragen: 16, vorTagen: 15 }),
  T('b08', 'shirt', 'Flanellhemd', '#8e2f2a', { muster: 'karo', stoff: 'flanell', farbe2: '#20232a', preis: 45, getragen: 20, vorTagen: 8 }),
  T('b09', 'tee', 'T-Shirt', '#f1f0eb', { preis: 20, getragen: 48, vorTagen: 1 }),
  T('b10', 'tee', 'Streifenshirt', '#eeeae0', { muster: 'streifen', farbe2: '#1f2940', preis: 29, getragen: 25, vorTagen: 5 }),
  T('b11', 'tee', 'T-Shirt', '#1b1b1d', { preis: 20, getragen: 44, vorTagen: 4 }),
  T('b12', 'pants', 'Jeans', '#2b3a57', { muster: 'denim', stoff: 'denim', farbe2: '#c58a3e', preis: 89, getragen: 73, vorTagen: 1 }),
  T('b13', 'pants', 'Jeans', '#26272a', { muster: 'denim', stoff: 'denim', farbe2: '#4b4c50', preis: 79, getragen: 38, vorTagen: 5 }),
  T('b14', 'pants', 'Chino', '#c4ae88', { stoff: 'twill', farbe2: '#b39c74', preis: 59, getragen: 19, vorTagen: 10 }),
  T('b15', 'shorts', 'Shorts', '#565a38', { stoff: 'twill', farbe2: '#494d2f', preis: 35, getragen: 12, vorTagen: 96 }),
  T('b16', 'sneaker', 'Sneaker', '#f1f0eb', { farbe2: '#2f6b4f', preis: 95, getragen: 88, vorTagen: 1 }),
  T('b17', 'boot', 'Chelsea Boots', '#4a3226', { farbe2: '#1d1713', preis: 149, getragen: 31, vorTagen: 6 }),
  T('b18', 'sneaker', 'Sneaker', '#262a33', { farbe2: '#b8622d', preis: 80, getragen: 27, vorTagen: 14 }),
  T('b19', 'beanie', 'Mütze', '#b8622d', { preis: 18, getragen: 22, vorTagen: 4 }),
];
export const ANLAESSE = {
  uni:       { name: 'die Uni',      form: 3.2, robust: .4 },
  stadt:     { name: 'die Stadt',    form: 3.8, robust: .3 },
  baustelle: { name: 'die Baustelle', form: 2.0, robust: .95 },
  abend:     { name: 'den Abend',    form: 5.6, robust: .2 },
};
export const LAUNEN = { ruhig: 'eher ruhig', mutig: 'gern mutig' };
