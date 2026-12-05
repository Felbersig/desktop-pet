// Clawd's behaviour: picks a state, turns it into a pose + props + particles, draws at ~30fps.

// little things he does on his own when idle (ms)
const FIDGETS = { stretch: 3000, dance: 4000, juggle: 4600, coffee: 5200, book: 6000, sneeze: 2600, trip: 4600, fly: 4800, phone: 5000 };
// extra ones that only show up when you're in the matching app (see life.js)
const CONTEXT_FIDGETS = { mine: 5000, hack: 4500, gamepad: 4500, watch: 6000 };
// "how often" settings -> multiplier on the waiting time
const FREQ = { souvent: 0.6, normal: 1, rare: 2.5, 'tres-rare': 6 };

// which work animation goes with which Claude Code tool
const WORK_KINDS = {
  Bash: 'terminal',
  PowerShell: 'terminal',
  Read: 'search',
  Grep: 'search',
  Glob: 'search',
  Edit: 'write',
  Write: 'write',
  MultiEdit: 'write',
  NotebookEdit: 'write',
  WebSearch: 'web',
  WebFetch: 'web',
  Task: 'clones',
  Agent: 'clones',
  TodoWrite: 'todo',
};

class Pet {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.buf = new PixelBuffer(GW, GH);
    this.scale = 5;

    this.agentState = 'idle'; // idle | thinking | working | talking | waiting
    this.workKind = 'laptop';
    this.thinkKind = 'dots';
    this.action = null; // folder | gear | brain | menu
    this.dragging = false;
    this.reaction = null; // { name, start, until }
    this.sleeping = false;
    this.walk = null; // { dir, until }
    this.fidget = null; // { name, until }
    this.portal = null; // { state, side } while the portal stunt runs
    this.hidden = false; // the stage overlay is drawing him
    this.effort = 3; // 1..5, drives the brain glow
    this.outfit = {}; // slot -> item id (see items.js)
    this.itemGet = null; // item shown during the "item get!" moment
    this.perched = false; // sitting on top of a window
    this.quiet = false; // something is fullscreen: stay calm
    this.extraFidgets = []; // context fidgets for the current app
    this.nausea = 0; // goes up when you shake him while holding him

    this.wander = true;
    this.fidgets = true;
    this.portals = true;
    this.animFactor = 1; // idle animations: bigger = rarer
    this.interFactor = 1; // stunts (portals, window jumps, noticing windows): bigger = rarer
    this.afkMs = 60000;
    this.busyUI = () => false; // set by ui.js: true while a panel / prompt / menu is open
    this.onPortal = null; // set by ui.js: starts the portal stunt
    this.onPerch = null; // set by life.js: hop onto the active window
    this.canPerch = () => false;

    this.lastActive = performance.now();
    this.nextBlink = 0;
    this.blinkUntil = 0;
    this.look = [0, 0];
    this.nextLook = 0;
    this.mouseLook = null;
    this.nextWander = performance.now() + 8000;
    this.nextFidget = performance.now() + 6000;
    this.nextStunt = performance.now() + 30000;
    this.walkAcc = 0;
    this.particles = [];
    this.nextFx = 0;
    this.stateName = 'idle';
    this.stateStart = 0;
    this.flags = {};
    this.lastFrame = performance.now();
    this.lastRender = 0;

    this.setScale(5);
    requestAnimationFrame((t) => this.loop(t));
  }

  setScale(s) {
    this.scale = s;
    this.canvas.width = GW * s;
    this.canvas.height = GH * s;
    this.canvas.style.width = GW * s + 'px';
    this.canvas.style.height = GH * s + 'px';
  }

  // ---- inputs ---------------------------------------------------------------
  poke() {
    this.lastActive = performance.now();
    if (this.sleeping) {
      this.sleeping = false;
      this.react('startle', 700);
    }
  }
  react(name, ms = 1200) {
    const now = performance.now();
    this.reaction = { name, start: now, until: now + ms };
    if (name === 'happy' || name === 'launch') this.burst(STAR_COLORS, 8);
    if (name === 'error') this.burst(['#8A8A8A', '#B0B0B0'], 6, 'smoke');
  }
  setAgentState(s, tool) {
    if (s !== 'idle') {
      this.poke();
      this.fidget = null;
    }
    if (s === 'thinking' && this.agentState !== 'thinking') {
      this.thinkKind = ['dots', 'pace', 'chin'][Math.floor(Math.random() * 3)];
    }
    if (s === 'working' && tool) this.workKind = WORK_KINDS[tool] || 'laptop';
    this.agentState = s;
  }
  startFidget(name) {
    const now = performance.now();
    this.nextFidget = now + (9000 + Math.random() * 14000) * this.animFactor;
    if (!name) {
      const pool = [...Object.keys(FIDGETS), ...this.extraFidgets];
      name = pool[Math.floor(Math.random() * pool.length)];
    }
    this.fidget = { name, until: now + (FIDGETS[name] || CONTEXT_FIDGETS[name] || 4000) };
  }

  // the big ones (portals, jumping on a window) run on their own, slower clock
  startStunt() {
    this.nextStunt = performance.now() + (45000 + Math.random() * 55000) * this.interFactor;
    const stunts = [];
    if (this.portals && this.onPortal && !this.perched) stunts.push('portal');
    if (this.canPerch()) stunts.push('perch');
    const s = stunts[Math.floor(Math.random() * stunts.length)];
    if (s === 'portal') this.onPortal();
    if (s === 'perch') this.onPerch?.();
  }
  hit(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const gx = Math.floor((clientX - r.left) / this.scale);
    const gy = Math.floor((clientY - r.top) / this.scale);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.buf.filled(gx + dx, gy + dy)) return true;
    return false;
  }
  lookAt(clientX, clientY) {
    if (clientX == null) return (this.mouseLook = null);
    const r = this.canvas.getBoundingClientRect();
    const dx = clientX - (r.left + r.width / 2);
    const dy = clientY - (r.top + r.height * 0.6);
    this.mouseLook = [Math.abs(dx) < 30 ? 0 : Math.sign(dx), dy < -60 ? -1 : 0];
  }

  // ---- state machine ---------------------------------------------------------
  currentState(now) {
    if (this.dragging) return 'drag';
    if (this.portal) return this.portal.state;
    if (this.reaction && now < this.reaction.until) return this.reaction.name;
    this.reaction = null;
    if (this.agentState === 'waiting') return 'waiting';
    if (this.action) return this.action;
    if (this.agentState === 'thinking') return this.thinkKind === 'dots' ? 'thinking' : `think-${this.thinkKind}`;
    if (this.agentState === 'working') return this.workKind === 'laptop' ? 'working' : `work-${this.workKind}`;
    if (this.agentState !== 'idle') return this.agentState;
    if (this.fidget) {
      if (now < this.fidget.until) return this.fidget.name;
      this.fidget = null;
    }
    if (this.walk) return 'walk';
    if (this.sleeping) return 'sleep';
    return 'idle';
  }

  update(now, dt) {
    if (this.fidget && (this.busyUI() || this.dragging)) this.fidget = null;
    const st = this.currentState(now);
    if (st !== this.stateName) {
      this.stateName = st;
      this.stateStart = now;
      this.flags = {};
    }

    // falling asleep / wandering / fidgeting only when nothing else is going on
    const free = st === 'idle' && !this.busyUI();
    if (free && now - this.lastActive > this.afkMs) this.sleeping = true;
    if (free && !this.quiet && !this.sleeping && now > this.nextStunt) this.startStunt();
    if (free && this.fidgets && !this.quiet && !this.sleeping && now > this.nextFidget) this.startFidget();
    if (free && this.wander && !this.quiet && !this.perched && !this.sleeping && !this.fidget && now > this.nextWander) {
      this.walk = { dir: Math.random() < 0.5 ? -1 : 1, until: now + 1500 + Math.random() * 2500 };
      this.nextWander = now + (9000 + Math.random() * 14000) * this.animFactor;
    }
    if (this.walk) {
      if (now > this.walk.until || this.agentState !== 'idle' || this.action || this.dragging || this.portal || this.busyUI()) {
        this.walk = null;
      } else {
        this.walkAcc += this.walk.dir * 26 * (dt / 1000);
        const step = Math.trunc(this.walkAcc);
        if (step) {
          this.walkAcc -= step;
          const w = this.walk;
          window.api.moveBy(step, 0).then((r) => {
            if (r.clamped && this.walk === w) w.dir *= -1;
          });
        }
      }
    }

    // one-shot effects
    const t = now - this.stateStart;
    if (st === 'sneeze' && t > 1250 && !this.flags.sneezed) {
      this.flags.sneezed = true;
      for (let i = 0; i < 10; i++) {
        this.particles.push({ kind: 'dot', x: 20, y: 21, vx: (Math.random() - 0.5) * 30, vy: Math.random() * 12 - 2, life: 500, color: i % 2 ? '#FFFFFF' : '#D8E6F0' });
      }
    }

    // particles
    for (const p of this.particles) {
      if (p.g) p.vy += (p.g * dt) / 1000;
      p.x += (p.vx * dt) / 1000;
      p.y += (p.vy * dt) / 1000;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (now > this.nextFx) this.spawnFx(st, now);
  }

  spawnFx(st, now) {
    const r = Math.random;
    if (st === 'sleep') {
      this.particles.push({ kind: 'z', x: 27, y: 10, vx: 2.2, vy: -2.4, life: 2600 });
      this.nextFx = now + 1400;
    } else if (st === 'working' || st === 'portal-code') {
      // little bits of code puffing out of Clawd's head
      const x = 14 + r() * 10;
      this.particles.push({ kind: 'code', x, y: 11, vx: (x - 19) * 0.6, vy: -6, life: 900, len: (1 + r() * 3) | 0, color: r() < 0.7 ? C.green : C.yellow });
      this.nextFx = now + 160;
    } else if (st === 'work-clones') {
      const x = r() < 0.5 ? 3 + r() * 6 : 31 + r() * 6;
      this.particles.push({ kind: 'code', x, y: 19, vx: 0, vy: -6, life: 700, len: (1 + r() * 2) | 0, color: C.green });
      this.nextFx = now + 200;
    } else if (st === 'brain') {
      const a = r() * Math.PI * 2;
      const n = this.effort;
      this.particles.push({ kind: 'dot', x: 20 + Math.cos(a) * 8, y: 5 + Math.sin(a) * 5, vx: 0, vy: -2, life: 500 + n * 120, color: n >= 4 ? C.yellow : C.pink });
      this.nextFx = now + 420 - n * 70;
    } else if (st === 'gear') {
      if (r() < 0.5) this.particles.push({ kind: 'dot', x: 20 + (r() - 0.5) * 12, y: 3 + r() * 6, vx: (r() - 0.5) * 8, vy: -4, life: 350, color: C.yellow });
      this.nextFx = now + 180;
    } else if (st === 'dance') {
      const colors = [C.blue, C.pink, C.yellow];
      this.particles.push({ kind: 'note', x: 14 + r() * 12, y: 8, vx: (r() - 0.5) * 4, vy: -5, life: 1300, color: colors[(r() * 3) | 0] });
      this.nextFx = now + 450;
    } else if (st === 'coffee') {
      this.particles.push({ kind: 'dot', x: 31 + r() * 3, y: 13, vx: (r() - 0.5) * 2, vy: -5, life: 800, color: '#E6E6E6' });
      this.nextFx = now + 220;
    } else if (st === 'mine') {
      // chunks of block flying off at each strike
      const cols = ['#8B5A2B', '#8A8A8A', '#5DBB63', '#6B4A2B'];
      for (let i = 0; i < 4; i++) {
        this.particles.push({ kind: 'block', x: 31 + r() * 3, y: 24, vx: 4 + r() * 10, vy: -10 - r() * 8, g: 40, life: 700, color: cols[(r() * 4) | 0] });
      }
      this.nextFx = now + 520;
    } else if (st === 'hack') {
      const x = 14 + r() * 10;
      this.particles.push({ kind: 'code', x, y: 11, vx: (x - 19) * 0.6, vy: -6, life: 800, len: (1 + r() * 3) | 0, color: C.green });
      this.nextFx = now + 140;
    } else if (st === 'watch') {
      if (r() < 0.4) this.particles.push({ kind: 'dot', x: 30 + r() * 4, y: 17, vx: (r() - 0.5) * 6, vy: 2, g: 30, life: 600, color: '#FFF6D5' });
      this.nextFx = now + 300;
    } else if (st === 'purr') {
      this.particles.push({ kind: 'heart', x: 14 + r() * 12, y: 10, vx: (r() - 0.5) * 4, vy: -6, life: 1000, color: '#FF5C8A' });
      this.nextFx = now + 260;
    } else {
      this.nextFx = now + 300;
    }
  }

  burst(colors, n, kind = 'dot') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.particles.push({
        kind,
        x: 20 + Math.cos(a) * 9,
        y: 16 + Math.sin(a) * 6,
        vx: Math.cos(a) * 10,
        vy: Math.sin(a) * 8 - 6,
        life: 700,
        color: colors[i % colors.length],
      });
    }
  }

  // ---- pose ------------------------------------------------------------------
  pose(st, now) {
    const t = now - this.stateStart;
    const p = { eyes: 'open', look: [0, 0], armL: 'down', armR: 'down' };
    const props = [];

    // idle life: blinking + glancing around (or at the cursor)
    if (now > this.nextBlink) {
      this.blinkUntil = now + 130;
      this.nextBlink = now + 2200 + Math.random() * 3500;
    }
    if (now > this.nextLook) {
      const r = Math.random();
      this.look = r < 0.5 ? [0, 0] : r < 0.75 ? [-1, 0] : [1, 0];
      this.nextLook = now + 1500 + Math.random() * 3000;
    }
    const blink = now < this.blinkUntil;
    const walkLegs = (ms) => [[0, 0, 0, 0], [1, 0, 1, 0], [0, 0, 0, 0], [0, 1, 0, 1]][Math.floor(now / ms) % 4];
    const dizzyStars = (b, g, ox = 0) => {
      for (let i = 0; i < 3; i++) {
        const a = now / 230 + (i * 2 * Math.PI) / 3;
        const x = Math.round(20 + ox + Math.cos(a) * 8);
        const y = Math.round(g.top - 2 + Math.sin(a) * 2);
        b.px(x, y, C.white, 'fx');
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.px(x + dx, y + dy, C.yellow, 'fx');
      }
    };

    switch (st) {
      case 'idle':
        p.squash = Math.floor(now / 900) % 2;
        p.look = this.mouseLook || this.look;
        if (this.perched) {
          // sitting on the window's edge, glancing down at what you're doing
          p.legH = 2;
          p.squash = 1 + (Math.floor(now / 1100) % 2);
          if (!this.mouseLook && Math.floor(now / 3000) % 3 === 0) p.look = [0, 1];
        }
        if (blink) p.eyes = 'blink';
        break;

      // ---------- context fidgets (what you're doing on the PC) ----------
      case 'mine': {
        // Minecraft: mining with the diamond pickaxe
        const strike = Math.floor(t / 260) % 2;
        p.armR = strike ? 'up' : 'mid';
        p.look = [1, 1];
        p.eyes = 'focus';
        p.forceHand = 'diamond_pickaxe';
        props.push((b) => b.rect(32, 25, 4, 2, '#8B5A2B'));
        break;
      }

      case 'hack': {
        // coding: types in the air like a movie hacker
        const f = Math.floor(now / 90) % 2;
        p.eyes = 'focus';
        p.armL = 'type';
        p.armR = 'type';
        p.armLDy = f ? -1 : 0;
        p.armRDy = f ? 0 : -1;
        break;
      }

      case 'gamepad': {
        // games: button mashing, cheers now and then
        const cheer = t % 2200 > 1800;
        p.armL = cheer ? 'up' : 'mid';
        p.armR = cheer ? 'up' : 'mid';
        p.armRDy = cheer ? 0 : Math.floor(now / 80) % 2;
        p.eyes = cheer ? 'happy' : 'focus';
        p.look = [0, -1];
        p.dy = cheer ? -1 : 0;
        p.forceHand = 'controller';
        break;
      }

      case 'watch':
        // videos: sits down with popcorn
        p.legH = 2;
        p.squash = 1;
        p.look = [-1, -1];
        p.armR = t % 1500 < 300 ? 'up' : 'mid';
        p.eyes = blink ? 'blink' : 'open';
        p.forceHand = 'popcorn';
        break;

      case 'itemget':
        // "item get!": holds the new item up high
        p.armL = 'up';
        p.armR = 'up';
        p.eyes = 'happy';
        p.dy = t < 200 ? -1 : 0;
        p.handsFull = true;
        props.push((b, g) => {
          const it = ITEMS[this.itemGet];
          if (!it) return;
          const { w, h } = itemSize(it);
          b.sprite(it.rows || it.frames[0], 20 - Math.floor(w / 2), Math.max(0, g.top - h - 2), it.colors);
          if (Math.floor(t / 120) % 2) {
            for (const [x, y] of [[20 - w / 2 - 2, -3], [20 + w / 2 + 1, -3], [20, -h - 4], [20 - w / 2 - 1, -h], [20 + w / 2, -h]]) {
              b.px(x, Math.max(0, g.top + y), C.yellow, 'fx');
            }
          }
        });
        break;

      case 'notice': {
        // a window just appeared: looks at it, hops, points
        const [dx] = this.noticeDir || [0, 0];
        p.eyes = 'wide';
        p.look = this.noticeDir || [0, 0];
        p.dy = t < 180 ? -2 : 0;
        p.armR = dx > 0 ? 'mid' : 'down';
        p.armL = dx < 0 ? 'mid' : 'down';
        if (t < 550) props.push((b, g) => b.sprite(BANG, 19, g.top - 9, { Y: C.yellow }));
        break;
      }

      case 'purr':
        // being petted
        p.eyes = 'happy';
        p.squash = Math.floor(t / 220) % 2;
        p.ox = Math.round(Math.sin(t / 120) * 0.6);
        break;

      case 'hop':
      case 'ride': {
        // jumping onto / off a window, or riding it while you move it
        const sw = Math.round(Math.sin(now / 110));
        p.eyes = st === 'hop' ? 'happy' : 'wide';
        p.legH = 4;
        p.legSpread = [-1, sw, sw, 1];
        p.armL = 'up';
        p.armR = 'up';
        break;
      }

      case 'walk': {
        const f = Math.floor(now / 130) % 4;
        p.legLift = walkLegs(130);
        p.squash = f % 2 ? 0 : 1;
        p.look = [this.walk?.dir || 0, 0];
        p.armLDy = f === 1 ? -1 : 0;
        p.armRDy = f === 3 ? -1 : 0;
        if (blink) p.eyes = 'blink';
        break;
      }

      case 'sleep':
        p.eyes = 'closed';
        p.squash = 1 + (Math.floor(now / 1600) % 2);
        p.legH = 2;
        break;

      // ---------- thinking (3 variants) ----------
      case 'thinking':
        p.look = [Math.floor(now / 1400) % 2 ? 1 : -1, -1];
        p.armR = 'mid';
        p.squash = Math.floor(now / 700) % 2;
        if (blink) p.eyes = 'blink';
        props.push((b) => drawThoughtDots(b, 28, 11, 1 + (Math.floor(now / 350) % 3)));
        break;

      case 'think-pace': {
        // paces back and forth, hands behind his back
        const cyc = (now / 2600) % 1;
        const pos = cyc < 0.5 ? cyc * 2 : 2 - cyc * 2;
        p.ox = Math.round(-3 + pos * 6);
        p.legLift = walkLegs(140);
        p.look = [cyc < 0.5 ? 1 : -1, -1];
        p.armL = 'none';
        p.armR = 'none';
        if (blink) p.eyes = 'blink';
        props.push((b) => drawThoughtDots(b, 28 + p.ox, 11, 1 + (Math.floor(now / 350) % 3)));
        break;
      }

      case 'think-chin':
        // scratches his chin, a "?" pops now and then
        p.armR = 'mid';
        p.armRDy = Math.floor(now / 220) % 2;
        p.look = [-1, -1];
        p.squash = Math.floor(now / 900) % 2;
        if (blink) p.eyes = 'blink';
        if (Math.floor(now / 1600) % 2) props.push((b, g) => b.sprite(QUESTION, 23, g.top - 8, { Y: C.yellow }));
        break;

      case 'idea':
        // lightbulb moment at the end of a thought
        p.eyes = 'wide';
        p.armR = 'up';
        p.dy = t < 160 ? -1 : 0;
        props.push((b, g) => {
          b.sprite(BULB, 18, g.top - 9, BULB_C);
          if (Math.floor(t / 110) % 2) {
            for (const [x, y] of [[15, -8], [24, -8], [20, -11], [14, -5], [25, -5]]) b.px(x, g.top + y, C.yellow, 'fx');
          }
        });
        break;

      // ---------- working (one animation per kind of tool) ----------
      case 'working':
      case 'portal-code': {
        const f = Math.floor(now / 110) % 2;
        p.eyes = 'focus';
        p.legH = 2;
        p.armL = 'type';
        p.armR = 'type';
        p.armLDy = f ? -1 : 0;
        p.armRDy = f ? 0 : -1;
        props.push((b, g) => b.sprite(LAPTOP, 13, g.bottom - 3, LAPTOP_C));
        break;
      }

      case 'work-terminal': {
        // shell commands: types on a little green CRT
        const f = Math.floor(now / 100) % 2;
        p.eyes = 'focus';
        p.look = [1, 0];
        p.armL = 'type';
        p.armR = 'type';
        p.armLDy = f ? -1 : 0;
        p.armRDy = f ? 0 : -1;
        props.push((b) => drawCRT(b, 31, 17, now));
        break;
      }

      case 'work-search': {
        // reading / searching files: magnifying glass sweeping
        const sw = Math.sin(now / 380);
        p.eyes = 'wide';
        p.look = [Math.round(sw), 0];
        p.armR = 'mid';
        props.push((b, g) => {
          const lx = Math.round(17 + sw * 7);
          const ly = g.top + 1;
          b.sprite(LENS, lx, ly, { w: '#C9D3DD' });
          b.px(lx + 2, ly + 2, '#FFFFFF', 'fx');
          for (let i = 6; i < 9; i++) b.px(lx + i, ly + i, '#8A5A3C');
        });
        break;
      }

      case 'work-write': {
        // editing files: giant pencil scribbling on a sheet
        const prog = Math.floor(t / 110) % 24;
        p.eyes = 'focus';
        p.look = [1, 1];
        p.armR = 'mid';
        props.push((b) => {
          b.rect(30, 22, 10, 5, '#F7F1E1');
          for (let r = 0; r < 3; r++) {
            const n = Math.max(0, Math.min(8, prog - r * 8));
            for (let i = 0; i < n; i += 2) b.px(31 + i, 23 + r, '#7A6F66');
          }
          const line = Math.min(2, Math.floor(prog / 8));
          const tipX = 31 + Math.min(7, prog - line * 8);
          b.sprite(PENCIL, tipX, 23 + line - 7 - (Math.floor(now / 90) % 2), PENCIL_C);
        });
        break;
      }

      case 'work-web':
        // web: satellite dish on his head, waves going out
        p.look = [0, -1];
        p.armL = 'mid';
        p.armR = 'mid';
        if (blink) p.eyes = 'blink';
        props.push((b, g) => {
          b.sprite(ANTENNA, 17, g.top - 6, ANTENNA_C);
          drawWaves(b, 20, g.top - 6, now);
        });
        break;

      case 'work-clones': {
        // sub-agents: two mini Clawds working for him
        p.look = [Math.floor(now / 900) % 2 ? 1 : -1, 0];
        p.armL = 'mid';
        p.armR = 'mid';
        p.eyes = blink ? 'blink' : 'happy';
        props.push((b) => {
          const h1 = Math.floor(now / 160) % 2;
          b.sprite(MINI, 0, 22 - h1, MINI_C);
          b.sprite(MINI, 28, 22 - (1 - h1), MINI_C);
          if (t < 260) for (const x of [5, 33]) b.sprite(STAR, x - 2, 18, { S: C.yellow }, 'fx');
        });
        break;
      }

      case 'work-todo': {
        // todo list: ticking boxes on a clipboard
        p.look = [-1, 1];
        p.armL = 'mid';
        if (blink) p.eyes = 'blink';
        const done = Math.floor(t / 650) % 5;
        props.push((b, g) => {
          const y = g.top + 3;
          b.sprite(CLIPBOARD, 0, y, CLIPBOARD_C);
          for (let k = 0; k < 3; k++) {
            b.px(2, y + 3 + 2 * k, k < done ? C.green : '#B9AE9A');
            b.rect(4, y + 3 + 2 * k, 2, 1, '#B9AE9A');
          }
        });
        break;
      }

      case 'talking':
        p.dy = Math.floor(now / 170) % 2 ? -1 : 0;
        p.armR = Math.floor(now / 340) % 2 ? 'mid' : 'down';
        p.look = this.mouseLook || [0, 0];
        if (blink) p.eyes = 'blink';
        break;

      case 'waiting': {
        const hop = Math.floor(now / 1200) % 2 === 0 && now % 1200 < 220;
        p.dy = hop ? -2 : 0;
        p.eyes = 'wide';
        p.armR = Math.floor(now / 260) % 2 ? 'up' : 'mid';
        props.push((b, g) => b.sprite(BANG, 19, g.top - 9 + (Math.floor(now / 300) % 2), { Y: C.yellow }));
        break;
      }

      // ---------- idle fidgets ----------
      case 'stretch':
        if (t < 1300) {
          p.armL = 'up';
          p.armR = 'up';
          p.armLDy = -1;
          p.armRDy = -1;
          p.squash = t < 300 ? 0 : -1;
          p.eyes = 'closed';
        } else if (t < 2500) {
          p.mouth = 'yawn';
          p.eyes = 'closed';
          p.armL = 'mid';
          p.armR = 'mid';
        } else {
          p.ox = Math.floor(t / 80) % 2 ? 1 : -1;
          p.eyes = 'blink';
        }
        break;

      case 'dance': {
        const beat = Math.floor(t / 250);
        p.ox = [0, -1, 0, 1][beat % 4];
        p.dy = beat % 2 ? -1 : 0;
        p.armL = beat % 2 ? 'up' : 'mid';
        p.armR = beat % 2 ? 'mid' : 'up';
        p.legLift = beat % 2 ? [1, 0, 0, 1] : [0, 1, 1, 0];
        p.eyes = 'happy';
        break;
      }

      case 'juggle':
        p.look = [0, -1];
        p.armL = Math.floor(t / 200) % 2 ? 'up' : 'mid';
        p.armR = Math.floor(t / 200) % 2 ? 'mid' : 'up';
        props.push((b, g) => {
          const cols = [C.yellow, C.blue, C.pink];
          for (let i = 0; i < 3; i++) {
            const ph = now / 300 + (i * 2 * Math.PI) / 3;
            b.rect(19 + Math.round(9 * Math.cos(ph)), g.top - 2 - Math.round(8 * Math.abs(Math.sin(ph))), 2, 2, cols[i]);
          }
        });
        break;

      case 'coffee': {
        const sip = Math.floor(t / 1700) % 2 === 1 && t % 1700 < 900;
        p.armR = sip ? 'up' : 'mid';
        p.eyes = sip ? 'happy' : blink ? 'blink' : 'open';
        p.look = [sip ? 1 : 0, 0];
        props.push((b, g) => b.sprite(MUG, 30, g.top + (sip ? 0 : 2), MUG_C));
        break;
      }

      case 'book':
        p.eyes = blink ? 'blink' : 'focus';
        p.look = [Math.floor(t / 700) % 2 ? 1 : -1, 1];
        p.armL = 'type';
        p.armR = 'type';
        props.push((b, g) => {
          b.sprite(BOOK, 14, g.top + 7, BOOK_C);
          const fl = t % 2400;
          if (fl < 300) b.rect(24 - Math.round((fl / 300) * 9), g.top + 7, 1, 5, '#FFFFFF'); // page flip
        });
        break;

      case 'sneeze':
        if (t < 1200) {
          // ah... ah...
          p.squash = Math.floor(t / 300) % 2 ? -1 : 0;
          p.eyes = 'blink';
          p.look = [0, -1];
        } else if (t < 1500) {
          // ATCHOUM
          p.ox = -2;
          p.dy = 1;
          p.eyes = 'closed';
          p.mouth = 'o';
          p.armL = 'up';
          p.armR = 'up';
        } else {
          p.eyes = blink ? 'blink' : 'open';
          p.ox = t < 1900 && Math.floor(t / 90) % 2 ? 1 : 0;
        }
        break;

      case 'trip':
        if (t < 700) {
          p.legLift = walkLegs(110);
          p.ox = Math.round((t / 700) * 2) - 1;
          if (blink) p.eyes = 'blink';
        } else if (t < 900) {
          p.eyes = 'wide';
          p.ox = 2;
          p.dy = 1;
          p.armL = 'up';
          p.armR = 'up';
        } else if (t < 2300) {
          // face-plant
          p.ox = 2;
          p.squash = 3;
          p.legH = 1;
          p.eyes = 'x';
        } else if (t < 4000) {
          p.ox = 1;
          p.squash = 1;
          p.legH = 2;
          p.eyes = Math.floor(t / 400) % 2 ? 'x' : 'blink';
          props.push((b, g) => dizzyStars(b, g, 1));
        } else {
          p.ox = Math.floor(t / 80) % 2;
          p.eyes = 'open';
        }
        break;

      case 'fly': {
        // a fly buzzes around his head; he tries to swat it
        let fx = 20 + 11 * Math.sin(now / 420) * Math.cos(now / 1300);
        let fy = 8 + 4 * Math.sin(now / 260);
        if (t < 3600) {
          p.look = [Math.sign(Math.round(fx - 20)), fy < 10 ? -1 : 0];
        } else if (t < 4200) {
          p.armL = 'up';
          p.armR = 'up';
          p.eyes = 'focus';
          fy -= (t - 3600) / 25;
          fx += (t - 3600) / 40;
        } else {
          p.eyes = 'happy';
          fy = -10;
        }
        props.push((b) => {
          b.px(fx, fy, '#222222', 'fx');
          if (Math.floor(now / 40) % 2) {
            b.px(fx - 1, fy - 1, '#C9D3DD', 'fx');
            b.px(fx + 1, fy - 1, '#C9D3DD', 'fx');
          } else b.px(fx, fy - 1, '#C9D3DD', 'fx');
        });
        break;
      }

      case 'phone':
        p.armR = 'mid';
        p.look = [1, 1];
        p.eyes = t % 2000 > 1650 ? 'happy' : blink ? 'blink' : 'focus';
        props.push((b, g) => b.sprite(PHONE, 30, g.top + 3, { k: '#2A2F36', s: Math.floor(now / 250) % 2 ? '#9FD0FF' : '#7FB8F0' }));
        break;

      // ---------- portal stunt (the flight itself happens on the stage overlay) ----------
      case 'portal-ready':
        Object.assign(p, { squash: 1, eyes: 'wide', look: [this.portal?.side || 1, 0], armL: 'mid', armR: 'mid' });
        break;

      case 'dizzy':
        p.squash = 1;
        p.eyes = t < 900 ? 'x' : 'blink';
        p.ox = Math.round(Math.sin(t / 150));
        props.push((b, g) => dizzyStars(b, g, p.ox));
        break;

      // ---------- tools & reactions ----------
      case 'folder': {
        p.armL = 'up';
        p.look = [-1, -1];
        p.dy = Math.floor(now / 400) % 2 ? -1 : 0;
        props.push((b, g) => b.sprite(FOLDER, 0, g.top - 7, FOLDER_C));
        break;
      }

      case 'gear': {
        const f = Math.floor(now / 200) % 2;
        p.look = [0, -1];
        p.armL = f ? 'up' : 'mid';
        p.armR = f ? 'mid' : 'up';
        props.push((b) => drawGear(b, 20, 6, now / 260, 5));
        break;
      }

      case 'brain': {
        p.look = [0, -1];
        p.squash = Math.floor(now / 800) % 2;
        const bob = Math.round(Math.sin(now / 300));
        props.push((b) => b.sprite(BRAIN, 15, 2 + bob, BRAIN_C));
        break;
      }

      case 'menu':
        p.look = [0, -1];
        p.armL = 'mid';
        p.armR = 'mid';
        if (blink) p.eyes = 'blink';
        break;

      case 'drag': {
        const sw = Math.round(Math.sin(now / 110));
        p.ox = sw;
        p.eyes = 'wide';
        p.legH = 4;
        p.legSpread = [-1, sw, sw, 1];
        p.armL = 'up';
        p.armR = 'up';
        if (this.nausea >= 3) {
          // being shaken: going green, queasy mouth
          p.eyes = this.nausea >= 7 ? 'x' : Math.floor(now / 200) % 2 ? 'closed' : 'wide';
          p.mouth = 'wavy';
          p.sick = this.nausea >= 5;
          p.armL = 'down';
          p.armR = 'mid';
        }
        break;
      }

      case 'woozy': {
        // put down after a shake: sways, green at first, stars spinning around his head
        const sickFor = Math.min(t, 600 + (this.reaction ? this.reaction.until - this.reaction.start : 2000) * 0.4);
        p.sick = t < sickFor;
        p.mouth = t < sickFor ? 'wavy' : null;
        p.eyes = Math.floor(t / 350) % 2 ? 'x' : 'closed';
        p.ox = Math.round(Math.sin(t / 160) * 1.4);
        p.squash = 1;
        p.legLift = Math.floor(t / 300) % 2 ? [1, 0, 0, 0] : [0, 0, 0, 1];
        props.push((b, g) => dizzyStars(b, g, p.ox));
        break;
      }

      case 'happy': {
        const k = Math.min(1, t / 650);
        p.dy = -Math.round(5 * Math.sin(Math.PI * k));
        p.eyes = 'happy';
        p.armL = 'up';
        p.armR = 'up';
        break;
      }

      case 'launch': {
        // little hops while holding up the play sign
        p.dy = -Math.round(2 * Math.abs(Math.sin((Math.PI * t) / 450)));
        p.eyes = 'happy';
        p.armL = 'up';
        p.armR = 'up';
        props.push((b) => b.sprite(PLAY_SIGN, 15, 2 + p.dy, { W: C.white, O: C.body }));
        break;
      }

      case 'error':
        p.eyes = 'x';
        p.ox = t < 600 ? (Math.floor(t / 60) % 2 ? 1 : -1) : 0;
        p.squash = 1;
        break;

      case 'startle':
        p.eyes = 'wide';
        p.dy = t < 300 ? -2 : 0;
        p.armL = 'up';
        p.armR = 'up';
        props.push((b, g) => b.sprite(BANG, 19, g.top - 9, { Y: C.yellow }));
        break;

      case 'hello':
        p.eyes = blink ? 'blink' : 'happy';
        p.armR = Math.floor(t / 220) % 2 ? 'up' : 'mid';
        break;

      case 'bye':
        p.eyes = 'happy';
        p.armL = Math.floor(t / 150) % 2 ? 'up' : 'mid';
        p.squash = Math.min(3, Math.floor(t / 150));
        break;
    }
    if (HANDS_FULL.has(st)) p.handsFull = true; // that pose already holds something
    return { p, props };
  }

  render(now) {
    const b = this.buf;
    b.clear();
    if (this.hidden) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }
    const { p, props } = this.pose(this.stateName, now);
    const g = drawClawd(b, p);
    drawOutfit(b, g, p, this.outfit, now);
    for (const fn of props) fn(b, g);
    for (const q of this.particles) {
      const a = q.life;
      if (q.kind === 'z') b.sprite(Z_GLYPH, q.x, q.y, { z: C.blue }, 'fx');
      else if (q.kind === 'code') b.rect(q.x, q.y, q.len, 1, q.color, 'fx');
      else if (q.kind === 'smoke') b.rect(q.x, q.y, 2, 2, a > 350 ? '#9A9A9A' : '#C4C4C4', 'fx');
      else if (q.kind === 'note') b.sprite(NOTE, q.x, q.y, { n: q.color }, 'fx');
      else if (q.kind === 'heart') b.sprite(['r.r', 'rrr', '.r.'], q.x, q.y, { r: q.color }, 'fx');
      else if (q.kind === 'block') b.rect(q.x, q.y, 2, 2, q.color, 'fx');
      else b.px(q.x, q.y, q.color, 'fx');
    }
    b.render(this.ctx, this.scale);
  }

  loop(now) {
    const dt = Math.min(100, now - this.lastFrame);
    this.lastFrame = now;
    this.update(now, dt);
    if (now - this.lastRender > 33) {
      this.lastRender = now;
      this.render(now);
    }
    requestAnimationFrame((t) => this.loop(t));
  }
}

const STAR_COLORS = [C.yellow, C.white, C.body];
const HANDS_FULL = new Set(['coffee', 'phone', 'book', 'juggle', 'working', 'portal-code', 'work-terminal', 'work-search', 'work-write', 'work-clones', 'launch']);
