// Gallery of every animation and accessory, used by tools/build-preview.mjs.
window.api = { moveBy: async () => ({ clamped: false }) };

const SCALE = 4;
const SECTIONS = [
  ['Au repos', [
    ['idle', 'Tranquille'], ['walk', 'Se balade'], ['sleep', 'Dort (AFK)'], ['stretch', 'S’étire, bâille'],
    ['dance', 'Danse'], ['juggle', 'Jongle'], ['coffee', 'Pause café'], ['book', 'Lit un livre'],
    ['sneeze', 'Éternue'], ['trip', 'Trébuche'], ['fly', 'Chasse la mouche'], ['phone', 'Téléphone'], ['purr', 'Caresse'],
  ]],
  ['Selon l’appli que tu utilises', [
    ['mine', 'Minecraft : mine'], ['hack', 'Code : tape'], ['gamepad', 'Jeux : manette'], ['watch', 'Vidéo : popcorn'],
  ]],
  ['Réfléchit', [['thinking', 'Bulles'], ['think-pace', 'Fait les cent pas'], ['think-chin', 'Se gratte le menton'], ['idea', 'Idée !']]],
  ['Travaille (selon l’outil de Claude)', [
    ['working', 'Ordi portable'], ['work-terminal', 'Commande'], ['work-search', 'Lit / cherche'], ['work-write', 'Modifie un fichier'],
    ['work-web', 'Web'], ['work-clones', 'Sous-agents'], ['work-todo', 'Liste de tâches'], ['talking', 'Parle'], ['waiting', 'Demande la permission'],
  ]],
  ['Réactions & outils', [
    ['happy', 'Content'], ['error', 'Erreur'], ['dizzy', 'Étourdi'], ['startle', 'Surpris'], ['notice', 'Une fenêtre apparaît'], ['hello', 'Coucou'], ['itemget', 'Nouvel objet !'],
    ['launch', 'Bouton play'], ['folder', 'Dossier'], ['gear', 'Réglages'], ['brain', 'Cerveau'], ['drag', 'Attrapé'], ['drag-sick', 'Secoué : nausée'], ['woozy', 'Reposé : tête qui tourne'], ['hop', 'Saute sur une fenêtre'],
    ['portal-code', 'Portail : code'], ['portal-ready', 'Portail : prêt'],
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
  ['Accessoires : ce que tu fais sur ton PC', (it) => it.unlock.startsWith('app:')],
  ['Accessoires : saisons, fêtes, nuit, cadeaux', (it) => !it.unlock.startsWith('app:')],
];
for (const [title, test] of groups) {
  const g = section(title);
  for (const [id, it] of Object.entries(ITEMS)) {
    if (!test(it)) continue;
    makePet(cell(g, `${it.name} — ${it.hint}`), 'idle', { outfit: { [it.slot]: id } });
  }
}

// portals
const pg = section('Portails');
for (const [color, deg, label] of [['blue', -90, 'Bleu, au sol'], ['orange', 0, 'Orange, mur'], ['orange', -45, 'Orange, rampe'], ['orange', 90, 'Orange, plafond']]) {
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
