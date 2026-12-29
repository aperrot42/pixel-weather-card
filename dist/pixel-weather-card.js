/*
 * Pixel Weather Card
 * Animated pixel-art weather backdrop for Home Assistant dashboards, with an
 * optional pixel dog.
 *
 * Sections, in order: strings, pixel text, pets, themes, weather scene,
 * weather sources, capability tiers, the card, style, embedded font, the
 * editor, pixel controls, registration. Everything before the card is data
 * and pure functions; only
 * the card touches the page and Home Assistant. See docs/adr.
 *
 * One hand-written file, no build step, no external font or image.
 * Plain custom element with a shadow root. Conservative on purpose: no syntax
 * newer than ES2020, and every newer CSS feature has a fallback, so that it
 * runs in old Android WebViews (tested target: Chrome 101).
 *
 * Layers, back to front (inside the card):
 *   .stage    the weather scene and the dog, drawn on a design grid and
 *             scaled to the card. Never takes a touch (pointer-events: none).
 *   .fg       the optional overlay (clock, condition, temperature, never takes
 *             a touch either) and the optional child cards, which DO take
 *             touches.
 *
 * Capability tiers (see README): full, reduced, static. Chosen at runtime,
 * overridden by the "performance" option.
 *
 * MIT licence, see LICENSE.
 *
 * Everything sits in one function scope, so that nothing leaks into the
 * page's global scope when Home Assistant loads the file as a classic
 * script (resource type "js") next to other cards.
 */

(() => {
'use strict';

const PWC_VERSION = '0.6.1';
const PWC_TAG = 'pixel-weather-card';
const PWC_EDITOR_TAG = 'pixel-weather-card-editor';

const KO = new Set(['unavailable', 'unknown', '', undefined, null]);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const mq = (q) => (window.matchMedia ? window.matchMedia(q) : null);
const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
// Colours. hexToRgb accepts #rgb and #rrggbb only; cssColor accepts what is
// safe to write into markup.
const hexToRgb = (v) => {
  const m = String(v === undefined || v === null ? '' : v).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
};
const rgbToHex = (rgb) => `#${rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;
const luminance = (rgb) => {
  const lin = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
};
const cssColor = (v) => {
  const s = String(v === undefined || v === null ? '' : v).trim();
  return /^(#[0-9a-f]{3,8}|[a-z]{3,20}|(rgb|hsl)a?\([0-9.,%\s/]+\)|var\(--[a-z0-9_-]+(\s*,\s*[#a-z0-9.,%\s/()-]+)?\))$/i.test(s) ? s : null;
};
// A small deterministic random, so that shapes stay in place between redraws.
const rnd = (i) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// ------------------------------------------------------------ languages
// English is the fallback. Weather words come from Home Assistant's own
// translations first (hass.localize); these tables are used only when that
// gives nothing.
const STRINGS = {
  en: {
    cond: {
      'clear-night': 'Clear night', cloudy: 'Cloudy', exceptional: 'Exceptional', fog: 'Fog', hail: 'Hail',
      lightning: 'Lightning', 'lightning-rainy': 'Lightning and rain', partlycloudy: 'Partly cloudy', pouring: 'Pouring',
      rainy: 'Rainy', snowy: 'Snowy', 'snowy-rainy': 'Snowy and rainy', sunny: 'Sunny', windy: 'Windy',
      'windy-variant': 'Windy and cloudy', unavailable: 'Unavailable', unknown: 'Unknown',
    },
    missing: 'Weather entity not found',
    nosource: 'No weather source: set "entity", or "source: open-meteo"',
    nocards: 'Child cards need Home Assistant (card helpers not available).',
    more: 'More options',
    yamlOnly: 'Child cards (cards:), custom pet colours (pet_colors:) and condition_map: are set in the YAML editor.',
    label: {
      source: 'Weather source', entity: 'Weather entity (empty: found automatically)',
      temperature_entity: 'Temperature sensor (optional)', sun_entity: 'Sun entity (day and night)',
      height: 'Height (for example 240px, or full)', show_clock: 'Show the clock',
      show_condition: 'Show the condition', show_temperature: 'Show the temperature',
      pet: 'Pet', pet_size: 'Pet size', pet_color: 'Pet colours',
      theme: 'Theme', background_color: 'Background colour (for example #102030)',
      font: 'Font of the weather word', text_size: 'Text size',
      weather_strength: 'Weather strength', performance: 'Animation',
    },
    helper: {
      height: 'Ignored in a panel view, where the card fills the screen.',
      source: 'Open-Meteo is free and needs no key. The card sends your home\u2019s rounded coordinates to api.open-meteo.com.',
      background_color: 'Empty: the theme\u2019s own ground. With a hex colour the weather tones follow it.',
    },
    opt: {
      subtle: 'Subtle', normal: 'Normal', strong: 'Strong', auto: 'Automatic', high: 'Full animation', low: 'Reduced animation', static: 'Still picture',
      entity: 'Home Assistant entity', 'open-meteo': 'Open-Meteo (built in)',
      dog: 'Dog', cat: 'Cat', none: 'None', small: 'Small', large: 'Large',
      dark: 'Dark', light: 'Light', follow: 'Follow Home Assistant',
      default: 'Default', pixel: 'Pixel', monospace: 'Monospace', serif: 'Serif',
    },
    color: {
      dog: { default: 'White and fawn', black_white: 'Black and white', golden: 'Golden', chocolate: 'Chocolate', grey: 'Grey' },
      cat: { default: 'Ginger', grey: 'Grey tabby', black: 'Black', tuxedo: 'Black and white', white: 'White' },
    },
  },
  fr: {
    cond: {
      'clear-night': 'Nuit claire', cloudy: 'Nuageux', exceptional: 'Exceptionnel', fog: 'Brouillard', hail: 'Grêle',
      lightning: 'Orage', 'lightning-rainy': 'Orage et pluie', partlycloudy: 'Éclaircies', pouring: 'Averses',
      rainy: 'Pluie', snowy: 'Neige', 'snowy-rainy': 'Pluie et neige', sunny: 'Ensoleillé', windy: 'Venteux',
      'windy-variant': 'Venteux et nuageux', unavailable: 'Indisponible', unknown: 'Inconnu',
    },
    missing: 'Entité météo introuvable',
    nosource: 'Pas de source météo : indiquez « entity », ou « source: open-meteo »',
    nocards: 'Les cartes incluses ont besoin de Home Assistant (outils de carte absents).',
    more: 'Plus d\u2019options',
    yamlOnly: 'Les cartes incluses (cards:), les couleurs sur mesure de l\u2019animal (pet_colors:) et condition_map: se règlent dans l\u2019éditeur YAML.',
    label: {
      source: 'Source météo', entity: 'Entité météo (vide : trouvée automatiquement)',
      temperature_entity: 'Capteur de température (facultatif)', sun_entity: 'Entité soleil (jour et nuit)',
      height: 'Hauteur (par exemple 240px, ou full)', show_clock: 'Afficher l\u2019heure',
      show_condition: 'Afficher le temps qu\u2019il fait', show_temperature: 'Afficher la température',
      pet: 'Animal', pet_size: 'Taille de l\u2019animal', pet_color: 'Couleurs de l\u2019animal',
      theme: 'Thème', background_color: 'Couleur de fond (par exemple #102030)',
      font: 'Police du mot météo', text_size: 'Taille du texte',
      weather_strength: 'Intensité de la météo', performance: 'Animation',
    },
    helper: {
      height: 'Ignorée dans une vue panneau, où la carte remplit l\u2019écran.',
      source: 'Open-Meteo est gratuit et sans clé. La carte envoie les coordonnées arrondies de votre domicile à api.open-meteo.com.',
      background_color: 'Vide : le fond du thème. Avec une couleur hexadécimale, les tons de la météo la suivent.',
    },
    opt: {
      subtle: 'Discrète', normal: 'Normale', strong: 'Forte', auto: 'Automatique', high: 'Animation complète', low: 'Animation réduite', static: 'Image fixe',
      entity: 'Entité Home Assistant', 'open-meteo': 'Open-Meteo (intégré)',
      dog: 'Chien', cat: 'Chat', none: 'Aucun', small: 'Petite', large: 'Grande',
      dark: 'Sombre', light: 'Clair', follow: 'Suivre Home Assistant',
      default: 'Par défaut', pixel: 'Pixel', monospace: 'Chasse fixe', serif: 'Avec empattements',
    },
    color: {
      dog: { default: 'Blanc et fauve', black_white: 'Noir et blanc', golden: 'Doré', chocolate: 'Chocolat', grey: 'Gris' },
      cat: { default: 'Roux', grey: 'Tigré gris', black: 'Noir', tuxedo: 'Noir et blanc', white: 'Blanc' },
    },
  },
};
const langOf = (hass) => {
  const l = String((hass && ((hass.locale && hass.locale.language) || hass.language)) || 'en').toLowerCase().split('-')[0];
  return STRINGS[l] ? l : 'en';
};
const tr = (hass) => STRINGS[langOf(hass)];

// ------------------------------------------------------- pixel glyphs
// 7 rows each: numerals for the clock and the temperature, capitals for the
// weather word in the "pixel" font.
const GLYPH = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '+': ['000', '000', '010', '111', '010', '000', '000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '-': ['000', '000', '000', '111', '000', '000', '000'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
  ',': ['0', '0', '0', '0', '0', '1', '1'],
  '.': ['0', '0', '0', '0', '0', '0', '1'],
  '°': ['0110', '1001', '1001', '0110', '0000', '0000', '0000'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
  z: ['0000', '0000', '1111', '0010', '0100', '1111', '0000'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  "'": ['1', '1', '0', '0', '0', '0', '0'],
};
const hasGlyph = (ch) => hasOwn(GLYPH, ch);
// A word in pixel capitals, accents dropped; null when a character has no
// glyph (non-Latin scripts), so the caller can use an ordinary font.
const pixelCapitals = (word) => {
  const plain = String(word).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u2019/g, "'").toUpperCase();
  return [...plain].every(hasGlyph) ? plain : null;
};
// One SVG path for a string of glyphs, `px` = size of one pixel. Horizontal
// runs are merged so a numeral is a handful of rectangles.
const pixText = (str, px, cls = '') => {
  let x = 0;
  let d = '';
  for (const ch of String(str)) {
    const g = GLYPH[ch] || GLYPH['?'];
    g.forEach((row, y) => {
      let run = -1;
      for (let i = 0; i <= row.length; i++) {
        if (row[i] === '1' && run < 0) run = i;
        if (row[i] !== '1' && run >= 0) {
          d += `M${(x + run) * px} ${y * px}h${(i - run) * px}v${px}h${-(i - run) * px}z`;
          run = -1;
        }
      }
    });
    x += g[0].length + 1;
  }
  const w = Math.max(1, (x - 1) * px);
  return `<svg class="px ${cls}" width="${w}" height="${7 * px}" viewBox="0 0 ${w} ${7 * px}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
};

// Small pixel pictogram for a weather condition (9 x 9). Exported on the
// class (PixelWeatherCard.icon) for whoever wants it; the card itself does
// not draw it.
const WX_ICON = {
  sun: ['....y....', '.y.....y.', '...yyy...', '..yyyyy..', 'y.yyyyy.y', '..yyyyy..', '...yyy...', '.y.....y.', '....y....'],
  moon: ['..mmmm...', '.mmm.....', 'mmm......', 'mmm......', 'mmm......', 'mmm......', '.mmm.....', '..mmmm...', '.........'],
  cloud: ['.........', '...ccc...', '..ccccc..', '.cccccccc', 'ccccccccc', 'ccccccccc', '.ccccccc.', '.........', '.........'],
  partly: ['y.y......', '.yyy.....', 'yyyyccc..', '.yyccccc.', '.cccccccc', 'ccccccccc', '.ccccccc.', '.........', '.........'],
  partlyn: ['.mm......', 'mm.......', 'mm..ccc..', 'mm.ccccc.', '.cccccccc', 'ccccccccc', '.ccccccc.', '.........', '.........'],
  rain: ['...ccc...', '..ccccc..', '.cccccccc', 'ccccccccc', '.ccccccc.', '.........', '..b..b..b', '.b..b..b.', '.........'],
  snow: ['...ccc...', '..ccccc..', '.cccccccc', 'ccccccccc', '.ccccccc.', '.........', '.s..s..s.', '...s..s..', '.s.....s.'],
  storm: ['...ccc...', '..ccccc..', '.cccccccc', 'ccccccccc', '.cccyccc.', '...yy....', '..yyyy...', '....y....', '...y.....'],
  fog: ['.........', 'ccccccc..', '.........', '..ccccccc', '.........', 'ccccccc..', '.........', '..ccccccc', '.........'],
  wind: ['.........', 'cccccc...', '......c..', 'ccccccc..', '.........', 'cccccccc.', '........c', 'ccccc..c.', '.........'],
};
const WX_ICON_MAP = {
  'clear-night': 'moon', sunny: 'sun', partlycloudy: 'partly', cloudy: 'cloud', fog: 'fog', rainy: 'rain', pouring: 'rain',
  hail: 'rain', snowy: 'snow', 'snowy-rainy': 'snow', lightning: 'storm', 'lightning-rainy': 'storm', windy: 'wind', 'windy-variant': 'wind', exceptional: 'cloud',
};
const wxIcon = (cond, px = 3, night = false) => {
  let key = WX_ICON_MAP[cond] || 'cloud';
  if (cond === 'partlycloudy' && night) key = 'partlyn';
  const col = { y: '#f5c451', m: '#f4ead6', c: '#b9ab93', b: '#9cc8ea', s: '#f4ead6' };
  let svg = '';
  WX_ICON[key].forEach((row, y) => [...row].forEach((ch, x) => { if (col[ch]) svg += `<rect x="${x * px}" y="${y * px}" width="${px}" height="${px}" fill="${col[ch]}"/>`; }));
  return `<svg class="wxi" width="${9 * px}" height="${9 * px}" viewBox="0 0 ${9 * px} ${9 * px}" shape-rendering="crispEdges" aria-hidden="true">${svg}</svg>`;
};

// ------------------------------------------------------------------- pets
// A pet is a table of states (walk, sit, lie, sleep). Each state is a list
// of frames, each frame a matrix of letters, built once from parts. Letters
// stand for colour roles, so one drawing can wear any palette.
const ROLE_OF_LETTER = { W: 'coat', w: 'shade', F: 'patch', f: 'patch_shade', M: 'muzzle', K: 'eye', s: 'snow', o: 'outline' };
const PET_PIXEL = { small: 1.5, normal: 2, large: 3 };

// ---- the dog
// A big white-and-fawn dog, the build of a large spaniel verging on a
// shepherd: tall on its legs, deep chest, mostly white with fawn ears and
// saddle, a slightly dark muzzle, feathered legs, chest and belly, and a
// big white plumed tail carried up. 24 pixels tall standing or sitting, 18
// lying, 14 asleep. W white coat, w shaded coat (the feathering), F fawn,
// f dark fawn, M dark muzzle, K nose and eye, s snow on its back.
const DOG_PALETTES = {
  default: { coat: '#f6f1e5', shade: '#cfc4ae', patch: '#cf8b45', patch_shade: '#8f5a2c', muzzle: '#4d3628', eye: '#16110d' },
  black_white: { coat: '#f6f1e5', shade: '#cfc4ae', patch: '#3d3732', patch_shade: '#262220', muzzle: '#3d3732', eye: '#16110d' },
  golden: { coat: '#e6bb72', shade: '#bf9049', patch: '#d19a47', patch_shade: '#9a6a2c', muzzle: '#7a5530', eye: '#16110d' },
  chocolate: { coat: '#84593b', shade: '#64422b', patch: '#6c472e', patch_shade: '#4a3020', muzzle: '#3f2a1c', eye: '#16110d' },
  grey: { coat: '#bdb8ae', shade: '#928d83', patch: '#77726a', patch_shade: '#55514b', muzzle: '#403c38', eye: '#16110d' },
};
const spriteCanvas = (w, h) => Array.from({ length: h }, () => Array(w).fill('.'));
const stamp = (c, a, x, y) => { a.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.' && c[y + j] && x + i >= 0 && x + i < c[0].length) c[y + j][x + i] = ch; })); return c; };
// Head facing right: fawn crown and long drop ear (feathered), white blaze, dark muzzle.
const DOG_HEAD = [
  '...FFFF.....',
  '..FFFWWF....',
  '.FFFWWWWW...',
  '.FFFWKWWWW..',
  'fFFFWWWWWMM.',
  'fFFFWWWWMMMK',
  'fFFfWWWWWMM.',
  'fFFwWWWWW...',
  '.FFw.WWW....',
  '.Fw.........',
  '.w..........',
];
// White plume carried up over the back, feathered.
const DOG_PLUME_UP = [
  '...wWWWw....',
  '..wWWWWWWw..',
  '.wWWWWWWWWw.',
  'wWWWw..wWWWW',
  'WWWw....WWWW',
  'WWw.....wWWW',
  'Ww.......WWW',
  'w........WWW',
  '.........wWW',
];
// Body: deep white chest, fawn saddle and flank patch, feathered belly.
const DOG_BODY = [
  '..FFFFFFFFFFWWWWWW.',
  '.WFFFFFFFFFFFWWWWWW',
  'WWWFFFFFFFFFWWWWWWW',
  'WWWWFFFFFFWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWW',
  '.WWWWWWWWWWWWWWWWWW',
  '.wWwWWWWWWWWWWWWWWw',
  '..w.w.w.wWWWWWWWWw.',
  '.........wWwWwWWw..',
  '..........w.w.w....',
];
const DOG_LEG = {
  st: ['WWW', 'wWW', 'wWW', 'wWW', '.WW', '.WW', '.WW', '.WW', '.WW', '.WWW'],
  fw: ['WWW', 'wWW', 'wWW', '.wWW', '.wWW', '..WW', '..WW', '..WW', '...WW', '...WWW'],
  bk: ['WWW', 'wWW', 'wWW', 'wW.', 'wWW', 'WW.', 'WW.', 'WW.', 'WW.', 'WWW'],
};
const DOG_HIND = {
  st: ['WWWW', 'wWWW', 'wWWW', '.wWW', '.wWW', '.WW.', '.WW.', '.WW.', '.WW.', '.WWW'],
  fw: ['WWWW', 'wWWW', 'wWWW', '.wWW', '..wWW', '..WW', '..WW', '...WW', '...WW', '...WWW'],
  bk: ['WWWW', 'wWWW', 'wWWW', 'wWW.', 'wWW.', 'WW..', 'WW..', 'WW..', 'WW..', 'WWW.'],
};
const DOG_GAIT = [['st', 'st', 'st', 'st'], ['fw', 'bk', 'bk', 'fw'], ['st', 'st', 'st', 'st'], ['bk', 'fw', 'fw', 'bk']];
const snowOn = (c, xs, y) => xs.forEach((x) => { if (c[y] && c[y][x] && c[y][x] !== '.') c[y][x] = 's'; });
const DOG_FRAMES = {
  walk: (i, snow) => {
    const c = spriteCanvas(38, 24);
    const g = DOG_GAIT[i];
    stamp(c, DOG_HIND[g[0]], 8, 14); stamp(c, DOG_HIND[g[1]], 11, 14);
    stamp(c, DOG_LEG[g[2]], 23, 14); stamp(c, DOG_LEG[g[3]], 26, 14);
    stamp(c, DOG_BODY, 8, 7);
    stamp(c, DOG_PLUME_UP, 0, i % 2);
    stamp(c, DOG_HEAD, 24, i % 2);
    if (snow) { snowOn(c, [11, 15, 19], 7); snowOn(c, [13], 8); }
    return c;
  },
};
const DOG_SIT_TORSO = [
  '......WWWW.',
  '.....FWWWWw',
  '....FFWWWWW',
  '...FFFWWWWw',
  '..FFFFWWWWW',
  '.FFFFFWWWWw',
  'FFFFFFWWWWW',
  'FFFFFWWWWWw',
  'FFFFWWWWWWW',
  'FFFWWWWWWw.',
];
const DOG_SIT_HAUNCH = [
  '...FFFFF....',
  '..FFFFFFFF..',
  '.WFFFFFFFFW.',
  'WWWFFFFFWWWW',
  'WWWWWWWWWWWW',
  'WWWWWWWWWWWW',
  'wWWWWWWWWWWw',
  '.wWWWWWWWWw.',
  'WWWWW.......',
];
const DOG_SIT_LEGS = ['WW.WW', 'WW.WW', 'WW.WW', 'WW.WW', 'WW.WW', 'WW.WW', 'WW.WW', 'WWWWWW', 'WWWWWWW'];
const DOG_TAIL_FLOOR = ['ww......', 'WWw.....', 'WWW.....', '.WWWw...', '.wWWWWWW', '..wWWWWW'];
const DOG_TAIL_WAG = ['.wWW....', 'wWWWW...', 'WWw.WW..', 'Ww..wWW.', 'w....WWW', '......WW', '.......W'];
DOG_FRAMES.sit = (wag, snow) => {
  const c = spriteCanvas(30, 24);
  stamp(c, DOG_SIT_LEGS, 17, 15);
  stamp(c, DOG_SIT_HAUNCH, 6, 15);
  stamp(c, DOG_SIT_TORSO, 10, 7);
  stamp(c, DOG_HEAD, 16, 0);
  if (wag) stamp(c, DOG_TAIL_WAG, 0, 11); else stamp(c, DOG_TAIL_FLOOR, 0, 18);
  if (snow) { snowOn(c, [12, 14], 12); snowOn(c, [9], 16); }
  return c;
};
const DOG_LIE_BODY = [
  '...FFFFFFFFFFWWWWW',
  '.WFFFFFFFFFFFFWWWWW',
  'WWWFFFFFFFFFFWWWWWWW',
  'WWWWFFFFFFWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWW',
  'wWWWWWWWWWWWWWWWWWWWWWWWWWW',
  '.wWwWwWwWwWwWwWWWWWWWWWWWWw',
];
const DOG_LIE_PLUME = ['....wWW', '...wWWW', '..wWWW.', 'wWWWw..', 'WWWw...', 'WWWWWWw', '.wwWWWW'];
const DOG_LIE_PLUME_UP = ['.wWW...', 'wWWWW..', 'WWw.WW.', 'Ww..WWW', '....wWW', '....WWW', '...wWWW', '..wWWWW', '.wWWWWW'];
DOG_FRAMES.lie = (tail, snow) => {
  const c = spriteCanvas(40, 18);
  stamp(c, tail ? DOG_LIE_PLUME_UP : DOG_LIE_PLUME, 0, tail ? 7 : 9);
  stamp(c, DOG_LIE_BODY, 6, 11);
  stamp(c, DOG_HEAD, 24, 2);
  if (snow) snowOn(c, [12, 17, 21], 11);
  return c;
};
const DOG_HEAP = [
  '.......FFFFFFFFF.......',
  '....FFFFFFFFFFFFFFF....',
  '..WFFFFFFFFFFFFFFFFFW..',
  '.WWWFFFFFFFFFFFFFFWWWW.',
  'WWWWWWFFFFFFFFFWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWW',
  'wWWWWWWWWWWWWWWWWWWWWWw',
  '.wwWWWWWWWWWWWWWWWWWww.',
];
DOG_FRAMES.sleep = (breath, snow) => {
  const c = spriteCanvas(32, 14);
  const y = breath ? 6 : 5;
  stamp(c, DOG_HEAP, 2, y);
  stamp(c, ['..FFFF..', '.FFWWWWW', 'FFFWwwWW', 'FFwWWWMM', 'Fw.WWMMK'], 21, y + 1);
  stamp(c, ['wWWWWWWWWWw', '.wWWWWWWWw.'], 14, 12);
  if (snow) snowOn(c, [10, 14, 18], y);
  return c;
};
// The states: frames and the CSS animation that flips the frames.
const DOG_STATES = {
  walk: { frames: (snow) => [0, 1, 2, 3].map((i) => DOG_FRAMES.walk(i, snow)), anim: 'dogf4', period: 1.2 },
  sit: { frames: (snow) => [DOG_FRAMES.sit(false, snow), DOG_FRAMES.sit(true, snow)], anim: 'dogwag', period: 4 },
  lie: { frames: (snow) => [DOG_FRAMES.lie(false, snow), DOG_FRAMES.lie(true, snow)], anim: 'dogflick', period: 7 },
  sleep: { frames: (snow) => [DOG_FRAMES.sleep(false, snow), DOG_FRAMES.sleep(true, snow)], anim: 'dogf2', period: 3.6 },
};

// ---- the cat
// A striped cat seen from the side, its face turned to the viewer: pointed
// ears, white muzzle, chest and paws, tail carried up when it walks. 17
// pixels tall walking, 18 sitting. W coat, w stripes, F white patch,
// M nose, K eyes.
const CAT_PALETTES = {
  default: { coat: '#d98a3d', shade: '#a8642a', patch: '#f6f1e5', patch_shade: '#cfc4ae', muzzle: '#e0958a', eye: '#16110d' },
  grey: { coat: '#a39e94', shade: '#6f6a62', patch: '#f6f1e5', patch_shade: '#cfc4ae', muzzle: '#e0958a', eye: '#16110d' },
  black: { coat: '#48413b', shade: '#38322d', patch: '#48413b', patch_shade: '#38322d', muzzle: '#6b5f56', eye: '#e8c84a' },
  tuxedo: { coat: '#48413b', shade: '#38322d', patch: '#f6f1e5', patch_shade: '#cfc4ae', muzzle: '#e0958a', eye: '#e8c84a' },
  white: { coat: '#f6f1e5', shade: '#e2d9c6', patch: '#f6f1e5', patch_shade: '#cfc4ae', muzzle: '#e0958a', eye: '#3f6f9f' },
};
const CAT_HEAD = [
  '.W.....W.',
  '.WW...WW.',
  '.WWwWwWW.',
  'WWWWWWWWW',
  'WWKWWWKWW',
  'WWWFMFWWW',
  '.WFFFFFW.',
  '..WFFFW..',
];
const CAT_TAIL_UP = ['.WW..', 'WW...', 'Ww...', 'WW...', '.Ww..', '..WWW'];
const CAT_BODY = [
  '.WwWWwWWwWWWWW.',
  'WWwWWwWWwWWWWWW',
  'WWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWW',
  '.WWWWWWWWWWFFF.',
  '..WWWWWWWWFFF..',
];
const CAT_LEG = {
  st: ['.WW', '.WW', '.WW', '.WW', '.FF'],
  fw: ['.WW', '.WW', '..WW', '..WW', '...FF'],
  bk: ['.WW', '.WW', 'WW.', 'WW.', 'FF.'],
};
const CAT_SIT_BODY = [
  '..WWWWW..',
  '.WWWWWWW.',
  '.WwWWFFW.',
  'WWWWWFFFW',
  'WwWWWFFFW',
  'WWWWWFFFW',
  'WwWWWFFFW',
  'WWWWWWFWW',
  'WWWWWWFWF',
  'WWWWWFFFF',
];
const CAT_TAIL_FLOOR = ['.w....', 'WW....', 'WW....', '.WWWWW'];
const CAT_TAIL_FLICK = ['W.....', 'Ww....', '.W....', '.WW...', '..WWWW'];
const CAT_LIE_BODY = [
  '..WwWWwWWwWWWW..',
  '.WWwWWwWWwWWWWW.',
  'WWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWFFFF',
  '.WWWWWWWWWWWFFFFFF',
];
const CAT_LIE_TAIL = ['Ww...', '.WWWW'];
const CAT_LIE_TAIL_UP = ['W....', 'W....', 'Ww...', '.WWWW'];
const CAT_CURLED = [
  '....WwWWwWWW....',
  '..WWWwWWwWWWWW..',
  '.WWWWWWWWWWWWWW.',
  'WWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWW',
  'wWWWWWWWWWWWWWWw',
  '.wwWWWWWWWWWWww.',
];
const CAT_SLEEPING_HEAD = ['W....W.', 'WW..WW.', 'WWWWWWW', 'WWWWWWW', 'WKKWKKW', '.WFMFW.'];
const CAT_FRAMES = {
  walk: (i, snow) => {
    const c = spriteCanvas(25, 17);
    const g = DOG_GAIT[i];
    stamp(c, CAT_LEG[g[0]], 5, 12); stamp(c, CAT_LEG[g[1]], 8, 12);
    stamp(c, CAT_LEG[g[2]], 13, 12); stamp(c, CAT_LEG[g[3]], 16, 12);
    stamp(c, CAT_BODY, 4, 7);
    stamp(c, CAT_TAIL_UP, 0, 3 + (i % 2));
    stamp(c, CAT_HEAD, 15, 1 + (i % 2));
    if (snow) snowOn(c, [6, 9, 12], 7);
    return c;
  },
  sit: (flick, snow) => {
    const c = spriteCanvas(18, 18);
    if (flick) stamp(c, CAT_TAIL_FLICK, 0, 13); else stamp(c, CAT_TAIL_FLOOR, 0, 14);
    stamp(c, CAT_SIT_BODY, 5, 8);
    stamp(c, CAT_HEAD, 6, 0);
    if (snow) snowOn(c, [5, 6], 12);
    return c;
  },
  lie: (flick, snow) => {
    const c = spriteCanvas(24, 12);
    if (flick) stamp(c, CAT_LIE_TAIL_UP, 0, 8); else stamp(c, CAT_LIE_TAIL, 0, 10);
    stamp(c, CAT_LIE_BODY, 4, 6);
    stamp(c, CAT_HEAD, 14, 0);
    if (snow) snowOn(c, [7, 10, 13], 6);
    return c;
  },
  sleep: (breath, snow) => {
    const c = spriteCanvas(18, 9);
    const y = breath ? 2 : 1;
    stamp(c, CAT_CURLED, 1, y);
    stamp(c, CAT_SLEEPING_HEAD, 11, 1);
    if (snow) snowOn(c, [6, 9], y);
    return c;
  },
};
const CAT_STATES = {
  walk: { frames: (snow) => [0, 1, 2, 3].map((i) => CAT_FRAMES.walk(i, snow)), anim: 'dogf4', period: 1 },
  sit: { frames: (snow) => [CAT_FRAMES.sit(false, snow), CAT_FRAMES.sit(true, snow)], anim: 'dogflick', period: 5 },
  lie: { frames: (snow) => [CAT_FRAMES.lie(false, snow), CAT_FRAMES.lie(true, snow)], anim: 'dogflick', period: 7 },
  sleep: { frames: (snow) => [CAT_FRAMES.sleep(false, snow), CAT_FRAMES.sleep(true, snow)], anim: 'dogf2', period: 4 },
};

const PETS = {
  dog: { states: DOG_STATES, palettes: DOG_PALETTES },
  cat: { states: CAT_STATES, palettes: CAT_PALETTES },
};
const PET_STATE_NAMES = ['walk', 'sit', 'lie', 'sleep'];

// "dog: false" is the 0.1.0 way to say "pet: none".
const petKind = (config) => {
  if (config.pet === 'none' || PETS[config.pet]) return config.pet;
  return config.dog === false ? 'none' : 'dog';
};
const petPixel = (config) => PET_PIXEL[config.pet_size] || PET_PIXEL.normal;
const petPalette = (kind, config, outlineColor) => {
  const presets = PETS[kind].palettes;
  const palette = { ...(presets[config.pet_color] || presets.default), snow: '#ffffff', outline: outlineColor };
  const custom = config.pet_colors && typeof config.pet_colors === 'object' ? config.pet_colors : {};
  Object.keys(presets.default).forEach((role) => {
    const color = cssColor(custom[role]);
    if (color) palette[role] = color;
  });
  return palette;
};

// A frame with a one-pixel outline on its left, right and top (never under
// the feet, which stand on the sand line).
const outlined = (frame) => {
  const width = frame[0].length + 2;
  const out = [Array(width).fill('.')].concat(frame.map((row) => ['.'].concat(row, ['.'])));
  const filled = (x, y) => out[y] && out[y][x] && out[y][x] !== '.' && out[y][x] !== 'o';
  out.forEach((row, y) => row.forEach((ch, x) => {
    if (ch === '.' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) row[x] = 'o';
  }));
  return out;
};

// One frame as an SVG: one path per colour, horizontal runs merged.
const spriteSvg = (frame, px, palette) => {
  const paths = {};
  frame.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let e = x;
      while (e < row.length && row[e] === ch) e++;
      if (ch !== '.') paths[ch] = (paths[ch] || '') + `M${x * px} ${y * px}h${(e - x) * px}v${px}h${-(e - x) * px}z`;
      x = e;
    }
  });
  const w = frame[0].length * px;
  const h = frame.length * px;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${Object.entries(paths).map(([k, d]) => `<path d="${d}" fill="${palette[ROLE_OF_LETTER[k]]}"/>`).join('')}</svg>`;
};

// ----------------------------------------------------------------- themes
// Tones: t1 < t2 < t3 (t3 = brightest allowed behind text), warm sun, cool
// rain and snow. Large shapes (clouds, fog, sun, moon, flash) stay dark
// enough that light text over them keeps 4.5:1. Small moving particles
// (flakes, drops, dashes, stars) are clearly visible, a step below the text.
// "normal" is the approved look: do not change it without the owner asking.
const TONES = {
  subtle: { t1: '#221e19', t2: '#2a2520', t3: '#35302a', edge: '#35302a', sun: '#3b3022', rays: '#3b3022', sun2: '#2c241a', moon: '#35302a', sky: '#26221d',
    snow: '#30333a', snow2: '#30333a', rain: '#30333a', star: '#35302a', star2: '#35302a', wind: '#35302a' },
  normal: { t1: '#221e19', t2: '#2a2520', t3: '#35302a', edge: '#35302a', sun: '#3b3022', rays: '#3b3022', sun2: '#2c241a', moon: '#35302a', sky: '#26221d',
    snow: '#c8c0b0', snow2: '#a8a294', rain: '#6f7f93', star: '#e8dcc4', star2: '#9a917f', wind: '#8a8070' },
  strong: { t1: '#2a2520', t2: '#352f28', t3: '#3f382f', edge: '#463e33', sun: '#523e20', rays: '#4d3a1e', sun2: '#33281a', moon: '#463e33', sky: '#2e2923',
    snow: '#c8c0b0', snow2: '#a8a294', rain: '#6f7f93', star: '#e8dcc4', star2: '#9a917f', wind: '#8a8070' },
};

// Light theme: large shapes a step darker than the paper ground, snow and
// rain in blue-grey so they show, dark text.
const TONES_LIGHT = {
  subtle: { t1: '#e4dbc7', t2: '#dbd1bb', t3: '#d0c5ac', edge: '#d0c5ac', sun: '#f1d993', rays: '#f1d993', sun2: '#efe2bd', moon: '#d0c5ac', sky: '#f6f0e1',
    snow: '#ccd0d3', snow2: '#ccd0d3', rain: '#ccd0d3', star: '#d0c5ac', star2: '#d0c5ac', wind: '#d0c5ac' },
  normal: { t1: '#e4dbc7', t2: '#dbd1bb', t3: '#d0c5ac', edge: '#d0c5ac', sun: '#f1d993', rays: '#f1d993', sun2: '#efe2bd', moon: '#d0c5ac', sky: '#f6f0e1',
    snow: '#8394aa', snow2: '#a9b5c4', rain: '#5f80a3', star: '#8c7f64', star2: '#b3a78d', wind: '#a3977f' },
  strong: { t1: '#dbd1bb', t2: '#d0c5ac', t3: '#c4b89c', edge: '#b5a788', sun: '#f2c95c', rays: '#eec458', sun2: '#f1dfa8', moon: '#a99b7b', sky: '#f6f0e1',
    snow: '#8394aa', snow2: '#a9b5c4', rain: '#5f80a3', star: '#8c7f64', star2: '#b3a78d', wind: '#a3977f' },
};
const THEMES = {
  dark: { ground: '#1b1814', text: '#f4ead6', secondaryText: '#b9ab93', sand: '#6e604b', sandEdge: '#cdb48a', petOutline: '#16110d', tones: TONES },
  light: { ground: '#ece4d2', text: '#2b2620', secondaryText: '#6b6152', sand: '#c2b08c', sandEdge: '#8f7b57', petOutline: '#7d705c', tones: TONES_LIGHT },
};
// The tones of the large shapes are defined against the ground, so they
// move with a custom ground. Particles keep their own colours.
const GROUND_RELATIVE_TONES = ['t1', 't2', 't3', 'edge', 'sun', 'rays', 'sun2', 'moon', 'sky'];
const LIGHT_GROUND_LUMINANCE = 0.2;

const prefersDark = (hass) => {
  const darkMode = hass && hass.themes ? hass.themes.darkMode : undefined;
  if (typeof darkMode === 'boolean') return darkMode;
  const scheme = mq('(prefers-color-scheme: dark)');
  return scheme ? scheme.matches : true;
};
const strengthOf = (config) => (TONES[config.weather_strength] ? config.weather_strength : 'normal');
const tonesMovedWithGround = (tones, fromGround, toGround) => {
  const moved = { ...tones };
  GROUND_RELATIVE_TONES.forEach((name) => {
    moved[name] = rgbToHex(hexToRgb(tones[name]).map((v, i) => v + toGround[i] - fromGround[i]));
  });
  return moved;
};
// What the card looks like for this configuration: { mode, theme, tones, ground }.
const resolveLook = (config, hass) => {
  const customGround = hexToRgb(config.background_color);
  let mode = config.theme === 'light' || (config.theme === 'auto' && !prefersDark(hass)) ? 'light' : 'dark';
  if (customGround) mode = luminance(customGround) > LIGHT_GROUND_LUMINANCE ? 'light' : 'dark';
  const theme = THEMES[mode];
  const tones = theme.tones[strengthOf(config)];
  if (customGround) {
    return { mode, theme, tones: tonesMovedWithGround(tones, hexToRgb(theme.ground), customGround), ground: rgbToHex(customGround) };
  }
  return { mode, theme, tones, ground: config.background_color ? String(config.background_color) : theme.ground };
};
// "default" and "pixel" are the card's own; anything else is a CSS family.
const fontFamilyOf = (config) => (!config.font || config.font === 'default' || config.font === 'pixel' ? '' : String(config.font));
const TEXT_SIZE_STEP = { small: -1, normal: 0, large: 2 };

// ------------------------------------------------------ the weather scene
// Home Assistant condition -> kind of scene.
const WX_KIND = {
  'clear-night': 'clear', sunny: 'clear', partlycloudy: 'partly', cloudy: 'cloudy', exceptional: 'cloudy', fog: 'fog',
  rainy: 'rain', pouring: 'pour', hail: 'rain', 'snowy-rainy': 'sleet', snowy: 'snow',
  lightning: 'storm', 'lightning-rainy': 'storm', windy: 'wind', 'windy-variant': 'wind',
};

// The scene as HTML, on a W x H design grid. One element per shape, CSS
// transform or opacity keyframes only, stepped. Each element also has a
// still position, so a frozen frame (static tier, reduced motion, a
// screenshot) still reads as weather. At most 22 animated elements in the
// full tier. o = { kind, night, W, H, portrait, strength, tones, tier, offset }.
const sceneHtml = (o) => {
  const W = o.W;
  const H = o.H;
  const k = o.kind;
  const night = o.night;
  const off = o.offset || 0;
  const reduced = o.tier === 'reduced';
  // Reduced tier: half the particles, slower, no flash, no pulse, no twinkle.
  const few = (count) => (reduced ? Math.max(1, Math.ceil(count / 2)) : count);
  const slow = reduced ? 1.5 : 1;
  const strength = o.strength === 'subtle' || o.strength === 'strong' ? o.strength : 'normal';
  const T = o.tones || TONES[strength];
  // Only "strong" changes the drawing of the large shapes; normal and
  // subtle keep the approved shapes.
  const bold = strength === 'strong';
  const els = [];
  let n = 0;
  const still = (svg, style) => els.push(`<i class="wxs0" style="${style}">${svg}</i>`);
  // One animated element: class, inner SVG, CSS variables, duration,
  // phase (0..1) for the still frame and the negative delay.
  const add = (cls, svg, vars, dur0, phase, extra = '') => {
    const dur = dur0 * slow;
    n += 1;
    const delay = (phase * dur + off).toFixed(2);
    const v = Object.entries(vars).map(([key, val]) => `--${key}:${val}`).join(';');
    els.push(`<i class="wxa ${cls}" style="${v};--d:${dur.toFixed(1)}s;--dl:-${delay}s;${extra}">${svg}</i>`);
  };
  const crisp = 'shape-rendering="crispEdges"';
  // A pixel matrix as one SVG: letters map to colours.
  const mat = (rows, px, colors) => {
    const paths = {};
    rows.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        let e = x;
        while (e < row.length && row[e] === ch) e++;
        if (colors[ch]) paths[ch] = (paths[ch] || '') + `M${x * px} ${y * px}h${(e - x) * px}v${px}h${-(e - x) * px}z`;
        x = e;
      }
    });
    const w = rows[0].length * px;
    const h = rows.length * px;
    return { w, h, svg: `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${Object.entries(paths).map(([c, d]) => `<path d="${d}" fill="${colors[c]}"/>`).join('')}</svg>` };
  };

  // ---- clouds: stepped pixel clouds at two depths
  const CLOUD = [
    '.....eeee.........',
    '...eeaaaaee..eee..',
    '..eaaaaaaaaeeaaae.',
    'eaaaaaaaaaaaaaaaae',
    'bbbbbbbbbbbbbbbbbb',
    '.bbbbbbbbbbbbbbbb.',
  ];
  const cloud = (near) => {
    if (!bold) return mat(CLOUD, near ? 8 : 5, { e: near ? T.t3 : T.t2, a: near ? T.t3 : T.t2, b: near ? T.t2 : T.t1 });
    return mat(CLOUD, near ? 9 : 6, { e: near ? T.edge : T.t3, a: near ? T.t3 : T.t2, b: near ? T.t2 : T.t1 });
  };
  const clouds = (count, seed, yMax = 0.85) => {
    for (let i = 0; i < count; i++) {
      const near = i % 2 === 1;
      const c = cloud(near);
      const dur = (near ? 70 : 120) + rnd(seed + i) * 40;
      const y = Math.round(rnd(seed + i + 20) * (H * yMax - c.h));
      add(`drift cl${near ? ' near' : ''}`, c.svg, { x0: `${-c.w}px`, x1: `${W}px`, xs: `${Math.round(-c.w + rnd(seed + i + 40) * (W + c.w))}px`, st: Math.round(dur * 2) },
        dur, rnd(seed + i + 40), `top:${y}px`);
    }
  };

  // ---- fog: big dithered patches drifting sideways at different speeds.
  // Stepped blob outline, filled with an ordered dither: denser in the
  // middle, sparser at the rim. Pattern ids carry a per-card prefix so two
  // cards on one page never share them.
  const fogPatch = (i, w, h) => {
    const rowsN = Math.round(h / 6);
    let d1 = '';
    let d2 = '';
    for (let r = 0; r < rowsN; r++) {
      const f = 1 - Math.abs((r + 0.5) / rowsN * 2 - 1);
      const half = Math.round((w / 2) * (0.45 + 0.55 * Math.sqrt(f)) / 6) * 6;
      const inner = Math.round(half * 0.7 / 6) * 6;
      d1 += `M${w / 2 - half} ${r * 6}h${2 * half}v6h${-2 * half}z`;
      if (f > 0.35) d2 += `M${w / 2 - inner} ${r * 6}h${2 * inner}v6h${-2 * inner}z`;
    }
    const id = `${o.uid || 'p'}fd${i}`;
    return `<svg width="${w}" height="${rowsN * 6}" viewBox="0 0 ${w} ${rowsN * 6}" shape-rendering="crispEdges"><defs>
      ${bold
    ? `<pattern id="${id}a" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="${T.t2}"/><rect x="3" y="3" width="3" height="3" fill="${T.t1}"/></pattern>
      <pattern id="${id}b" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="${T.t2}"/><rect width="3" height="3" fill="${T.edge}"/><rect x="3" y="3" width="3" height="3" fill="${T.t3}"/></pattern>`
    : `<pattern id="${id}a" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="${T.t2}"/></pattern>
      <pattern id="${id}b" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="${T.t3}"/><rect x="3" y="3" width="3" height="3" fill="${T.t3}"/></pattern>`}</defs>
      <path d="${d1}" fill="url(#${id}a)"/><path d="${d2}" fill="url(#${id}b)"/></svg>`;
  };

  // ---- falling things: stair-step rain, square snowflakes at two depths
  const fall = (count0, seed, snow) => {
    const count = few(count0);
    for (let i = 0; i < count; i++) {
      const dur = snow ? 10 + rnd(seed + i) * 6 : 3 + rnd(seed + i) * 1;
      const x0 = Math.round(rnd(seed + i + 3) * (W + 60)) - 30;
      const x1 = snow ? x0 + Math.round((rnd(seed + i + 9) - 0.5) * 30) : x0 - Math.round(H * 0.2);
      const sw = snow ? `${8 + Math.round(rnd(seed + i + 5) * 10)}px` : '0px';
      const near = i % 3 !== 0;
      const sc = near ? T.snow : T.snow2;
      const svg = snow
        ? (near ? `<svg width="6" height="6" ${crisp}><rect x="0" y="2" width="6" height="2" fill="${sc}"/><rect x="2" y="0" width="2" height="6" fill="${sc}"/></svg>` : `<svg width="3" height="3" ${crisp}><rect width="3" height="3" fill="${sc}"/></svg>`)
        : `<svg width="9" height="12" ${crisp}><rect x="6" y="0" width="3" height="3" fill="${T.rain}"/><rect x="3" y="4" width="3" height="3" fill="${T.rain}"/><rect x="0" y="8" width="3" height="3" fill="${T.rain}"/></svg>`;
      const ph = rnd(seed + i + 7);
      add(snow ? 'flk' : 'drp', svg, { x0: `${x0}px`, x1: `${x1}px`, sw, ys: `${Math.round(ph * H)}px`, xs: `${Math.round(x0 + (x1 - x0) * ph)}px`, st: Math.round(dur * (snow ? 3 : 4)) }, dur, ph);
    }
  };

  // ---- night sky: a static star field, a few twinkling stars, a moon
  const stars = (twinkles) => {
    let d = '';
    for (let i = 0; i < 26; i++) {
      const x = Math.round(rnd(i) * W);
      const y = Math.round(rnd(i + 40) * H);
      const col = rnd(i + 60) > 0.6 ? T.star : T.star2;
      d += `<rect x="${x}" y="${y}" width="2" height="2" fill="${col}"/>`;
    }
    still(`<svg width="${W}" height="${H}" ${crisp}>${d}</svg>`, 'left:0;top:0');
    for (let i = 0; i < twinkles; i++) {
      const x = Math.round(rnd(i + 70) * (W - 6));
      const y = Math.round(rnd(i + 90) * (H - 6));
      const svg = `<svg width="6" height="6" ${crisp}><rect x="2" y="0" width="2" height="6" fill="${T.star}"/><rect x="0" y="2" width="6" height="2" fill="${T.star}"/></svg>`;
      if (reduced) still(svg, `left:${x}px;top:${y}px`);
      else add('tw', svg, {}, 2.5 + rnd(i + 3) * 3, rnd(i + 5), `left:${x}px;top:${y}px`);
    }
    // The moon. Strong: lit, in the top right corner; otherwise as approved.
    const mx = bold ? W - 56 : W - 80;
    const my = bold ? 6 : (o.portrait ? 150 : 96);
    if (!bold) {
      still(mat(['..aaaa..', '.aaa....', 'aaa.....', 'aaa.....', 'aaa.....', 'aaa.....', '.aaa....', '..aaaa..'], 5, { a: T.t3 }).svg, `left:${mx}px;top:${my}px`);
    } else {
      still(mat(['...aaaa..', '.aaab....', 'aaab.....', 'aaab.....', 'aaab.....', 'aaab.....', '.aaab....', '...aaaa..'], 6, { a: T.moon, b: T.t3 }).svg, `left:${mx}px;top:${my}px`);
    }
  };

  // ---- sun: in the top right corner, rays pulsing in steps, a slow warm
  // shimmer around it. Large, so that it reads as a sun even in dim tones.
  const sun = () => {
    const cx = W - 24;
    const r = 42;
    let disc = '';
    let halo = '';
    for (let y = -r; y < r; y += 6) {
      const hw = Math.round(Math.sqrt(Math.max(0, r * r - (y + 3) * (y + 3))) / 6) * 6;
      if (hw) disc += `M${cx - hw} ${y + 20}h${2 * hw}v6h${-2 * hw}z`;
      const R = r + 30;
      const hw2 = Math.round(Math.sqrt(Math.max(0, R * R - (y + 3) * (y + 3))) / 6) * 6;
      if (hw2) halo += `M${cx - hw2} ${y + 20}h${2 * hw2}v6h${-2 * hw2}z`;
    }
    for (let y = r; y < r + 30; y += 6) {
      const R = r + 30;
      const hw2 = Math.round(Math.sqrt(Math.max(0, R * R - (y + 3) * (y + 3))) / 6) * 6;
      if (hw2) halo += `M${cx - hw2} ${y + 20}h${2 * hw2}v6h${-2 * hw2}z`;
    }
    const svgW = W;
    const svgH = 170;
    const haloSvg = `<svg width="${svgW}" height="${svgH}" ${crisp}><path d="${halo}" fill="${T.sun2}"/></svg>`;
    if (reduced) still(haloSvg, 'left:0;top:0');
    else add('pulse slow', haloSvg, {}, 8, 0.3, 'left:0;top:0');
    const rays = [];
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const x = Math.round((cx + Math.cos(ang) * (r + 22)) / 6) * 6;
      const y = Math.round((20 + Math.sin(ang) * (r + 22)) / 6) * 6;
      rays.push(`<rect x="${x - 6}" y="${y - 6}" width="12" height="12"/>`);
    }
    const raySvg = `<svg width="${svgW}" height="${svgH}" ${crisp}><g fill="${T.rays}">${rays.join('')}</g></svg>`;
    if (reduced) still(raySvg, 'left:0;top:0');
    else add('pulse', raySvg, {}, 3, 0, 'left:0;top:0');
    still(`<svg width="${svgW}" height="${svgH}" ${crisp}><path d="${disc}" fill="${T.sun}"/></svg>`, 'left:0;top:0');
  };

  // ---- wind: short dashes streaking across, in irregular gusts
  const wind = (count0) => {
    const count = few(count0);
    for (let i = 0; i < count; i++) {
      const y = Math.round(rnd(i + 31) * (H - 10));
      const svg = `<svg width="34" height="6" ${crisp}><rect x="0" y="3" width="24" height="3" fill="${T.wind}"/><rect x="24" y="0" width="6" height="3" fill="${T.wind}"/></svg>`;
      const dur = 5 + rnd(i + 13) * 6;
      add('gust', svg, { x0: '-40px', x1: `${W + 10}px`, xs: `${Math.round(rnd(i + 17) * W)}px`, st: Math.round(dur * 4) }, dur, rnd(i + 19), `top:${y}px`);
    }
  };

  // ---- lightning: a rare, short, dim flash of the sky tone (never white)
  const flash = () => { if (!reduced) add('flash', `<svg width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${T.sky}"/></svg>`, {}, 30, 0.2, 'left:0;top:0'); };

  const clear = k === 'clear' || k === 'partly';
  if (clear && night) stars(k === 'partly' ? 5 : 8);
  if (clear && !night) sun();
  if (k === 'partly') clouds(3, 11, 0.7);
  if (k === 'cloudy') clouds(6, 21);
  if (k === 'fog') {
    const patches = reduced ? 3 : 5;
    for (let i = 0; i < patches; i++) {
      const w = bold ? 280 + Math.round(rnd(i + 51) * 180) : 220 + Math.round(rnd(i + 51) * 160);
      const h = bold ? 78 + Math.round(rnd(i + 52) * 48) : 60 + Math.round(rnd(i + 52) * 40);
      const dur = 50 + rnd(i + 53) * 60;
      const y = Math.round((i / patches) * (H - h * 0.6) + rnd(i + 54) * 20);
      const dir = i % 2 ? 1 : -1;
      const x0 = dir > 0 ? -w : W;
      const x1 = dir > 0 ? W : -w;
      const ph = rnd(i + 55);
      add('drift fog', fogPatch(i, w, h), { x0: `${x0}px`, x1: `${x1}px`, xs: `${Math.round(x0 + (x1 - x0) * ph)}px`, st: Math.round(dur * 2) }, dur, ph, `top:${y}px`);
    }
  }
  const rainy = k === 'rain' || k === 'pour' || k === 'storm' || k === 'sleet';
  const snowy = k === 'snow' || k === 'sleet';
  if (rainy || snowy) clouds(2, 61, 0.5);
  if (k === 'rain' || k === 'storm') fall(16, 100, false);
  if (k === 'pour') fall(20, 100, false);
  if (k === 'snow') fall(18, 200, true);
  if (k === 'sleet') { fall(9, 100, false); fall(9, 200, true); }
  if (k === 'storm') flash();
  if (k === 'wind') { clouds(2, 71, 0.6); wind(10); }
  return { count: n, html: `<div class="wxin wx-${k}${night ? ' night' : ' day'}" style="--fall:${H + 40}px">${els.join('')}</div>` };
};

// -------------------------------------------------------- weather sources
// A source gives a reading: { state, condition, temperature,
// temperatureUnit, isDay }. "state" is what to show in words (null when
// there is nothing to read), "condition" one of Home Assistant's condition
// words or '' when the state is not one. isDay is set only by sources that
// know it.
const NO_READING = { state: null, condition: '', temperature: null, temperatureUnit: '' };

const PREFERRED_WEATHER_ENTITIES = ['weather.home', 'weather.forecast_home'];
const findWeatherEntity = (states) => PREFERRED_WEATHER_ENTITIES.find((id) => states[id])
  || Object.keys(states).find((id) => id.indexOf('weather.') === 0)
  || null;

const readEntity = (hass, entityId, conditionMap) => {
  const entity = entityId && hass && hass.states ? hass.states[entityId] : undefined;
  if (!entity) return NO_READING;
  const mapped = conditionMap && hasOwn(conditionMap, entity.state) ? conditionMap[entity.state] : entity.state;
  const word = String(mapped).toLowerCase();
  const isCondition = hasOwn(WX_KIND, word);
  const attributes = entity.attributes || {};
  return {
    state: isCondition ? word : entity.state,
    condition: isCondition ? word : '',
    temperature: num(attributes.temperature),
    temperatureUnit: attributes.temperature_unit || '',
  };
};

// Open-Meteo, asked by the card itself: free, no key. One answer is shared
// by every card on the page. The coordinates are rounded to two decimals.
const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_REFRESH_MS = 15 * 60 * 1000;
const OPEN_METEO_RETRY_MS = 2 * 60 * 1000;
const STRONG_WIND_KMH = 40;
const WMO_CONDITION = {
  0: 'sunny', 1: 'sunny', 2: 'partlycloudy', 3: 'cloudy', 45: 'fog', 48: 'fog',
  51: 'rainy', 53: 'rainy', 55: 'rainy', 56: 'snowy-rainy', 57: 'snowy-rainy',
  61: 'rainy', 63: 'rainy', 65: 'pouring', 66: 'snowy-rainy', 67: 'snowy-rainy',
  71: 'snowy', 73: 'snowy', 75: 'snowy', 77: 'snowy', 80: 'rainy', 81: 'rainy', 82: 'pouring', 85: 'snowy', 86: 'snowy',
  95: 'lightning-rainy', 96: 'lightning-rainy', 99: 'lightning-rainy',
};
const openMeteoCondition = (current) => {
  const code = current.weather_code;
  const dry = code <= 3;
  if (dry && num(current.wind_speed_10m) >= STRONG_WIND_KMH) return code <= 1 ? 'windy' : 'windy-variant';
  if (code <= 1 && current.is_day === 0) return 'clear-night';
  return WMO_CONDITION[code] || 'exceptional';
};
const openMeteo = { place: '', reading: null, askedAt: 0, listeners: new Set() };
const askOpenMeteo = (place, latitude, longitude, fahrenheit) => {
  openMeteo.askedAt = Date.now();
  if (!window.fetch) return;
  const url = `${OPEN_METEO_URL}?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code,is_day,wind_speed_10m${fahrenheit ? '&temperature_unit=fahrenheit' : ''}`;
  window.fetch(url)
    .then((response) => (response.ok ? response.json() : null))
    .then((answer) => {
      if (!answer || !answer.current || place !== openMeteo.place) return;
      const condition = openMeteoCondition(answer.current);
      openMeteo.reading = {
        state: condition,
        condition,
        temperature: num(answer.current.temperature_2m),
        temperatureUnit: fahrenheit ? '°F' : '°C',
        isDay: answer.current.is_day === 1,
      };
      openMeteo.listeners.forEach((notify) => notify());
    })
    .catch(() => { /* keep the last answer, ask again later */ });
};
const readOpenMeteo = (hass) => {
  const home = (hass && hass.config) || {};
  const latitude = num(home.latitude);
  const longitude = num(home.longitude);
  const waiting = { ...NO_READING, state: 'unavailable' };
  if (latitude === null || longitude === null) return waiting;
  const fahrenheit = String((home.unit_system && home.unit_system.temperature) || '').indexOf('F') >= 0;
  const place = `${latitude.toFixed(2)},${longitude.toFixed(2)},${fahrenheit ? 'F' : 'C'}`;
  if (place !== openMeteo.place) {
    openMeteo.place = place;
    openMeteo.reading = null;
    openMeteo.askedAt = 0;
  }
  const patience = openMeteo.reading ? OPEN_METEO_REFRESH_MS : OPEN_METEO_RETRY_MS;
  if (Date.now() - openMeteo.askedAt > patience) askOpenMeteo(place, latitude.toFixed(2), longitude.toFixed(2), fahrenheit);
  return openMeteo.reading || waiting;
};

// ------------------------------------------------------ capability tiers
// full    : everything moves.
// reduced : fewer particles, slower, no flashes, pulses or twinkles, the dog
//           does not walk. Auto-chosen on weak devices or when frames are
//           measured slow.
// static  : a still scene (each shape at its still position). Auto-chosen
//           when CSS animations are missing or the system asks for reduced
//           motion.
let MEASURED_SLOW = false; // shared by every card on the page
let MEASURING = false;
const cssAnimations = () => {
  try {
    const s = document.documentElement.style;
    return 'animationName' in s || 'webkitAnimationName' in s;
  } catch (e) {
    return false;
  }
};
const weakDevice = () => {
  const nav = window.navigator || {};
  const cores = num(nav.hardwareConcurrency);
  const mem = num(nav.deviceMemory);
  return (cores !== null && cores <= 2) || (mem !== null && mem <= 1);
};
const detectTier = (cfg) => {
  const p = cfg.performance || 'auto';
  if (p === 'high') return 'full';
  if (p === 'low') return 'reduced';
  if (p === 'static') return 'static';
  if (!cssAnimations()) return 'static';
  const rm = mq('(prefers-reduced-motion: reduce)');
  if (rm && rm.matches) return 'static';
  if (weakDevice() || MEASURED_SLOW) return 'reduced';
  return 'full';
};

// Parse "240", "240px", 240 -> 240 (px), anything else -> null.
const pxOf = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const m = String(v || '').trim().match(/^(\d+(?:\.\d+)?)(px)?$/);
  return m ? Number(m[1]) : null;
};

let UID = 0;

const DEFAULT_CONFIG = {
  source: 'entity', sun_entity: 'sun.sun', height: '240px', dog: true, show_clock: true, show_condition: true, show_temperature: true,
  pet_size: 'normal', pet_color: 'default', theme: 'auto', font: 'default', text_size: 'normal',
  weather_strength: 'normal', performance: 'auto',
};
const OVERLAY_POSITIONS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const validateConfig = (config) => {
  const fail = (message) => { throw new Error(`pixel-weather-card: ${message}`); };
  if (!config || typeof config !== 'object') fail('invalid configuration');
  if (config.source !== undefined && config.source !== 'entity' && config.source !== 'open-meteo') fail('"source" must be entity or open-meteo');
  if (config.entity !== undefined && (typeof config.entity !== 'string' || config.entity.indexOf('.') < 1)) fail('"entity" must be an entity id, for example weather.home');
  if (config.cards !== undefined && !Array.isArray(config.cards)) fail('"cards" must be a list of card configurations');
  if (config.columns !== undefined && !(Array.isArray(config.columns) && config.columns.every((weight) => Number(weight) > 0))) fail('"columns" must be a list of widths, for example [2, 1]');
  if (config.overlay_position !== undefined && OVERLAY_POSITIONS.indexOf(config.overlay_position) < 0) fail(`"overlay_position" must be one of ${OVERLAY_POSITIONS.join(', ')}`);
  if (config.condition_map !== undefined && (!config.condition_map || typeof config.condition_map !== 'object' || Array.isArray(config.condition_map))) fail('"condition_map" must map states to conditions');
};

class PixelWeatherCard extends HTMLElement {
  static getStubConfig(hass) {
    return { entity: findWeatherEntity((hass && hass.states) || {}) || 'weather.home' };
  }

  static async getConfigElement() {
    await ensureHaForm();
    return document.createElement(PWC_EDITOR_TAG);
  }

  static get icon() {
    return wxIcon;
  }

  constructor() {
    super();
    this._uid = `pwc${UID += 1}`;
    this._visible = true;
    this._onscreen = true;
  }

  setConfig(config) {
    validateConfig(config);
    const old = this._config;
    this._config = { ...DEFAULT_CONFIG, ...config };
    this._wxKey = null;
    this._petKey = null;
    this._ovKey = null;
    this._lookKey = null;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="root"><div class="stage"><div class="wx"></div><div class="doglayer"></div></div><div class="fg"><div class="ov"></div><div class="cards"></div></div></div>`;
    }
    const cardsChanged = !old || JSON.stringify(old.cards || []) !== JSON.stringify(this._config.cards || []);
    if (cardsChanged) this._buildCards();
    this._render();
  }

  set hass(hass) {
    const prev = this._hass;
    this._hass = hass;
    (this._children || []).forEach((el) => { el.hass = hass; });
    if (!this._config) return;
    const c = this._config;
    const watched = [this._entityId(), c.sun_entity, c.temperature_entity];
    const same = prev && watched.every((id) => !id || prev.states[id] === hass.states[id])
      && langOf(prev) === langOf(hass) && prefersDark(prev) === prefersDark(hass);
    if (!same) this._render();
  }

  get hass() {
    return this._hass;
  }

  // Home Assistant tells a card how it is laid out. Older versions set
  // isPanel in a panel view; newer ones set layout ("panel", "grid" in a
  // sections view, "masonry"). Both are accepted.
  set isPanel(v) { this._isPanel = !!v; this._render(); }
  get isPanel() { return !!this._isPanel; }
  set layout(v) { this._layoutMode = v; this._render(); }
  get layout() { return this._layoutMode; }

  _panel() {
    return this._isPanel || this._layoutMode === 'panel' || (this._config && this._config.height === 'full');
  }

  _heightPx() {
    return pxOf(this._config && this._config.height) || 240;
  }

  getCardSize() {
    return Math.max(2, Math.round(this._heightPx() / 50));
  }

  getGridOptions() {
    const hasCards = !!(this._config && this._config.cards && this._config.cards.length);
    return {
      columns: 12,
      rows: hasCards ? 'auto' : Math.max(2, Math.round((this._heightPx() + 8) / 64)),
      min_columns: 3,
      min_rows: 2,
    };
  }

  connectedCallback() {
    // One light tick: the clock every 10 s, the dog's next state every 30 s.
    if (!this._tick) {
      let i = 0;
      this._tick = setInterval(() => {
        i += 1;
        if (i % 3 === 0) this._petNext();
        this._render();
      }, 10000);
    }
    if (!this._ro && window.ResizeObserver) this._ro = new ResizeObserver(() => this._render());
    if (this._ro && this.shadowRoot) this._ro.observe(this.shadowRoot.querySelector('.root') || this);
    if (!this._onVis) {
      this._onVis = () => { this._visible = !document.hidden; this._pauseState(); };
    }
    document.addEventListener('visibilitychange', this._onVis);
    this._visible = !document.hidden;
    if (!this._io && window.IntersectionObserver) {
      this._io = new IntersectionObserver((entries) => {
        entries.forEach((e) => { this._onscreen = e.isIntersecting; });
        this._pauseState();
        this._measure();
      });
    }
    if (this._io) this._io.observe(this);
    const rm = mq('(prefers-reduced-motion: reduce)');
    if (rm && !this._onRm) {
      this._onRm = () => { this._wxKey = null; this._petKey = null; this._render(); };
      if (rm.addEventListener) rm.addEventListener('change', this._onRm);
      else if (rm.addListener) rm.addListener(this._onRm);
      this._rm = rm;
    }
    if (!this._onWeatherAnswer) this._onWeatherAnswer = () => this._render();
    openMeteo.listeners.add(this._onWeatherAnswer);
    this._render();
    this._measure();
  }

  disconnectedCallback() {
    openMeteo.listeners.delete(this._onWeatherAnswer);
    clearInterval(this._tick);
    this._tick = null;
    if (this._ro) this._ro.disconnect();
    if (this._io) this._io.disconnect();
    if (this._onVis) document.removeEventListener('visibilitychange', this._onVis);
    if (this._rm && this._onRm) {
      if (this._rm.removeEventListener) this._rm.removeEventListener('change', this._onRm);
      else if (this._rm.removeListener) this._rm.removeListener(this._onRm);
      this._onRm = null;
    }
  }

  // Auto tier only: watch the frame rate for about 2.5 s while the card is
  // visible. A median frame time over 45 ms moves every card on the page to
  // the reduced tier, once.
  _measure() {
    if (MEASURED_SLOW || MEASURING || !this._config || (this._config.performance || 'auto') !== 'auto') return;
    if (this._tier !== 'full' || !this._visible || !this._onscreen || !window.requestAnimationFrame) return;
    MEASURING = true;
    const times = [];
    let last = 0;
    const t0 = Date.now();
    const step = (t) => {
      if (last) times.push(t - last);
      last = t;
      if (Date.now() - t0 < 2500 && !document.hidden) { window.requestAnimationFrame(step); return; }
      MEASURING = false;
      if (times.length < 10) return;
      times.sort((a, b) => a - b);
      const median = times[Math.floor(times.length / 2)];
      this._frameMs = Math.round(median);
      if (median > 45) {
        MEASURED_SLOW = true;
        document.querySelectorAll(PWC_TAG).forEach((el) => { if (el._render) { el._wxKey = null; el._render(); } });
        this._wxKey = null;
        this._render();
      }
    };
    window.requestAnimationFrame(step);
  }

  _pauseState() {
    const stage = this._stage();
    if (stage) {
      const p = !this._visible || !this._onscreen;
      if (p) stage.classList.add('paused'); else stage.classList.remove('paused');
    }
  }

  _stage() {
    return this.shadowRoot && this.shadowRoot.querySelector('.stage');
  }

  _st(id) {
    return id && this._hass && this._hass.states ? this._hass.states[id] : undefined;
  }

  // ------------------------------------------------------------ layout

  _layout() {
    const root = this.shadowRoot.querySelector('.root');
    const panel = this._panel();
    if (panel) this.setAttribute('panel', ''); else this.removeAttribute('panel');
    const grid = !panel && this._layoutMode === 'grid';
    if (grid) this.setAttribute('grid', ''); else this.removeAttribute('grid');
    const hasCards = !!(this._config.cards && this._config.cards.length);
    if (!panel) {
      const h = this._config.height === 'full' ? null : (pxOf(this._config.height) !== null ? `${pxOf(this._config.height)}px` : String(this._config.height || '240px'));
      // With child cards the card grows with them; otherwise a fixed height.
      root.style.minHeight = h || '';
      root.style.height = hasCards || grid ? '' : (h || '');
      this.style.minHeight = '';
      this._pxHeight = false;
    } else {
      root.style.height = '';
      root.style.minHeight = '';
      // Old WebViews (Chrome 101 on an Android 7 wall phone) gave the card a
      // height of 0 in a panel view: Home Assistant sizes the view in dvh,
      // which they do not know. In that case take the room left under the
      // card's top edge, in plain pixels, and keep doing so on every layout
      // (the device may be turned).
      if (this._pxHeight || !this.clientHeight) {
        const avail = Math.round(window.innerHeight - this.getBoundingClientRect().top);
        if (avail > 100) {
          this._pxHeight = true;
          if (this.style.minHeight !== `${avail}px`) this.style.minHeight = `${avail}px`;
        }
      }
    }
    const W = root.clientWidth || this.clientWidth || 640;
    const H = root.clientHeight || this.clientHeight || 240;
    // Design grid: 640 wide in landscape, 360 in portrait, at least 160
    // high, scaled to the card. At 640 x 360 the scale is exactly 1.
    const portrait = W < H * 0.9;
    const base = portrait ? 360 : 640;
    let s = W / base;
    if (H / s < 160) s = H / 160;
    s = clamp(s, 0.4, 4);
    return { W, H, s, lw: Math.round(W / s), lh: Math.round(H / s), portrait, panel };
  }

  // ------------------------------------------------------------ reading

  _hm(date) {
    const tz = this._hass && this._hass.config && this._hass.config.time_zone;
    let parts;
    try {
      parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(tz ? { timeZone: tz } : {}) }).formatToParts(date);
    } catch (e) {
      return { h: date.getHours(), m: date.getMinutes() };
    }
    const get = (t) => Number((parts.find((p) => p.type === t) || {}).value);
    const h = get('hour');
    return { h: h === 24 ? 0 : h, m: get('minute') };
  }

  // Night without a sun entity: sunrise and sunset from Home Assistant's
  // latitude and longitude (simple solar declination, within about 15 min),
  // or, without them, an approximation at 45 degrees north on the local clock.
  _isNight(date) {
    const cfg = (this._hass && this._hass.config) || {};
    const lat = num(cfg.latitude);
    const lon = num(cfg.longitude);
    const doy = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86400000);
    if (lat !== null && lon !== null) {
      const rad = Math.PI / 180;
      const decl = 23.44 * Math.sin(2 * Math.PI * (284 + doy) / 365);
      const cosH = -Math.tan(lat * rad) * Math.tan(decl * rad);
      if (cosH <= -1) return false;
      if (cosH >= 1) return true;
      const dayLen = (2 * Math.acos(cosH) / rad) / 15;
      const noonUtc = 12 - lon / 15;
      const utc = date.getUTCHours() + date.getUTCMinutes() / 60;
      const diff = ((utc - noonUtc + 36) % 24) - 12;
      return Math.abs(diff) > dayLen / 2;
    }
    const dayLen = 12 + 3.4 * Math.sin((2 * Math.PI * (doy - 80)) / 365);
    const jan = new Date(date.getFullYear(), 0, 1).getTimezoneOffset();
    const noon = 12.5 + (date.getTimezoneOffset() < jan ? 1 : 0);
    const h = date.getHours() + date.getMinutes() / 60;
    return h < noon - dayLen / 2 || h > noon + dayLen / 2;
  }

  // The entity that gives the weather: the configured one, or else one the
  // card finds itself. None with the built-in Open-Meteo source.
  _entityId() {
    const c = this._config;
    if (c.source === 'open-meteo') return null;
    if (c.entity) return c.entity;
    const states = (this._hass && this._hass.states) || {};
    if (!this._foundEntity || !states[this._foundEntity]) this._foundEntity = findWeatherEntity(states);
    return this._foundEntity;
  }

  _reading() {
    const c = this._config;
    if (c.source === 'open-meteo') return readOpenMeteo(this._hass);
    return readEntity(this._hass, this._entityId(), c.condition_map);
  }

  _weather() {
    const reading = this._reading();
    const sun = this._st(this._config.sun_entity);
    let night;
    if (sun && !KO.has(sun.state)) night = sun.state === 'below_horizon';
    else if (reading.isDay !== undefined) night = !reading.isDay;
    else if (reading.condition === 'clear-night') night = true;
    else night = this._isNight(new Date());
    return { reading, state: reading.state, kind: WX_KIND[reading.condition] || 'none', night };
  }

  _condWord(wx) {
    const S = tr(this._hass);
    if (!wx.state) {
      if (!this._hass) return '';
      return this._entityId() ? S.missing : S.nosource;
    }
    const key = KO.has(wx.state) ? (wx.state === 'unknown' ? 'unknown' : 'unavailable') : wx.state;
    const loc = this._hass && this._hass.localize;
    if (loc) {
      try {
        const k = KO.has(wx.state) ? `state.default.${key}` : `component.weather.entity_component._.state.${key}`;
        const v = loc(k);
        if (v && v !== k) return v;
      } catch (e) { /* fall back to the table */ }
    }
    return S.cond[key] || key;
  }

  // The source's temperature, or a sensor's when one is named.
  _temperature(reading, sensorId) {
    const c = this._config;
    let v = null;
    let unit = '';
    const s = this._st(sensorId || c.temperature_entity);
    if (s && !KO.has(s.state)) {
      v = num(s.state);
      unit = (s.attributes && s.attributes.unit_of_measurement) || '';
    }
    if (v === null) {
      v = reading.temperature;
      unit = reading.temperatureUnit;
    }
    if (v === null) return null;
    if (!unit) unit = (this._hass && this._hass.config && this._hass.config.unit_system && this._hass.config.unit_system.temperature) || '°C';
    const lang = langOf(this._hass);
    let sep = '.';
    try { sep = new Intl.NumberFormat(lang).format(1.5).charAt(1) === ',' ? ',' : '.'; } catch (e) { /* keep "." */ }
    const r = Math.round(v * 10) / 10;
    let txt = String(Math.abs(r) % 1 === 0 ? Math.round(r) : r).replace('.', sep);
    const u = String(unit).replace(/\s/g, '');
    txt += u.indexOf('F') >= 0 ? '°F' : u.indexOf('K') === 0 ? 'K' : '°C';
    return txt;
  }

  _clockText() {
    const { h, m } = this._hm(new Date());
    const tf = this._hass && this._hass.locale && this._hass.locale.time_format;
    let h12 = tf === '12';
    if (tf !== '12' && tf !== '24') {
      try {
        const o = new Intl.DateTimeFormat(langOf(this._hass) === 'fr' ? 'fr' : ((this._hass && this._hass.locale && this._hass.locale.language) || 'en'), { hour: 'numeric' }).resolvedOptions();
        h12 = o.hour12 === true || o.hourCycle === 'h12' || o.hourCycle === 'h11';
      } catch (e) { h12 = false; }
    }
    const mm = String(m).padStart(2, '0');
    if (h12) return { main: `${h % 12 || 12}:${mm}`, suffix: h < 12 ? 'AM' : 'PM' };
    return { main: `${String(h).padStart(2, '0')}:${mm}`, suffix: '' };
  }

  // ------------------------------------------------------------ drawing

  _render() {
    if (!this.shadowRoot || !this._config) return;
    const L = this._layout();
    const c = this._config;
    const tier = detectTier(c);
    const tierChanged = tier !== this._tier;
    this._tier = tier;
    this.setAttribute('data-tier', tier);
    const stage = this._stage();
    stage.className = `stage${tier === 'static' ? '' : ' anim'}${tier === 'reduced' ? ' reduced' : ''}${!this._visible || !this._onscreen ? ' paused' : ''}`;
    stage.style.width = `${L.lw}px`;
    stage.style.height = `${L.lh}px`;
    stage.style.transform = `scale(${L.s})`;
    stage.style.webkitTransform = `scale(${L.s})`;

    const look = resolveLook(c, this._hass);
    this._applyLook(look);
    const wx = this._weather();
    const wxKey = `${wx.kind}|${wx.night}|${tier}|${c.weather_strength}|${look.mode}|${look.ground}|${L.lw}x${L.lh}|${c.time_offset || 0}`;
    if (wxKey !== this._wxKey) {
      this._wxKey = wxKey;
      const sc = sceneHtml({ kind: wx.kind, night: wx.night, W: L.lw, H: L.lh, portrait: L.portrait, strength: c.weather_strength, tones: look.tones, tier, offset: Number(c.time_offset) || 0, uid: this._uid });
      this._wxCount = sc.count;
      stage.querySelector('.wx').innerHTML = sc.html;
    }
    this._placePet(L, wx, tier, look);
    this._overlay(L, wx);
    if (tierChanged) this._measure();
  }

  // Colours and font go to the stylesheet as CSS variables. A card option
  // is written to the public variable, so it wins over a theme's value.
  _applyLook(look) {
    const c = this._config;
    const key = JSON.stringify([look.mode, look.ground, c.background_color, c.text_color, c.secondary_text_color, c.font]);
    if (key === this._lookKey) return;
    this._lookKey = key;
    const root = this.shadowRoot.querySelector('.root');
    const set = (name, value) => {
      if (value) root.style.setProperty(name, String(value)); else root.style.removeProperty(name);
    };
    set('--pwc-ground', look.ground);
    set('--pwc-text', look.theme.text);
    set('--pwc-secondary-text', look.theme.secondaryText);
    set('--pwc-sand', look.theme.sand);
    set('--pwc-sand-edge', look.theme.sandEdge);
    set('--pwc-font', fontFamilyOf(c));
    set('--pixel-weather-ground', c.background_color ? look.ground : '');
    set('--pixel-weather-text-color', c.text_color);
    set('--pixel-weather-secondary-text-color', c.secondary_text_color);
    this.setAttribute('data-theme', look.mode);
  }

  _overlay(L, wx) {
    const c = this._config;
    const ov = this.shadowRoot.querySelector('.ov');
    const clock = c.show_clock !== false ? this._clockText() : null;
    const word = c.show_condition !== false ? this._condWord(wx) : '';
    const temp = c.show_temperature !== false ? this._temperature(wx.reading) : null;
    const second = c.show_temperature !== false && c.second_temperature_entity ? this._temperature(NO_READING, c.second_temperature_entity) : null;
    const position = c.overlay_position && c.overlay_position !== 'top-left' ? c.overlay_position : '';
    if (position) this.setAttribute('overlay', position); else this.removeAttribute('overlay');
    // Pixel size of the numerals grows with the card (2 to 6 screen px).
    const px = clamp(clamp(Math.round(L.H / 90), 2, 6) + (TEXT_SIZE_STEP[c.text_size] || 0), 2, 8);
    const pixelWord = c.font === 'pixel' && word ? pixelCapitals(word) : null;
    const key = `${clock && clock.main}|${clock && clock.suffix}|${word}|${temp}|${second}|${px}|${pixelWord !== null}`;
    if (key === this._ovKey) return;
    this._ovKey = key;
    if (!clock && !word && !temp && !second) { ov.innerHTML = ''; ov.style.display = 'none'; return; }
    ov.style.display = '';
    const tpx = Math.max(2, px - 1);
    let wordHtml = '';
    if (pixelWord !== null) wordHtml = `<span class="cond">${pixText(pixelWord, Math.max(2, Math.round(px / 2)))}</span>`;
    else if (word) wordHtml = `<span class="cond" style="font-size:${clamp(Math.round(px * 3.6), 12, c.text_size === 'large' ? 30 : 22)}px">${esc(word)}</span>`;
    ov.innerHTML = `${clock ? `<div class="clock">${pixText(clock.main, px)}${clock.suffix ? pixText(clock.suffix, Math.max(1, Math.round(px / 2)), 'ampm') : ''}</div>` : ''}
      ${temp || second || word ? `<div class="line">${temp ? `<span class="temp">${pixText(temp, tpx)}</span>` : ''}${second ? `<span class="temp second">${pixText(second, Math.max(2, tpx - 1))}</span>` : ''}${wordHtml}</div>` : ''}`;
  }

  // -------------------------------------------------------------- cards

  // Child cards: ordinary Home Assistant card configurations, drawn above
  // the scene with Home Assistant's own card helpers. They take touches;
  // the scene never does.
  async _buildCards() {
    const token = (this._buildToken = (this._buildToken || 0) + 1);
    const holder = this.shadowRoot.querySelector('.cards');
    const list = (this._config.cards || []).filter((x) => x && typeof x === 'object');
    this._children = [];
    holder.innerHTML = '';
    if (!list.length) { holder.style.display = 'none'; return; }
    holder.style.display = '';
    let helpers = null;
    try {
      helpers = window.loadCardHelpers ? await window.loadCardHelpers() : null;
    } catch (e) {
      helpers = null;
    }
    if (token !== this._buildToken) return;
    if (!helpers || !helpers.createCardElement) {
      holder.innerHTML = `<div class="note">${esc(tr(this._hass).nocards)}</div>`;
      return;
    }
    // With "columns: [2, 1]" the children sit side by side in columns of
    // those relative widths; a child names its column with "column: 2".
    const weights = (this._config.columns || []).map(Number);
    const inColumns = weights.length > 1;
    holder.classList.toggle('columns', inColumns);
    const columns = inColumns ? weights.map((weight) => {
      const column = document.createElement('div');
      column.className = 'column';
      column.style.webkitBoxFlex = String(weight);
      column.style.flex = `${weight} 1 0`;
      holder.appendChild(column);
      return column;
    }) : [holder];
    const make = (conf) => {
      const el = helpers.createCardElement(conf);
      if (this._hass) el.hass = this._hass;
      // Home Assistant asks for a rebuild when a card's code loads late.
      el.addEventListener('ll-rebuild', (ev) => {
        ev.stopPropagation();
        const fresh = make(conf);
        el.parentNode.replaceChild(fresh, el);
        const i = this._children.indexOf(el);
        if (i >= 0) this._children[i] = fresh;
      });
      return el;
    };
    list.forEach((conf) => {
      // "column" and "fill" are ours; the child card never sees them.
      const { column, fill, ...cardConfig } = conf;
      const wrap = document.createElement('div');
      wrap.className = fill === true ? 'child fill' : 'child';
      if (fill === false) wrap.dataset.natural = '';
      const el = make(cardConfig);
      wrap.appendChild(el);
      columns[clamp((Number(column) || 1) - 1, 0, columns.length - 1)].appendChild(wrap);
      this._children.push(el);
    });
    // A child alone in its column takes the column's height, unless it says "fill: false".
    if (inColumns) columns.forEach((column) => { if (column.children.length === 1 && !('natural' in column.firstChild.dataset)) column.firstChild.classList.add('fill'); });
  }

  // ---------------------------------------------------------------- pet

  _petNext() {
    const d = this._pet || (this._pet = { state: 'sit', x: null, to: null, dir: 1, n: 0 });
    d.n += 1;
    if (d.state === 'walk' && d.to !== null) d.x = d.to;
    d.to = null;
    d.state = ['sit', 'walk', 'sit', 'lie'][d.n % 4];
  }

  // A mood that overrides the 30-second cycle: forced (preview) or asleep
  // between 22:00 and 07:00, Home Assistant's time zone.
  _petMood() {
    const forced = this._config.pet_state || this._config.dog_state;
    if (PET_STATE_NAMES.indexOf(forced) >= 0) return forced;
    const h = this._hm(new Date()).h;
    if (h >= 22 || h < 7) return 'sleep';
    return null;
  }

  _placePet(L, wx, tier, look) {
    const c = this._config;
    const layer = this._stage().querySelector('.doglayer');
    const noPet = () => {
      if (this._petKey !== '') { layer.innerHTML = ''; this._petKey = ''; }
    };
    const kind = petKind(c);
    if (kind === 'none') { noPet(); return; }
    const states = PETS[kind].states;
    let px = petPixel(c);
    const withOutline = look.mode === 'light';
    const sizeOf = (frames) => ({
      w: (frames[0][0].length + (withOutline ? 2 : 0)) * px,
      h: (frames[0].length + (withOutline ? 1 : 0)) * px,
    });
    if (!this._pet) this._petNext();
    const d = this._pet;
    const anim = tier !== 'static';
    const mood = this._petMood();
    if (mood && mood !== 'walk') d.to = null;
    let state = mood || d.state;
    if (state === 'walk' && tier !== 'full') state = 'sit';
    const snow = wx.kind === 'snow' || wx.kind === 'sleet';
    let frames = states[state].frames(snow);
    let size = sizeOf(frames);
    // It lives on a thin sand band along the bottom edge.
    const band = L.lh - 8;
    const zone = { from: 10, to: L.lw - 10 };
    // A pet too big for the card is drawn one size smaller rather than dropped.
    const fits = () => zone.to - zone.from >= size.w + 4 && band >= size.h + 10;
    const smaller = Object.keys(PET_PIXEL).map((name) => PET_PIXEL[name]).filter((pixel) => pixel < px).sort((a, b) => b - a);
    while (!fits() && smaller.length) {
      px = smaller.shift();
      size = sizeOf(frames);
    }
    if (!fits()) { noPet(); return; }
    const lo = zone.from;
    const hi = zone.to - size.w;
    if (d.x === null || d.x < lo || d.x > hi) d.x = Math.round(lo + (hi - lo) * (0.55 + 0.35 * rnd(d.n + 7)));
    if (state === 'walk' && d.to === null) {
      // A slow walk to the other half of the band.
      const far = d.x - lo > hi - d.x ? lo + (hi - lo) * 0.15 * rnd(d.n) : hi - (hi - lo) * 0.15 * rnd(d.n);
      d.to = Math.round(far);
      d.dir = d.to >= d.x ? 1 : -1;
    }
    if (d.to !== null && (d.to < lo || d.to > hi)) d.to = clamp(d.to, lo, hi);
    if (state === 'walk' && (d.to === null || Math.abs(d.to - d.x) < 12)) {
      state = 'sit';
      frames = states.sit.frames(snow);
      size = sizeOf(frames);
    }
    const top = Math.round(band - size.h);
    const coat = `${kind}|${px}|${look.mode}|${c.pet_color}|${JSON.stringify(c.pet_colors || '')}`;
    const timeOffset = Number(c.time_offset) || 0;
    const key = `${state}|${d.x}|${d.to}|${d.dir}|${top}|${snow}|${anim}|${L.lw}x${L.lh}|${coat}|${timeOffset}`;
    if (key === this._petKey) return;
    this._petKey = key;
    const st = states[state];
    const n = frames.length;
    const palette = petPalette(kind, c, look.theme.petOutline);
    const frameHtml = frames.map((frame, i) => {
      const delay = st.anim ? `animation-delay:-${(((n - i) % n) / n * st.period + timeOffset).toFixed(2)}s;` : '';
      const svg = spriteSvg(withOutline ? outlined(frame) : frame, px, palette);
      return `<i class="dogf${i ? '' : ' first'}${st.anim ? ` ${st.anim}` : ''}" style="${delay}animation-duration:${st.period}s">${svg}</i>`;
    }).join('');
    // Walking: CSS moves the pet in steps (about 3 per second), then it sits.
    let move = '';
    if (state === 'walk' && d.to !== null && d.to !== d.x) {
      const dist = Math.abs(d.to - d.x);
      const dur = Math.max(6, dist / 6);
      move = `--walk:${d.to - d.x}px;animation:dogwalk ${dur.toFixed(1)}s steps(${Math.round(dur * 3)}) 1 forwards`;
    }
    const zz = state === 'sleep' ? `<i class="zz">${pixText('z', 2)}</i>` : '';
    layer.innerHTML = `<div class="band" style="top:${band}px"></div><div class="dog" style="left:${d.x}px;top:${top}px;width:${size.w}px;height:${size.h}px">
      <div class="dogmove" style="${move}"><div class="dogface" style="transform:scaleX(${d.dir})">${frameHtml}</div>${zz}</div></div>`;
    const mover = layer.querySelector('.dogmove');
    if (move) {
      mover.addEventListener('animationend', () => {
        // Arrived: sit where it stopped until the next tick.
        d.x = d.to;
        d.to = null;
        d.state = 'sit';
        this._render();
      }, { once: true });
    }
  }
}

/* Older engines first: every rule that uses a newer feature has a plain
   fallback just before it. No inset, no dvh without vh first, no
   aspect-ratio, no container queries, no color-mix, no nesting. */
const STYLE = `
  :host {
    display: block;
    -webkit-tap-highlight-color: transparent;
  }
  :host([grid]) { height: 100%; }
  /* Panel view: the whole height under Home Assistant's header. vh first:
     Chrome 101 has no dvh. min-height too: Home Assistant's panel view sets
     height: 100% on the card from outside, and its own containers are sized
     in dvh, so on Chrome 101 that 100% is 0; a minimum height is not
     overridden. The JS adds a pixel min-height if the card still gets 0. */
  :host([panel]) {
    height: calc(100vh - var(--header-height, 56px));
    height: calc(100dvh - var(--header-height, 56px));
    min-height: calc(100vh - var(--header-height, 56px));
    min-height: calc(100dvh - var(--header-height, 56px));
  }
  .root {
    position: relative; overflow: hidden; box-sizing: border-box;
    background: var(--pixel-weather-ground, var(--pwc-ground, #1b1814));
    color: var(--pixel-weather-text-color, var(--pwc-text, #f4ead6));
    border-radius: var(--ha-card-border-radius, 12px);
    border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, transparent));
    box-shadow: var(--ha-card-box-shadow, none);
    font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, "Helvetica Neue", "Noto Sans", sans-serif));
    -webkit-user-select: none; user-select: none;
  }
  :host([grid]) .root { height: 100%; }
  :host([panel]) .root { height: 100%; border-radius: 0; border: 0; box-shadow: none; }
  .stage {
    position: absolute; left: 0; top: 0; overflow: hidden;
    -webkit-transform-origin: 0 0; transform-origin: 0 0;
    pointer-events: none;
  }
  .wx, .doglayer { position: absolute; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none; }
  .fg { position: relative; z-index: 1; pointer-events: none; box-sizing: border-box; }
  .ov {
    display: -webkit-box; display: flex; -webkit-box-orient: vertical; flex-direction: column;
    -webkit-box-align: start; align-items: flex-start;
    padding: 12px 14px 4px; pointer-events: none;
  }
  .ov .px { display: block; }
  .clock { display: -webkit-box; display: flex; -webkit-box-align: end; align-items: flex-end; color: var(--pixel-weather-text-color, var(--pwc-text, #f4ead6)); }
  .clock .ampm { margin-left: 6px; color: var(--pixel-weather-secondary-text-color, var(--pwc-secondary-text, #b9ab93)); }
  .line { display: -webkit-box; display: flex; -webkit-box-align: center; align-items: center; margin-top: 8px; }
  .temp { color: var(--pixel-weather-text-color, var(--pwc-text, #f4ead6)); margin-right: 10px; }
  .cond { color: var(--pixel-weather-secondary-text-color, var(--pwc-secondary-text, #b9ab93)); line-height: 1.2; font-family: var(--pwc-font, inherit); }
  .cards { padding: 8px; pointer-events: none; box-sizing: border-box; }
  .child { pointer-events: auto; }
  .child + .child { margin-top: 8px; }
  .cards.columns { display: -webkit-box; display: flex; -webkit-box-align: stretch; align-items: stretch; }
  .column { min-width: 0; display: -webkit-box; display: flex; -webkit-box-orient: vertical; flex-direction: column; pointer-events: none; }
  .column + .column { margin-left: 8px; }
  /* A filling child is at least as tall as its column; when its content is
     taller, it scrolls inside its own box. */
  .child.fill { -webkit-box-flex: 1; flex: 1 1 auto; min-height: 0; overflow-y: auto; display: -webkit-box; display: flex; -webkit-box-orient: vertical; flex-direction: column; }
  .child.fill > * { -webkit-box-flex: 1; flex: 1 0 auto; }
  /* In a panel view the cards share the screen's height and scroll by
     themselves, column by column, so the page never scrolls. */
  :host([panel]) .fg { height: 100%; display: -webkit-box; display: flex; -webkit-box-orient: vertical; flex-direction: column; }
  :host([panel]) .cards { -webkit-box-flex: 1; flex: 1 1 auto; min-height: 0; overflow-y: auto; }
  :host([panel]) .cards.columns { overflow: hidden; }
  :host([panel]) .column { overflow-y: auto; }
  /* Overlay elsewhere than the top left corner. */
  :host([overlay$="right"]) .ov { -webkit-box-align: end; align-items: flex-end; }
  :host([overlay^="bottom"]) .fg { height: 100%; }
  :host([overlay^="bottom"]) .ov { position: absolute; left: 0; right: 0; bottom: 0; padding-bottom: 12px; }
  .temp.second { color: var(--pixel-weather-secondary-text-color, var(--pwc-secondary-text, #b9ab93)); }
  .note { pointer-events: auto; color: var(--pixel-weather-text-color, var(--pwc-text, #f4ead6)); background: var(--pwc-ground, #1b1814); padding: 8px; font-size: 14px; }

  /* ---- weather scene (behind everything, never touchable) ---- */
  .wxin { position: absolute; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none; overflow: hidden; }
  .wxs0, .wxa { position: absolute; left: 0; top: 0; display: block; line-height: 0; }
  .wxa svg, .wxs0 svg { display: block; }
  /* Still positions (frozen frames). */
  .drift, .gust { -webkit-transform: translate3d(var(--xs), 0, 0); transform: translate3d(var(--xs), 0, 0); }
  .drp, .flk { -webkit-transform: translate3d(var(--xs), var(--ys), 0); transform: translate3d(var(--xs), var(--ys), 0); }
  .anim .wxa { animation-duration: var(--d); animation-delay: var(--dl); animation-iteration-count: infinite; animation-timing-function: linear; }
  .anim .drift { animation-name: wxdrift; }
  .anim .drp { animation-name: wxrain; }
  .anim .flk { animation-name: wxsnow; }
  .anim .gust { animation-name: wxgust; }
  .anim .tw { animation-name: wxtw; animation-timing-function: steps(1, end); }
  .anim .pulse { animation-name: wxpulse; animation-timing-function: steps(1, end); }
  .anim .flash { animation-name: wxflash; animation-timing-function: steps(1, end); }
  .flash { opacity: 0; }
  .anim .drift, .anim .drp, .anim .flk, .anim .gust { animation-timing-function: steps(var(--st)); }
  .paused .wxa { animation-play-state: paused; }
  @keyframes wxdrift { from { transform: translate3d(var(--x0), 0, 0); } to { transform: translate3d(var(--x1), 0, 0); } }
  @keyframes wxrain { from { transform: translate3d(var(--x0), -20px, 0); } to { transform: translate3d(var(--x1), var(--fall), 0); } }
  @keyframes wxsnow {
    0% { transform: translate3d(var(--x0), -20px, 0); }
    25% { transform: translate3d(calc(var(--x0) + var(--sw)), calc(var(--fall) * 0.25), 0); }
    50% { transform: translate3d(var(--x0), calc(var(--fall) * 0.5), 0); }
    75% { transform: translate3d(calc(var(--x0) - var(--sw)), calc(var(--fall) * 0.75), 0); }
    100% { transform: translate3d(var(--x1), var(--fall), 0); }
  }
  @keyframes wxgust {
    0% { transform: translate3d(var(--x0), 0, 0); opacity: 0; }
    3% { opacity: 1; }
    40% { transform: translate3d(var(--x1), 0, 0); opacity: 1; }
    41%, 100% { transform: translate3d(var(--x1), 0, 0); opacity: 0; }
  }
  @keyframes wxtw { 0% { opacity: 1; } 40% { opacity: .3; } 60% { opacity: 1; } 100% { opacity: 1; } }
  @keyframes wxpulse { 0% { opacity: 1; } 50% { opacity: .45; } 100% { opacity: .45; } }
  /* One dim double flash of the sky tone every 30 seconds, never white. */
  @keyframes wxflash { 0% { opacity: 0; } 96% { opacity: 1; } 96.6% { opacity: 0; } 97.4% { opacity: .7; } 98% { opacity: 0; } 100% { opacity: 0; } }

  /* ---- the pet: never touchable ---- */
  .band { position: absolute; left: 0; right: 0; height: 4px; background: var(--pwc-sand, #6e604b); border-top: 2px solid var(--pwc-sand-edge, #cdb48a); box-sizing: border-box; }
  .dog { position: absolute; }
  .dogmove, .dogface { position: absolute; left: 0; top: 0; right: 0; bottom: 0; }
  .dogf { position: absolute; left: 0; bottom: 0; display: block; opacity: 0; }
  .dogf.first { opacity: 1; }
  .dogf svg { display: block; }
  .zz { position: absolute; right: -6px; top: -8px; color: var(--pwc-secondary-text, #b9ab93); opacity: 0; }
  .anim .dogf.dogf2 { animation-name: dogf2; animation-timing-function: steps(1, end); animation-iteration-count: infinite; }
  .anim .dogf.dogf4 { animation-name: dogf4; animation-timing-function: steps(1, end); animation-iteration-count: infinite; }
  .anim .dogf.dogwag { animation-name: dogwag0; animation-timing-function: steps(1, end); animation-iteration-count: infinite; animation-delay: 0s !important; }
  .anim .dogf.dogwag:not(.first) { animation-name: dogwag1; }
  .anim .dogf.dogflick { animation-name: dogwag0; animation-timing-function: steps(1, end); animation-iteration-count: infinite; animation-delay: 0s !important; }
  .anim .dogf.dogflick:not(.first) { animation-name: dogflick1; }
  .anim .dogf.dogflick.first { animation-name: dogflick0; }
  .anim .zz { animation: dogzz 4s steps(1, end) infinite; }
  .paused .dogf, .paused .zz, .paused .dogmove { animation-play-state: paused !important; }
  @keyframes dogf2 { 0% { opacity: 1; } 50% { opacity: 0; } 100% { opacity: 0; } }
  @keyframes dogf4 { 0% { opacity: 1; } 25% { opacity: 0; } 100% { opacity: 0; } }
  /* Wag: three quick wags, then a long still moment. */
  @keyframes dogwag0 { 0% { opacity: 0; } 8% { opacity: 1; } 16% { opacity: 0; } 24% { opacity: 1; } 32% { opacity: 0; } 40% { opacity: 1; } 100% { opacity: 1; } }
  @keyframes dogwag1 { 0% { opacity: 1; } 8% { opacity: 0; } 16% { opacity: 1; } 24% { opacity: 0; } 32% { opacity: 1; } 40% { opacity: 0; } 100% { opacity: 0; } }
  @keyframes dogflick0 { 0% { opacity: 0; } 6% { opacity: 1; } 100% { opacity: 1; } }
  @keyframes dogflick1 { 0% { opacity: 1; } 6% { opacity: 0; } 100% { opacity: 0; } }
  @keyframes dogzz { 0% { opacity: 0; } 50% { opacity: .9; } 85% { opacity: 0; } 100% { opacity: 0; } }
  @keyframes dogwalk { from { transform: translateX(0); } to { transform: translateX(var(--walk)); } }
  @media (prefers-reduced-motion: reduce) {
    .wxa, .dogf, .zz, .dogmove { animation: none !important; }
    .dogf { opacity: 0 !important; }
    .dogf.first { opacity: 1 !important; }
  }
`;

// --------------------------------------------------------- embedded font
// Jersey 15, Latin subset. Copyright 2023 The Soft Type Project Authors
// (https://github.com/scfried/soft-type-jersey), SIL Open Font Licence 1.1,
// see FONT-LICENSE.txt. The browser decodes it only when something on the
// page asks for the family, such as the Pixel Weather theme.
const PIXEL_FONT_FAMILY = 'Jersey 15';
// Jersey 15 is drawn small in its box; enlarged, it sits level with ordinary text.
const PIXEL_FONT_SIZE_ADJUST = '125%';
const PIXEL_FONT_WOFF2 = [
  'd09GMgABAAAAADjkABEAAAAAz+QAADiCAAEAQgAAAAAAAAAAAAAAAAAAAAAAAAAAGoEOGyAcKgZgAIQeCEQJnAwRCAqC5yyC0AMBNgIkA4YEC4MEAAQg',
  'BYccByAMgScbkcF1B0gF54EQEV+c8ShqxJoVGI2MYOMAQKgtmKiqnpOTMYStYE4t/zJyFQqjw+LJYscLRrGxMGhA24uWuOOHFVipUlx2fs2cb/lmldF9',
  'zjvh9+ygcuM65X+XHt2j/58smtzkXaSXnfu4aJ8FNQkfPZg14sbjhl2wH9jHGL9Gmyv+s7gE2ZE3nYFtI3+Skxfioc76et1JBlCvRuRCQ2dtnD6okxCf',
  'N6f15TiIBVLqygWrwA4rURxAlzgwC8D39t33cqHM0nUHnv/5K72piDzOSzWfH9NVxhLfdYjCWFFPUdNVl78ey0zrv8isLCVakE3ufCnMU4Zz3mFmn8fx',
  'msAOUDR5DZ8oZ5+RS3NX0vWiK801FWW4AbGp51HS9TQGKJ2ABAAPvFPtv8TeWpbjdOgmAccnARUgrDwPnfr+XcRC0L1A0oLQGhps65YbEJK4v0sojQTK',
  'uoV/p5LLOyPCJwihQYMoHkwwJRxHydChU62WmT0D5OgevO93qiQjL9rgm+T+Xv7jO/k9cdvegxTJRb9EdENSJBdx2ZAWyUHMn3iLJIjLiqxIghRBhoNq',
  'wMf8zF6hN92bV/5jIALCXK2rqtfn7021Sv8HqSHHg2u55u7WqQrnXD7SWV+5cdHFwPv9+6MdWuwm6EBSwwYpQ1AjEZSlRnP4/bsb6AaoAq0och2XQ2CN',
  'sdQ4y3Ve2tEZ47O7Cc+47LILwgsVbl20QcjJLskviMOD72s47b69f1QFUmFlawqFK00zCFmaFAiFJU1lfCbLmMpLAqgcf4RI2+1vTb/B1GoIH56ghCqg',
  'WJI9XNZX31TIuXblcNLW8NQHjmA5lWU1QlDO/86H/bRaM74p/WtrEgFTxEhTEFDQeHc0Aliz/b9VwQXBDMESawRbHBGccUZwxQfBjzFCAAIghBJDiBNH',
  'SJBFyJVPKFRKKFdOqFJLqNdAGGcKQmOj0EY7QmcfwgADCEPMQBDAEm98kdzt15MVc3QAJhMAIIAl/gSiQN44255GYx/uQMwD65Rg2Yge1D41GGgtv355',
  'j+gUW3zrhWAGZIP/LvlBPUQbmes8/38LdL4SKv3CKP7KL4CGAhesFpxRkUWHTrG81MFo6LAkgiTzOcIxznCRq9zkDiapyUxt1Tw0H23komu/jcwVn6wR',
  'KZmD8o4TnP/K17nNA6n+yYvmrnnvLUS7ZSyLSf8/+mzRZyu2TXrWplX95BCC4f8o8r0CvMEHwEd8xhfSxPnP3mJWcYSNnOcOxznKDnaygcssYwtL2cRy',
  'VnCT69xgDccQLLDEGluccMYFV7zwxgdf/BhBkBBCCSM8glhx4iVIZg+b2ctttnOPFHKiJYVKGRYqVKqLEjy2MIFmWiMkiR1d9P+/7CBDTNvFWXZziyWs',
  '5hwXOcldTjGdQ5zmAWc4wToeMoPDrEWPgooZOgyYY4UjdtjjgCduuOOBDRpjRmIUARjNVfyJESlKtETBdJBBKmlZ0mWSLU+pIsVK1KpSrUaB8aYwkUka',
  'J3ONqfTRTQ+9DNOCkUDcfGHYznYJpSQbycaLJ9OQx5REVafyi+I/y5SI/tReJFSbUPcx7CIlX2yrThhqLpY1cGAmazEtpFwEFJbvXHgwnurErBbcAKmD',
  'DgQy+RbCoWnRonC1alscXGYXMpFEpU9cSkq+ioT09bAuUeTJUghofiv9PEPZy04oikye9PzeSpnchZKkco8uk9R3cRJvJwdOhx3msUsRpVGkTnIYJGVw',
  'yTGUokwfr6Ez4Y2Nqv/s1laDcjgd4rKCxcHi0a/wYrJ5vhbsg3tFTBYmNmHGKBWN5BlnSwlJSWxH3QGjN0fIQsrz8Ix8SmJVSld9WOwIHfUNYuy/j4nC',
  'CMgpOA2gvVEslzY2tli82M63KcagB7m1MIpxliPEiNEIFC8htVQfW5xchoLK8kxwy4OAW/N4NG/SNkIGLS6bJx0yxqsz8sIAOutGByilpMk8grVhOz5+',
  'KYWWCTHqziZD1Q9DOjDDoxg02iiI4+BU4xr6OXfU4uZ4ZdNB8TXyHOnVvAqYv1FGjBZwPA33RouXi8LTQnJ6qzCSWhxEimx2GhR35+OdNwQ59D0bPMjP',
  'B5MeqOnBiaFAorIkw6JlmVncwpxXDkPNRFitDwcT6YNmagmK6GI/iCFcohBodU8XUQAO6yBYo9nYs3BSmFdFsXgl/QYtEQ4ZyEBYfhaSOo1rPhIh4FMt',
  '0mYoahOxzD3JrYpx2WUymaQMKB3tQnqPMf7lJFT1ahAfEXxLlykdZ0cPw5fjXZdJh5Z4YoJXxORpOj8UQ4aeqJF2RSjM12SP05MhKU1wsINesGExKvPl',
  'mTY9km5YfSvjuoEgJbWR45GRsBwT0amGi8e8+DH1tgJxbQCRoNgRQg5/luQrr6FYJ4GY5mVISPMENcjAS7qZniaIIo6K905Q4seQYS09Bi+GWa4lxSuS',
  'RsvU0UTTVjRjh2atas5OzdulBbu1aI+W7J0bTtvgJfbgy0lQeQx56DBN/8gZinV81rhZPMbnT6NuZRI2TN1Chle7NjoykTSUZSgalBUoDIoOZRXKGpR1',
  'KBtQhfyWk62gRdtFiemB9D9D6/vV4YCtuN2z4wTpJrx7ei27TmQsLepofrvr3b2D1N4BaE/aOjV2WVF3oclurzpJ0gpPM9Tct5FHWP7AySvlhw7dCqpi',
  'yc1BQx0h7T6R+gcAUN3Rt/XdatLcN8uRky0Zm9AHJCX9e+jYPW7yLSb7CJTTNydnXFWQYvIYB4DWYQ58Ks91reNZwsRk3pM135mrJJnYsJOzDqQmU6lL',
  'ZSthvecaooJfNvPyVkW2iql2k+uWx3Xuw6V5jgFhkFdOFofhQtFNag7j+ubsjc+2BZ+UonH16ShRpExZNWU8aWT6AKpMM8Up8yym1b1irmrKdq58/Vll',
  'YDNdR/ltr+GTo1HL9klJ8yZZ6ppX064EHnnlTpaxau5H6f/kGpUpjgPNpiXy0k8pk3eHIo2sU0d9umU+txVsfJD0SEPD0JKZIp1oJDk7yX6D8/BYttQa',
  'tlNFNUNl6rIZE/o0f5E8KYx42mKqhn2mdIEWkI9qmuS46i37uU84lYIjk9s9T8lwYE5jkK34uO6sJgzBruUfeWTs6hV+z1yvtnRkm0aPrDpyTaETxNkC',
  'i8k+CZd8zM4QsmykYlTXnd+XCaOkP5zS+m5MHutbGcU1V30q8yjosP6iGEcymAW57OW39K1Jx0x2jaqi+jCyjWOUBpOcslZX1CBmB9zUk6lvdejk6Xir',
  '/aj37Wmd2nYVJBGfHF9HOo7MHnVvRspSG5dRkR1m9VxQd9E9T+q7TjjZYh+8I6ECiI6kGtkhO1IqgOocau6CWAF6iowqYKbIqpNgp8ipAm7K2JPLxn67',
  'UFABQkdRjeyJHSUVIHUmmWqsnXcWKqpAmaKqTkKdoqYKtCn7zlUae3HSE6YwPgbY8Wj5TgG3m1wFTHNGWjK0mdGkZrYxYReT8R51zxx6Zx0zdMoYnVNx',
  'yiWmXGPKLabce0iPDD0zRi9dnPGOGZ+Y8Y0Zvx7SP0Ppz5lsXnjnn93+HtfcX6risIJak47RN3jeQq4cLAfsf2jngCAmE3YAPAKQxSBt4PoDeAS5fuYN',
  'xpeAgoqKbocyEkTpnlDHgs6REOuK1UGKNkXMRWXwctkprNSoixJs8e1TQura44kHtigtch7A6X4S3xiMcjD+YZX3QeIQr1LFC/+AZbJyK7DCAcxPH9i+',
  'zHz9yOTS1gUhfiw9jwROrnGXV0oRuQ0Xp3X6Ujk/sZkq7LFUegK2kP25pybM1ajxFqb0ZZxOknBv20d/j7goRHmSipfLSdD8BVExI4MUDWgUjlnl7lHM',
  'ETGG5/uuUHhAugT9uS9dcHVDpsb7YzGXQmotDtgq5uILknzeZpX4eO6tHVe8kd3X8a/f8+RRd0o4QFlP057ncuKPAk8rH4BCPuN01xuxyNY7kJD5KvJ5',
  '4H9shMXYybWc+Cr+kyRDov4ocTz6TwDBvD8dY9ywYfWJQMrU9Eajf2UOMnQmm0xtHRmxChrM7pjrvDZxot5yiHapXCnO4GbQaAPNSgKKX7E85TPGkWGJ',
  'IKUNVMvbgzdJmpw8p9qWPyWhfGKrqnDwfof+5Ny8Db/lwUd+nveM41L6ZjlnrJuAqm4AW6sT/1vKlZQ5NChUFi78T5lmrzDXymJTpgZoWlt0mMp1YHZq',
  'cAT5LJVOyfdH0RxMjG22MzMRKxtvA+iPthqrZUfNYYSZzQH/ZFM4E2ay4a6+zWyhgHH+UWbqTO44qNASJhcvu64iRmSUW0VJNbsaNpOzEDdVn7j5EsPh',
  'gzEUhovIwZSf6y2RMEeBMWoJoJp5YYGYKVvJEpmRWBODwdE9vhhyaK9FHMfMwltl0lBEZder/UXcwynGwF1xnne0Wka0NpH81BPAosP/8oKFjCItmCTf',
  'xNyirE+cOTfkTJxagvnO5GtrBaK/GG4oNMPZpvEnhVUw03LMWeysxHqOsma84ax0fxS+Y9bIBSTK+x0z9XvyirUPsiSXBlQCyTnNNrXf5aQTvkWcUYoP',
  'ImC3GfKmomtF2SqIa61RhaoSnVSQF3ZJqYUA0Dvym0QJRqWT/FrpD9QLb4WkDtmF/eT1CyoB+fzccEEV1HhKrAJqy9K8+94T7kylrjCYal0taEmsJQAN',
  'TvQdQYn0MDQQw140zFX/3J+BJMXxvEVCMeVZhnt3ttXasunsMmHv0KAmwlQxbQK1wqqNXsBwM4599N5drcUdjd4xQZRFXLw1NeQFa6faGovlxLnXcmtR',
  '4Z44yQlfXsg7azihgoisduXkumt4zJjvQyvFbXeduiT5TbdeOyjtntw6c0Pp8/PBfCmJwETMdjuATc5KTcPw3oXNxe1adoAyiCEWVUGWUXdrtKPeJLl3',
  '292n73o3P+EiDWzkjfFNYlYEQDBb3/2exp+QEDNrkazI5pRe4EErCRVxVktPB81ND1ejnihsO2Sc5PBVCGWeTUu3SEw/ItduPd4kVpxU9KpftOxw85Zf',
  'Dr3CV2/0orqy/6q+dAVmaWuQKkKkTWCYrudyBv82jqfc0I1RxTQlkToaK4AzdIcwGQ1/l6qqtPrDCjc1JMNEAuIu4xgmNjJkoKU8BTx7AfcaJdlqsuX0',
  'w5HH64R8j2IzkjjouHelphvZUWe1oCTuMxtqlcZIYb+J0I2esU8T40Hg376CWCzE+wqKTdR3YYOVuiNJmMO58NFZAoCRdFh1WvDey7LMhrMRaLZxyVw1',
  'MfI2B4Fmvhcir+nzoSlUWmg79wvXAPK1hZFx0Wygfbw8KmIuWhfBBTNrv/yaixAriFhcwUcLan9kQWaFvdC93TC2yqatNhU6iOjMu8iwj6ZyFgs/ceLa',
  'g9FoQGmnzOPQ5pKEhl/HN/MxNF2kk5zoQj1DW+hDAiKnP4TrFc7zLGSDwG+yxtaCKbwNx+Q8osqZhYxMualQaWcKs89KG24TIwbfjF6YxKHi/fyrsAut',
  'RC4vOKyyR708C0fPF0XCvG35lsnWFa1YTgUTju6PQV10Ves3imjxMn6/QP2G8Bq47lX56GrG+5uJyveaKosEPGg0NQDPsZYwsc6hTozhej3TlDqscnhb',
  '+Hhi7++ZgayyukVbiBXc49UuA/UFSOb82TGxzA5sMPar71Hi3mBxulsF9d17AfHHLc401ukth9p34YysX4sB7OmFcrbBjV9LjSFkicozNFqZ69lRBJvE',
  'MQJcnRqQVquprvgpgBGgV0dICsuBtEiL8UArlQXBQYsaYRj5g5j0ahI/FpiBvOP1/qUM4mov2UkrDqTCwieQ47wE2wMIf0GHRHCUEPNt1kTpgt6ICAFh',
  'lUBZ3m/TXRiq3RETla1L6OrWr1zyZ8T67bx8oJ7B0H+dzQ5WBFL/bGVFqyHENkKsYz3ycCLcSNKRUsdM2Tl/9PA7I1zxfP6k3rPnu4/RyEuX1u3Tzhio',
  '5wOw6qpS1Owh58eiYvk9R0ojh4Le9uF0IjpJdClgTdbtCBp/0pHctiYgxdxEpehK3qhC15S+aa4eovnNxJQuqiuX4CtuMbF3zC5ENuCrHSVblrOF3kqX',
  'iBs8vCivKlUpvL4obSpWfhYJi5KWI2J+eCxKiIv6NVwr6aCSC6HXJ24+gcgocqt1iKu5GWBmwqDlHypL0EQXN9tpTwLDuK/rxaI9IRg1q5KSDLeV6hNy',
  'lsLxKwEFEHjRK0iDz3iwOhPDES1SHgFFE3uYcMhRWPXfrLWHk0aIPeHYG/WUaqLs5ECzDk9WNrZjkdru3+bgIwJltd6zZzBWWRkc89nGpfLxeJjPt5gi',
  'LgmBasUpN9+YJNTKJqPKHFyxEoCJlRnQHS1fJD0BnArLpKseKM+s5oiE7/R8919Dn0yZ7bTFyAbPJtWuQ86fz8xGj2Qzyo7vsJ81McpAV3did3WwbnoI',
  'AZuiHATrmPtGRjp299qObPNFmYTnmj8MnwH88aV/1ZUzZgAqb7xxvfQzQ87fxXmLM12lutSSuFCbQW1b+2z+CaYuU9hVE1TrrYkjxqKEkjxS9bFmryp8',
  'dtdwsNQ3YmIm5c694WtlPZ4BaEjdZzgXtg7FA1vyfswReFnjNgB+wAerDbytrNAcbGOkKZGYNOPbmYQAU5lPd+UOIsYRVfsdEgkPh5/kMmPUaCRd69ht',
  'GzlKzC5EC57od4NmwVKhyjcCpua6GhEqWGrPD47sMjaas0IaFaX7+RSC303HW5H2OH1GuDJkbZdFyQch1QoF1pKd+dOaEtOlMxSw+FjRJEMxz9lzijSX',
  '3p03u/dsI9QgQNXCVdk34ib4+vRjvSWHAmkWRy5GEw6gq2Y6oCIG4aGqYqal8+vYzAiJXH2N2J/baOZXfMoaF5zLsPAGkVBTyVplZRRUq6E3qLULbkl/',
  '4anWiJ38X1tTumH79iFoMwb2KAMgnaEEr15aZUG+q6z2smuKlHbsMvmizs+Iuf180tXnVCYx12JXXyOZ83uGzE7pjJJdQmZrnzJl4XRoLa2JY3oHyVkE',
  'MoQ85hsgP+lXYYBBKpuY1WZiIayY7L62miIuNAA1nuVCJll+vtYRI1UKrxEcc+saU5X7wkLAGLozG7gDzI3jgH6/ihqyDJHACjB6RsUTBQbAxMq1xsVN',
  'TQfApNuLKU+vpo0UKcIqzVHJUfgsLOGsvNVCZ0MeQw0t1gbkICyyUjOGGn2PoO/4u9EWYiHmZfSOb5CdUKDJE615HREmlkSccvGy+tME9BqwezXVTYcp',
  'ATq00Q3wsJAH0+3u6HaRLfTGhDRHxK559YkphQZbev0y75KJke+D31vx+5WPkMdYzuHyHzl5sUwLDkHHJBRgYhNmfe9r77XWAh7Vsj6X0dAzeuRAMcJb',
  'ycatEm3aVMwsqfbebPrNng5Nlh2kSjvALpbDKIhJhv1AmeTy1lByxbA+ULwL1Q1Wg8v9H8is354g+zJ6XzPTZLRG3EZMRGFn5ZnpOaHxAs3DE2IX0r5P',
  'iXCrB/AV7krMe4aOfEBmOfIJh44S5cECxQSKh2doSUv7T3m/Tltr+qsu1SHH97ruRPX3OnBgLCY2XP/7AKC/HTi6IGLMckuxoVX8EoeqGN0k3x4m2tPX',
  'PN1r5evefU2L7dBWpsu0WXmHRFhZjC8FpdAXMteagS+WQknmwkJRIzfzyVr50rOZfj+4nhIBp3FSkeQP0XMsNjGSyYQejpxtpk+FnMuq+TsvH+u8VZFr',
  'P1nhLBiXxbOpY1gbZVdXxHcMD+AKTtkrLlgaS13agLI2YwUbb9R6rfNI9lFnrvC5W4u6yFjdQ8ggGhOzKtOeexqt9rRqsgEHcDn9XrACryCfI3LL/sv+',
  '0d1E1tz89tYbmg4uwGhtFipf6c/LU8iRTCGjAXajB9qMqVkhZia9EecSZhMqgqc+nZlHq62lygWuGRsgKh4yoRTk8PfSrEAtLhXlKYqCKo2TzlhtIVUe',
  'nyiUw3VuCm7HV8fIzDms0nXmdtVRn5AoO9g7YOAK3/o35XNkHXV7KhDJWomSt7Ep0jKQfDaUXLDV9lWeytBRRLSvtkvTSXUj9e4k0wSBgvhZkPlbxHNP',
  '7J8sAlQjMsU8nsSF/KgUyt6YPWZFodr0sO7IAk+zfRkRRzO+nhd6tEef6++X//v0Xz6YC6IVy7FShdVzpivlpHO3A5TQncXsaOb8vmG+vu8QbfTRfp9h',
  'f8j8Img0VosamK1s9cZoVV7Y1zO7RZP8PzXT74nW7O//fX17rrh2KOSPFIOOqtScynHKLuXnkwaURpfBTfHjUD1ZU23XEKIJ3XBtx93O7w9Sur5fxLjF',
  'y692zaLJteQBS3fkHS0YWKuIB5pTs3sBmu/x2iL+vbF+Ph3Z0pZX2pj5VktOZCE8HdrsWznp9A4x7K/kQ5tqacelhlKfEoxm0wewpGfox2mK5N3ku4GU',
  'Xeq2MO94Z+h8UsrXeSHnLYfPqDd7anXA1gXltUwYaNJUwwvQhK/mxvZWGH9iwth2+SNQKaQcQzoO0YT4vIEiKqCeZUtasu4KnBfXNVN2nOX8Xgnh+n7i',
  '/eabS5PUmpVTHJitKqUG52heAG7MZJkLbevjeKmKgj4kkGJ1lJbKpVX8RRugBgpf1cAV5XyzdEvdEa0GVgGTMgb9wV5nqgtSyxmv31l3PudB7nial6nN',
  'x4tJ2vQ0AevRdzaRIWv6O0JeKT8uiybFi+oSSuXSFVl3fFxt5yutfZU3at0qdu2ezTb0DgM4dvOwbZZ5GliAHuto+jLJC+le3iOyiP+g3R1TkGkbCOas',
  '0Ws5x6Y3u6lElK1Jof5/yULdJkCMzwG2RDOTPg2fmLvyE59bpyY0WMLlN6QXzw44X4w79MLGHjuviKqn7kKT2rqATBDH4YiwB4UAexn//HDNXN9dk95j',
  'tN403wjt7eBdGYAdT7epxfIA7Gqn3GpZcNhtg99v+qEaEX04UV2pXYY1ynYBo2G6AR+c7w6EmEOXOO3Y0/ldkXiHGdS7FC0MNM9oGfDlvOG4qOWEXFLJ',
  'RwGaJhw7i0Q2PTDEirhvnCYlTjVhkd8x/ZljdyZ3FNnko0nSsdNAYwnTwAvbLfK8ZcZ+Me8CPrjgDx9w2ZZjpuCqcg9XI6bKfSITEYSeOy9rvlymLzhv',
  '5y9b0DuqPr8nUsIeA2zvvutpx6fT26mjhu7ZbB8sl4GsHlh8qbkB6L5Vuc4UN23LFccntqc74+yheW+eEpSw6kA0Sd+K0B44xvT6DuXTD47sMgM27ox/',
  'YXkXOou2kFjAiukTDdEax0RlEijpJkL0oRuIycXujuzV3carTrfa05Y+mko0LDXQSIEeWK1LcQmXRyF0FGiI7rLiHYlfFxJoxyhJ2nvI2N9cTER+xBIK',
  'Ywjs7teGaELspnc7hjNB5JzeyM1+NBVHJcERAbWfPzDGwFkqMseFi4WOw4AdrtzUbsWwQ0MeGs7vcGhN09oP8HjPHNYPrWJswLDFJNvteHRCEb13HvFz',
  'RM4m5ZxE7PzwO7JgdwZHY6Uudk2xpNJPxODYIGVnNdzkNv7Yz9Q3IiOM7rFZZpc/z2NPD6nFnvnYeUOi/dCloay7Jik0yya3HHT86t5NxWIogBT6QPjn',
  'GhH8bhGRc+lvY872cpERG9Kwy4INaWW5PSJ51/d6DHB/dqCDt/nYJrb3tTDQ1hwSLNgKa6snDSH3u9p2lTyTHbjdMHrA043XFwVZlw9iXObetHmocb3L',
  'YsNzpWajg2LDv2b8ZzTk7O8YKnzJgZkbHdrqOwrSuK20lv1E9xnbe53a1jFjIB5YqB3wZsoTD+QorDYtTsvTgtPRnTeyqtW/U2j3IcKm5u5lzGY+mo6O',
  'HYlKBjQginvB0w0xU5r6qvsmTdnrv8VbmR5mkX5SYJDZ0s7OhMWim1iVX3tyxf+SuFgWt/s4d33PKLWpD0/yfoVUQdDUdURlh52c7F7SOQkGDl2T+Snq',
  '7hNeStUPPACc+hxAnL/KhSXWZUrao1LSvKjAKOAo3uI95gX7jyDgeEAziimkeCSh1vBUA2SUbu/CkbFkuj31hXWf2omM7PFWGGhICvUFn86qIM5YfJrm',
  'Nk/BrBVOp1Zg95FuTKWYTOwrWyhlm7p31uWF95TvGCWJ4oCUvtUGmjS30wuBhwF3ieLLss7rEo1YadvmAoePNHAT5eJy3/lGpfrSfVzNffxvqzCm5mN1',
  'lLI1DzRrnbcXAh1l4phWOaittBpEeqllKU834CNdSCYfxPeZThSiDt3dXIK6Z/GYjCohqww0upXlhUDCa7sPt27IF9gF8iqKfwmK8jAILPyF49f9c3xw',
  'k1uON+uFaD3cOG/t3F3YLnXrTlzWcukjBQ/lu5QoRA4P3cru0nP7Ks79unXvadrxTNf3d4jiPSjG7V1CSW+m/iVjexrY7peVBg53O78OAkw++dT2FmVL',
  'plBX4xCUfEafKmWghMuvmmrJSKAwfgwQfTFwgmP4cBpqMbXrKNmWvmLucGMBrQFuKaVih4EGRugB/z1C4qHhrXfr9BCszzp5gzZBP1AehVJbQz+u2mUH',
  'bNzb8AJxNcKRRzOeTSYbBLo5lIJO2MAUOKFAG9FfJcM6ZQm5QtyxYu9/wuY+mvIxHxUtftZeJITuDzuzQUuCgwNoDZfiMc1MR+QLOevdIwiwNdjuQqvt',
  'S2IG1MaSeWY0aFkYGGXoF5awDfgcbbBQgJNZ2BU8IUQfwzH+/gh2wCR0E46861a0JW5phu7u2c6IIo0l9AMrd4kTbMuZDwauq73qHPhrJ/MRDZiU4sM5',
  '+/IZebiVN7HTZfhkcLp5YPRiHpwJG6H7eKXtsm7d3RotntXljK+X7fLR9EmNVhkYLfMyYNPAtiFWA2CvBGUQ8bfjxHQmImmRR7pjTey38upVt917e9Q2',
  'A8fElW91100fR9TWDx4j+IEFyIC30UdEzUX8+yXG1mqOnXfB+aMA2wsEztk9yFp7FIV3cgtb+Ghq2YSE3Jg1dWApwgBYGAtHOH1t01Xlx6VwfprcEcWQ',
  'QjyA/RlJCH4Pi6OWBMLMqswSQmPeTQNLkgaCkdcH3g2IzlmOlTXO2MMBw3raxhi9+wUrb3Fkd9d62n61MS15YFFuwFv8iJk73jFzb33uDVtvr1FNS0xU',
  'BEHPd9rE9J0FiCcctupXIf8cKaRA6C3eFUCK6LfuRuM8V3WD4sMLtvaqNUbgB2bUOf9JiKkPk8ooyMfatVLntalSVek70QFfYxyuOwN/OH5BpO7JKUSz',
  'TOYclIHA57dQ62KIU1qOSLFWz4QJ/MxoAT0NLHBLF0TH7D4ew0f8YJ7t7mXt9b0ATPekadqmdgl1qDpO8QuNd0wv2OqRXNeJGmiYo+WFACfASbJSVwY+',
  'QdCx0xD93BhYMUfCnqxj24Pwph2EbIK0smQlIY0NwtgBW7nqo0J6YGnwQvDZSsdfbIjGZoy8wyKZHNLh82Mff3DE8taq5myJQ8oGvvduJVvJJ4tGm5QH',
  '5tT9jnyOBhsHzpF5oUzpSh9u5UQ7L/rIvDj/TIJEF4YDbFHVs7eqFYPZGs0WGXJYzo2QWsMkxAFbFqVRp/3AUssLASXd4JU4xnLWx4u5W+PT4TDaZD0g',
  'pRapA6o2qENqE/jQUZWtz52NTbuLigl66qb34uyzjIxC1xgmTRypfIvdujaZgWZW1QYsvVPXhl20A81oPA2cle5uDJXcJtkvWWZRn6iBbgwVXLtADsjd',
  'mSj4Erpmrr3FsL/7k7E0QaUJRsuA/7Fp4hOwAo0XaCVO3HUpXF4FVt10wX/qp2ZvBk7GnbqGpZml+zhTq2vrqnaqIY0JLLXheo8Om5nRVCf1bcwReL0i',
  'GAUbNcrcWa8kFaA3Zat1S1ZI8dPcZn+zYXNh62cVmzf5vNI8nec+Ox1bBessPVh7Spn4gGg+2LUs0+AKqSP4OInRbFtq5nCSP1o10jfRsYJF1KZmqw3L',
  'SzAAvcVE9UnQ/MNZaS38fP8FmxD3VjwXGqRVVrmSInhGZS/UVzbE7zNj7OEjMK/oT/NGE81TvywXatel9S8IV0fXrorRn/JbUjcFbyxvXUJNXLvvhVL8',
  'lrpJAxesNJ45/JaXGnGl1lXcFRH/s24QM+gMuZbf4vgjNEJRSp4mGvxxqK2UesyVFQiKHo5U8qd1XePNjmtI127Dtoat+3qmdbmsfUkMhNchia+oUspy',
  'n0O7o235aBqjKPlZT28boY0r5iPoCAa14D/luNgH5/yROKXcTQOJoa7USW4jg8Qn8XgxzZhuBZxXnhfMfaZU2APJuuxy9S7JJgfvBoLUUbcRNcOTuwU2',
  'szOQZsvvhPAeuqbkFIq3U6PGTT6i+v0QjCfzMAMh+gwAkGOLY4YGUnZWschs2p0vT/4i9mLbkeYph85WT/OT/o71jXrQpvbFpisOwIBPqTuu+hYzB7L5',
  'lOeBc1tegIeZrTR17JTQxHTiP4gBK852YUgUpAdRNRuye9B1wljtziledYqEEoKkxLOZeeRcG5KxQez7vNBh1HWRbF8pcFDcbcjhJmFZsTw8jVKeUr9e',
  'jp8oyskykAFat66eg3lDnhZXxtsH6PhRR/xt/RhXw/9PctNdM23FjRHKICkHt/K0h+4I3t6shEg+sM8euZ1oYMZzFCJ8anExS+vfL/LW+ZuGUk15uBq5',
  'qboehIWmOUzPPd2G1UfueZvn3Z6Xm3Rw/XNkL0GrKIs+RIH7h9Im1x6emcIyhZ6kEy1rWuycadPnHUe+JgaesK0fTX0rqvxUg+p768TtuOsTWelJ9I0j',
  'xBYeViLJUfrCCBo28WeyEMKQRMy/bxA+tWaYFeOvxdinWAxc3wMmXcbdFjaRlBAfKkH0MYFbMQs2rawOipyo21UcxTKwAdIY8BZGdzqqMC26I0R+e6MS',
  '55gOk4fvdt2miUqREduv5ItM5VlvWfgkkjYG8qA40HBOecB3wlp858aEEZg+F36/VdMOdH2XldzdZhHYcTE/az6mMUiDzbWpuYzqhr7hlJ5LLYzcNCPe',
  'q4jzt2razmQLrcpZt4U4bw27uWziat4/dDqvYytA9L84n626IX9MCQR8EasVq+JzpxqCrlrFuNqatyNDrJLehpA6iu/2m2HK1OLNbo3VZlQR7xJNXTlj',
  'P7IB754y4BW6gkgS+3kTHhG3ai/dfYsu4fgRZd2ARimHF8RtI8y03Koo24UVMgWH0APvaQ9XFniwJwvuHlos816kJtbaOFEX5PEMGq1jfgOOJY78OxEE',
  'tBKas975qXEn2vCYI5d7lHOSkSMDFM9BHJR8r9UoFjmHchQLdfpEnA0sPYj/6bTo+4u3KfUamiZAKlDFHcY2CwjVEbCbWZr2ZtjaR1PbQARPMZAQWpRl',
  'WYjr43v+umcZwErO36y5E2UjFsRw2C26NgT20lIynDNbOBv4g3x8+utokbK/+wvTVW/qLuG1MP3ksT3Fms0/xeB32D/SRzQmZQ5hReOQVrJgm8UCTAdQ',
  'XXl/c6Y2+fZwlrgH/ejN6uds1ZEwGBPhiQbd1AEThw0NbCsLGXh1ujV3iMBzmquu6rO/lfmta8K0zq75tCw2ClO0X8EJQ4k3HHXvadcz7y5epmN8UMa5',
  'bCQDs4kv10NAk+gbQwKnRyIVctsGm2Xi2kztd0QzeTjm2x7TRXyrzH3YEgluOpy3TuNpKHuC0WhquQ6ClHb0No8UKCqGhp6m3M+c0DUD+ahC29Le7ZcH',
  'YnzmFvSuvw+pauUP7wde03K12vgZa3JqWT+rTyaXy+rNe551Mo84nS52ZIG63RIakIMrPl5o9yLKkRLbueg+M+ftYHyjLLuQb1Br6bFpKzfM3Ez3asw3',
  'LAT1I/E503qa1mvPgq/t6vSMT6ftpD6yyM+aBrYNMQZAfvxHhPAmFYWrBWOtSKkXUJP6InnOI4qwYrNLOtUsyq7Ijd/ci2Wdl+7B6k+mp9vlhbck+Hty',
  'UsW4od6jRyLblfARbHD3fnZV0T/DEbw7pmRJ5ELd7YqFuukTPsy9ahsmhwFP1tmHw5EdGa1MF6BdRdSRu9ygqnaiahE+hTpjvti7jBbyPtYKdm/cQ82R',
  'FVsiYEKrd9PcbauRedfh7VqNSo5lmKdrvcAFJaZgOO/hJc1mwWYImAaM+Wqbf4xNFcX0IUufu8O2s4jeba172KzfJ/C8JvZVF1YBa0o2dHu+HUJXQEwo',
  '4F1wSUPfJdfv9OsX1/XHrtfvwDVoOsEX3/HGwMrOOiJbkpnjIWXoO9ryTxXev6Md/5/Bv1fal/OfrGj1lEoFH9QGOtyo7elkW24ri2m2UxeYMX+dxxsw',
  'XN1x94rQKW3HqfJCswrXgV5dNJeQcr5SG1gyvBDIdgHYIz41/E4VSprzhU5+jf5prKdNF64+nft8NkfzadY/yo8ur7dMxnbJW9dwMZcvWl450pS0R6QU',
  'Qc2edpeELuvwWLdT/PrC9lndaWBOfTNEkc91S/AD+ZM9D5w780Lwi+Cxj98WXFpVcPBgZw8fRpsXMYe6rKIPH2VZFyrhUOQ1cb7ZOs88neOp6Cznryzj',
  'RQ85svE9LdLEIHU+uVqcZOcXmj+bZcDWE4t1k7MD+UWvA+dCXjiL3f3E67LVDC3aHaYo7Q85QD1trMNTiuAnEaAjMKbNSqai3B8A1pVQXexOcURUeEEj',
  'JfAL5KG0eNni1cDGheML8CARXJwMbCQSBmrvwym+/oNVNS3mOdMi+rnzIfj/XwgUi3qkN73cmUO5JTlpZZ55agnf2+/zP6LXzKbNT3K9KlOy9M9ySf2v',
  'pecUTmSGRWfaxg5ZRJvRy4PhwX4w3Q8fXgtvDwUH3IJ7KyJ8L//HMiteyQJmaua4gkrWx/eeZ11w9lCmeZJ5YFbTrF7IC1Q4bVnBByuKNhPDZ/bIkD79',
  'kSRMkqZUmxhfoGIlvXbDBTdg2fNtgfMdn8/bWfVqfJ/pdprU8gKO7+AH22DhdSCrj2pcZBho4koYOJvdlLJ7eaGYORb1F1s2xc9SOzL40alno7f+yjLf',
  'dAisdLHRsmLpWY4r4Jyd/h5zyxgHLoynOuw4sG1APBCs5Y2XUVLn8QEhHicnTEB7FAZI3Np6xIiPykhRpU0ayKfsx4QElUaS8ICf9WB6NSW75LbkNx1D',
  'zh4WMpmJE/ECUea2Nakz7j30GqkKNH/wH/4X0csr2ODGfUHneTmC4HW4RR6FfHmA00qn/rQuWG+yI9FKeqANGW7tWN09rxQ0b9K6MttK1iuAfvA+22OW',
  'YUor1gOalKYXGNBTgzJ4ocPBugGltrXg1yBUyVbfsCLzwmpdINozeOFbreoMQItqp5/qSsXU8nQpORvuO6uIYKlf8pnSllOv2pW2S9u66acdzzShXbJA',
  '0LiibduBphP0QHlS6dQzWR0kxQvCkNu0Ksih5D6i6AGiTQSiQXxoXaXILP1QTQeu2azu3rjMcMbJuKBcQUvGyvwRaGbdmxAJgPYtbhJnQhFI3TYgkB8S',
  'HzjYNPvveTDQ278bULKXbRfkKfsgMY2qWOl8gGTv28Cw+aFIlcGm5cMWyANDne+y4tb+1pkuzE+pUfdtrLA7C8GUhCKlA0ShHGxaPGQBMrBK56WqiuJk',
  'Dn7C3YSmK8V3JN74AQ5ZH6IGXHc4lHOTFyNq2z2EzgHDJ36yVPm2Bd1mG4cMl7vQVA+B2kGbqXVF7kVXd8++lHFB+kvFDASXAXRJzu255dTGQkqY1eGO',
  'ud2cmEKZum3WwTfunCXParE8kVhWiSPjIr/FT/iCdLNF8UAg07nHJgNEuJEZBH2XJnLvpLgmFVOERf1VCkf0dkYSE7eVTlv3fKgRAXTbhlEyUZX6o5wM',
  'bOo2Q5s6htf9H2+cte4ZKSZWx0i38EyFMRt3EuojNGaGAf9k0Jk4aherRySW1v0sZ8s82qKBDTHhhQAXJRXK6KJyV76BYuV4gI9m/wIf/FnkNW84hxG/',
  'ElHQGVKQ5TkSVdJZT6wa2KinMODtLgXqWjumcMhcJsUHL2EgKB/UKyAqRjwMqOhUFyDQV3oQyUhETDVHtmq9l5DSRlXkAVhiXAhgA66aas2CG+i/bufr',
  '9vX/3934X9k/6oiJFvvjsxb91OCtOUwLb18AGELX4az7yuxTpWPxR1v0woZg/IC3VMBHf6wwsdAAaaanMNbj0P0R/Gxk7sL0jYfz7mvwUs+tEs5UtvQL',
  'GzKwA3AjcKxuwU0w4zn9MR1gs8aHw9KiowwUAhUM1GVu9dCgo9FdR1I2dRmcFXcFVIS6wFKxdAfmlufuxtSmr239VL9kBdisa4MZaO5S54Hg+gFzqCDP',
  'CTFI/FCo1EJ1AG1acJgIcldLpJCydmRWpuxpKBRLd0Wz/05dwrTw1B8WzMusAmC5m2MJEjFqcsM0ALO5rxqBv+OqiSTWm0uxXzdVkV0iS+jCjNWtB4pZ',
  '3QYm1k5V/F2ChdVpvdBmnLrYCazU/SemGhIlXyuwh4irtrTX+gw14E1BBtMerp82zTtp7tXzm65EsDsBV3HK6GELwoA3FmfMBAvAh97ilR2DvENAcN2D',
  'cywlWvq8PJoPNWPblh6ncesvo7IKD+Hd1L8O/2taA11arimJF6ddCx+FmejnkX+vyCPzgLmpKQ7MQpGZhnLPNJKpWYS7NSyjOIzMzGBjHMSfezqOet+1',
  'tlRKX0d63h9O8m7nDed+/Yd263barWajXrOqslIWpeJka5TNmKue/HWv2Mst/TvQ1bRC1zKraGMso/hEnQTy/jzORITJY9GeKYP08ooPzOBn5qW4zCUK',
  '4mnaiYUoPnfs5M7Ye7KX3t9SqT8sUt1O3v/owzyLRGfKobTl93zPaeB7i2R9E9Xqr3PJf6U4mdWOgYwl+GigtDKU3J/nePrP//jv8JeFk+fO02MgREI8',
  'sHPs/e7zQH/l2PqjURRoxB11xYR1YjSbMhdp1qSmJwtmG7PnmC6cneuYiAd777kM9jjs2d08b0TT974jvJy+Ytt8De3XWeS9yf0BRyD5gSeEs7N/4CX9',
  'JGq3tO346/Srogh8KR5wMydznR97bk3bbg96HDr9gM/AvycMUnoIPANkNe6RRuw+FhWds67UhVMbFCtHXYymzIW9TGLo7MFAysjjIE4nwThOXw+a5tcH',
  '25G27T/M7Pvmiq4rC/2tv/w/u7WB8H/Aabb2B56Qox5+4H/Dk+gc2vKFX/RctjbLvR9IwJYwsG313tk8rpqbuvOH9fKbTzew3DsUZKikQTTm0R0hRhGO',
  'JqZIyE7QOLQAbcGgg047/TyzR1v1rWlYlcyLKjeoUdTFF3heMG/fxGFI+CqkafYeM/LluEa8gNMpdbkt/8hsVHIYH5tFcF0O2BiUPZzslD2nzJoSsnDy',
  '+zNnWrGo08IgQdwksWlZ99RdrQ0adHPTPXukT7FIYVyqgFwVDVZE613JHBLRDIN1DQ4QrZHdR7Z+PoW8/FYNPGH4Dxy4QiQYXPUSzhbuVVwk+b/6yinH',
  'Y0R2AR1uqNJUtyHHkLsdziTXNU+WjO1V2WhBWbpYT7hFq6xAjGoKTr80PbEYLRwG7DTQfEvLQHBBMHb5n4ADBmPZ9IWFtrc7JARN+K1qteZdWP097Kmm',
  'OsuP9lsSd/k7EgT6FcAZKxjuY+SgE7lI7lHF9kNxYMJ3OET8pFMoCuWhwNMfe/A+k3Xp/EeO4JZ+wFXqz4/EtBAf8gKo7dvwHxJ/Kn9wrPzR+/n2m1+x',
  'qLR8VhLiluLjkBEuOXRfzfVyewJPRsM8/DXT9dsfdPfld/TtbfvWL0Rljyjl/L5g7dt9QbeGfjkDaxkYXRQG7D/8wHb8g7IDsFq8XOJf8adotvxfI4xU',
  'bWlqR4G5EHAmg/pvk+BKdUHtPlxoPS1rn8hGp7Oc+v9fsMw1zcEZV7RtN9D0pU0DQUez5VyD56wgIQ7htgjrsfDa+K5CspaeqEpMirsDDbn1IITYgnIY',
  'NEMGtFxUNmk2i6kNdKtF79zKQCC5S3h9QRs7VgvbIxGn5blxyrtnprxWz4InIjA9KpwmBbWY3GAHzFTFp1+lBakSl7UmzWZrKwM4vv2tJfMvzKUOQcu9',
  '0Gjt1Atnq6fVvV2hAYRuYdE4kv2F5HvpIdCEzFTxcpKbaOJQP+8fW2zhG8VvQvDJvdEV4dov9JvLWWEj9Af+LW28/Sg+zXXho6VeHz6C1hv4d71ifXZD',
  '3mT1UNFabhMFs0RflTpz2DCrH6vzeq80EWKJ++BLzCvDaq7364wUYsJEgk92wpDRB/A5VLpAUF2JhmePk6PAImEhuZiU+QnsizoMrGHZqcnphAuiquQD',
  'itvlVmDiH468RrXmzIIMnB+35aDYq9vSRHEmD/Z9RCUFhUh4XJ9D8R624PgLPWaFYG/P23GVcLFmlCLoiCJSfCpIJKkvEDxuI6pQ8Cr89kz4e5iHH1aV',
  'iqMV6DReVawXYo7MDBqj1mK1EItnPjwn/XC2R25WEaG3iqBelcCQm21Wi57ODTMeakOwA019kxS1ss0MTNoW78/NPQkYivP4b0anR8dB/yQ9ekG2vnh/',
  'wc578JgXieJVwaCXy0YGZOjUqzq9rH4ph6Zm9brLRwZk8LM/P21IWP4GEkDILiEdU+xSfzO30+cDPiv68jfAl8fG9kyJ/7+lz288AQMKAAIBvtL4Hv1M',
  'QbspEYj84dV+pIwV/X2+Wp17zmpQ/F1TXX7FevydrjO9wqGUW189iOVf2LugAUf71F2xeuGv1Nj1ANKC8jhdA05CoUzb38kXZ1U0MDvV1dMgPYrwT3Nl',
  'cj7SH6W6nxQK3Km3/DJldEi92eglPIcB8ryubCafdrex5THjtquW2Lxdlw4lnHipuZqub68Reqrm7/UuqylqrNZb2Ai8XMgl/2aAAI8wogdAwchz1oEE',
  'JWsAwJL5qIjOArgK052CI1d3KtjyfKdKvLd26hhJy516ahO604AmC3da4C8H99nISHIh23z5jpyvxY5nPbrOdjowohEtUrQYGrUsbv2qNfrbMKbk2sC2',
  'v9IQKV1XrTk7Ocs0Ix22eIhhNAIZU0YZYPqTiai5djqhpPRgE+HN1N9LBOWaadOQa22Zk+SeGoZRDRMizEoruzxI8cxkjShxqvU3bmdaD41D/eGR9W8f',
  'JYVyFcrlSSHCOiIsiZijtI1RD73hzv4+NClNKzfXRqMRSj89v7MPozYdVhI3HJuYIIw4LSk7syBlWs2zyY0daOSQ1uLViY19hJFvHCSt03gtX1+l0Td1',
  'Bgv8opDSY+LNtBLhgy1oTLviFjxkGl3vL1KKWsU63MceLmXBoUJz4ESqSCjNFPU3TrdaZ8FK0wJZfUatAECkc1mqpkkeJ7tWltGvUm9bu0mp4TV5Lmgn',
  '2iqHn9a0l2h3XPLlZXVXRdaPu8r/H73JwCXMsu9+QvCLiYe9tViurvU2nGqe/ddlIlgRsmiV+7yFCrm30bKyqiNz5dg51BILHLw1Z1VE7tlcCtgc8d98',
  'IaKT9jTX/hYO93ThahDb4JtiWnZRt+6Skoof+hYDuWsAAAA=',
].join('');

const offerPixelFont = () => {
  if (!window.FontFace || !document.fonts || window.pixelWeatherFontOffered) return;
  window.pixelWeatherFontOffered = true;
  const source = `url(data:font/woff2;base64,${PIXEL_FONT_WOFF2})`;
  document.fonts.add(new FontFace(PIXEL_FONT_FAMILY, source, { sizeAdjust: PIXEL_FONT_SIZE_ADJUST }));
};

// ------------------------------------------------------------- the editor
// Loads Home Assistant's ha-form if no editor has loaded it yet: asking a
// built-in card for its editor pulls it in. Gives up after 3 s, quietly.
const ensureHaForm = async () => {
  if (customElements.get('ha-form')) return;
  const attempt = (async () => {
    try {
      const helpers = window.loadCardHelpers ? await window.loadCardHelpers() : null;
      if (!helpers || !helpers.createCardElement) return;
      const c = await helpers.createCardElement({ type: 'entities', entities: [] });
      if (c && c.constructor && c.constructor.getConfigElement) await c.constructor.getConfigElement();
    } catch (e) { /* the YAML editor still works */ }
  })();
  await Promise.race([attempt, new Promise((r) => setTimeout(r, 3000))]);
};

const EDITOR_DEFAULTS = { ...DEFAULT_CONFIG, pet: 'dog' };

const dropdown = (name, values, labels, extra) => ({
  name,
  selector: { select: { mode: 'dropdown', options: values.map((value) => ({ value, label: labels[value] || value })), ...(extra || {}) } },
});
const toggle = (name) => ({ name, selector: { boolean: {} } });
const sideBySide = (fields) => ({ type: 'grid', name: '', schema: fields });

const moreOptions = (S, fields) => ({ type: 'expandable', name: '', title: S.more, flatten: true, schema: fields });

// The few choices most people make come first; the rest waits folded away.
const editorSchema = (S, config) => {
  const pet = petKind(config);
  const themeLabels = { ...S.opt, auto: S.opt.follow };
  return [
    ...(config.source === 'open-meteo' ? [] : [{ name: 'entity', selector: { entity: { domain: 'weather' } } }]),
    dropdown('pet', ['dog', 'cat', 'none'], S.opt),
    ...(pet === 'none' ? [] : [dropdown('pet_color', Object.keys(PETS[pet].palettes), S.color[pet])]),
    dropdown('theme', ['auto', 'dark', 'light'], themeLabels),
    moreOptions(S, [
      dropdown('source', ['entity', 'open-meteo'], S.opt),
      { name: 'temperature_entity', selector: { entity: { domain: 'sensor', device_class: 'temperature' } } },
      { name: 'sun_entity', selector: { entity: { domain: 'sun' } } },
      sideBySide([toggle('show_clock'), toggle('show_condition'), toggle('show_temperature')]),
      sideBySide([dropdown('pet_size', ['small', 'normal', 'large'], S.opt), dropdown('text_size', ['small', 'normal', 'large'], S.opt)]),
      { name: 'height', selector: { text: {} } },
      { name: 'background_color', selector: { text: {} } },
      dropdown('font', ['default', 'pixel', PIXEL_FONT_FAMILY, 'monospace', 'serif'], S.opt, { custom_value: true }),
      dropdown('weather_strength', ['subtle', 'normal', 'strong'], S.opt),
      dropdown('performance', ['auto', 'high', 'low', 'static'], S.opt),
    ]),
  ];
};

class PixelWeatherCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._draw();
  }

  set hass(hass) {
    this._hass = hass;
    this._draw();
  }

  _draw() {
    if (!this._config) return;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = '<style>:host{display:block}.hint{opacity:.7;font-size:13px;margin-top:8px}</style><ha-form></ha-form><div class="hint"></div>';
      this.shadowRoot.querySelector('ha-form').addEventListener('value-changed', (ev) => this._changed(ev));
    }
    const S = tr(this._hass);
    const form = this.shadowRoot.querySelector('ha-form');
    form.hass = this._hass;
    form.schema = editorSchema(S, this._config);
    form.data = { ...EDITOR_DEFAULTS, ...this._config, pet: petKind(this._config) };
    form.computeLabel = (s) => S.label[s.name] || s.name;
    form.computeHelper = (s) => S.helper[s.name] || '';
    this.shadowRoot.querySelector('.hint').textContent = S.yamlOnly;
  }

  _changed(ev) {
    ev.stopPropagation();
    const before = this._config;
    const value = { ...before, ...((ev.detail && ev.detail.value) || {}) };
    // "pet" replaces the 0.1.0 "dog" switch; a preset belongs to one pet.
    if (value.pet === undefined) value.pet = petKind(before);
    delete value.dog;
    if (value.pet !== petKind(before)) delete value.pet_color;
    // Keep the YAML short: drop empty values, and defaults the user never set.
    Object.keys(value).forEach((k) => {
      if (value[k] === '' || value[k] === undefined || value[k] === null) delete value[k];
      else if (!(k in before) && EDITOR_DEFAULTS[k] === value[k]) delete value[k];
    });
    this._config = value;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: value }, bubbles: true, composed: true }));
  }
}

// ---------------------------------------------------------- pixel controls
// Small pixel-art controls that plug into Home Assistant's own cards. Most
// come as a card, a row of the entities card and a feature of the tile
// card; the larger ones (thermostat, alarm, graph) are cards only
// (docs/adr/0011).
const NOTCHED_CORNERS = 'polygon(2px 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px), 0 2px, 2px 2px)';

const CONTROL_STYLE = `
  :host { display: block; --pixel-ink: var(--primary-text-color, #f4ead6); --pixel-well: var(--secondary-background-color, #26221c); --pixel-lit: var(--primary-color, #cdb48a); }
  ha-card { padding: 8px 16px; height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }
  :host { height: 100%; }
  .line { display: flex; align-items: center; min-height: 40px; cursor: pointer; }
  .icon { flex: 0 0 40px; display: flex; justify-content: center; color: var(--state-icon-color, currentColor); }
  .icon.on { color: var(--state-icon-active-color, var(--pixel-lit)); }
  .name { flex: 1 1 auto; min-width: 0; margin: 0 16px; overflow: hidden; line-height: 1.2; max-height: 2.4em; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
  .bare .name { margin-left: 0; }
  .wide { display: flex; align-items: center; height: var(--feature-height, 42px); }
  .wide > * { flex: 1 1 auto; }
  .body { padding: 4px 0 8px; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .px { display: inline-block; vertical-align: middle; }
  button { font: inherit; color: inherit; margin: 0; }
  button:focus-visible, .bar:focus-visible { outline: 2px solid var(--pixel-lit); outline-offset: 2px; }

  .switch { position: relative; flex: 0 0 auto; display: block; width: 44px; height: 22px; padding: 0; border: 0; background: var(--pixel-ink); cursor: pointer; -webkit-clip-path: ${NOTCHED_CORNERS}; clip-path: ${NOTCHED_CORNERS}; }
  .wide .switch { width: 100%; height: 100%; }
  .well { position: absolute; top: 2px; left: 2px; right: 2px; bottom: 2px; background: var(--pixel-well); -webkit-clip-path: ${NOTCHED_CORNERS}; clip-path: ${NOTCHED_CORNERS}; }
  .knob { position: absolute; top: 2px; bottom: 2px; left: 2px; width: calc(50% - 4px); background: var(--disabled-text-color, #8a7d69); -webkit-clip-path: ${NOTCHED_CORNERS}; clip-path: ${NOTCHED_CORNERS}; transition: left 0.15s steps(3); }
  .switch[aria-checked="true"] .knob { left: calc(50% + 2px); background: var(--switch-checked-color, var(--pixel-lit)); }
  .wide .switch[aria-checked="true"] .knob { background: var(--feature-color, var(--switch-checked-color, var(--pixel-lit))); }
  .switch:disabled, .key:disabled { cursor: default; opacity: 0.4; }

  .key { flex: 0 0 auto; padding: 2px; border: 0; background: var(--pixel-ink); cursor: pointer; -webkit-clip-path: ${NOTCHED_CORNERS}; clip-path: ${NOTCHED_CORNERS}; }
  .face { display: flex; align-items: center; justify-content: center; min-width: 28px; min-height: 28px; padding: 0 10px; box-sizing: border-box; background: var(--pixel-well); box-shadow: inset -2px -2px 0 rgba(0, 0, 0, 0.3), inset 2px 2px 0 rgba(255, 255, 255, 0.12); white-space: nowrap; -webkit-clip-path: ${NOTCHED_CORNERS}; clip-path: ${NOTCHED_CORNERS}; }
  .key:active:not(:disabled) .face { box-shadow: inset 2px 2px 0 rgba(0, 0, 0, 0.3), inset -2px -2px 0 rgba(255, 255, 255, 0.12); }
  .key.on .face { background: var(--pixel-lit); color: var(--text-primary-color, #1b1814); }
  .wide .key { height: 100%; }
  .wide .face { height: 100%; }

  .value { flex: 0 0 auto; display: inline-flex; align-items: flex-end; white-space: nowrap; }
  .value .unit { margin-left: 4px; color: var(--secondary-text-color, #b9ab93); }
  .wide .value { justify-content: center; }

  .choices { display: flex; flex-wrap: wrap; margin: -2px; }
  .choices .key { flex: 1 1 auto; margin: 2px; }
  /* In a narrow tile the keys shrink, then wrap on more lines; they never
     spill over the neighbouring card. */
  .wide.wraps { height: auto; min-height: var(--feature-height, 42px); }
  .wide .choices { margin: -2px; min-width: 0; }
  .wide .choices .key { flex: 1 1 56px; min-width: 0; margin: 2px; height: calc(var(--feature-height, 42px) - 4px); }
  .wide .choices .face { min-width: 0; padding: 0 6px; }
  .wide .choices .face > span { overflow: hidden; text-overflow: ellipsis; }

  .bar { flex: 0 0 auto; display: flex; width: 96px; height: 18px; padding: 2px; box-sizing: border-box; background: var(--pixel-ink); -webkit-clip-path: ${NOTCHED_CORNERS}; clip-path: ${NOTCHED_CORNERS}; }
  .wide .bar { width: 100%; height: 100%; }
  .seg { flex: 1 1 0; margin-right: 2px; background: var(--pixel-well); }
  .seg:last-child { margin-right: 0; }
  .seg.on { background: var(--feature-color, var(--pixel-lit)); }
  .bar[role="slider"] { cursor: pointer; touch-action: pan-y; }
  .gauge { flex: 0 0 auto; display: flex; align-items: center; }
  .gauge .value { margin-left: 8px; }
  .wide .gauge, .body .gauge { flex: 1 1 auto; height: 100%; }
  .wide .gauge .bar, .body .gauge .bar { flex: 1 1 auto; width: auto; }
  .body .gauge .bar { height: 22px; }

  .thermo { display: flex; flex-direction: column; align-items: center; }
  .thermo .now { margin: 4px 0; }
  .thermo .action { min-height: 1.2em; color: var(--secondary-text-color, #b9ab93); }
  .thermo .target { display: flex; align-items: center; margin: 8px 0 12px; }
  .thermo .set { min-width: 96px; display: flex; justify-content: center; }
  .thermo .choices { align-self: stretch; }
  .thermo .presets { margin-top: 6px; }

  .alarm { display: flex; flex-direction: column; align-items: center; }
  .alarm .state { margin-bottom: 8px; color: var(--secondary-text-color, #b9ab93); }
  .alarm .code { display: flex; align-items: center; justify-content: center; min-height: 18px; margin-bottom: 8px; }
  .alarm .dot { width: 8px; height: 8px; margin: 0 3px; background: var(--pixel-ink); }
  .alarm .pad { display: flex; flex-wrap: wrap; width: 156px; margin-bottom: 8px; }
  .alarm .pad .key { flex: 0 0 48px; margin: 2px; }
  .alarm .pad .face { min-height: 36px; }
  .alarm .choices { align-self: stretch; }

  .graph .top { display: flex; align-items: flex-end; justify-content: space-between; margin-bottom: 6px; }
  .graph .range { color: var(--secondary-text-color, #b9ab93); font-size: 12px; }
  /* The plot takes whatever height the card is given beyond its 72 px. */
  .graph { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .plot { flex: 1 1 72px; min-height: 72px; display: flex; align-items: flex-end; border-bottom: 2px solid var(--pixel-ink); }
  .col { position: relative; flex: 1 1 0; box-sizing: border-box; border-top: 3px solid var(--pixel-lit); }
  .col.empty { border-top-color: transparent; }
  .plot { position: relative; cursor: pointer; touch-action: pan-y; }
  .col.pointed { border-top-color: var(--pixel-ink); }
  .col.pointed .join { background: var(--pixel-ink); }
  .plot.stripes .col:not(.empty) { background-image: repeating-linear-gradient(0deg, var(--pixel-lit) 0, var(--pixel-lit) 1px, transparent 1px, transparent 3px); }
  .plot.filled .col:not(.empty) { background: var(--pixel-lit); }
  .join { position: absolute; top: -3px; width: 3px; background: var(--pixel-lit); }
  .join.left { left: 0; }
  .join.right { right: 0; }
  .plot { --pixel-cycle: var(--pixel-cycle-color, var(--state-climate-heat-color, var(--accent-color, #e8b04a))); }
  .plot .col.cooling { --pixel-cycle: var(--pixel-cycle-color, var(--state-climate-cool-color, #7fb0d0)); }
  .plot.cycled .col:not(.running) { background: none; }
  .plot.cycled .col.running { background-image: repeating-linear-gradient(0deg, var(--pixel-cycle) 0, var(--pixel-cycle) 1px, transparent 1px, transparent 3px); }
  .plot.cycled.filled .col.running { background: var(--pixel-cycle); }
  .notice { min-height: 1.2em; color: var(--error-color, #e07a5f); }
  .extra { position: absolute; left: 0; right: 0; top: 0; bottom: 0; display: flex; pointer-events: none; }
  .extra b { flex: 1 1 0; position: relative; }
  .extra i { position: absolute; left: 0; right: 0; height: 2px; margin-bottom: -2px; background: var(--pixel-ink); }
  .extra0 b:nth-child(even) i { display: none; }
  .extra1 i { background: var(--secondary-text-color, #b9ab93); }
  /* Under a finger: keys and bars tall enough to hit. */
  @media (pointer: coarse) {
    .face, .alarm .pad .face { min-width: 44px; min-height: 44px; }
    .switch { width: 66px; height: 44px; }
    .bar[role="slider"] { height: 44px; }
    .wide { min-height: 44px; }
    .alarm .pad { width: 204px; }
    .alarm .pad .key { flex-basis: 64px; }
  }
  @media (prefers-reduced-motion: reduce) { .knob { transition: none; } }
`;

const CONTROL_FRAME = {
  card: (control) => `<ha-card><div class="line"><span class="icon"></span><span class="name"></span>${control}</div></ha-card>`,
  row: (control) => `<div class="line"><span class="icon"></span><span class="name"></span>${control}</div>`,
  feature: (control) => `<div class="wide${control.indexOf('class="choices"') >= 0 ? ' wraps' : ''}">${control}</div>`,
  panel: (control) => `<ha-card><div class="line"><span class="icon"></span><span class="name"></span></div><div class="body">${control}</div></ha-card>`,
};

const domainOf = (entityId) => String(entityId || '').split('.')[0];
const firstEntityOf = (hass, domains) => Object.keys((hass && hass.states) || {}).filter((id) => domains.indexOf(domainOf(id)) >= 0)[0];
const keyHtml = (label, attributes = '') => `<button class="key" ${attributes}><span class="face">${label}</span></button>`;
const segmentsHtml = (count) => new Array(count + 1).join('<span class="seg"></span>');
const fillSegments = (bar, fraction) => {
  const segments = bar.querySelectorAll('.seg');
  const lit = Math.round(fraction * segments.length);
  segments.forEach((segment, i) => segment.classList.toggle('on', i < lit));
};
const fractionOf = (value, min, max) => (max > min && isFinite(value) ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0);

// Home Assistant's own wording when it offers it, plain English otherwise.
const haWord = (hass, key, fallback) => (hass && hass.localize && hass.localize(key)) || fallback;
const stateWord = (hass, stateObj, state) => (hass.formatEntityState ? hass.formatEntityState(stateObj, state) : state);

// Units are drawn smaller than the number, but never too small to read.
const unitPixel = (px) => (px <= 2 ? px : Math.round(px / 2));
// A state as pixel numerals when every character has a glyph, as text otherwise.
const pixelOrText = (text, px) => ([...String(text)].every(hasGlyph) ? pixText(text, px) : esc(text));
const valueHtml = (stateObj, px) => {
  if (!stateObj) return '';
  const unit = stateObj.attributes.unit_of_measurement || '';
  return `${pixelOrText(stateObj.state, px)}${unit ? `<span class="unit">${pixelOrText(unit, unitPixel(px))}</span>` : ''}`;
};

class PixelControl extends HTMLElement {
  static get frame() { return this.layout; }

  static getStubConfig(hass) {
    if (this.layout === 'feature') return { type: `custom:${this.tag}` };
    return { entity: firstEntityOf(hass, this.domains) || `${this.domains[0]}.example` };
  }

  static getConfigForm() {
    return { schema: [{ name: 'entity', required: true, selector: { entity: { domain: this.domains } } }, { name: 'name', selector: { text: {} } }] };
  }

  setConfig(config) {
    if (this.constructor.layout !== 'feature' && !(config && config.entity)) throw new Error(`${this.constructor.tag}: "entity" is required`);
    this._config = { ...config };
    this._draw();
  }

  set hass(hass) {
    this._hass = hass;
    this._draw();
  }

  // Set by the tile card on a feature: which entity the tile is about.
  set context(context) {
    this._context = context;
    this._draw();
  }

  getCardSize() {
    return this.constructor.rows || 1;
  }

  getGridOptions() {
    return { columns: this.constructor.columns || 6, rows: this.constructor.rows || 1, min_columns: 3 };
  }

  _entityId() {
    return (this._config && this._config.entity) || (this._context && this._context.entity_id);
  }

  _call(domain, service, data) {
    return this._hass.callService(domain, service, { entity_id: this._entityId(), ...(data || {}) });
  }

  _build() {
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>${CONTROL_STYLE}</style>${CONTROL_FRAME[this.constructor.frame](this.constructor.markup)}`;
    // A tap on a control belongs to the control: the card underneath must not
    // open its dialog. A tap beside it (icon, name, plot) opens the entity's
    // own dialog, as Home Assistant's cards do.
    this.shadowRoot.addEventListener('click', (ev) => {
      if (ev.target.closest('button, .bar')) ev.stopPropagation();
      else if (ev.target.closest('.line, .plot')) this._openDetails();
    });
    const iconBox = this.shadowRoot.querySelector('.icon');
    if (iconBox && customElements.get('ha-state-icon')) iconBox.appendChild(document.createElement('ha-state-icon'));
    else if (iconBox) iconBox.parentNode.classList.add('bare');
    this._wire(this.shadowRoot);
  }

  _draw() {
    if (!this._config || !this._hass) return;
    if (!this.shadowRoot) this._build();
    const stateObj = this._hass.states[this._entityId()];
    this._name = this._config.name || (stateObj && stateObj.attributes.friendly_name) || this._entityId() || '';
    const label = this.shadowRoot.querySelector('.name');
    if (label) label.textContent = this._name;
    const iconBox = this.shadowRoot.querySelector('.icon');
    if (iconBox) iconBox.classList.toggle('on', !!stateObj && stateObj.state === 'on');
    const icon = this.shadowRoot.querySelector('ha-state-icon');
    if (icon) {
      icon.hass = this._hass;
      icon.stateObj = stateObj;
      icon.icon = this._config.icon || undefined;
    }
    this._update(stateObj, !stateObj || stateObj.state === 'unavailable');
  }

  _openDetails() {
    const entityId = this._entityId();
    if (entityId) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
  }

  _wire() {}

  _update() {}
}

// --- toggle
const CAN_TOGGLE = ['light', 'switch', 'fan', 'input_boolean', 'automation', 'humidifier', 'siren', 'group'];

class PixelToggle extends PixelControl {
  static get domains() { return CAN_TOGGLE; }
  static get markup() { return '<button class="switch" role="switch"><span class="well"><span class="knob"></span></span></button>'; }

  _wire(root) {
    root.querySelector('.switch').addEventListener('click', () => this._call('homeassistant', 'toggle'));
  }

  _update(stateObj, unavailable) {
    const button = this.shadowRoot.querySelector('.switch');
    button.setAttribute('aria-checked', stateObj && stateObj.state === 'on' ? 'true' : 'false');
    button.setAttribute('aria-label', this._name);
    button.disabled = unavailable;
  }
}

// --- button
const PRESS_SERVICE = {
  scene: ['scene', 'turn_on'], script: ['script', 'turn_on'], automation: ['automation', 'trigger'],
  button: ['button', 'press'], input_button: ['input_button', 'press'],
};

class PixelButton extends PixelControl {
  static get domains() { return Object.keys(PRESS_SERVICE); }
  static get markup() { return keyHtml('', 'data-press'); }

  _wire(root) {
    root.querySelector('.key').addEventListener('click', () => {
      const service = PRESS_SERVICE[domainOf(this._entityId())] || ['homeassistant', 'toggle'];
      this._call(service[0], service[1]);
    });
  }

  _update(stateObj, unavailable) {
    const button = this.shadowRoot.querySelector('.key');
    const fallback = this.constructor.layout === 'feature' ? this._name : haWord(this._hass, 'ui.card.script.run', 'Run');
    button.querySelector('.face').textContent = this._config.label || fallback;
    button.setAttribute('aria-label', this._name);
    button.disabled = unavailable;
  }
}

// --- value
class PixelValue extends PixelControl {
  static get domains() { return ['sensor', 'number', 'input_number', 'counter']; }
  static get markup() { return '<span class="value"></span>'; }

  _update(stateObj) {
    this.shadowRoot.querySelector('.value').innerHTML = valueHtml(stateObj, this._config.size || 2);
  }
}

// --- choice: one key per mode, preset or option
const attributeWord = (attribute) => (hass, stateObj, value) => (hass.formatEntityAttributeValue ? hass.formatEntityAttributeValue(stateObj, attribute, value) : value);
const optionChoice = (domain) => ({ options: (s) => s.attributes.options, current: (s) => s.state, service: [domain, 'select_option', 'option'], word: stateWord });
const CHOICE_KIND = {
  climate: { options: (s) => s.attributes.hvac_modes, current: (s) => s.state, service: ['climate', 'set_hvac_mode', 'hvac_mode'], word: stateWord },
  climate_presets: { options: (s) => s.attributes.preset_modes, current: (s) => s.attributes.preset_mode, service: ['climate', 'set_preset_mode', 'preset_mode'], word: attributeWord('preset_mode') },
  select: optionChoice('select'),
  input_select: optionChoice('input_select'),
};
// `of` is "modes" (the default) or "presets"; only a thermostat has both.
const choiceKind = (entityId, of) => CHOICE_KIND[domainOf(entityId) === 'climate' && of === 'presets' ? 'climate_presets' : domainOf(entityId)];
// `only`, when given, picks and orders the keys; an empty list hides them all.
const drawChoices = (box, hass, stateObj, of, only) => {
  const kind = stateObj && choiceKind(stateObj.entity_id, of);
  const offered = (kind && kind.options(stateObj)) || [];
  const options = Array.isArray(only) ? only.filter((option) => offered.indexOf(option) >= 0) : offered;
  const current = kind ? kind.current(stateObj) : '';
  box.style.display = options.length ? '' : 'none';
  const signature = `${options.join('|')}#${current}`;
  if (box.dataset.signature === signature) return;
  box.dataset.signature = signature;
  box.innerHTML = options.map((option) => keyHtml(`<span>${esc(kind.word(hass, stateObj, option))}</span>`, `data-option="${esc(option)}" aria-pressed="${option === current}"`)).join('');
  box.querySelectorAll('.key').forEach((key) => key.classList.toggle('on', key.dataset.option === current));
};
// `of` is read at each tap, since a control is wired before it is configured.
const wireChoices = (box, control, of) => {
  box.addEventListener('click', (ev) => {
    const key = ev.target.closest('[data-option]');
    const kind = choiceKind(control._entityId(), of());
    if (key && kind) control._call(kind.service[0], kind.service[1], { [kind.service[2]]: key.dataset.option });
  });
};

class PixelChoice extends PixelControl {
  static get domains() { return ['climate', 'select', 'input_select']; }
  static get frame() { return this.layout === 'card' ? 'panel' : this.layout; }
  static get rows() { return 2; }
  static get markup() { return '<div class="choices"></div>'; }

  _wire(root) {
    wireChoices(root.querySelector('.choices'), this, () => this._config.of);
  }

  _update(stateObj) {
    drawChoices(this.shadowRoot.querySelector('.choices'), this._hass, stateObj, this._config.of, this._config.options);
  }
}

// --- gauge and slider: a bar of segments
const numberOf = (config, stateObj, key, fallback) => {
  if (config[key] !== undefined) return Number(config[key]);
  return stateObj && stateObj.attributes[key] !== undefined ? Number(stateObj.attributes[key]) : fallback;
};

class PixelGauge extends PixelControl {
  static get domains() { return ['sensor', 'number', 'input_number', 'counter']; }
  static get frame() { return this.layout === 'card' ? 'panel' : this.layout; }
  static get rows() { return 2; }
  static get markup() { return `<span class="gauge"><span class="bar">${segmentsHtml(10)}</span><span class="value"></span></span>`; }

  _update(stateObj) {
    const min = numberOf(this._config, stateObj, 'min', 0);
    const max = numberOf(this._config, stateObj, 'max', 100);
    fillSegments(this.shadowRoot.querySelector('.bar'), fractionOf(stateObj ? Number(stateObj.state) : NaN, min, max));
    this.shadowRoot.querySelector('.value').innerHTML = valueHtml(stateObj, 2);
  }
}

const SLIDER_SEGMENTS = 16;
const numberSlider = (domain) => ({
  read: (s) => fractionOf(Number(s.state), Number(s.attributes.min), Number(s.attributes.max)),
  write: (fraction, s) => {
    const min = Number(s.attributes.min);
    const step = Number(s.attributes.step) || 1;
    const value = min + Math.round((fraction * (Number(s.attributes.max) - min)) / step) * step;
    return [domain, 'set_value', { value: Number(value.toFixed(6)) }];
  },
});
const SLIDER_KIND = {
  light: {
    read: (s) => (s.state === 'on' ? (Number(s.attributes.brightness) || 255) / 255 : 0),
    write: (fraction) => (fraction > 0 ? ['light', 'turn_on', { brightness_pct: Math.round(fraction * 100) }] : ['light', 'turn_off', {}]),
  },
  cover: {
    read: (s) => fractionOf(Number(s.attributes.current_position), 0, 100),
    write: (fraction) => ['cover', 'set_cover_position', { position: Math.round(fraction * 100) }],
  },
  fan: {
    read: (s) => (s.state === 'on' ? fractionOf(Number(s.attributes.percentage), 0, 100) : 0),
    write: (fraction) => ['fan', 'set_percentage', { percentage: Math.round(fraction * 100) }],
  },
  media_player: {
    read: (s) => fractionOf(Number(s.attributes.volume_level), 0, 1),
    write: (fraction) => ['media_player', 'volume_set', { volume_level: Number(fraction.toFixed(2)) }],
  },
  number: numberSlider('number'),
  input_number: numberSlider('input_number'),
};

class PixelSlider extends PixelControl {
  static get domains() { return Object.keys(SLIDER_KIND); }
  static get markup() { return `<span class="bar" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100">${segmentsHtml(SLIDER_SEGMENTS)}</span>`; }

  _wire(root) {
    const bar = root.querySelector('.bar');
    const fractionAt = (ev) => {
      const box = bar.getBoundingClientRect();
      return Math.round(fractionOf(ev.clientX, box.left, box.right) * SLIDER_SEGMENTS) / SLIDER_SEGMENTS;
    };
    bar.addEventListener('pointerdown', (ev) => {
      if (this._unavailable) return;
      if (bar.setPointerCapture) bar.setPointerCapture(ev.pointerId);
      this._dragging = true;
      this._show(fractionAt(ev));
    });
    bar.addEventListener('pointermove', (ev) => {
      if (this._dragging) this._show(fractionAt(ev));
    });
    bar.addEventListener('pointerup', (ev) => {
      if (!this._dragging) return;
      this._dragging = false;
      this._set(fractionAt(ev));
    });
    bar.addEventListener('pointercancel', () => {
      this._dragging = false;
      this._draw();
    });
    bar.addEventListener('keydown', (ev) => {
      const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
      if (!move || this._unavailable) return;
      ev.preventDefault();
      this._set(Math.min(1, Math.max(0, this._fraction + move / SLIDER_SEGMENTS)));
    });
  }

  _show(fraction) {
    const bar = this.shadowRoot.querySelector('.bar');
    this._fraction = fraction;
    fillSegments(bar, fraction);
    bar.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
  }

  _set(fraction) {
    const stateObj = this._hass.states[this._entityId()];
    const kind = SLIDER_KIND[domainOf(this._entityId())];
    if (!stateObj || !kind) return;
    this._show(fraction);
    const service = kind.write(fraction, stateObj);
    this._call(service[0], service[1], service[2]);
  }

  _update(stateObj, unavailable) {
    this._unavailable = unavailable;
    const bar = this.shadowRoot.querySelector('.bar');
    bar.setAttribute('aria-label', this._name);
    bar.style.opacity = unavailable ? '0.4' : '';
    const kind = SLIDER_KIND[domainOf(this._entityId())];
    if (!this._dragging) this._show(stateObj && kind && !unavailable ? kind.read(stateObj) : 0);
  }
}

// --- thermostat: value, two keys and a choice
class PixelThermostat extends PixelControl {
  static get domains() { return ['climate']; }
  static get frame() { return 'panel'; }
  static get rows() { return 6; }
  static get markup() {
    return `<div class="thermo"><div class="now value"></div><div class="action"></div>
      <div class="target">${keyHtml(pixText('-', 3), 'data-step="-1"')}<span class="set value"></span>${keyHtml(pixText('+', 3), 'data-step="1"')}</div>
      <div class="choices modes"></div><div class="choices presets"></div></div>`;
  }

  _wire(root) {
    wireChoices(root.querySelector('.modes'), this, () => 'modes');
    wireChoices(root.querySelector('.presets'), this, () => 'presets');
    root.querySelector('.target').addEventListener('click', (ev) => {
      const key = ev.target.closest('[data-step]');
      const stateObj = this._hass.states[this._entityId()];
      if (!key || !stateObj || !isFinite(Number(stateObj.attributes.temperature))) return;
      const step = Number(stateObj.attributes.target_temp_step) || 0.5;
      const wanted = Number(stateObj.attributes.temperature) + Number(key.dataset.step) * step;
      const min = numberOf({}, stateObj, 'min_temp', -Infinity);
      const max = numberOf({}, stateObj, 'max_temp', Infinity);
      this._call('climate', 'set_temperature', { temperature: Number(Math.min(max, Math.max(min, wanted)).toFixed(2)) });
    });
  }

  _update(stateObj, unavailable) {
    const root = this.shadowRoot;
    const attributes = (stateObj && stateObj.attributes) || {};
    const unit = (this._hass.config && this._hass.config.unit_system && this._hass.config.unit_system.temperature) || '';
    const reading = (value, px) => (isFinite(Number(value)) && value !== null && value !== undefined ? `${pixText(String(value), px)}<span class="unit">${pixelOrText(unit, unitPixel(px))}</span>` : pixText('-', px));
    root.querySelector('.now').innerHTML = reading(attributes.current_temperature, 5);
    root.querySelector('.set').innerHTML = reading(attributes.temperature, 3);
    root.querySelector('.action').textContent = stateObj && attributes.hvac_action && this._hass.formatEntityAttributeValue ? this._hass.formatEntityAttributeValue(stateObj, 'hvac_action') : '';
    root.querySelectorAll('[data-step]').forEach((key) => {
      key.disabled = unavailable || !isFinite(Number(attributes.temperature)) || attributes.temperature === null;
      key.setAttribute('aria-label', key.dataset.step === '1' ? '+' : '-');
    });
    drawChoices(root.querySelector('.modes'), this._hass, stateObj, 'modes', this._config.hvac_modes);
    drawChoices(root.querySelector('.presets'), this._hass, stateObj, 'presets', this._config.preset_modes);
  }
}

// --- alarm keypad
const ALARM_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'];
// Arming modes Home Assistant knows, with the bit that says an alarm offers it.
const ALARM_ARMING = [
  { name: 'arm_home', bit: 1, label: 'Arm home' },
  { name: 'arm_away', bit: 2, label: 'Arm away' },
  { name: 'arm_night', bit: 4, label: 'Arm night' },
  { name: 'arm_vacation', bit: 32, label: 'Arm vacation' },
  { name: 'arm_custom_bypass', bit: 16, label: 'Custom bypass' },
];
const ALARM_DISARM = { name: 'disarm', label: 'Disarm' };
const ALARM_REFUSED = { en: 'Code refused', fr: 'Code refus\u00e9' };
const ALARM_REFUSAL_WAIT_MS = 4000;
// The keypad shows when a code is expected: always to disarm, and to arm
// unless the alarm says arming needs none.
const alarmNeedsCode = (stateObj) => !!stateObj.attributes.code_format && (stateObj.state !== 'disarmed' || stateObj.attributes.code_arm_required !== false);
// What can be done now: the modes the alarm offers (narrowed by `states:`
// when given) while disarmed, disarm otherwise.
const alarmActions = (stateObj, wanted) => {
  if (stateObj.state !== 'disarmed') return [ALARM_DISARM];
  const features = Number(stateObj.attributes.supported_features) || 3;
  return ALARM_ARMING.filter((mode) => (features & mode.bit) && (!Array.isArray(wanted) || wanted.indexOf(mode.name) >= 0));
};

class PixelAlarm extends PixelControl {
  static get domains() { return ['alarm_control_panel']; }
  static get frame() { return 'panel'; }
  static get rows() { return 6; }
  static get markup() {
    return `<div class="alarm"><div class="state"></div><div class="notice"></div><div class="code"></div>
      <div class="pad">${ALARM_KEYS.map((k) => keyHtml(pixText(k, 2), `data-digit="${k}" aria-label="${k}"`)).join('')}</div>
      <div class="choices"></div></div>`;
  }

  _wire(root) {
    this._code = '';
    root.querySelector('.pad').addEventListener('click', (ev) => {
      const key = ev.target.closest('[data-digit]');
      if (!key) return;
      this._code = key.dataset.digit === 'C' ? '' : this._code + key.dataset.digit;
      this._refused = false;
      this._draw();
    });
    root.querySelector('.choices').addEventListener('click', (ev) => {
      const key = ev.target.closest('[data-action]');
      if (!key) return;
      this._send(key.dataset.action);
    });
  }

  // Home Assistant either rejects a wrong code or silently keeps the state:
  // both end as a notice on the card.
  _send(action) {
    const stateObj = this._hass.states[this._entityId()];
    const before = stateObj && stateObj.state;
    const withCode = !!this._code;
    const refuse = () => {
      const now = this._hass.states[this._entityId()];
      if (!withCode || !now || now.state !== before) return;
      this._refused = true;
      this._draw();
    };
    clearTimeout(this._refusalTimer);
    Promise.resolve(this._call('alarm_control_panel', `alarm_${action}`, withCode ? { code: this._code } : {})).then(null, refuse);
    this._refusalTimer = setTimeout(refuse, ALARM_REFUSAL_WAIT_MS);
    this._code = '';
    this._refused = false;
    this._draw();
  }

  _update(stateObj, unavailable) {
    const root = this.shadowRoot;
    const needsCode = !!stateObj && alarmNeedsCode(stateObj);
    if (stateObj && stateObj.state !== this._seenState) {
      this._seenState = stateObj.state;
      this._refused = false;
      clearTimeout(this._refusalTimer);
    }
    root.querySelector('.state').textContent = stateObj ? stateWord(this._hass, stateObj, stateObj.state) : '';
    root.querySelector('.notice').textContent = this._refused ? (ALARM_REFUSED[langOf(this._hass)] || ALARM_REFUSED.en) : '';
    root.querySelector('.code').innerHTML = new Array(this._code.length + 1).join('<span class="dot"></span>');
    root.querySelector('.code').style.display = needsCode ? '' : 'none';
    root.querySelector('.pad').style.display = needsCode ? '' : 'none';
    const actions = unavailable ? [] : alarmActions(stateObj, this._config.states);
    const box = root.querySelector('.choices');
    const signature = actions.map((action) => action.name).join('|');
    if (box.dataset.signature === signature) return;
    box.dataset.signature = signature;
    box.innerHTML = actions.map((action) => keyHtml(esc(haWord(this._hass, `ui.card.alarm_control_panel.${action.name}`, action.label)), `data-action="${action.name}"`)).join('');
  }
}

// --- graph: the last hours of an entity, one column per slice of time.
// With a cycle such as heating, only the columns where it was running are
// filled, in the cycle's colour; the rest of the curve stays a bare line.
const GRAPH_COLUMNS = 48;
const GRAPH_REFRESH_MS = 5 * 60 * 1000;
const GRAPH_STYLES = ['stripes', 'line', 'filled'];
const ACTIVE_WORDS = ['on', 'heating', 'cooling', 'drying', 'fan', 'preheating', 'defrosting', 'open', 'home', 'playing', 'active'];
// A number stays a number; a word becomes 1 when it means "running", 0 otherwise.
const graphValue = (raw) => {
  if (raw === null || raw === undefined || raw === '' || raw === 'unavailable' || raw === 'unknown') return NaN;
  if (isFinite(Number(raw))) return Number(raw);
  return ACTIVE_WORDS.indexOf(String(raw)) >= 0 ? 1 : 0;
};
// A cycle keeps one more distinction, so cooling can have its own colour.
const COOLING = 2;
const cycleValue = (raw) => {
  if (raw === 'cooling') return COOLING;
  const value = graphValue(raw);
  return value > 0 ? 1 : value;
};
// What to draw: an entity's state, or one of its attributes.
const graphSeries = (entity, attribute) => ({ entity, attribute: attribute || null });
const readPoint = (point, series) => (series.attribute ? (point.a || {})[series.attribute] : point.s);
// History points [{ s: state, a: attributes, lu: seconds }] -> one value per
// column, the last known one carried forward.
const columnsOf = (points, series, startMs, endMs, toValue) => {
  const columns = [];
  let last = NaN;
  let next = 0;
  for (let i = 0; i < GRAPH_COLUMNS; i++) {
    const columnEnd = startMs + ((i + 1) * (endMs - startMs)) / GRAPH_COLUMNS;
    while (next < points.length && points[next].lu * 1000 <= columnEnd) {
      const value = toValue(readPoint(points[next], series));
      if (isFinite(value)) last = value;
      next++;
    }
    columns.push(last);
  }
  return columns;
};
// Column heights in percent, and the short vertical strokes that join one
// step to the next so the tops read as one line.
const scaleOf = (allColumns) => {
  const known = [].concat.apply([], allColumns).filter(isFinite);
  return { min: Math.min.apply(null, known), max: Math.max.apply(null, known) };
};
const heightOf = (value, scale) => (isFinite(value) ? 8 + Math.round((scale.max > scale.min ? fractionOf(value, scale.min, scale.max) : 0.5) * 92) : 0);
// An extra series is a thin tick per column, laid over the plot.
const extraHtml = (columns, scale, index) => `<span class="extra extra${index}">${columns.map((value) => {
  const height = heightOf(value, scale);
  return `<b>${height ? `<i style="bottom:${height}%"></i>` : ''}</b>`;
}).join('')}</span>`;
const plotHtml = (columns, cycle, scale) => {
  const heights = columns.map((value) => heightOf(value, scale));
  const join = (height, neighbour, side) => (neighbour > 0 && height > neighbour ? `<i class="join ${side}" style="height:${Math.round(((height - neighbour) / height) * 100)}%"></i>` : '');
  return heights.map((height, i) => (height
    ? `<span class="col${cycle && cycle[i] > 0 ? ' running' : ''}${cycle && cycle[i] === COOLING ? ' cooling' : ''}" style="height:${height}%">${join(height, heights[i - 1] || 0, 'left')}${join(height, heights[i + 1] || 0, 'right')}</span>`
    : '<span class="col empty"></span>')).join('');
};

// "extra:" is an entity id, { entity, attribute }, or a list of up to two.
const MAX_EXTRA_SERIES = 2;
const extraSeries = (given, fallbackEntity) => [].concat(given || []).slice(0, MAX_EXTRA_SERIES)
  .map((one) => (typeof one === 'string' ? graphSeries(one) : graphSeries(one.entity || fallbackEntity, one.attribute)));

class PixelGraph extends PixelControl {
  static get domains() { return ['sensor', 'climate', 'binary_sensor', 'number', 'input_number', 'switch', 'light', 'input_boolean']; }
  static get frame() { return 'panel'; }
  static get columns() { return 12; }
  static get rows() { return 3; }
  static get markup() { return '<div class="graph"><div class="top"><span class="value"></span><span class="range"></span></div><div class="plot"></div></div>'; }

  // Pointing at a column shows its value and its time in place of the range.
  _wire(root) {
    const plot = root.querySelector('.plot');
    const point = (ev) => {
      const shown = this._shown;
      if (!shown) return;
      const box = plot.getBoundingClientRect();
      const index = Math.min(GRAPH_COLUMNS - 1, Math.floor(fractionOf(ev.clientX, box.left, box.right) * GRAPH_COLUMNS));
      const at = new Date(shown.startMs + ((index + 1) * (shown.endMs - shown.startMs)) / GRAPH_COLUMNS);
      const time = at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      plot.querySelectorAll('.col').forEach((column, i) => column.classList.toggle('pointed', i === index));
      root.querySelector('.range').textContent = isFinite(shown.columns[index]) ? `${shown.columns[index]} \u00b7 ${time}` : time;
    };
    const release = () => {
      plot.querySelectorAll('.pointed').forEach((column) => column.classList.remove('pointed'));
      root.querySelector('.range').textContent = this._shown ? this._shown.range : '';
    };
    plot.addEventListener('pointermove', point);
    plot.addEventListener('pointerdown', point);
    plot.addEventListener('pointerleave', release);
    plot.addEventListener('pointercancel', release);
  }

  // History is asked for once the card is on the page, whichever comes first: the page or the data.
  connectedCallback() {
    this._draw();
  }

  disconnectedCallback() {
    clearTimeout(this._timer);
    this._asked = null;
  }

  // A thermostat needs no options: its temperature as the curve, its
  // setpoint as a dashed line, its heating as the cycle.
  _series() {
    const config = this._config;
    const entity = this._entityId();
    const isClimate = domainOf(entity) === 'climate';
    const cycleEntity = config.cycle || (isClimate ? entity : null);
    const setpoint = isClimate && config.extra === undefined ? [graphSeries(entity, 'temperature')] : [];
    return {
      extras: setpoint.concat(extraSeries(config.extra, entity)),
      main: graphSeries(entity, config.attribute || (isClimate ? 'current_temperature' : null)),
      cycle: cycleEntity ? graphSeries(cycleEntity, config.cycle_attribute || (domainOf(cycleEntity) === 'climate' ? 'hvac_action' : null)) : null,
    };
  }

  _update(stateObj) {
    const main = this._series().main;
    const temperatureUnit = (this._hass.config && this._hass.config.unit_system && this._hass.config.unit_system.temperature) || '';
    const unit = main.attribute && main.attribute.indexOf('temperature') >= 0 ? temperatureUnit : '';
    const shown = stateObj && main.attribute ? { ...stateObj, state: String(stateObj.attributes[main.attribute]), attributes: { unit_of_measurement: unit } } : stateObj;
    this.shadowRoot.querySelector('.value').innerHTML = valueHtml(shown, 3);
    const style = GRAPH_STYLES.indexOf(this._config.style) >= 0 ? this._config.style : 'stripes';
    this._style = style;
    this.style.setProperty('--pixel-lit', this._config.color ? cssColor(this._config.color) : '');
    this.style.setProperty('--pixel-cycle-color', this._config.cycle_color ? cssColor(this._config.cycle_color) : '');
    if (this._asked !== this._entityId() && this.isConnected) this._ask();
  }

  _ask() {
    this._asked = this._entityId();
    clearTimeout(this._timer);
    if (!this._hass.callWS) return;
    const series = this._series();
    const wanted = [series.main].concat(series.extras, series.cycle ? [series.cycle] : []);
    const withAttributes = wanted.some((one) => one.attribute);
    const endMs = Date.now();
    const startMs = endMs - (Number(this._config.hours) || 24) * 3600 * 1000;
    this._hass.callWS({
      type: 'history/history_during_period',
      entity_ids: wanted.map((one) => one.entity).filter((id, i, all) => all.indexOf(id) === i),
      minimal_response: !withAttributes, no_attributes: !withAttributes,
      start_time: new Date(startMs).toISOString(), end_time: new Date(endMs).toISOString(),
    }).then((history) => {
      const columns = (one, toValue) => columnsOf((history && history[one.entity]) || [], one, startMs, endMs, toValue);
      this._plot(columns(series.main, graphValue), series.cycle ? columns(series.cycle, cycleValue) : null, startMs, endMs, series.extras.map((one) => columns(one, graphValue)));
    }, () => this._plot([], null, startMs, endMs, []));
    this._timer = setTimeout(() => {
      if (this.isConnected) this._ask();
    }, GRAPH_REFRESH_MS);
  }

  _plot(columns, cycle, startMs, endMs, extras) {
    const known = columns.filter(isFinite);
    const min = Math.min.apply(null, known);
    const max = Math.max.apply(null, known);
    const range = known.length && max > 1 ? `${min} / ${max}` : '';
    this._shown = { columns, startMs, endMs, range };
    this.shadowRoot.querySelector('.range').textContent = range;
    const plot = this.shadowRoot.querySelector('.plot');
    plot.className = `plot ${this._style}${cycle ? ' cycled' : ''}`;
    const scale = scaleOf([columns].concat(extras));
    plot.innerHTML = plotHtml(columns, cycle, scale) + extras.map((one, index) => extraHtml(one, scale, index)).join('');
  }
}

const ALL_LAYOUTS = ['card', 'row', 'feature'];
const PIXEL_CONTROLS = [
  { name: 'toggle', base: PixelToggle, layouts: ALL_LAYOUTS, title: 'Pixel Toggle', description: 'A pixel-art on/off switch for one entity.' },
  { name: 'button', base: PixelButton, layouts: ALL_LAYOUTS, title: 'Pixel Button', description: 'A pixel-art button that runs a scene, a script or a button entity.' },
  { name: 'value', base: PixelValue, layouts: ALL_LAYOUTS, title: 'Pixel Value', description: 'A sensor reading in pixel numerals.' },
  { name: 'choice', base: PixelChoice, layouts: ALL_LAYOUTS, title: 'Pixel Choice', description: 'Pixel-art keys for the modes of a thermostat or the options of a select.' },
  { name: 'gauge', base: PixelGauge, layouts: ALL_LAYOUTS, title: 'Pixel Gauge', description: 'A sensor reading as a bar of pixel segments.' },
  { name: 'slider', base: PixelSlider, layouts: ALL_LAYOUTS, title: 'Pixel Slider', description: 'A pixel-art slider for brightness, covers, volume, fans and numbers.' },
  { name: 'thermostat', base: PixelThermostat, layouts: ['card'], title: 'Pixel Thermostat', description: 'A pixel-art thermostat: temperature, target and modes.' },
  { name: 'alarm', base: PixelAlarm, layouts: ['card'], title: 'Pixel Alarm', description: 'A pixel-art keypad to arm and disarm an alarm.' },
  { name: 'graph', base: PixelGraph, layouts: ['card'], title: 'Pixel Graph', description: 'The last hours of a sensor or a thermostat as a pixel curve, with an optional on/off cycle.' },
];

const registerPixelControls = () => {
  window.customCardFeatures = window.customCardFeatures || [];
  PIXEL_CONTROLS.forEach((control) => control.layouts.forEach((layout) => {
    const tag = `pixel-${control.name}-${layout}`;
    if (customElements.get(tag)) return;
    customElements.define(tag, class extends control.base {
      static get layout() { return layout; }
      static get tag() { return tag; }
    });
    if (layout === 'card') {
      window.customCards.push({ type: tag, name: control.title, description: control.description, preview: true, documentationURL: 'https://github.com/aperrot42/pixel-weather-card' });
    }
    if (layout === 'feature') {
      const supports = (entityId) => control.base.domains.indexOf(domainOf(entityId)) >= 0;
      window.customCardFeatures.push({
        type: tag,
        name: control.title,
        isSupported: (hass, context) => supports(context && context.entity_id),
        supported: (stateObj) => supports(stateObj && stateObj.entity_id),
      });
    }
  }));
};

offerPixelFont();
if (!customElements.get(PWC_TAG)) customElements.define(PWC_TAG, PixelWeatherCard);
if (!customElements.get(PWC_EDITOR_TAG)) customElements.define(PWC_EDITOR_TAG, PixelWeatherCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === PWC_TAG)) {
  window.customCards.push({
    type: PWC_TAG,
    name: 'Pixel Weather Card',
    description: 'Animated pixel-art weather backdrop for Home Assistant dashboards, with an optional pixel dog.',
    preview: true,
    documentationURL: 'https://github.com/aperrot42/pixel-weather-card',
  });
}

registerPixelControls();

// eslint-disable-next-line no-console
console.info(`%c PIXEL-WEATHER-CARD %c ${PWC_VERSION} `, 'background:#cdb48a;color:#1b1814;font-weight:bold', 'background:#1b1814;color:#f4ead6');
})();
