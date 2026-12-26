/*
 * Pixel Weather Card
 * Animated pixel-art weather backdrop for Home Assistant dashboards, with an
 * optional pixel dog.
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

const PWC_VERSION = '0.1.0';
const PWC_TAG = 'pixel-weather-card';
const PWC_EDITOR_TAG = 'pixel-weather-card-editor';

const KO = new Set(['unavailable', 'unknown', '', undefined, null]);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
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
    nocards: 'Child cards need Home Assistant (card helpers not available).',
    label: {
      entity: 'Weather entity', temperature_entity: 'Temperature sensor (optional)', sun_entity: 'Sun entity (day and night)',
      height: 'Height (for example 240px, or full)', dog: 'Show the dog', show_clock: 'Show the clock',
      show_condition: 'Show the condition', show_temperature: 'Show the temperature',
      weather_strength: 'Weather strength', performance: 'Animation',
    },
    helper: { height: 'Ignored in a panel view, where the card fills the screen.' },
    opt: { subtle: 'Subtle', normal: 'Normal', strong: 'Strong', auto: 'Automatic', high: 'Full animation', low: 'Reduced animation', static: 'Still picture' },
  },
  fr: {
    cond: {
      'clear-night': 'Nuit claire', cloudy: 'Nuageux', exceptional: 'Exceptionnel', fog: 'Brouillard', hail: 'Grêle',
      lightning: 'Orage', 'lightning-rainy': 'Orage et pluie', partlycloudy: 'Éclaircies', pouring: 'Averses',
      rainy: 'Pluie', snowy: 'Neige', 'snowy-rainy': 'Pluie et neige', sunny: 'Ensoleillé', windy: 'Venteux',
      'windy-variant': 'Venteux et nuageux', unavailable: 'Indisponible', unknown: 'Inconnu',
    },
    missing: 'Entité météo introuvable',
    nocards: 'Les cartes incluses ont besoin de Home Assistant (outils de carte absents).',
    label: {
      entity: 'Entité météo', temperature_entity: 'Capteur de température (facultatif)', sun_entity: 'Entité soleil (jour et nuit)',
      height: 'Hauteur (par exemple 240px, ou full)', dog: 'Afficher le chien', show_clock: 'Afficher l\u2019heure',
      show_condition: 'Afficher le temps qu\u2019il fait', show_temperature: 'Afficher la température',
      weather_strength: 'Intensité de la météo', performance: 'Animation',
    },
    helper: { height: 'Ignorée dans une vue panneau, où la carte remplit l\u2019écran.' },
    opt: { subtle: 'Discrète', normal: 'Normale', strong: 'Forte', auto: 'Automatique', high: 'Animation complète', low: 'Animation réduite', static: 'Image fixe' },
  },
};
const langOf = (hass) => {
  const l = String((hass && ((hass.locale && hass.locale.language) || hass.language)) || 'en').toLowerCase().split('-')[0];
  return STRINGS[l] ? l : 'en';
};
const tr = (hass) => STRINGS[langOf(hass)];

// ------------------------------------------------------- pixel glyphs
// 7 rows each, for the clock and the temperature.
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

// ---------------------------------------------------------------- the dog
// A big white-and-fawn dog, the build of a large spaniel verging on a
// shepherd: tall on its legs, deep chest, mostly white with fawn ears and
// saddle, a slightly dark muzzle, feathered legs, chest and belly, and a
// big white plumed tail carried up. Drawn as pixel matrices, 2 design px per
// pixel (48 px tall standing or sitting, 36 lying, 28 asleep). W white
// coat, w shaded coat (the feathering), F fawn, f dark fawn, M dark
// muzzle, K nose and eye, s snow on its back. Built once from parts.
const DOG_PX = 2;
const DOG_PAL = { W: '#f6f1e5', w: '#cfc4ae', F: '#cf8b45', f: '#8f5a2c', M: '#4d3628', K: '#16110d', s: '#ffffff' };
const dogCanvas = (w, h) => Array.from({ length: h }, () => Array(w).fill('.'));
const dogStamp = (c, a, x, y) => { a.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.' && c[y + j] && x + i >= 0 && x + i < c[0].length) c[y + j][x + i] = ch; })); return c; };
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
const dogSnow = (c, xs, y) => xs.forEach((x) => { if (c[y] && c[y][x] && c[y][x] !== '.') c[y][x] = 's'; });
const DOG_FRAMES = {
  walk: (i, snow) => {
    const c = dogCanvas(38, 24);
    const g = DOG_GAIT[i];
    dogStamp(c, DOG_HIND[g[0]], 8, 14); dogStamp(c, DOG_HIND[g[1]], 11, 14);
    dogStamp(c, DOG_LEG[g[2]], 23, 14); dogStamp(c, DOG_LEG[g[3]], 26, 14);
    dogStamp(c, DOG_BODY, 8, 7);
    dogStamp(c, DOG_PLUME_UP, 0, i % 2);
    dogStamp(c, DOG_HEAD, 24, i % 2);
    if (snow) { dogSnow(c, [11, 15, 19], 7); dogSnow(c, [13], 8); }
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
  const c = dogCanvas(30, 24);
  dogStamp(c, DOG_SIT_LEGS, 17, 15);
  dogStamp(c, DOG_SIT_HAUNCH, 6, 15);
  dogStamp(c, DOG_SIT_TORSO, 10, 7);
  dogStamp(c, DOG_HEAD, 16, 0);
  if (wag) dogStamp(c, DOG_TAIL_WAG, 0, 11); else dogStamp(c, DOG_TAIL_FLOOR, 0, 18);
  if (snow) { dogSnow(c, [12, 14], 12); dogSnow(c, [9], 16); }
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
  const c = dogCanvas(40, 18);
  dogStamp(c, tail ? DOG_LIE_PLUME_UP : DOG_LIE_PLUME, 0, tail ? 7 : 9);
  dogStamp(c, DOG_LIE_BODY, 6, 11);
  dogStamp(c, DOG_HEAD, 24, 2);
  if (snow) dogSnow(c, [12, 17, 21], 11);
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
  const c = dogCanvas(32, 14);
  const y = breath ? 6 : 5;
  dogStamp(c, DOG_HEAP, 2, y);
  dogStamp(c, ['..FFFF..', '.FFWWWWW', 'FFFWwwWW', 'FFwWWWMM', 'Fw.WWMMK'], 21, y + 1);
  dogStamp(c, ['wWWWWWWWWWw', '.wWWWWWWWw.'], 14, 12);
  if (snow) dogSnow(c, [10, 14, 18], y);
  return c;
};
// One frame as an SVG: one path per colour, horizontal runs merged.
const dogSvg = (c, px = DOG_PX) => {
  const paths = {};
  c.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let e = x;
      while (e < row.length && row[e] === ch) e++;
      if (ch !== '.') paths[ch] = (paths[ch] || '') + `M${x * px} ${y * px}h${(e - x) * px}v${px}h${-(e - x) * px}z`;
      x = e;
    }
  });
  const w = c[0].length * px;
  const h = c.length * px;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${Object.entries(paths).map(([k, d]) => `<path d="${d}" fill="${DOG_PAL[k]}"/>`).join('')}</svg>`;
};
// The states: frames and the CSS animation that flips the frames.
const DOG_STATES = {
  walk: { frames: (snow) => [0, 1, 2, 3].map((i) => DOG_FRAMES.walk(i, snow)), anim: 'dogf4', period: 1.2 },
  sit: { frames: (snow) => [DOG_FRAMES.sit(false, snow), DOG_FRAMES.sit(true, snow)], anim: 'dogwag', period: 4 },
  lie: { frames: (snow) => [DOG_FRAMES.lie(false, snow), DOG_FRAMES.lie(true, snow)], anim: 'dogflick', period: 7 },
  sleep: { frames: (snow) => [DOG_FRAMES.sleep(false, snow), DOG_FRAMES.sleep(true, snow)], anim: 'dogf2', period: 3.6 },
};

// ------------------------------------------------------ the weather scene
// Home Assistant condition -> kind of scene.
const WX_KIND = {
  'clear-night': 'clear', sunny: 'clear', partlycloudy: 'partly', cloudy: 'cloudy', exceptional: 'cloudy', fog: 'fog',
  rainy: 'rain', pouring: 'pour', hail: 'rain', 'snowy-rainy': 'sleet', snowy: 'snow',
  lightning: 'storm', 'lightning-rainy': 'storm', windy: 'wind', 'windy-variant': 'wind',
};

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

// The scene as HTML, on a W x H design grid. One element per shape, CSS
// transform or opacity keyframes only, stepped. Each element also has a
// still position, so a frozen frame (static tier, reduced motion, a
// screenshot) still reads as weather. At most 22 animated elements in the
// full tier. o = { kind, night, W, H, portrait, strength, tier, offset }.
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
  const T = TONES[strength];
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
const mq = (q) => (window.matchMedia ? window.matchMedia(q) : null);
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

class PixelWeatherCard extends HTMLElement {
  static getStubConfig(hass) {
    const ids = Object.keys((hass && hass.states) || {});
    const weather = ids.find((id) => id.indexOf('weather.') === 0) || 'weather.home';
    return { entity: weather };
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
    if (!config || typeof config !== 'object') throw new Error('pixel-weather-card: invalid configuration');
    if (!config.entity) throw new Error('pixel-weather-card: "entity" is required (a weather.* entity)');
    if (String(config.entity).indexOf('weather.') !== 0) throw new Error('pixel-weather-card: "entity" must be a weather.* entity');
    if (config.cards !== undefined && !Array.isArray(config.cards)) throw new Error('pixel-weather-card: "cards" must be a list of card configurations');
    const old = this._config;
    this._config = {
      sun_entity: 'sun.sun', height: '240px', dog: true, show_clock: true, show_condition: true, show_temperature: true,
      weather_strength: 'normal', performance: 'auto', ...config,
    };
    this._wxKey = null;
    this._dogKey = null;
    this._ovKey = null;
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
    const watched = [c.entity, c.sun_entity, c.temperature_entity];
    const same = prev && watched.every((id) => !id || prev.states[id] === hass.states[id])
      && langOf(prev) === langOf(hass);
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
        if (i % 3 === 0) this._dogNext();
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
      this._onRm = () => { this._wxKey = null; this._dogKey = null; this._render(); };
      if (rm.addEventListener) rm.addEventListener('change', this._onRm);
      else if (rm.addListener) rm.addListener(this._onRm);
      this._rm = rm;
    }
    this._render();
    this._measure();
  }

  disconnectedCallback() {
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

  _weather() {
    const w = this._st(this._config.entity);
    const cond = w && !KO.has(w.state) ? w.state : '';
    const sun = this._st(this._config.sun_entity);
    let night;
    if (sun && !KO.has(sun.state)) night = sun.state === 'below_horizon';
    else if (cond === 'clear-night') night = true;
    else night = this._isNight(new Date());
    return { cond, state: w ? w.state : null, kind: WX_KIND[cond] || 'none', night };
  }

  _condWord(wx) {
    const S = tr(this._hass);
    if (!wx.state) return this._hass ? S.missing : '';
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

  _temperature() {
    const c = this._config;
    let v = null;
    let unit = '';
    const s = this._st(c.temperature_entity);
    if (s && !KO.has(s.state)) {
      v = num(s.state);
      unit = (s.attributes && s.attributes.unit_of_measurement) || '';
    }
    if (v === null) {
      const w = this._st(c.entity);
      if (w && w.attributes) {
        v = num(w.attributes.temperature);
        unit = w.attributes.temperature_unit || '';
      }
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

    const wx = this._weather();
    const wxKey = `${wx.kind}|${wx.night}|${tier}|${c.weather_strength}|${L.lw}x${L.lh}|${c.time_offset || 0}`;
    if (wxKey !== this._wxKey) {
      this._wxKey = wxKey;
      const sc = sceneHtml({ kind: wx.kind, night: wx.night, W: L.lw, H: L.lh, portrait: L.portrait, strength: c.weather_strength, tier, offset: Number(c.time_offset) || 0, uid: this._uid });
      this._wxCount = sc.count;
      stage.querySelector('.wx').innerHTML = sc.html;
    }
    this._placeDog(L, wx, tier);
    this._overlay(L, wx);
    if (tierChanged) this._measure();
  }

  _overlay(L, wx) {
    const c = this._config;
    const ov = this.shadowRoot.querySelector('.ov');
    const clock = c.show_clock !== false ? this._clockText() : null;
    const word = c.show_condition !== false ? this._condWord(wx) : '';
    const temp = c.show_temperature !== false ? this._temperature() : null;
    // Pixel size of the numerals grows with the card (2 to 6 screen px).
    const px = clamp(Math.round(L.H / 90), 2, 6);
    const key = `${clock && clock.main}|${clock && clock.suffix}|${word}|${temp}|${px}`;
    if (key === this._ovKey) return;
    this._ovKey = key;
    if (!clock && !word && !temp) { ov.innerHTML = ''; ov.style.display = 'none'; return; }
    ov.style.display = '';
    const tpx = Math.max(2, px - 1);
    ov.innerHTML = `${clock ? `<div class="clock">${pixText(clock.main, px)}${clock.suffix ? pixText(clock.suffix, Math.max(1, Math.round(px / 2)), 'ampm') : ''}</div>` : ''}
      ${temp || word ? `<div class="line">${temp ? `<span class="temp">${pixText(temp, tpx)}</span>` : ''}${word ? `<span class="cond" style="font-size:${clamp(Math.round(px * 3.6), 12, 22)}px">${esc(word)}</span>` : ''}</div>` : ''}`;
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
      const wrap = document.createElement('div');
      wrap.className = 'child';
      const el = make(conf);
      wrap.appendChild(el);
      holder.appendChild(wrap);
      this._children.push(el);
    });
  }

  // ---------------------------------------------------------------- dog

  _dogNext() {
    const d = this._dog || (this._dog = { state: 'sit', x: null, to: null, dir: 1, n: 0 });
    d.n += 1;
    if (d.state === 'walk' && d.to !== null) d.x = d.to;
    d.to = null;
    d.state = ['sit', 'walk', 'sit', 'lie'][d.n % 4];
  }

  // A mood that overrides the 30-second cycle: forced (preview) or asleep
  // between 22:00 and 07:00, Home Assistant's time zone.
  _dogMood() {
    const forced = this._config.dog_state;
    if (forced && DOG_STATES[forced]) return forced;
    const h = this._hm(new Date()).h;
    if (h >= 22 || h < 7) return 'sleep';
    return null;
  }

  _placeDog(L, wx, tier) {
    const layer = this._stage().querySelector('.doglayer');
    if (!this._config.dog) {
      if (this._dogKey !== '') { layer.innerHTML = ''; this._dogKey = ''; }
      return;
    }
    if (!this._dog) this._dogNext();
    const d = this._dog;
    const anim = tier !== 'static';
    const mood = this._dogMood();
    if (mood && mood !== 'walk') d.to = null;
    let state = mood || d.state;
    if (state === 'walk' && tier !== 'full') state = 'sit';
    const snow = wx.kind === 'snow' || wx.kind === 'sleet';
    let frames = DOG_STATES[state].frames(snow);
    let w = frames[0][0].length * DOG_PX;
    let h = frames[0].length * DOG_PX;
    // It lives on a thin sand band along the bottom edge.
    const band = L.lh - 8;
    const zone = { from: 10, to: L.lw - 10 };
    if (zone.to - zone.from < w + 4 || band < h + 10) {
      if (this._dogKey !== '') { layer.innerHTML = ''; this._dogKey = ''; }
      return;
    }
    const lo = zone.from;
    const hi = zone.to - w;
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
      frames = DOG_STATES.sit.frames(snow);
      w = frames[0][0].length * DOG_PX;
      h = frames[0].length * DOG_PX;
    }
    const top = Math.round(band - h);
    const key = `${state}|${d.x}|${d.to}|${d.dir}|${top}|${snow}|${anim}|${L.lw}x${L.lh}`;
    if (key === this._dogKey) return;
    this._dogKey = key;
    const st = DOG_STATES[state];
    const n = frames.length;
    const frameHtml = frames.map((f, i) => {
      const delay = st.anim ? `animation-delay:-${(((n - i) % n) / n * st.period).toFixed(2)}s;` : '';
      return `<i class="dogf${i ? '' : ' first'}${st.anim ? ` ${st.anim}` : ''}" style="${delay}animation-duration:${st.period}s">${dogSvg(f)}</i>`;
    }).join('');
    // Walking: CSS moves the dog in steps (about 3 per second), then it sits.
    let move = '';
    if (state === 'walk' && d.to !== null && d.to !== d.x) {
      const dist = Math.abs(d.to - d.x);
      const dur = Math.max(6, dist / 6);
      move = `--walk:${d.to - d.x}px;animation:dogwalk ${dur.toFixed(1)}s steps(${Math.round(dur * 3)}) 1 forwards`;
    }
    const zz = state === 'sleep' ? `<i class="zz">${pixText('z', 2)}</i>` : '';
    layer.innerHTML = `<div class="band" style="top:${band}px"></div><div class="dog" style="left:${d.x}px;top:${top}px;width:${w}px;height:${h}px">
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
    background: var(--pixel-weather-ground, #1b1814);
    color: var(--pixel-weather-text-color, #f4ead6);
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
  .clock { display: -webkit-box; display: flex; -webkit-box-align: end; align-items: flex-end; color: var(--pixel-weather-text-color, #f4ead6); }
  .clock .ampm { margin-left: 6px; color: var(--pixel-weather-secondary-text-color, #b9ab93); }
  .line { display: -webkit-box; display: flex; -webkit-box-align: center; align-items: center; margin-top: 8px; }
  .temp { color: var(--pixel-weather-text-color, #f4ead6); margin-right: 10px; }
  .cond { color: var(--pixel-weather-secondary-text-color, #b9ab93); line-height: 1.2; }
  .cards { padding: 8px; pointer-events: none; }
  .child { pointer-events: auto; }
  .child + .child { margin-top: 8px; }
  .note { pointer-events: auto; color: var(--pixel-weather-text-color, #f4ead6); background: #1b1814; padding: 8px; font-size: 14px; }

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

  /* ---- the dog: never touchable ---- */
  .band { position: absolute; left: 0; right: 0; height: 4px; background: #6e604b; border-top: 2px solid #cdb48a; box-sizing: border-box; }
  .dog { position: absolute; }
  .dogmove, .dogface { position: absolute; left: 0; top: 0; right: 0; bottom: 0; }
  .dogf { position: absolute; left: 0; bottom: 0; display: block; opacity: 0; }
  .dogf.first { opacity: 1; }
  .dogf svg { display: block; }
  .zz { position: absolute; right: -6px; top: -8px; color: #b9ab93; opacity: 0; }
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

const EDITOR_DEFAULTS = {
  sun_entity: 'sun.sun', height: '240px', dog: true, show_clock: true, show_condition: true, show_temperature: true,
  weather_strength: 'normal', performance: 'auto',
};

const editorSchema = (S) => [
  { name: 'entity', required: true, selector: { entity: { domain: 'weather' } } },
  { name: 'temperature_entity', selector: { entity: { domain: 'sensor', device_class: 'temperature' } } },
  { name: 'sun_entity', selector: { entity: { domain: 'sun' } } },
  { name: 'height', selector: { text: {} } },
  {
    type: 'grid', name: '', schema: [
      { name: 'dog', selector: { boolean: {} } },
      { name: 'show_clock', selector: { boolean: {} } },
      { name: 'show_condition', selector: { boolean: {} } },
      { name: 'show_temperature', selector: { boolean: {} } },
    ],
  },
  { name: 'weather_strength', selector: { select: { mode: 'dropdown', options: ['subtle', 'normal', 'strong'].map((v) => ({ value: v, label: S.opt[v] })) } } },
  { name: 'performance', selector: { select: { mode: 'dropdown', options: ['auto', 'high', 'low', 'static'].map((v) => ({ value: v, label: S.opt[v] })) } } },
];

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
    form.schema = editorSchema(S);
    form.data = { ...EDITOR_DEFAULTS, ...this._config };
    form.computeLabel = (s) => S.label[s.name] || s.name;
    form.computeHelper = (s) => S.helper[s.name] || '';
    this.shadowRoot.querySelector('.hint').textContent = langOf(this._hass) === 'fr'
      ? 'Les cartes incluses (cards:) se règlent dans l\u2019éditeur YAML.'
      : 'Child cards (cards:) are set in the YAML editor.';
  }

  _changed(ev) {
    ev.stopPropagation();
    const before = this._config;
    const value = { ...before, ...((ev.detail && ev.detail.value) || {}) };
    // Keep the YAML short: drop empty values, and defaults the user never set.
    Object.keys(value).forEach((k) => {
      if (value[k] === '' || value[k] === undefined || value[k] === null) delete value[k];
      else if (!(k in before) && EDITOR_DEFAULTS[k] === value[k]) delete value[k];
    });
    this._config = value;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: value }, bubbles: true, composed: true }));
  }
}

if (!customElements.get(PWC_TAG)) customElements.define(PWC_TAG, PixelWeatherCard);
if (!customElements.get(PWC_EDITOR_TAG)) customElements.define(PWC_EDITOR_TAG, PixelWeatherCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === PWC_TAG)) {
  window.customCards.push({
    type: PWC_TAG,
    name: 'Pixel Weather Card',
    description: 'Animated pixel-art weather backdrop for Home Assistant dashboards, with an optional pixel dog.',
    preview: true,
    documentationURL: 'https://github.com/OWNER/pixel-weather-card',
  });
}
// eslint-disable-next-line no-console
console.info(`%c PIXEL-WEATHER-CARD %c ${PWC_VERSION} `, 'background:#cdb48a;color:#1b1814;font-weight:bold', 'background:#1b1814;color:#f4ead6');
})();
