// Everything around Clawd: click-through, drag, bubbles, right-click tools, panels, terminal log.

// `api` is the global exposed by preload.cjs.
const $ =(s) => document.querySelector(s);
const canvas = $('#pet');
const pet = new Pet(canvas);
const bubblesEl = $('#bubbles');
const panelEl = $('#panel');
const promptEl = $('#prompt');
const promptInput = $('#prompt-input');
const menuEl = $('#menu');
const menuLabel = $('#menu-label');

const MODELS = [
  ['claude-opus-5-5', 'Opus 5.5', 'Malin et polyvalent'],
  ['claude-sonnet-5-5', 'Sonnet 5.5', 'Rapide et solide'],
  ['claude-haiku-4-5', 'Haiku 4.5', 'Éclair, tâches simples'],
  ['claude-fable-5-1', 'Fable 5.1', 'Le plus puissant ($$$)'],
];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const MODES = [
  ['default', 'Demander'],
  ['acceptEdits', 'Éditions auto'],
  ['bypassPermissions', 'Tout autoriser'],
];

let settings = {};
let busy = false;
let openPanel = null;
let menuOpen = false;
const queue = [];

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clean = (s) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/^#+\s*/gm, '');
const folderName = (p) => (p || '').split(/[\\/]/).filter(Boolean).pop() || p;
const modelName = (id) => MODELS.find((m) => m[0] === id)?.[1] || id;

pet.busyUI = () => !!openPanel || menuOpen || !promptEl.classList.contains('hidden');

// his everyday life (apps, accessories, windows) — 100 % local, never calls Claude
const life = new Life(pet, {
  say: (...a) => say(...a),
  getSettings: () => settings,
  canAct: () => !busy && !portalBusy,
  metrics: () => {
    const r = canvas.getBoundingClientRect();
    return { cx: r.left + 20 * pet.scale, feet: r.top + 27 * pet.scale };
  },
});

// petting: rubbing the mouse back and forth over him (button released, real strokes only)
const petting = { lastX: null, dir: 0, stroke: 0, flips: [], cooldown: 0 };
function resetPetting() {
  Object.assign(petting, { lastX: null, dir: 0, stroke: 0, flips: [] });
}
function trackPetting(e, onPet) {
  if (!onPet || e.buttons || drag.down || pet.dragging) return resetPetting();
  const now = performance.now();
  const x = e.clientX;
  if (petting.lastX != null && x !== petting.lastX) {
    const d = Math.sign(x - petting.lastX);
    if (d === petting.dir) petting.stroke += Math.abs(x - petting.lastX);
    else {
      if (petting.dir && petting.stroke >= 12) petting.flips.push(now); // a real stroke, not jitter
      petting.dir = d;
      petting.stroke = Math.abs(x - petting.lastX);
    }
  }
  petting.lastX = x;
  petting.flips = petting.flips.filter((t) => now - t < 1400);
  if (petting.flips.length >= 4 && now > petting.cooldown) {
    resetPetting();
    petting.cooldown = now + 4000;
    pet.react('purr', 1600);
    life.onPetted();
  }
}

// ---------------------------------------------------------------------------
// Click-through: the window ignores the mouse except over Clawd and the UI.
let capturing = false;
const drag = { down: false, dragging: false, x: 0, y: 0 };

function setCapture(v) {
  if (v === capturing) return;
  capturing = v;
  api.setIgnore(!v);
}
document.addEventListener('mousemove', (e) => {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const onPet = el === canvas && pet.hit(e.clientX, e.clientY);
  setCapture(drag.down || onPet || !!el?.closest('.hit'));
  if (onPet) pet.poke();
  trackPetting(e, onPet);
  pet.lookAt(e.clientX, e.clientY);
});
document.addEventListener('mouseleave', () => {
  if (!drag.down) setCapture(false);
  pet.lookAt(null);
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !pet.hit(e.clientX, e.clientY)) return;
  Object.assign(drag, { down: true, dragging: false, x: e.screenX, y: e.screenY });
  canvas.setPointerCapture(e.pointerId);
});
// shaking him while he's held: every sharp back-and-forth raises his nausea, which fades over time
const shake = { lastX: null, lastY: null, dir: 0, stroke: 0, t: 0 };
function trackShake(e) {
  const now = performance.now();
  pet.nausea = Math.max(0, pet.nausea - ((now - shake.t) / 1000) * 1.1);
  shake.t = now;
  if (shake.lastX != null) {
    const dx = e.screenX - shake.lastX;
    const dy = e.screenY - shake.lastY;
    const along = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
    if (Math.abs(along) > 1) {
      const d = Math.sign(along) * (Math.abs(dx) >= Math.abs(dy) ? 1 : 2);
      if (d === shake.dir) shake.stroke += Math.abs(along);
      else {
        if (shake.dir && shake.stroke >= 45) pet.nausea = Math.min(10, pet.nausea + 1);
        shake.dir = d;
        shake.stroke = Math.abs(along);
      }
    }
  }
  shake.lastX = e.screenX;
  shake.lastY = e.screenY;
}

canvas.addEventListener('pointermove', (e) => {
  if (drag.dragging) return trackShake(e);
  if (!drag.down) return;
  if (Math.hypot(e.screenX - drag.x, e.screenY - drag.y) > 4) {
    drag.dragging = true;
    pet.dragging = true;
    pet.nausea = 0;
    Object.assign(shake, { lastX: null, lastY: null, dir: 0, stroke: 0, t: performance.now() });
    closeMenu();
    life.cancelPerch();
    api.dragStart();
  }
});
canvas.addEventListener('pointerup', () => {
  if (!drag.down) return;
  drag.down = false;
  if (drag.dragging) {
    api.dragEnd();
    pet.dragging = false;
    resetPetting();
    petting.cooldown = performance.now() + 1500; // no purring right after being dropped
    pet.poke();
    // put down after a good shake: head spinning (longer the more you shook him)
    if (pet.nausea >= 3) {
      pet.react('woozy', 1500 + pet.nausea * 300);
      life.bump('shakes');
      if (pet.nausea >= 7 && Math.random() < 0.6) say(['Blurp… 🤢', 'Tout tourne…', 'Plus jamais ça 😵‍💫'][Math.floor(Math.random() * 3)], '', 2500);
    }
    pet.nausea = 0;
  } else {
    onPetClick();
  }
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!pet.hit(e.clientX, e.clientY)) return;
  pet.poke();
  menuOpen ? closeMenu() : openMenu();
});

function onPetClick() {
  pet.poke();
  if (menuOpen) return closeMenu();
  showPrompt(promptEl.classList.contains('hidden'));
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (menuOpen) closeMenu();
  else if (openPanel) closePanel();
  else showPrompt(false);
});
window.addEventListener('blur', () => {
  closeMenu();
  if (!promptInput.value) showPrompt(false);
});
api.onSummon(() => {
  pet.poke();
  showPrompt(true);
});

// ---------------------------------------------------------------------------
// Prompt
function showPrompt(show) {
  promptEl.classList.toggle('hidden', !show);
  if (!show) return;
  closeMenu();
  if (openPanel && openPanel !== 'terminal') closePanel();
  $('#prompt-meta').textContent = `${folderName(settings.cwd)} · ${modelName(settings.model)} · ${settings.effort}${busy ? ' · occupé, ça partira après' : ''}`;
  setTimeout(() => promptInput.focus(), 0);
}
promptEl.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = promptInput.value.trim();
  if (!text) return;
  promptInput.value = '';
  showPrompt(false);
  submit(text);
});

function submit(text) {
  pet.poke();
  if (busy) {
    queue.push(text);
    say(`En file d'attente : ${text}`, 'info', 3000);
    return;
  }
  busy = true;
  api.send(text);
}

// ---------------------------------------------------------------------------
// Bubbles
function bubble(cls, html = '') {
  const el = document.createElement('div');
  el.className = `bubble px hit ${cls}`;
  el.innerHTML = html;
  bubblesEl.appendChild(el);
  const all = [...bubblesEl.children].filter((b) => !b.classList.contains('perm'));
  while (all.length > 4) all.shift().remove();
  if (!cls.includes('perm')) el.addEventListener('click', () => dismiss(el));
  return el;
}
function dismiss(el, delay = 0) {
  if (!el) return;
  clearTimeout(el._t);
  el._t = setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, delay);
}
function say(text, kind = '', ms = 6000) {
  const el = bubble(`say ${kind}`, '<div class="txt"></div>');
  el.firstChild.textContent = text;
  if (ms) dismiss(el, ms);
  return el;
}

// ---------------------------------------------------------------------------
// Terminal log (the "hidden terminal")
const log = [];
let termLines = null;

function addLog(cls, text) {
  const entry = { cls, text };
  log.push(entry);
  if (log.length > 1500) log.shift();
  if (termLines) appendLine(entry);
  return entry;
}
function extendLog(entry, delta) {
  if (!entry) return;
  entry.text += delta;
  if (entry.el) {
    entry.el.textContent = entry.text;
    termLines.scrollTop = termLines.scrollHeight;
  }
}
function appendLine(entry) {
  const d = document.createElement('div');
  d.className = entry.cls;
  d.textContent = entry.text;
  entry.el = d;
  termLines.appendChild(d);
  termLines.scrollTop = termLines.scrollHeight;
}

// ---------------------------------------------------------------------------
// Agent events -> pet animation + bubbles + log
let thinkEl = null;
let thinkLog = null;
let sayEl = null;
let sayLog = null;
const toolEls = new Map();
const permEls = new Map();

api.onEvent((ev) => {
  switch (ev.type) {
    case 'status':
      pet.setAgentState(ev.state, ev.tool);
      if (ev.state !== 'idle') busy = true;
      else {
        busy = false;
        if (queue.length) setTimeout(() => submit(queue.shift()), 400);
      }
      break;

    case 'user':
      addLog('l-user', `> ${ev.text}`);
      break;

    case 'init':
      addLog('l-sys', `● ${ev.model} — ${ev.cwd}`);
      break;

    case 'session':
      addLog('l-sys', '── nouvelle session ──');
      break;

    case 'thinking-start':
      thinkLog = addLog('l-think', '∴ ');
      if (settings.showThoughts) {
        thinkEl = bubble('thought think-text', '...');
        thinkEl._full = '';
      }
      break;
    case 'thinking':
      extendLog(thinkLog, ev.delta);
      if (thinkEl) {
        thinkEl._full += ev.delta;
        const t = clean(thinkEl._full).replace(/\s+/g, ' ').trim();
        thinkEl.textContent = t.length > 170 ? '…' + t.slice(-170) : t;
      }
      break;
    case 'thinking-end':
      dismiss(thinkEl, 2500);
      thinkEl = thinkLog = null;
      if (Math.random() < 0.35) pet.react('idea', 700); // lightbulb!
      break;

    case 'text-start':
      sayEl = bubble('say', '<div class="txt"></div>');
      sayEl._full = '';
      sayLog = addLog('l-text', '');
      break;
    case 'text':
      extendLog(sayLog, ev.delta);
      if (sayEl) {
        sayEl._full += ev.delta;
        const txt = sayEl.firstChild;
        txt.textContent = clean(sayEl._full).trim();
        txt.scrollTop = txt.scrollHeight;
      }
      break;
    case 'text-end':
      if (sayEl) dismiss(sayEl, Math.min(30000, 7000 + sayEl._full.length * 45));
      sayEl = sayLog = null;
      break;

    case 'tool': {
      addLog('l-tool', `${ev.icon} ${ev.text}`);
      if (!settings.showThoughts) break;
      const el = bubble('thought tool', `<div class="line"><span class="tag">${esc(ev.icon)}</span><span class="cmd">${esc(ev.text)}</span></div><div class="res"></div>`);
      toolEls.set(ev.id, el);
      break;
    }
    case 'tool-result': {
      const first = ev.text.trim().split('\n').slice(0, 2).join('\n');
      addLog(`l-res${ev.isError ? ' err' : ''}`, ev.text.trim().split('\n').slice(0, 12).join('\n') || '(ok)');
      const el = toolEls.get(ev.id);
      if (el) {
        const r = el.querySelector('.res');
        r.textContent = first || (ev.isError ? 'erreur' : 'ok');
        r.classList.toggle('err', ev.isError);
        dismiss(el, 3500);
        toolEls.delete(ev.id);
      }
      break;
    }

    case 'permission': {
      addLog('l-sys', `? ${ev.title} — ${ev.text}`);
      const el = bubble(
        'perm',
        `<div class="title">${esc(ev.title)}</div>
         <code>${esc(ev.icon)} ${esc(ev.text)}</code>
         ${ev.reason ? `<div class="reason">${esc(ev.reason)}</div>` : ''}
         <div class="row">
           <button class="btn" data-d="deny">Non</button>
           <button class="btn" data-d="always">Toujours</button>
           <button class="btn primary" data-d="allow">Oui</button>
         </div>`,
      );
      el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => api.permission(ev.id, b.dataset.d)));
      permEls.set(ev.id, el);
      break;
    }
    case 'permission-done':
      addLog('l-sys', ev.decision === 'deny' ? '✗ refusé' : '✓ autorisé');
      permEls.get(ev.id)?.remove();
      permEls.delete(ev.id);
      break;

    case 'stopped':
      addLog('l-sys', '■ Arrêté');
      say('OK, j’arrête ✋', '', 2500);
      break;
    case 'say':
      addLog('l-sys', ev.text);
      say(ev.text, '', 9000);
      pet.react('happy', 900);
      break;
    case 'result': {
      const secs = (ev.durationMs / 1000).toFixed(1);
      const cost = ev.cost != null ? ` · $${ev.cost.toFixed(3)}` : '';
      addLog(ev.ok ? 'l-sys' : 'l-err', `${ev.ok ? '✓' : '✗'} ${secs}s · ${ev.turns} tours${cost}`);
      pet.react(ev.ok ? 'happy' : 'error', ev.ok ? 1100 : 1500);
      if (ev.ok) life.bump('tasks');
      if (!ev.ok && ev.text) say(ev.text, 'err', 9000);
      break;
    }
    case 'error':
      addLog('l-err', ev.message);
      pet.react('error', 1500);
      say(ev.message, 'err', 10000);
      break;

    case 'stderr':
      addLog('l-think', ev.text.trim());
      break;
  }
});

// ---------------------------------------------------------------------------
// Right-click tools
const MENU = [
  { id: 'folder', icon: 'folder', label: 'Dossier de travail' },
  { id: 'brain', icon: 'brain', label: 'Modèle & effort' },
  { id: 'settings', icon: 'gear', label: 'Réglages' },
  { id: 'play', icon: 'play', label: 'Lancer le launcher', cls: 'play' },
  { id: 'terminal', icon: 'terminal', label: 'Terminal' },
  { id: 'inventory', icon: 'chest', label: 'Inventaire' },
  { id: 'new', icon: 'sparkle', label: 'Nouvelle session' },
  { id: 'stop', icon: 'stop', label: 'Stop', when: () => busy, danger: true },
  { id: 'quit', icon: 'quit', label: 'Quitter', danger: true },
];

function openMenu() {
  showPrompt(false);
  menuEl.querySelectorAll('.mi').forEach((m) => m.remove());
  const items = MENU.filter((m) => !m.when || m.when());
  const r = canvas.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + 18 * pet.scale;
  const R = 70 + 12 * pet.scale + (items.length > 7 ? 14 : 0);
  const a0 = Math.PI - 0.25;
  const a1 = 2 * Math.PI + 0.25;
  items.forEach((m, i) => {
    const a = a0 + ((a1 - a0) * i) / (items.length - 1);
    const b = document.createElement('button');
    b.className = `mi px hit${m.danger ? ' danger' : ''}${m.cls ? ' ' + m.cls : ''}`;
    b.style.left = `${cx + Math.cos(a) * R}px`;
    b.style.top = `${cy + Math.sin(a) * R}px`;
    b.style.animationDelay = `${i * 35}ms`;
    const c = document.createElement('canvas');
    drawIcon(c, m.icon, 3);
    b.appendChild(c);
    b.addEventListener('mouseenter', () => {
      menuLabel.textContent = m.label;
      menuLabel.classList.add('show');
    });
    b.addEventListener('mouseleave', () => menuLabel.classList.remove('show'));
    b.addEventListener('click', () => {
      closeMenu();
      runTool(m.id);
    });
    menuEl.appendChild(b);
  });
  menuLabel.style.top = `${cy - R - 62}px`;
  menuEl.classList.remove('hidden');
  document.body.classList.add('menu-open');
  menuOpen = true;
  if (!pet.action) pet.action = 'menu';
}

function closeMenu() {
  if (!menuOpen) return;
  menuOpen = false;
  menuEl.classList.add('hidden');
  document.body.classList.remove('menu-open');
  menuLabel.classList.remove('show');
  if (pet.action === 'menu') pet.action = null;
}

async function runTool(id) {
  switch (id) {
    case 'folder': {
      closePanel();
      pet.action = 'folder';
      const dir = await api.pickFolder();
      if (dir) {
        settings = await api.setSettings({ cwd: dir });
        say(`Je bosse maintenant dans ${folderName(dir)}`, '', 3500);
        pet.action = null;
        pet.react('happy', 1100);
      } else {
        setTimeout(() => (pet.action = null), 400);
      }
      break;
    }
    case 'brain':
    case 'settings':
    case 'terminal':
    case 'inventory':
      openPanelFn(id);
      break;
    case 'new':
      api.newSession();
      say('Nouvelle session, page blanche !', '', 3000);
      pet.react('happy', 1100);
      break;
    case 'stop':
      queue.length = 0;
      busy = false;
      api.stop();
      break;
    case 'play': {
      const r = await api.runLauncher();
      if (r.ok) {
        pet.react('launch', 1300);
        say("C'est parti !", '', 2500);
      } else {
        pet.react('error', 1500);
        say(r.error, 'err', 6000);
      }
      break;
    }
    case 'quit':
      pet.react('bye', 650);
      setTimeout(() => api.quit(), 600);
      break;
  }
}

// ---------------------------------------------------------------------------
// Panels
function panelHead(icon, title) {
  const head = document.createElement('div');
  head.className = 'panel-head';
  const c = document.createElement('canvas');
  drawIcon(c, icon, 2);
  const h = document.createElement('h2');
  h.textContent = title;
  const x = document.createElement('button');
  x.className = 'btn x';
  x.textContent = 'x';
  x.addEventListener('click', closePanel);
  head.append(c, h, x);
  return head;
}

function segs(options, current, onPick) {
  const wrap = document.createElement('div');
  wrap.className = 'segs';
  for (const [value, label] of options) {
    const b = document.createElement('button');
    b.className = `btn${value === current ? ' on' : ''}`;
    b.textContent = label;
    b.addEventListener('click', () => onPick(value));
    wrap.appendChild(b);
  }
  return wrap;
}

function toggle(label, value, onChange) {
  const row = document.createElement('div');
  row.className = 'toggle';
  row.innerHTML = `<span>${esc(label)}</span><span class="switch${value ? ' on' : ''}"></span>`;
  row.addEventListener('click', () => onChange(!value));
  return row;
}

function h3(text) {
  const h = document.createElement('h3');
  h.textContent = text;
  return h;
}

async function update(patch) {
  settings = await api.setSettings(patch);
  applySettings();
  if (openPanel) openPanelFn(openPanel, true);
}

function openPanelFn(name, refresh = false) {
  closeMenu();
  if (name !== 'terminal') showPrompt(false);
  openPanel = name;
  panelEl.className = `px hit panel-${name}`;
  panelEl.innerHTML = '';
  termLines = null;
  pet.action = name === 'settings' ? 'gear' : name === 'brain' ? 'brain' : null;
  if (!refresh && name === 'brain') pet.burst(['#F2A3B8', '#F4C142'], 6);

  if (name === 'settings') {
    panelEl.append(panelHead('gear', 'Réglages'));
    panelEl.append(h3('Permissions'), segs(MODES, settings.permissionMode, (v) => update({ permissionMode: v })));
    if (settings.permissionMode === 'bypassPermissions') {
      const n = document.createElement('div');
      n.className = 'note';
      n.textContent = 'Attention : Clawd exécutera tout sans demander.';
      panelEl.append(n);
    }
    panelEl.append(h3('Dossier de travail'));
    const p = document.createElement('div');
    p.className = 'path';
    p.textContent = settings.cwd;
    const row = document.createElement('div');
    row.className = 'segs';
    const change = document.createElement('button');
    change.className = 'btn';
    change.textContent = 'Changer';
    change.addEventListener('click', () => runTool('folder'));
    const open = document.createElement('button');
    open.className = 'btn';
    open.textContent = "Ouvrir dans l'explorateur";
    open.addEventListener('click', () => api.openCwd());
    const sessions = document.createElement('button');
    sessions.className = 'btn';
    sessions.textContent = 'Sessions';
    sessions.title = settings.sessionsDir;
    sessions.addEventListener('click', () => api.openSessions());
    row.append(change, open, sessions);
    panelEl.append(p, row);

    panelEl.append(h3('Bouton play'));
    const lp = document.createElement('div');
    lp.className = 'path';
    lp.textContent = settings.launcher;
    const lrow = document.createElement('div');
    lrow.className = 'segs';
    const lchange = document.createElement('button');
    lchange.className = 'btn';
    lchange.textContent = 'Changer';
    lchange.addEventListener('click', async () => {
      const file = await api.pickLauncher();
      if (file) update({ launcher: file });
    });
    const lrun = document.createElement('button');
    lrun.className = 'btn primary';
    lrun.textContent = 'Lancer';
    lrun.addEventListener('click', () => runTool('play'));
    lrow.append(lchange, lrun);
    panelEl.append(lp, lrow);

    panelEl.append(h3('Comportement'));
    panelEl.append(
      toggle('Toujours au premier plan', settings.alwaysOnTop, (v) => update({ alwaysOnTop: v })),
      toggle('Se balader quand il ne fait rien', settings.wander, (v) => update({ wander: v })),
      toggle('Bulles de pensée (terminal)', settings.showThoughts, (v) => update({ showThoughts: v })),
      toggle('Petites animations au repos', settings.fidgets, (v) => update({ fidgets: v })),
      toggle('Cascades (portail, fusée, trampoline, ballon)', settings.portals, (v) => update({ portals: v })),
    );
    const FREQ_OPTS = [['souvent', 'Souvent'], ['normal', 'Normal'], ['rare', 'Rare'], ['tres-rare', 'Très rare']];
    panelEl.append(
      h3('Animations au repos'),
      segs(FREQ_OPTS, settings.animFreq || 'normal', (v) => update({ animFreq: v })),
      h3('Interactions (portails, sauts, fenêtres)'),
      segs(FREQ_OPTS, settings.interFreq || 'normal', (v) => update({ interFreq: v })),
    );
    panelEl.append(
      h3('Lancer une cascade maintenant'),
      segs([['portal', 'Portail'], ['rocket', 'Fusée'], ['trampoline', 'Trampoline'], ['balloon', 'Ballon']], null, (v) => {
        closePanel();
        portalStunt(v);
      }),
    );

    panelEl.append(h3('Sa vie sur ton PC'));
    panelEl.append(
      toggle('Réagir à ce que je fais', settings.watch, (v) => update({ watch: v })),
      toggle('Se poser sur mes fenêtres', settings.perch, (v) => update({ perch: v })),
      toggle('S’habiller selon l’appli', settings.appOutfit, (v) => update({ appOutfit: v })),
      toggle('Se cacher quand je suis en plein écran', settings.hideFullscreen, (v) => update({ hideFullscreen: v })),
    );
    panelEl.append(
      h3('Bavardage'),
      segs([['normal', 'Bavard'], ['calme', 'Calme'], ['muet', 'Muet']], settings.chatty || 'normal', (v) => update({ chatty: v })),
    );
    const privacy = document.createElement('div');
    privacy.className = 'note';
    privacy.textContent = 'Il ne regarde que le nom de l’appli active et la position de sa fenêtre. Pas de capture d’écran, rien ne sort de ton PC, et ses réactions ne consomment aucun token.';
    panelEl.append(privacy);

    panelEl.append(h3('Taille'), segs([[3, 'S'], [4, 'M'], [5, 'L'], [6, 'XL']], settings.scale, (v) => update({ scale: v })));
    panelEl.append(
      h3('Dodo (AFK) après'),
      segs([[30, '30 s'], [60, '1 min'], [300, '5 min'], [0, 'jamais']], settings.afkSeconds, (v) => update({ afkSeconds: v })),
    );
    panelEl.append(h3('Réglages par défaut'));
    const defs = document.createElement('div');
    defs.className = 'segs';
    const mk = (label, fn) => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = label;
      b.addEventListener('click', fn);
      defs.appendChild(b);
    };
    mk('Enregistrer comme défaut', async () => {
      await api.saveDefaults();
      say('Ces réglages sont maintenant ceux par défaut.', 'info', 3000);
      pet.react('happy', 1000);
    });
    mk('Revenir aux défauts', async () => {
      settings = await api.resetSettings();
      applySettings();
      openPanelFn('settings', true);
      say('Réglages par défaut restaurés.', 'info', 3000);
    });
    mk('Éditer le fichier', () => api.openConfig());
    panelEl.append(defs);

    const n = document.createElement('div');
    n.className = 'note';
    n.textContent = 'Les défauts sont dans clawd.config.json. Raccourci global : Ctrl+Alt+C pour me parler.';
    panelEl.append(n);
  }

  if (name === 'brain') {
    panelEl.append(panelHead('brain', 'Cerveau'));
    panelEl.append(h3('Modèle'));
    const grid = document.createElement('div');
    grid.className = 'models';
    for (const [id, label, desc] of MODELS) {
      const b = document.createElement('button');
      b.className = `model${id === settings.model ? ' on' : ''}`;
      b.innerHTML = `<b>${esc(label)}</b><span>${esc(desc)}</span>`;
      b.addEventListener('click', () => update({ model: id }));
      grid.appendChild(b);
    }
    panelEl.append(grid);

    const noEffort = settings.model.includes('haiku');
    panelEl.append(h3('Effort de réflexion'));
    const bars = document.createElement('div');
    bars.className = 'effort';
    const cur = EFFORTS.indexOf(settings.effort);
    EFFORTS.forEach((e, i) => {
      const b = document.createElement('button');
      b.style.height = `${14 + i * 11}px`;
      b.className = i < cur ? 'lit' : i === cur ? 'cur' : '';
      b.title = e;
      b.disabled = noEffort;
      b.addEventListener('click', () => {
        update({ effort: e });
        pet.burst(['#F2A3B8', '#F4C142'], 4 + i * 2);
      });
      bars.appendChild(b);
    });
    const labels = document.createElement('div');
    labels.className = 'effort-labels';
    labels.innerHTML = EFFORTS.map((e, i) => `<span class="${i === cur ? 'cur' : ''}">${e}</span>`).join('');
    panelEl.append(bars, labels);
    const n = document.createElement('div');
    n.className = 'note';
    n.textContent = noEffort ? "Haiku n'a pas de réglage d'effort." : 'Plus d’effort = réflexion plus profonde, mais plus lent.';
    panelEl.append(n);
  }

  if (name === 'inventory') {
    const total = Object.keys(ITEMS).length;
    const owned = Object.keys(life.inv.unlocked).length;
    panelEl.append(panelHead('chest', `Inventaire  ${owned}/${total}`));
    const info = document.createElement('div');
    info.className = 'inv-info';
    info.textContent = 'Survole un objet. « Auto » = il choisit selon la saison, la fête, l’heure ou l’appli.';
    for (const slot of SLOTS) {
      panelEl.append(h3(SLOT_NAMES[slot]));
      const row = document.createElement('div');
      row.className = 'inv-row';
      const cur = life.inv.equipped[slot] || 'auto';
      for (const [value, label] of [['auto', 'Auto'], ['none', 'Rien']]) {
        const chip = document.createElement('button');
        chip.className = `btn inv-chip${cur === value ? ' on' : ''}`;
        chip.textContent = label;
        chip.addEventListener('click', () => {
          life.equip(slot, value);
          openPanelFn('inventory', true);
        });
        row.append(chip);
      }
      for (const [id, it] of Object.entries(ITEMS)) {
        if (it.slot !== slot) continue;
        const unlocked = !!life.inv.unlocked[id];
        const tile = document.createElement('button');
        tile.className = `inv-tile${cur === id ? ' on' : ''}${unlocked ? '' : ' locked'}`;
        const c = document.createElement('canvas');
        drawItemIcon(c, id, 2, !unlocked);
        tile.append(c);
        const label = unlocked ? it.name : `🔒 ${it.hint}`;
        tile.addEventListener('mouseenter', () => (info.textContent = label));
        tile.addEventListener('click', () => {
          if (!unlocked) return (info.textContent = label);
          life.equip(slot, cur === id ? 'auto' : id);
          pet.react('happy', 600);
          openPanelFn('inventory', true);
        });
        row.append(tile);
      }
      panelEl.append(row);
    }
    panelEl.append(info);
  }

  if (name === 'terminal') {
    panelEl.append(panelHead('terminal', `claude — ${folderName(settings.cwd)}`));
    termLines = document.createElement('div');
    termLines.className = 'term-lines';
    panelEl.append(termLines);
    if (!log.length) addLog('l-sys', 'Rien pour l’instant. Tape une commande en dessous.');
    else log.forEach(appendLine);
    const form = document.createElement('form');
    form.className = 'term-input';
    form.innerHTML = '<span>&gt;</span><input spellcheck="false" placeholder="message pour Claude..." />';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      submit(text);
    });
    panelEl.append(form);
    setTimeout(() => form.querySelector('input').focus(), 0);
  }
}

function closePanel() {
  if (!openPanel) return;
  openPanel = null;
  termLines = null;
  panelEl.className = 'px hit hidden';
  panelEl.innerHTML = '';
  if (['gear', 'brain'].includes(pet.action)) pet.action = null;
}

// ---------------------------------------------------------------------------
function applySettings() {
  pet.setScale(settings.scale);
  document.documentElement.style.setProperty('--petH', `${GH * settings.scale}px`);
  pet.wander = settings.wander;
  pet.fidgets = settings.fidgets !== false;
  pet.portals = settings.portals !== false;
  // changing a frequency restarts its clock right away
  const now = performance.now();
  const af = FREQ[settings.animFreq] || 1;
  const sf = FREQ[settings.interFreq] || 1;
  if (af !== pet.animFactor) {
    pet.animFactor = af;
    pet.nextFidget = now + 12000 * af;
    pet.nextWander = now + 12000 * af;
  }
  if (sf !== pet.interFactor) {
    pet.interFactor = sf;
    pet.nextStunt = now + 60000 * sf;
  }
  pet.afkMs = settings.afkSeconds ? settings.afkSeconds * 1000 : Infinity;
  pet.effort = EFFORTS.indexOf(settings.effort) + 1;
}

// ---------------------------------------------------------------------------
// Portal stunt: Clawd codes, then the stage overlay (stage.js) takes over for the flight,
// and he comes back as the pet wherever he landed.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let portalBusy = false;

// kind: portal | rocket | trampoline | balloon (random when omitted)
const STUNTS = ['portal', 'rocket', 'trampoline', 'balloon'];
async function portalStunt(kind) {
  kind ||= STUNTS[Math.floor(Math.random() * STUNTS.length)];
  if (portalBusy || busy || life.perch || life.hopping) return;
  portalBusy = true;
  closeMenu();
  showPrompt(false);
  document.body.classList.add('portal-active');
  try {
    const ready = api.stagePrepare();
    pet.portal = { state: 'portal-code' };
    await sleep(2600);
    await ready;
    const geo = await api.winGeometry();
    const S = pet.scale;
    const r = canvas.getBoundingClientRect();
    const P = { x: geo.x + r.left + 20 * S, y: geo.y + r.top + 19 * S };
    const wa = geo.work;
    const roomL = P.x - wa.x;
    const roomR = wa.x + wa.width - P.x;
    const side = roomL > 380 && roomR > 380 ? (Math.random() < 0.5 ? -1 : 1) : roomR >= roomL ? 1 : -1;
    pet.portal = { state: 'portal-ready', side };
    pet.burst(['#9A9A9A', '#C4C4C4'], 6, 'smoke'); // laptop goes poof
    await sleep(450);

    const landed = api.stagePlay({ kind, x: P.x, y: P.y, ground: geo.y + r.top + 27 * S, scale: S, side, outfit: pet.outfit });
    setTimeout(() => (pet.hidden = true), 120); // the overlay draws him from here
    const res = await landed;

    api.setRaw(res.x - r.left - 20 * S, res.y - r.top - 19 * S);
    await sleep(60);
    pet.portal = null;
    pet.hidden = false;
    pet.react(res.bonks ? 'dizzy' : 'happy', res.bonks ? 1800 : 1100);
    await sleep(50);
    api.stageClear();
    await api.moveBy(0, 0); // back inside the screen limits + save the new spot
    life.bump('stunts');
  } catch (err) {
    console.error(err);
    api.stageClear();
  } finally {
    pet.portal = null;
    pet.hidden = false;
    pet.lastActive = performance.now();
    document.body.classList.remove('portal-active');
    portalBusy = false;
  }
}
pet.onPortal = portalStunt;

(async () => {
  settings = await api.getSettings();
  applySettings();
  pet.react('hello', 1600);
  const firstRun = await life.init();
  if (firstRun) say('Salut ! Clic gauche pour me parler, clic droit pour les outils.', '', 5000);
})();
