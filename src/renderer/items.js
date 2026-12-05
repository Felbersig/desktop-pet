// Clawd's wardrobe: pixel accessories, how they unlock, and what he wears automatically
// (season, French holidays, night, and the app you're using).

const SLOTS = ['head', 'face', 'neck', 'hand', 'float', 'back'];
// names and hints live in src/i18n.js
const t = (key, vars) => I18N.t(key, vars);
const slotName = (slot) => t(`slot.${slot}`);
const itemName = (id) => t(`item.${id}`)[0];
const itemHint = (id) => t(`item.${id}`)[1];

// rows: pixel art ('.' = empty), dy: offset from the anchor row, grip: pixel held in the hand
// unlock: start | season:<s> | holiday:<h> | night | app:<category>
const ITEMS = {
  // ---------- starters ----------
  sunglasses: {
    slot: 'face', unlock: 'start',
    rows: ['kkkkkkkkkkkk', 'kwkk....kwkk', '.kk......kk.'],
    colors: { k: '#1A1A1A', w: '#6C7A89' },
  },
  bowtie: {
    slot: 'neck', unlock: 'start',
    rows: ['R...R', 'RRrRR', 'R...R'],
    colors: { R: '#C8323C', r: '#8E1F28' },
  },

  // ---------- seasons ----------
  beanie: {
    slot: 'head', unlock: 'season:winter', dy: -5,
    rows: ['.......WW.......', '......rrrr......', '....rrrrrrrr....', '..rrrrrrrrrrrr..', '.rrrrrrrrrrrrrr.', 'WWWWWWWWWWWWWWWW'],
    colors: { r: '#C8323C', W: '#F2F2F2' },
  },
  scarf: {
    slot: 'neck', unlock: 'season:winter',
    rows: ['rrrWWrrrWWrrrWWr', 'rrrWWrrrWWrrrWWr', '...........rW...', '...........Wr...', '...........rW...', '...........ff...'],
    colors: { r: '#C8323C', W: '#F2F2F2', f: '#E8A0A0' },
  },
  flower: {
    slot: 'head', unlock: 'season:spring', dy: -4, dx: 4,
    rows: ['.p.', 'pyp', '.p.', '.g.'],
    colors: { p: '#FF9EC4', y: '#FFE066', g: '#4CAF50' },
  },
  strawhat: {
    slot: 'head', unlock: 'season:summer', dy: -3,
    rows: ['.....SSSSSSSS.....', '....SSSSSSSSSS....', '....rrrrrrrrrr....', 'SSSSSSSSSSSSSSSSSS'],
    colors: { S: '#E8C873', r: '#C8323C' },
  },
  leaf: {
    slot: 'head', unlock: 'season:autumn', dy: -5, dx: -3,
    rows: ['...oo', '..ooo', '.oOo.', 'oOo..', 'b....'],
    colors: { o: '#E07B2E', O: '#B4521E', b: '#6B4A2B' },
  },

  // ---------- holidays ----------
  partyhat: {
    slot: 'head', unlock: 'holiday:newyear', dy: -7,
    rows: ['....y....', '...ppp...', '...bbb...', '..ppppp..', '..bbbbb..', '.ppppppp.', 'bbbbbbbbb'],
    colors: { p: '#FF6FB5', b: '#4FC3F7', y: '#FFE066' },
  },
  crown: {
    slot: 'head', unlock: 'holiday:epiphany', dy: -5,
    rows: ['y...y...y', 'yy.yyy.yy', 'yyyyyyyyy', 'yRyyByyRy', 'yyyyyyyyy'],
    colors: { y: '#F4C142', R: '#E35D5D', B: '#4FC3F7' },
  },
  hearts: {
    slot: 'float', unlock: 'holiday:valentine',
    rows: ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'],
    colors: { r: '#FF5C8A' },
  },
  fish: {
    slot: 'back', unlock: 'holiday:aprilfools',
    rows: ['.bbbbb.b', 'bkbbbbbb', '.bbbbb.b'],
    colors: { b: '#7EC8E3', k: '#2A1A13' },
  },
  bunny: {
    slot: 'head', unlock: 'holiday:easter', dy: -6,
    rows: ['..WW....WW..', '.WPPW..WPPW.', '.WPPW..WPPW.', '.WPPW..WPPW.', '..WPW..WPW..', '..WW....WW..'],
    colors: { W: '#FFFFFF', P: '#F7A8C0' },
  },
  muguet: {
    slot: 'hand', unlock: 'holiday:mayday', grip: [0, 4],
    rows: ['...g.', '..gW.', '.g..W', 'g.W..', 'g....', 'g....'],
    colors: { g: '#4CAF50', W: '#FFFFFF' },
  },
  guitar: {
    slot: 'hand', unlock: 'holiday:music', grip: [3, 4],
    rows: ['......kk', '.....kk.', '....bb..', '.oo.b...', 'oooo....', 'oOoo....', '.oo.....'],
    colors: { o: '#D2691E', O: '#3A2A1A', b: '#8B5A2B', k: '#2A2F36' },
  },
  cockade: {
    slot: 'neck', unlock: 'holiday:bastille', dx: -4,
    rows: ['.RRR.', 'RWWWR', 'RWBWR', 'RWWWR', '.RRR.'],
    colors: { R: '#E1000F', W: '#FFFFFF', B: '#000091' },
  },
  witchhat: {
    slot: 'head', unlock: 'holiday:halloween', dy: -7,
    rows: ['.........kk.......', '........kkk.......', '........kkk.......', '.......kkkk.......', '.......kkkkk......', '......kkkkkkk.....', '.....ooooooooo....', 'kkkkkkkkkkkkkkkkkk'],
    colors: { k: '#3B2A4A', o: '#F08A24' },
  },
  pumpkin: {
    slot: 'hand', unlock: 'holiday:halloween', grip: [0, 2],
    rows: ['..g...', '.OOOO.', 'OkOOkO', 'OOOOOO', 'OkkkkO', '.OOOO.'],
    colors: { O: '#F08A24', k: '#3A2410', g: '#4CAF50' },
  },
  santahat: {
    slot: 'head', unlock: 'holiday:christmas', dy: -6,
    rows: ['..............WW', '............rrWW', '..........rrrr..', '.......rrrrrrr..', '....rrrrrrrrrr..', '..rrrrrrrrrrrrr.', 'WWWWWWWWWWWWWWWW'],
    colors: { r: '#D32F2F', W: '#F5F5F5' },
  },
  nightcap: {
    slot: 'head', unlock: 'night', dy: -6,
    rows: ['..............YY', '............bbYY', '..........bbbb..', '.......bbbybbb..', '....bbbbbbbbbb..', '..bbybbbbbbbybb.', 'WWWWWWWWWWWWWWWW'],
    colors: { b: '#3A5BA0', y: '#FFE066', Y: '#FFE066', W: '#DDE6F5' },
  },

  // ---------- unlocked by what you do ----------
  diamond_helmet: {
    // redrawn from the user's design (clawd.psd, 8x5 blocks -> 16x10, same colors)
    slot: 'head', unlock: 'app:minecraft', dy: -3,
    rows: [
      '.mmmmmmmddddmmm.',
      'mmmmmmmmddddmmmm',
      'ddWWLLMMMMMMccdd',
      'ddWLLLMMMMMMccdd',
      'ddmmddLLccddmmdd',
      'eemmddLLccddmmee',
      'mm....PPcc....dd',
      'me....PLcc....ed',
      '......LLcc......',
      '......LLcc......',
    ],
    colors: { m: '#00CCB4', d: '#00BFA0', e: '#00A88C', L: '#00F2D9', M: '#00F0C9', c: '#00E2D6', P: '#BDF0E7', W: '#ECECEC' },
  },
  diamond_pickaxe: {
    slot: 'hand', unlock: 'app:minecraft', grip: [4, 5],
    rows: ['..DDDDD..', '.D..b..D.', 'D...b...D', '....b....', '....b....', '....b....', '....b....'],
    colors: { D: '#5DE0D8', b: '#8B5A2B' },
  },
  pc_head: {
    slot: 'head', unlock: 'app:code', dy: -8,
    rows: ['kkkkkkkkkk', 'kBBBBBBBBk', 'kBwBBBBBBk', 'kBBggBBBBk', 'kBwBBByBBk', 'kBBBBBBBBk', 'kkkkkkkkkk', '...kkkk...'],
    colors: { k: '#3A3F47', B: '#1E5FA8', w: '#FFFFFF', g: '#7DD87A', y: '#F4C142' },
  },
  headset: {
    slot: 'head', unlock: 'app:discord', dy: -2,
    rows: ['....kkkkkkkkkkkk....', '...kPPPPPPPPPPPPk...', '..kk............kk..', 'pPP..............PPp', 'pPP..............PPp', 'pPP..............PPp', 'pPP..............PPp', '.kk..............pp.', '..kkkkkgg...........'],
    colors: { k: '#23272A', P: '#5865F2', p: '#3C45A5', g: '#9AA3AD' },
  },
  controller: {
    slot: 'hand', unlock: 'app:steam', grip: [0, 2],
    rows: ['.kkkkkk.', 'kwkkkkRk', 'wwwkkGkB', 'kwkkkkYk', '.kk..kk.'],
    colors: { k: '#2A2F36', w: '#9AA3AD', R: '#E35D5D', G: '#7DD87A', B: '#4FC3F7', Y: '#F4C142' },
  },
  cowboy_hat: {
    slot: 'head', unlock: 'app:rdr2', dy: -3,
    rows: ['.....bbbbbbbb.....', '....bbbbbbbbbb....', 'b...BBBBBBBBBB...b', 'bbbbbbbbbbbbbbbbbb'],
    colors: { b: '#8B5A2B', B: '#4A2E14' },
  },
  race_helmet: {
    slot: 'head', unlock: 'app:forza', dy: -4,
    rows: ['....RRRRWWRRRR....', '..RRRRRRWWRRRRRR..', '.RRRRRRRWWRRRRRRR.', 'RRRRRRRRWWRRRRRRRR', 'RRVvVVVVVVVVVVVVRR', 'RRr............rRR', 'RR..............RR', '.R..............R.'],
    colors: { R: '#D32F2F', W: '#FFFFFF', V: '#263238', v: '#78909C', r: '#9A1F1F' },
  },
  gold_chain: {
    slot: 'neck', unlock: 'app:gta',
    rows: ['y..............y', '.y............y.', '..y..........y..', '...yy......yy...', '.....yyyyyy.....', '.......YY.......'],
    colors: { y: '#F4C142', Y: '#FFE38A' },
  },
  clapper: {
    slot: 'hand', unlock: 'app:resolve', grip: [0, 3],
    rows: ['kWkWkWk', 'WkWkWkW', 'kkkkkkk', 'kwwwwwk', 'kwwwwwk', 'kkkkkkk'],
    colors: { k: '#2A2F36', W: '#FFFFFF', w: '#9AA3AD' },
  },
  beret: {
    slot: 'head', unlock: 'app:photoshop', dy: -4, dx: -2,
    rows: ['........kk......', '...BBhhBBBBBB...', '.BBhBBBBBBBBBBB.', 'BBBBBBBBBBBBBBBB', 'BBBBbbbbbbbbbbb.', 'BBb.............'],
    colors: { B: '#C62828', h: '#EF6C6C', b: '#8E1C1C', k: '#8E1C1C' },
  },
  paintbrush: {
    slot: 'hand', unlock: 'app:photoshop', grip: [1, 4],
    rows: ['.....BB', '....BB.', '...ss..', '..hh...', '.hh....', 'hh.....'],
    colors: { B: '#31A8FF', s: '#C9D3DD', h: '#8B5A2B' },
  },
  plumbob: {
    slot: 'float', unlock: 'app:sims',
    rows: ['..G..', '.GGg.', 'GGGgg', '.GGg.', '.GGg.', '..G..'],
    colors: { G: '#2ECC40', g: '#1E9E2E' },
  },
  hardhat: {
    slot: 'head', unlock: 'app:builder', dy: -4,
    rows: ['.......YYYYYY.......', '.....YwYYyyYYYY.....', '....YYYYYyyYYYYY....', '...YYYYYYyyYYYYYY...', 'dddddddddddddddddddd'],
    colors: { Y: '#F9C23C', y: '#FFE38A', w: '#FFFFFF', d: '#C98E1C' },
  },
  popcorn: {
    slot: 'hand', unlock: 'app:video', grip: [0, 3],
    rows: ['.wywy.', 'wywywy', 'RWRWRW', 'RWRWRW', '.RWRW.'],
    colors: { w: '#FFF6D5', y: '#FFD54F', R: '#E53935', W: '#FFFFFF' },
  },
  headphones: {
    slot: 'head', unlock: 'app:music', dy: -2,
    rows: ['....kkkkkkkkkkkk....', '...kRRRRRRRRRRRRk...', '..kk............kk..', '.rRR............RRr.', 'rRhR............RhRr', 'rRRR............RRRr', 'rRRR............RRRr', '.rr..............rr.'],
    colors: { k: '#2A2F36', R: '#E53935', r: '#9E1F1C', h: '#FF8A80' },
  },
  mic: {
    slot: 'hand', unlock: 'app:voice', grip: [1, 4],
    rows: ['.gg.', 'gGGg', '.gg.', '.kk.', '.kk.', '.kk.'],
    colors: { g: '#9AA3AD', G: '#5F6873', k: '#2A2F36' },
  },
  astronaut: {
    slot: 'head', unlock: 'app:space', dy: -5,
    rows: ['.............R....', '.....WWWWWWWWk....', '...WWWWWWWWWWWW...', '..WWWwWWWWWWWWWW..', '.WWWWWWWWWWWWWWWW.', 'WWGGGGGGGGGGGGGGWW', 'WWgGGGGGGGGGGGGgWW', 'WWW............WWW', 'WWW............WWW', '.WW............WW.'],
    colors: { W: '#ECEFF1', w: '#FFFFFF', G: '#F4C142', g: '#C99A2E', k: '#9AA3AD', R: '#FF5252' },
  },
  robot_antenna: {
    slot: 'head', unlock: 'app:ai', dy: -3,
    rows: ['R........R', '.k......k.', '..k....k..'],
    colors: { R: '#FF5252', k: '#9AA3AD' },
  },
  pixel_shades: {
    slot: 'face', unlock: 'app:terminal',
    rows: ['kkkkkkkkkkkkkk', '.kwwk....kwwk.', '.kkkk....kkkk.'],
    colors: { k: '#111111', w: '#FFFFFF' },
  },
  tie: {
    slot: 'neck', unlock: 'app:office',
    rows: ['wNNw', '.NN.', '.NN.', 'NNNN', '.NN.'],
    colors: { N: '#283593', w: '#FFFFFF' },
  },
  halo: {
    slot: 'float', unlock: 'app:worldbox', dy: -7,
    rows: ['..yyyyyy..', 'yy......yy', '..yyyyyy..'],
    colors: { y: '#FFE066' },
  },
  snake: {
    slot: 'neck', unlock: 'app:python',
    rows: ['gGgGgGgGgGgGgGgG', '.............GgG', '.............gkg', '..............r.'],
    colors: { g: '#4CAF50', G: '#2E7D32', k: '#111111', r: '#E53935' },
  },
  detective_hat: {
    slot: 'head', unlock: 'app:privacy', dy: -5,
    rows: ['........kk........', '.....bBbBbBbB.....', '....BbBbBbBbBb....', '...bBbBbBbBbBbB...', 'bbbBbBbBbBbBbBbbbb', 'bb.b..........b.bb', '...b..........b...'],
    colors: { b: '#7A5A30', B: '#A9875A', k: '#5A4024' },
  },

  // ---------- achievements ----------
  heart_glasses: {
    slot: 'face', unlock: 'stat:pets:50', dy: -2,
    // hollow at the eyes so he can still look around (and blink) through the hearts
    rows: ['.rr..rr..rr..rr.', 'rpprrpprrpprrppr', 'rpp..pprrpp..ppr', '.rp..pr..rp..pr.', '..r..r....r..r..', '...rr......rr...'],
    colors: { r: '#FF5C8A', p: '#FFB3C8' },
  },
  propeller_cap: {
    slot: 'head', unlock: 'stat:shakes:10', dy: -5,
    frames: [
      ['..yyyyy.yyyyy...', '.......kk.......', '.....RRYYBB.....', '...RRRRYYBBBB...', '..RRRRRYYBBBBB..', 'GGGGGGGGGGGGGGGG'],
      ['......yyyy......', '.......kk.......', '.....RRYYBB.....', '...RRRRYYBBBB...', '..RRRRRYYBBBBB..', 'GGGGGGGGGGGGGGGG'],
    ],
    colors: { y: '#FFE066', k: '#5F6873', R: '#E53935', Y: '#FDD835', B: '#1E88E5', G: '#43A047' },
  },
  portal_gun: {
    slot: 'hand', unlock: 'stat:stunts:10', grip: [2, 3],
    rows: ['..WWWWW..', '.WWbbbWWc', 'WWWWWWWWc', '..kk.....', '..kk.....'],
    colors: { W: '#ECEFF1', b: '#9AA3AD', k: '#5F6873', c: '#56C8FF' },
  },
  wizard_hat: {
    slot: 'head', unlock: 'stat:tasks:10', dy: -8,
    rows: ['.........pp.....', '........ppp.....', '.......pppy.....', '......ppppp.....', '.....pppyppp....', '....ppppppppp...', '...pppypppppppp.', '..YYYYYYYYYYYY..', 'pppppppppppppppp'],
    colors: { p: '#5E35B1', y: '#FFE066', Y: '#FFC107' },
  },
  hero_cape: {
    // drawn *behind* him (under layer): shows around his body and between his legs
    slot: 'back', unlock: 'stat:tasks:50', ax: -4, ay: 2, layer: 'under',
    rows: [
      '...RrrrrrrrrrrrrrrrR...',
      '..RrrrrrrrrrrrrrrrrrR..',
      '.RrrrrrrrrrrrrrrrrrrrR.',
      '.RrrrrrrrrrrrrrrrrrrrR.',
      'RrrrrrrrrrrrrrrrrrrrrrR',
      'RrrrrrrrrrrrrrrrrrrrrrR',
      'RrrrrrrrrrrrrrrrrrrrrrR',
      'RrrrrrrrrrrrrrrrrrrrrrR',
      'RrrrrrrrrrrrrrrrrrrrrrR',
      'RrrrrrrrrrrrrrrrrrrrrrR',
      'RrrrrrrrrrrrrrrrrrrrrrR',
      'RrRrRrRrRrRrRrRrRrRrRrR',
      'R.R.R.R.R.R.R.R.R.R.R.R',
    ],
    colors: { r: '#C62828', R: '#7A1414' },
  },
  medal: {
    slot: 'neck', unlock: 'stat:days:7',
    rows: ['b....b', '.b..b.', '..bb..', '.yyyy.', 'yyYYyy', '.yyyy.'],
    colors: { b: '#1E88E5', y: '#F4C142', Y: '#FFE38A' },
  },
  sleep_mask: {
    slot: 'face', unlock: 'nightowl', dx: 0,
    rows: ['bbbbbbbbbbbbbb', 'bbwwwbbbbwwwbb', '.bbbbbbbbbbbb.'],
    colors: { b: '#3949AB', w: '#FFFFFF' },
  },
  glasses_3d: {
    slot: 'face', unlock: 'stat:longsession:1',
    rows: ['wwwwwwwwwwww', 'wRRRw..wBBBw', 'wwwww..wwwww'],
    colors: { w: '#FFFFFF', R: '#E53935', B: '#1E88E5' },
  },
};

// ---------- what he wears on his own ----------
const SEASON_OUTFIT = {
  winter: { head: 'beanie', neck: 'scarf' },
  spring: { head: 'flower' },
  summer: { head: 'strawhat' },
  autumn: { head: 'leaf' },
};
const HOLIDAY_OUTFIT = {
  newyear: { head: 'partyhat' },
  epiphany: { head: 'crown' },
  valentine: { float: 'hearts' },
  aprilfools: { back: 'fish' },
  easter: { head: 'bunny' },
  mayday: { hand: 'muguet' },
  music: { hand: 'guitar' },
  bastille: { neck: 'cockade' },
  halloween: { head: 'witchhat', hand: 'pumpkin' },
  christmas: { head: 'santahat', neck: 'scarf' },
};
const APP_OUTFIT = {
  minecraft: { head: 'diamond_helmet', hand: 'diamond_pickaxe' },
  code: { head: 'pc_head' },
  discord: { head: 'headset' },
  steam: { hand: 'controller' },
  rdr2: { head: 'cowboy_hat', hand: 'controller' },
  forza: { head: 'race_helmet', hand: 'controller' },
  gta: { neck: 'gold_chain', hand: 'controller' },
  resolve: { hand: 'clapper' },
  photoshop: { head: 'beret', hand: 'paintbrush' },
  sims: { float: 'plumbob' },
  builder: { head: 'hardhat' },
  video: { hand: 'popcorn' },
  music: { head: 'headphones' },
  voice: { hand: 'mic' },
  space: { head: 'astronaut' },
  ai: { head: 'robot_antenna' },
  terminal: { face: 'pixel_shades' },
  office: { neck: 'tie' },
  worldbox: { float: 'halo' },
  python: { neck: 'snake' },
  privacy: { head: 'detective_hat' },
};

function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

const SEASON_FRESH_DAYS = 7; // he wears the season's outfit only during its first week
const FESTIVE_LEAD_DAYS = 14; // holiday items show up (and unlock) two weeks early

// [id, start month, start day, end month, end day] — easter is computed per year
const HOLIDAY_DATES = [
  ['newyear', 12, 31, 1, 1],
  ['epiphany', 1, 6, 1, 6],
  ['valentine', 2, 14, 2, 14],
  ['aprilfools', 4, 1, 4, 1],
  ['mayday', 5, 1, 5, 1],
  ['music', 6, 21, 6, 21],
  ['bastille', 7, 14, 7, 14],
  ['halloween', 10, 24, 11, 1],
  ['christmas', 12, 1, 12, 26],
];
const SEASON_STARTS = [['spring', 3, 20], ['summer', 6, 21], ['autumn', 9, 22], ['winter', 12, 21]];
const DAY = 86400000;

function calendar(d = new Date()) {
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const y = today.getFullYear();

  // latest season start on or before today
  let season = 'winter', seasonStart = new Date(y - 1, 11, 21);
  for (const [s, m, day] of SEASON_STARTS) {
    const start = new Date(y, m - 1, day);
    if (start <= today) (season = s), (seasonStart = start);
  }
  const seasonFresh = (today - seasonStart) / DAY < SEASON_FRESH_DAYS;

  // holidays (today) and festive (today or coming within the lead window), nearest first
  const holidays = [];
  const festive = [];
  for (const yy of [y - 1, y, y + 1]) {
    const e = easterSunday(yy);
    const ranges = HOLIDAY_DATES.map(([id, m1, d1, m2, d2]) => [id, new Date(yy, m1 - 1, d1), new Date(m2 < m1 ? yy + 1 : yy, m2 - 1, d2)]);
    ranges.push(['easter', new Date(e - DAY), new Date(+e + DAY)]);
    for (const [id, start, end] of ranges) {
      if (today > end) continue;
      const until = (start - today) / DAY; // <= 0 when it's on
      if (until <= 0) holidays.push(id);
      if (until <= FESTIVE_LEAD_DAYS) festive.push([id, Math.max(0, Math.round(until))]);
    }
  }
  festive.sort((a, b) => a[1] - b[1]);
  const h = d.getHours();
  return {
    season,
    seasonFresh,
    holidays: [...new Set(holidays)],
    festive: [...new Set(festive.map((f) => f[0]))],
    daysUntil: Object.fromEntries(festive.reverse()),
    night: h >= 22 || h < 6,
    hour: h,
  };
}

// ---------- drawing ----------
function itemSize(it) {
  const rows = it.rows || it.frames[0];
  return { w: Math.max(...rows.map((r) => r.length)), h: rows.length };
}

// draws every equipped accessory on Clawd. g = what drawClawd returned, p = the pose
function drawOutfit(b, g, p, outfit, now) {
  for (const slot of ['back', 'neck', 'face', 'head', 'hand', 'float']) {
    let id = outfit?.[slot];
    if (slot === 'hand' && p.forceHand) id = p.forceHand;
    if (!id) continue;
    if (slot === 'hand' && (p.handsFull || g.armR.kind === 'none')) continue;
    if (slot === 'face' && p.noFace) continue;
    const it = ITEMS[id];
    if (!it) continue;
    const rows = it.frames ? it.frames[Math.floor(now / 110) % it.frames.length] : it.rows;
    const { w, h } = itemSize(it);
    const cx = g.L + 8 - Math.floor(w / 2) + (it.dx || 0);
    let x = cx;
    let y;
    if (it.ax != null) {
      // placed relative to the body's top-left (e.g. a cape flaring out behind him)
      b.sprite(rows, g.L + it.ax, g.top + it.ay, it.colors, it.layer);
      continue;
    }
    if (slot === 'head') y = g.top + (it.dy ?? -h);
    else if (slot === 'face') {
      x += g.lx;
      y = g.top + 3 + g.ly + (it.dy || 0);
    } else if (slot === 'neck') y = g.top + 7 + (it.dy || 0); // just under the eyes
    else if (slot === 'back') {
      x = g.L + 1;
      y = g.top + 7;
    } else if (slot === 'hand') {
      const [gx, gy] = it.grip || [0, 0];
      x = g.armR.x + 3 - gx;
      y = g.armR.y - gy;
    } else {
      y = g.top + (it.dy ?? -h - 3) + Math.round(Math.sin(now / 400));
    }
    b.sprite(rows, x, y, it.colors);
  }
}

// an item on its own (inventory tiles, "item get" moment); locked = grey silhouette
function drawItemIcon(canvas, id, s = 3, locked = false) {
  const it = ITEMS[id];
  const { w, h } = itemSize(it);
  const n = Math.max(w, h) + 2;
  const b = new PixelBuffer(n, n);
  b.clear();
  const colors = locked ? Object.fromEntries(Object.keys(it.colors).map((k) => [k, '#B9AE9A'])) : it.colors;
  b.sprite(it.rows || it.frames[0], Math.floor((n - w) / 2), Math.floor((n - h) / 2), colors);
  canvas.width = canvas.height = n * s;
  b.render(canvas.getContext('2d'), s);
}
