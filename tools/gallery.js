// Gallery of every animation and accessory, used by tools/build-preview.mjs.
window.api = { moveBy: async () => ({ clamped: false }) };

const SCALE = 4;
const SECTIONS = [
  ['Idle', [
    ['idle', 'Chilling'], ['walk', 'Walking around'], ['sleep', 'Sleeping (AFK)'], ['stretch', 'Stretching, yawning'],
    ['dance', 'Dancing'], ['juggle', 'Juggling'], ['coffee', 'Coffee break'], ['book', 'Reading a book'],
    ['sneeze', 'Sneezing'], ['trip', 'Tripping'], ['fly', 'Chasing a fly'], ['phone', 'On the phone'], ['purr', 'Being petted'],
  ]],
  ['Depending on the app you use', [
    ['mine', 'Minecraft: mining'], ['hack', 'Code: typing'], ['gamepad', 'Games: controller'], ['watch', 'Video: popcorn'],
  ]],
  ['Thinking', [['thinking', 'Bubbles'], ['think-pace', 'Pacing around'], ['think-chin', 'Scratching his chin'], ['idea', 'Idea!']]],
  ['Working (depending on Claude’s tool)', [
    ['working', 'Laptop'], ['work-terminal', 'Command'], ['work-search', 'Reading / searching'], ['work-write', 'Editing a file'],
    ['work-web', 'Web'], ['work-clones', 'Subagents'], ['work-todo', 'Task list'], ['talking', 'Talking'], ['waiting', 'Asking for permission'],
  ]],
  ['Reactions & tools', [
    ['happy', 'Happy'], ['error', 'Error'], ['dizzy', 'Dizzy'], ['startle', 'Startled'], ['notice', 'A window shows up'], ['hello', 'Hello'], ['itemget', 'New item!'],
    ['launch', 'Play button'], ['folder', 'Folder'], ['gear', 'Settings'], ['brain', 'Brain'], ['drag', 'Grabbed'], ['drag-sick', 'Shaken: nauseous'], ['woozy', 'Put down: head spinning'], ['hop', 'Jumping on a window'],
    ['portal-code', 'Portal: coding'], ['portal-ready', 'Portal: ready'],
  ]],
];
const LOOP = { woozy: 3200, notice: 900, idea: 700, happy: 1100, error: 1500, dizzy: 1800, launch: 1300, itemget: 2400, startle: 700, hello: 1600 };

function cell(parent, label) {
  const d = document.createElement('div');
  d.className = 'cell';
  const c = document.createElement('canvas');
  const l = document.createElement('span');
  l.textContent = label;
  d.append(c, l);
  parent.append(d);
  return c;
}

function makePet(canvas, state, extra = {}) {
  const p = new Pet(canvas);
  p.setScale(SCALE);
  p.wander = false;
  p.fidgets = false;
  p.afkMs = Infinity;
  Object.assign(p, extra);
  if (state.startsWith('portal')) p.portal = { state, side: 1 };
  p.currentState = (now) => {
    const L = FIDGETS[state] || CONTEXT_FIDGETS[state] || LOOP[state];
    if (L && now - p.stateStart > L) p.stateStart = now;
    return state;
  };
  return p;
}

function section(title) {
  const h = document.createElement('h2');
  h.textContent = title;
  const g = document.createElement('div');
  g.className = 'grid';
  document.body.append(h, g);
  return g;
}

for (const [title, states] of SECTIONS) {
  const g = section(title);
  for (const [s, label] of states) {
    const extra = s === 'itemget' ? { itemGet: 'diamond_pickaxe' } : s === 'notice' ? { noticeDir: [1, -1] } : s === 'drag-sick' ? { nausea: 6 } : {};
    makePet(cell(g, label), s === 'drag-sick' ? 'drag' : s, extra);
  }
}

// accessories, grouped by how you unlock them
const groups = [
  ['Accessories: what you do on your PC', (it) => it.unlock.startsWith('app:')],
  ['Accessories: seasons, holidays, night, gifts', (it) => !it.unlock.startsWith('app:')],
];
for (const [title, test] of groups) {
  const g = section(title);
  for (const [id, it] of Object.entries(ITEMS)) {
    if (!test(it)) continue;
    makePet(cell(g, `${itemName(id)} — ${itemHint(id)}`), 'idle', { outfit: { [it.slot]: id } });
  }
}

// portals
const pg = section('Portals');
for (const [color, deg, label] of [['blue', -90, 'Blue, floor'], ['orange', 0, 'Orange, wall'], ['orange', -45, 'Orange, ramp'], ['orange', 90, 'Orange, ceiling']]) {
  const c = cell(pg, label);
  const n = 40;
  c.width = c.height = n * SCALE;
  const b = new PixelBuffer(n, n);
  const draw = (t) => {
    b.clear();
    drawPortal(b, n / 2 - 0.5, n / 2 - 0.5, (deg * Math.PI) / 180, 13, 3.4, t, PORTAL_PAL[color]);
    b.render(c.getContext('2d'), SCALE);
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
