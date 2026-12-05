// Pixel-art engine: Clawd (the Claude Code mascot) and his props, drawn from code.
// Everything lives on a small grid, then gets scaled up with hard edges.

const GW = 40;
const GH = 30;

const C = {
  body: '#D97757',
  bodyHi: '#E7987C',
  bodyLo: '#BC5F41',
  eye: '#1E1511',
  outline: '#2A1A13',
  shadow: 'rgba(20, 10, 5, 0.28)',
  white: '#FBF7F0',
  yellow: '#F4C142',
  blue: '#6F8FD8',
  green: '#7DD87A',
  grey: '#9AA3AD',
  greyDk: '#5F6873',
  pink: '#F2A3B8',
  pinkDk: '#D7718F',
};

class PixelBuffer {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.under = new Array(w * h);
    this.solid = new Array(w * h);
    this.fx = new Array(w * h);
  }
  clear() {
    this.under.fill(null);
    this.solid.fill(null);
    this.fx.fill(null);
  }
  px(x, y, c, layer = 'solid') {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    this[layer][y * this.w + x] = c;
  }
  rect(x, y, w, h, c, layer) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, layer);
  }
  // rows: array of strings, colors: { char: color }, '.' = empty
  sprite(rows, x, y, colors, layer) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = colors[row[i]];
        if (c) this.px(x + i, y + j, c, layer);
      }
    });
  }
  filled(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && !!this.solid[y * this.w + x];
  }
  // every drawn cell in paint order (shadow, outline, solid, fx) — used to blit with masks
  forEachCell(fn) {
    const each = (arr) => arr.forEach((c, i) => c && fn(i % this.w, Math.floor(i / this.w), c));
    each(this.under);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (!this.filled(x, y) && (this.filled(x - 1, y) || this.filled(x + 1, y) || this.filled(x, y - 1) || this.filled(x, y + 1)))
          fn(x, y, C.outline);
    each(this.solid);
    each(this.fx);
  }
  render(ctx, s) {
    ctx.clearRect(0, 0, this.w * s, this.h * s);
    const draw = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        if (!arr[i]) continue;
        ctx.fillStyle = arr[i];
        ctx.fillRect((i % this.w) * s, Math.floor(i / this.w) * s, s, s);
      }
    };
    draw(this.under);
    // 1px outline around everything on the solid layer
    ctx.fillStyle = C.outline;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.filled(x, y)) continue;
        if (this.filled(x - 1, y) || this.filled(x + 1, y) || this.filled(x, y - 1) || this.filled(x, y + 1)) {
          ctx.fillRect(x * s, y * s, s, s);
        }
      }
    }
    draw(this.solid);
    draw(this.fx);
  }
}

// ---------------------------------------------------------------------------
// Clawd. Silhouette taken from the Claude Code splash:  ▐▛███▜▌ / ▝▜█████▛▘ / ▘▘ ▝▝
// pose = { ox, dy, squash, legH, legLift[4], legSpread, eyes, look:[dx,dy], armL, armR, armLDy, armRDy, mouth }
function drawClawd(b, p) {
  const ox = p.ox || 0;
  const legH = p.legH ?? 3;
  const ground = 27; // shadow row
  const bottom = ground - 1 - legH + (p.dy || 0); // last body row
  const top = bottom - 10 + (p.squash || 0);
  const L = 12 + ox;
  // seasick: greenish body
  const body = p.sick ? '#A9B35E' : C.body;
  const bodyHi = p.sick ? '#C4CC7E' : C.bodyHi;
  const bodyLo = p.sick ? '#7E8A3F' : C.bodyLo;

  // shadow (shrinks while airborne)
  const air = Math.max(0, -(p.dy || 0));
  const sw = Math.max(8, 16 - air * 2);
  b.rect(L + (16 - sw) / 2, ground, sw, 1, C.shadow, 'under');

  // legs
  const legX = [1, 4, 10, 13];
  const spread = p.legSpread || [0, 0, 0, 0];
  legX.forEach((lx, i) => {
    const lift = p.legLift?.[i] || 0;
    const h = Math.min(legH, ground - 1 - bottom) - lift;
    if (h > 0) b.rect(L + lx + spread[i], bottom + 1, 2, h, i % 3 ? bodyLo : body);
  });

  // body
  b.rect(L, top, 16, bottom - top + 1, body);
  b.rect(L + 1, top, 14, 1, bodyHi);
  b.rect(L, bottom, 16, 1, bodyLo);

  // arms (3x2 nubs)
  const armY = top + 6;
  const arm = (side, kind, extra = 0) => {
    const x = side < 0 ? L - 3 : L + 16;
    let y = armY + extra;
    if (kind === 'up') y = top + 2 + extra;
    if (kind === 'mid') y = top + 4 + extra;
    if (kind === 'type') y = top + 9 + extra;
    if (kind === 'none') return { x, y, kind };
    b.rect(x, y, 3, 2, body);
    if (kind === 'up') b.rect(side < 0 ? L - 1 : L + 16, y + 2, 1, 1, body); // elbow joins the body
    return { x, y, kind };
  };
  const armL = arm(-1, p.armL || 'down', p.armLDy || 0);
  const armR = arm(1, p.armR || 'down', p.armRDy || 0);

  // eyes
  const [lx, ly] = p.look || [0, 0];
  const ey = top + 3 + ly;
  const eyeL = L + 3 + lx;
  const eyeR = L + 11 + lx;
  const eyes = p.eyes || 'open';
  for (const ex of [eyeL, eyeR]) {
    switch (eyes) {
      case 'blink':
        b.rect(ex, ey + 1, 2, 1, C.eye);
        break;
      case 'closed':
        b.rect(ex, ey + 2, 2, 1, C.eye);
        break;
      case 'happy':
        b.px(ex - 1, ey + 2, C.eye);
        b.rect(ex, ey + 1, 2, 1, C.eye);
        b.px(ex + 2, ey + 2, C.eye);
        break;
      case 'focus':
        b.rect(ex, ey + 1, 2, 2, C.eye);
        break;
      case 'wide':
        b.rect(ex, ey - 1, 2, 4, C.eye);
        break;
      case 'x':
        b.px(ex - 1, ey, C.eye);
        b.px(ex + 1, ey, C.eye);
        b.px(ex, ey + 1, C.eye);
        b.px(ex - 1, ey + 2, C.eye);
        b.px(ex + 1, ey + 2, C.eye);
        break;
      default:
        b.rect(ex, ey, 2, 3, C.eye);
    }
  }
  if (p.mouth === 'wavy') {
    // queasy zig-zag mouth
    for (let i = 0; i < 6; i++) b.px(L + 5 + i, top + 7 + (i % 2), C.eye);
  } else if (p.mouth) b.rect(L + 7, top + 7, 2, p.mouth === 'yawn' ? 3 : 1, C.eye);
  return { top, bottom, L, armL, armR, lx, ly };
}

// ---------------------------------------------------------------------------
// Props
const FOLDER = [
  'yyyy.......',
  'yYYYy......',
  'yyyyyyyyyyy',
  'yLLLLLLLLLy',
  'yLYYYYYYYYy',
  'yLYYYYYYYYy',
  'yLYYYYYYYYy',
  'yyyyyyyyyyy',
];
const FOLDER_C = { y: '#C98E1C', Y: '#EAB53C', L: '#F7D774' };

const BRAIN = [
  '..PPP.PPP..',
  '.PPPpPpPPP.',
  'PPpPPpPPpPP',
  'PpPPPpPPPpP',
  'PPPpPpPpPPP',
  'PpPPPpPPPpP',
  '.PPpPpPpPP.',
  '..PPPPPPP..',
  '....ppp....',
];
const BRAIN_C = { P: C.pink, p: C.pinkDk };

const LAPTOP = [
  'gggggggggggggg',
  'gGGGGGGGGGGGGg',
  'gGGGGGwGGGGGGg',
  'gGGGGwwwGGGGGg',
  'gGGGGGwGGGGGGg',
  'gGGGGGGGGGGGGg',
  'kkkkkkkkkkkkkk',
];
const LAPTOP_C = { g: '#4A515B', G: '#3A4049', w: C.body, k: '#22262B' };

// the orange play button, as a little sign Clawd holds up
const PLAY_SIGN = [
  'WWWWWWWWWWW',
  'WWWOWWWWWWW',
  'WWWOOOWWWWW',
  'WWWOOOOOWWW',
  'WWWOOOOOOWW',
  'WWWOOOOOWWW',
  'WWWOOOWWWWW',
  'WWWOWWWWWWW',
  'WWWWWWWWWWW',
];
const BANG = ['YY', 'YY', 'YY', 'YY', '..', 'YY'];
const QUESTION = ['YYYY', '...Y', '.YYY', '.Y..', '....', '.Y..'];
const Z_GLYPH = ['zzzz', '..z.', '.z..', 'zzzz'];
const STAR = ['..S..', '..S..', 'SSSSS', '..S..', '..S..'];

// --- idle props ---
const MUG = ['cccc.', 'WWWWW', 'WWWW.', 'WWWW.'];
const MUG_C = { W: '#F4F1EA', c: '#6B3E26' };
const BOOK = [
  'bWWWWbWWWWb',
  'bWllWbWllWb',
  'bWWWWbWWWWb',
  'bWllWbWllWb',
  'bWWWWbWWWWb',
  'bbbbbbbbbbb',
];
const BOOK_C = { b: '#8A4B2E', W: '#F7F1E1', l: '#B9AE9A' };
const NOTE = ['..nn', '..n.', '..n.', 'nnn.', 'nnn.'];
const PHONE = ['kkkk', 'kssk', 'kssk', 'kssk', 'kkkk'];
const BULB = ['.yyy.', 'yyyyy', 'yyWyy', 'yyyyy', '.yyy.', '.ggg.', '.ggg.'];
const BULB_C = { y: '#FFE066', W: '#FFFFFF', g: '#9AA3AD' };

// --- work props ---
const LENS = ['..www..', '.w...w.', 'w.....w', 'w.....w', 'w.....w', '.w...w.', '..www..'];
const PENCIL = ['......pp', '.....ypp', '....yyy.', '...yyy..', '..yyy...', '.www....', 'kw......', 'k.......'];
const PENCIL_C = { p: '#F2A3B8', y: '#F4C142', w: '#E8C9A0', k: '#2A1A13' };
const ANTENNA = ['g.....g', '.g...g.', '..ggg..', '...k...', '...k...', '...k...'];
const ANTENNA_C = { g: '#C9D3DD', k: '#5F6873' };
const MINI = ['..BBBBBBBB..', '..BKBBBBKB..', 'BBBBBBBBBBBB', '..BBBBBBBB..', '..B.B..B.B..'];
const MINI_C = { B: C.body, K: C.eye };
const CLIPBOARD = [
  '..kkkk..',
  'bbbbbbbb',
  'bWWWWWWb',
  'bWWWWWWb',
  'bWWWWWWb',
  'bWWWWWWb',
  'bWWWWWWb',
  'bWWWWWWb',
  'bWWWWWWb',
  'bbbbbbbb',
];
const CLIPBOARD_C = { k: '#9AA3AD', b: '#8A5A3C', W: '#F7F1E1' };

const hash = (n) => {
  n = (n ^ 61) ^ (n >>> 16);
  n = (n + (n << 3)) | 0;
  n ^= n >>> 4;
  n = Math.imul(n, 0x27d4eb2d);
  return (n ^ (n >>> 15)) >>> 0;
};

// little CRT with scrolling green "code"
function drawCRT(b, x, y, t) {
  b.rect(x, y, 9, 8, '#3A3F47');
  b.rect(x + 1, y + 1, 7, 6, '#0E1A12');
  const scroll = Math.floor(t / 160);
  for (let r = 0; r < 5; r++) {
    const len = 1 + (hash(r + scroll) % 6);
    const cursor = r === 4 && Math.floor(t / 300) % 2;
    b.rect(x + 1 + (hash(r + scroll + 99) % 2), y + 1 + r, len, 1, cursor ? C.white : C.green);
  }
  b.rect(x + 3, y + 8, 3, 1, '#3A3F47');
  b.rect(x + 1, y + 9, 7, 1, '#3A3F47');
}

// spinning radar waves above the antenna
function drawWaves(b, cx, cy, t) {
  for (let k = 0; k < 2; k++) {
    const r = 2 + ((t / 110 + k * 4) % 8);
    for (let a = -2.7; a <= -0.45; a += 0.12) b.px(cx + Math.cos(a) * r, cy + Math.sin(a) * r, k ? '#9FD0FF' : C.blue, 'fx');
  }
}

// ---------------------------------------------------------------------------
// Portals (blue / orange). angle = direction the portal faces (its normal).
const PORTAL_PAL = {
  blue: { rim: '#56C8FF', light: '#A6E6FF', mid: '#1E7FD8', dark: '#0B3E7A', glow: 'rgba(60,170,255,0.32)', trail: '#3BA7FF' },
  orange: { rim: '#FFAA33', light: '#FFD38A', mid: '#E86A00', dark: '#7A3300', glow: 'rgba(255,140,30,0.32)', trail: '#FF9A2E' },
};

function drawPortal(b, cx, cy, angle, a, th, t, pal) {
  if (a < 0.6 || th < 0.4) return;
  const nx = Math.cos(angle), ny = Math.sin(angle);
  const tx = -ny, ty = nx;
  const R = Math.ceil(a + 4);
  for (let y = -R; y <= R; y++) {
    for (let x = -R; x <= R; x++) {
      const u = x * tx + y * ty;
      const w = x * nx + y * ny;
      const e = (u * u) / (a * a) + (w * w) / (th * th);
      if (e <= 1) {
        let col = pal.rim;
        if (e < 0.5) {
          const s = Math.sin(Math.atan2(w / th, u / a) * 3 - t / 140 + Math.sqrt(e) * 7);
          col = s > 0.35 ? pal.light : s < -0.35 ? pal.dark : pal.mid;
        }
        b.px(cx + x, cy + y, col);
      } else if (e <= 1.8) {
        b.px(cx + x, cy + y, pal.glow, 'under');
      }
    }
  }
  // sparks drifting out of the portal
  for (let i = 0; i < 6; i++) {
    const ph = (t / 650 + i / 6) % 1;
    if (ph > 0.75) continue;
    const u = ((hash(i * 7 + Math.floor(t / 650 + i / 6)) % 100) / 100 - 0.5) * a * 1.5;
    const w = th + 1 + ph * 6;
    b.px(cx + u * tx + w * nx, cy + u * ty + w * ny, pal.light, 'fx');
  }
}

// Procedural gear so it can spin smoothly at any angle.
function drawGear(b, cx, cy, angle, r = 5, layer = 'solid') {
  for (let y = -r - 1; y <= r + 1; y++) {
    for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.hypot(x, y);
      const a = Math.atan2(y, x) + angle;
      const tooth = Math.cos(a * 6) > 0.35;
      if (d < 1.6) continue; // hole
      if (d <= r - 1.6 || (d <= r + 0.4 && tooth)) {
        b.px(cx + x, cy + y, d < r - 2.8 ? C.greyDk : C.grey, layer);
      }
    }
  }
}

function drawThoughtDots(b, x, y, n) {
  // white puffs growing toward the bubble
  if (n > 0) b.rect(x, y, 1, 1, C.white);
  if (n > 1) b.rect(x + 3, y - 4, 2, 2, C.white);
  if (n > 2) b.rect(x + 6, y - 9, 3, 3, C.white);
}

// ---------------------------------------------------------------------------
// Small icons for the right-click menu (12x12 grid)
const ICONS = {
  folder: { rows: ['............', ...FOLDER.map((r) => '.' + r), '...'], colors: FOLDER_C },
  brain: { rows: ['............', ...BRAIN.map((r) => '.' + r)], colors: BRAIN_C },
  terminal: {
    rows: [
      'kkkkkkkkkkkk',
      'krrkkkkkkkkk',
      'kkkkkkkkkkkk',
      'kddddddddddk',
      'kdGddddddddk',
      'kddGdddddddk',
      'kdGddddddddk',
      'kddddGGGdddk',
      'kddddddddddk',
      'kkkkkkkkkkkk',
    ],
    colors: { k: '#3A4049', r: C.body, d: '#15181C', G: C.green },
  },
  sparkle: {
    rows: [
      '.....O......',
      '.....O......',
      '..O..O..O...',
      '...O.O.O....',
      '....OOO.....',
      'OOOOOOOOOOO.',
      '....OOO.....',
      '...O.O.O....',
      '..O..O..O...',
      '.....O......',
      '.....O......',
    ],
    colors: { O: C.body },
  },
  play: {
    rows: ['W.......', 'WWW.....', 'WWWWW...', 'WWWWWWW.', 'WWWWWWWW', 'WWWWWWW.', 'WWWWW...', 'WWW.....', 'W.......'],
    colors: { W: C.white },
  },
  chest: {
    rows: [
      '.bbbbbbbbbb.',
      'bBBBBBBBBBBb',
      'bBBBBBBBBBBb',
      'yyyyyyyyyyyy',
      'bBBBByyBBBBb',
      'bBBBByyBBBBb',
      'bBBBBBBBBBBb',
      'bbbbbbbbbbbb',
    ],
    colors: { b: '#5A3820', B: '#8B5A2B', y: '#F4C142' },
  },
  stop: {
    rows: ['..........', '.RRRRRRRR.', '.RrrrrrrR.', '.RrrrrrrR.', '.RrrrrrrR.', '.RrrrrrrR.', '.RrrrrrrR.', '.RRRRRRRR.'],
    colors: { R: '#B73A3A', r: '#E35D5D' },
  },
  quit: {
    rows: ['.....W.....', '..W..W..W..', '.W...W...W.', 'W....W....W', 'W.........W', 'W.........W', '.W.......W.', '..WWWWWWW..'],
    colors: { W: '#E35D5D' },
  },
};

function drawIcon(canvas, name, s = 3) {
  const b = new PixelBuffer(14, 14);
  b.clear();
  if (name === 'gear') drawGear(b, 7, 7, 0, 5);
  else {
    const ic = ICONS[name];
    const w = Math.max(...ic.rows.map((r) => r.length));
    b.sprite(ic.rows, Math.floor((14 - w) / 2), Math.floor((14 - ic.rows.length) / 2), ic.colors);
  }
  canvas.width = 14 * s;
  canvas.height = 14 * s;
  b.render(canvas.getContext('2d'), s);
}
