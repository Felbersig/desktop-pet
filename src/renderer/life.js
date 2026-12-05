// Clawd's everyday life: watches what you're doing (locally, via activity.mjs), dresses up,
// unlocks accessories, sits on your windows and says a word now and then.
// 100 % local: nothing here ever calls Claude, so it costs no tokens.

const APP_LINES = {
  minecraft: ['Minecraft ! Ramène-moi des diamants 💎', 'Attention aux creepers… ssssss 💥', 'Je creuse avec toi ⛏'],
  code: ['On code ? Je surveille les bugs 🐛', 'Pense à sauvegarder 😉', 'Mode dev activé 💻'],
  discord: ['Passe le bonjour sur Discord !', 'Je mets mon casque 🎧'],
  steam: ['Bonne partie ! 🎮', 'Je t’encourage d’ici !'],
  rdr2: ['Yeehaw 🤠', 'Prends soin de ton cheval !'],
  forza: ['Vroum vroum 🏎', 'Attention aux virages !'],
  gta: ['Respecte le code de la route… ou pas 😏'],
  sims: ['Sul sul ! 💚', 'N’enlève pas l’échelle de la piscine…'],
  worldbox: ['Tu joues à Dieu ? 😇', 'Sois gentil avec tes petits habitants'],
  space: ['Vers l’infini et au-delà 🚀'],
  resolve: ['Silence, ça tourne 🎬', 'Joli montage en vue !'],
  photoshop: ['Un artiste au travail 🎨'],
  builder: ['On construit quoi ? 🏗'],
  video: ['Je prends le popcorn 🍿', 'C’est quoi le programme ?'],
  music: ['J’adore ce son 🎶', 'Ça donne envie de danser !'],
  voice: ['Test, test… 🎤'],
  ai: ['Oh, un collègue IA 👀'],
  terminal: ['Mode hacker 😎'],
  office: ['Au boulot 👔', 'Un rapport à rendre ?'],
  python: ['Python ! sssss 🐍'],
};

// fidgets that join the pool while you're in an app
const CONTEXT_BY_APP = {
  minecraft: ['mine', 'mine', 'mine'],
  code: ['hack', 'hack'],
  terminal: ['hack'],
  steam: ['gamepad', 'gamepad'],
  rdr2: ['gamepad', 'gamepad'],
  forza: ['gamepad', 'gamepad'],
  gta: ['gamepad', 'gamepad'],
  sims: ['gamepad'],
  worldbox: ['gamepad'],
  space: ['gamepad'],
  video: ['watch', 'watch', 'watch'],
  music: ['dance', 'dance', 'dance'],
};

const CHATTY_GAP = { normal: 4 * 60e3, calme: 15 * 60e3, muet: Infinity };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

class Life {
  constructor(pet, { say, getSettings, canAct, metrics }) {
    this.pet = pet;
    this.say = say;
    this.getSettings = getSettings;
    this.canAct = canAct; // false while Clawd is busy (agent working, portal stunt…)
    this.metrics = metrics; // where Clawd's center / feet are inside his window
    this.inv = null;
    this.act = null;
    this.app = null;
    this.appSince = 0;
    this.appHandled = true;
    this.cal = calendar();
    this.queue = [];
    this.celebrating = false;
    this.lastChat = 0;
    this.userAway = false;
    this.awaySince = 0;
    this.sessionStart = Date.now();
    this.perch = null;
    this.hopping = false;
    this.lastHwnd = null;
    this.seen = new Map(); // window -> last time it was in front
    this.lastNotice = 0;
    pet.canPerch = () => this.canPerch();
    pet.onPerch = () => this.startPerch();
  }

  async init() {
    const saved = await api.invGet();
    this.inv = { unlocked: {}, equipped: {}, lastAppLine: {}, day: null, notes: {}, stats: {}, ...(saved || {}) };
    this.inv.stats ??= {};
    if (this.inv.pets) this.inv.stats.pets = Math.max(this.inv.stats.pets || 0, this.inv.pets); // older saves
    for (const s of SLOTS) this.inv.equipped[s] ??= 'auto';
    for (const [id, it] of Object.entries(ITEMS)) if (it.unlock === 'start') this.unlock(id, !saved); // welcome gifts
    this.checkCalendar();
    this.checkAchievements();
    this.save();
    api.onActivity((a) => this.onActivity(a));
    setInterval(() => this.tick(), 1000);
    setInterval(() => this.checkCalendar(), 60e3);
    return !saved;
  }

  save() {
    // the file keeps every item ever unlocked; pick up any we didn't know about
    api.invSet(this.inv).then((unlocked) => {
      if (unlocked) Object.assign(this.inv.unlocked, unlocked);
    });
  }

  // ---------------------------------------------------------------- inventory
  unlock(id, celebrate = true) {
    if (this.inv.unlocked[id]) return false;
    this.inv.unlocked[id] = Date.now();
    this.save();
    if (celebrate) this.queue.push(id);
    return true;
  }

  equip(slot, value) {
    this.inv.equipped[slot] = value; // 'auto' | 'none' | item id
    this.save();
    this.refreshOutfit();
  }

  // achievements: counters that unlock items ("stat:<name>:<count>")
  bump(name, n = 1) {
    this.inv.stats[name] = (this.inv.stats[name] || 0) + n;
    this.save();
    this.checkAchievements();
  }

  checkAchievements() {
    for (const [id, it] of Object.entries(ITEMS)) {
      const [kind, name, count] = it.unlock.split(':');
      if (kind === 'stat' && (this.inv.stats[name] || 0) >= Number(count)) this.unlock(id);
    }
  }

  checkCalendar() {
    this.cal = calendar();
    for (const [id, it] of Object.entries(ITEMS)) {
      const [kind, val] = it.unlock.split(':');
      if ((kind === 'season' && val === this.cal.season) || (kind === 'holiday' && this.cal.festive.includes(val)) || (kind === 'night' && this.cal.night)) {
        this.unlock(id);
      }
    }
  }

  autoOutfit() {
    const s = this.getSettings();
    const auto = this.cal.seasonFresh ? { ...SEASON_OUTFIT[this.cal.season] } : {};
    // festive is nearest-first: apply the farthest first so the closest holiday wins
    for (const h of [...this.cal.festive].reverse()) Object.assign(auto, HOLIDAY_OUTFIT[h]);
    if (s.appOutfit !== false && this.app && APP_OUTFIT[this.app]) Object.assign(auto, APP_OUTFIT[this.app]);
    if (this.cal.night && this.pet.sleeping) auto.head = 'nightcap';
    return auto;
  }

  refreshOutfit() {
    if (!this.inv) return;
    const auto = this.autoOutfit();
    const out = {};
    for (const slot of SLOTS) {
      const e = this.inv.equipped[slot] || 'auto';
      let id = e === 'auto' ? auto[slot] : e === 'none' ? null : e;
      if (id && !this.inv.unlocked[id]) id = null;
      out[slot] = id || null;
    }
    this.pet.outfit = out;
  }

  celebrate(id) {
    const it = ITEMS[id];
    this.celebrating = true;
    this.pet.sleeping = false;
    this.pet.itemGet = id;
    this.pet.react('itemget', 2400);
    if (this.getSettings().chatty !== 'muet') this.say(`Nouvel objet : ${it.name} ! ✨ (clic droit → inventaire)`, '', 5500);
    setTimeout(() => (this.celebrating = false), 2900);
  }

  // ---------------------------------------------------------------- talking (rarely)
  chat(text, force = false) {
    const gap = CHATTY_GAP[this.getSettings().chatty || 'normal'];
    if (gap === Infinity || this.pet.quiet || !this.canAct()) return false;
    if (!force && Date.now() - this.lastChat < gap) return false;
    this.lastChat = Date.now();
    this.say(text, '', 5000);
    return true;
  }

  greet() {
    const h = new Date().getHours();
    const holiday = this.cal.holidays.map((x) => HOLIDAY_NAMES[x])[0];
    this.chat(holiday || (h < 12 ? 'Bonjour ! ☀' : h < 18 ? 'Coucou ! 👋' : 'Bonsoir 🌙'), true);
  }

  onPetted() {
    this.bump('pets');
    if (Math.random() < 0.3) this.say(pick(['Hihi 😊', 'Ronron…', '❤']), '', 2000);
  }

  // ---------------------------------------------------------------- what you're doing
  onActivity(a) {
    this.act = a;
    this.pet.quiet = !!a.quiet;
    const now = Date.now();
    const s = this.getSettings();

    // a long video: the same tab / player stays in front 15+ min while you don't touch anything
    if (!a.own) {
      if (a.media && a.sameFor >= 900 && a.idle >= 20) this.longVideo = a.hwnd;
      else if (a.hwnd !== this.longVideo || a.sameFor < 900) this.longVideo = null;
    }
    const watching = !a.own && (a.app === 'video' || this.longVideo === a.hwnd);

    // he sleeps when *you* are away from the keyboard (unless you're watching something together)
    const afk = s.afkSeconds && !watching ? s.afkSeconds * 1000 : Infinity;
    if (a.idle * 1000 > afk) {
      if (!this.userAway) {
        this.userAway = true;
        this.awaySince = now - a.idle * 1000;
      }
    } else {
      if (this.userAway) {
        this.userAway = false;
        this.onUserBack(now - this.awaySince);
      }
      // while watching, he stays up with you
      this.pet.lastActive = watching ? performance.now() : Math.max(this.pet.lastActive, performance.now() - a.idle * 1000);
    }

    if (a.own) return; // clicking on Clawd himself is not switching apps
    if (this.perch) this.updatePerch(a);
    else if (a.hwnd !== this.lastHwnd && !a.shell && a.rect && !a.fullscreen) {
      // a window he hasn't seen in a while comes up: he notices it
      const seenAt = this.seen.get(a.hwnd) || 0;
      if (now - seenAt > 120e3) this.noticeWindow(a);
    }
    if (a.hwnd !== this.lastHwnd) {
      this.seen.set(a.hwnd, now);
      this.lastHwnd = a.hwnd;
    }

    const appId = a.shell ? null : watching ? 'video' : a.app;
    if (appId !== this.app) {
      this.app = appId;
      this.appSince = now;
      this.appHandled = false;
      this.pet.extraFidgets = CONTEXT_BY_APP[appId] || [];
      this.refreshOutfit();
    }
    // only once you've stayed on it a moment (no reaction to a quick alt-tab)
    if (appId && !this.appHandled && now - this.appSince > 3000) {
      this.appHandled = true;
      this.onApp(appId);
    }
  }

  onApp(app) {
    let unlocked = false;
    for (const [id, it] of Object.entries(ITEMS)) if (it.unlock === `app:${app}` && this.unlock(id)) unlocked = true;
    const lines = APP_LINES[app];
    if (!unlocked && lines && Date.now() - (this.inv.lastAppLine[app] || 0) > 45 * 60e3 && Math.random() < 0.7) {
      if (this.chat(pick(lines))) {
        this.inv.lastAppLine[app] = Date.now();
        this.save();
      }
    }
  }

  onUserBack(awayMs) {
    if (this.pet.sleeping) {
      this.pet.sleeping = false;
      this.pet.react('hello', 1400);
    }
    const today = new Date().toDateString();
    if (this.inv.day !== today && new Date().getHours() >= 5) {
      this.inv.day = today;
      this.bump('days'); // one more day together
      this.greet();
    } else if (awayMs > 10 * 60e3) {
      this.chat(pick(['Re ! 👋', 'Te revoilà !', 'Tu m’as manqué 🥺']), true);
    }
    if (awayMs > 5 * 60e3) this.sessionStart = Date.now();
  }

  tick() {
    if (!this.inv) return;
    this.refreshOutfit();
    // unlock celebrations, one at a time, when he's free and nothing is fullscreen
    if (this.queue.length && !this.celebrating && !this.pet.quiet && !this.pet.portal && this.canAct()) this.celebrate(this.queue.shift());

    const now = Date.now();
    if (this.userAway || !this.act) return;
    // first activity of the day
    const today = new Date().toDateString();
    if (this.inv.day !== today && new Date().getHours() >= 5) {
      this.inv.day = today;
      this.bump('days'); // one more day together
      this.greet();
    }
    // gentle nudges, at most once each
    const key = `late-${today}`;
    if (this.cal.hour >= 1 && this.cal.hour < 5 && !this.inv.notes[key]) {
      if (this.chat('Il est tard… pense à aller dormir 😴', true)) {
        this.inv.notes = { [key]: true };
        this.save();
      }
    }
    // night owl (2 h - 5 h)
    if (this.cal.hour >= 2 && this.cal.hour < 5) this.unlock('sleep_mask');
    if (now - this.sessionStart > 2 * 3600e3) {
      this.sessionStart = now;
      this.bump('longsession');
      if (this.chat('Ça fait 2 h que tu es dessus, petite pause ? ☕', true)) this.pet.startFidget('coffee');
    }
  }

  // ---------------------------------------------------------------- sitting on your windows
  // is there room to sit on top of this window?
  windowOk(a) {
    if (!a || a.own || a.shell || !a.rect || !a.work || a.minimized || a.maximized || a.fullscreen) return false;
    const r = a.rect;
    const wa = a.work;
    return r.width >= 360 && r.y > wa.y + 170 && r.y < wa.y + wa.height - 80 && r.x + 140 < wa.x + wa.width && r.x + r.width - 140 > wa.x;
  }

  canPerch() {
    const s = this.getSettings();
    if (!s.perch || !s.watch || this.perch || this.hopping || this.pet.portal) return false;
    return this.windowOk(this.act);
  }

  // where his window must be so that he sits on `a`'s top edge, `offX` px from its left
  perchSpot(a, offX) {
    const m = this.metrics();
    return { x: a.rect.x + offX - m.cx, y: a.rect.y - m.feet };
  }

  async startPerch(home) {
    const a = this.act;
    if (!this.windowOk(a) || this.hopping || this.pet.portal) return;
    const r = a.rect;
    // somewhere on the top edge, away from the window's own buttons on the right
    const minX = Math.max(r.x + 70, a.work.x + 70);
    const maxX = Math.min(r.x + r.width - 170, a.work.x + a.work.width - 70);
    if (maxX <= minX) return;
    const geo = await api.winGeometry();
    const sx = minX + Math.random() * (maxX - minX);
    this.perch = { hwnd: a.hwnd, offX: sx - r.x, home: home || { x: geo.x, y: geo.y } };
    const spot = this.perchSpot(a, this.perch.offX);
    await this.hopTo(spot.x, spot.y);
    if (!this.perch) return;
    this.pet.perched = true;
    this.followPerch(spot);
  }

  // glides with the window every frame (smooth, even while you drag it around)
  followPerch(start) {
    const p = this.perch;
    p.pos = { ...start };
    p.target = { ...start };
    let last = performance.now();
    const step = (now) => {
      if (this.perch !== p) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!this.hopping) {
        const k = 1 - Math.exp(-dt * 22);
        const dx = p.target.x - p.pos.x;
        const dy = p.target.y - p.pos.y;
        if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) {
          p.pos.x += dx * k;
          p.pos.y += dy * k;
          api.setRaw(Math.round(p.pos.x), Math.round(p.pos.y));
          if (Math.hypot(dx, dy) > 25) this.pet.react('ride', 300); // hang on!
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  updatePerch(a) {
    const p = this.perch;
    if (this.hopping || !p.target) return;
    if (a.hwnd !== p.hwnd) {
      // you switched window: hop over to the new one, or back down home
      if (this.windowOk(a) && this.getSettings().perch && Math.random() < Math.min(0.9, 0.6 / this.pet.interFactor)) {
        const home = p.home;
        this.perch = null;
        this.pet.perched = false;
        return this.startPerch(home);
      }
      return this.endPerch(true);
    }
    if (!this.windowOk(a)) return this.endPerch(true); // minimized, maximized, no room above…
    p.offX = Math.max(40, Math.min(p.offX, a.rect.width - 60));
    p.target = this.perchSpot(a, p.offX);
  }

  async endPerch(goHome) {
    const p = this.perch;
    if (!p) return;
    this.perch = null;
    this.pet.perched = false;
    if (goHome) {
      await this.hopTo(p.home.x, p.home.y);
      await api.moveBy(0, 0);
    }
  }

  // you grabbed him: he stays where you drop him
  cancelPerch() {
    this.perch = null;
    this.pet.perched = false;
  }

  // a window just showed up: he turns to look at it, and sometimes jumps on it
  noticeWindow(a) {
    const s = this.getSettings();
    const now = Date.now();
    const f = this.pet.interFactor; // "Interactions" setting: bigger = rarer
    if (now - this.lastNotice < 6000 * f || this.pet.quiet || !this.canAct() || this.pet.portal || this.hopping) return;
    if (this.pet.agentState !== 'idle' || this.pet.busyUI() || this.pet.dragging) return;
    if (Math.random() > 1 / Math.max(1, f)) return; // rarer settings skip some windows
    this.lastNotice = now;
    const m = this.metrics();
    const px = window.screenX + m.cx;
    const py = window.screenY + m.feet - 40;
    const wx = a.rect.x + a.rect.width / 2;
    const wy = a.rect.y + a.rect.height / 2;
    this.pet.noticeDir = [Math.abs(wx - px) < 80 ? 0 : Math.sign(wx - px), wy < py - 120 ? -1 : wy > py + 120 ? 1 : 0];
    this.pet.sleeping = false;
    this.pet.react('notice', 900);
    if (s.perch && Math.random() < Math.min(0.7, 0.4 / f)) setTimeout(() => this.canPerch() && this.startPerch(), 950);
  }

  // jumps his whole window along an arc
  async hopTo(x1, y1, ms = 650) {
    this.hopping = true;
    const g = await api.winGeometry();
    const x0 = g.x;
    const y0 = g.y;
    const apex = Math.min(y0, y1) - 90;
    const c = 2 * apex - (y0 + y1) / 2; // control point so the middle of the curve reaches the apex
    this.pet.portal = { state: 'hop' };
    await new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        api.setRaw(x0 + (x1 - x0) * k, (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * y1);
        if (k < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    this.pet.portal = null;
    this.hopping = false;
    this.pet.react('happy', 600);
  }
}
