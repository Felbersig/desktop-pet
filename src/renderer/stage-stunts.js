// More things Clawd conjures with his PC: a rocket (+ parachute back down), a trampoline,
// a balloon. Same overlay and same rules as the portal stunt (stage.js).

const ROCKET = [
  '....RR....',
  '...RRRR...',
  '..RWWWWR..',
  '..WWbbWW..',
  '..WbccbW..',
  '..WWbbWW..',
  '..WWWWWW..',
  '..WWWWWW..',
  '..WWOOWW..',
  '.RWWWWWWR.',
  'RRWWWWWWRR',
  'RR.kkkk.RR',
];
const ROCKET_C = { R: '#E53935', W: '#ECEFF1', b: '#5F6873', c: '#56C8FF', k: '#3A3F47', O: C.body };
const CHUTE = [
  '.....OOOOWWWWOOOO.....',
  '...OOOOWWWWOOOOWWWW...',
  '..OOWWWWOOOOWWWWOOOO..',
  '.OOOOOOOOOOOOOOOOOOOO.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
  '.k..................k.',
];
const CHUTE_C = { O: C.body, W: '#FBF7F0', k: '#5F6873' };
const TRAMPOLINE = ['kbbbbbbbbbbbbbbbbbbbbbbbbk', 'k........................k', '.k......................k.', '..k....................k..'];
const TRAMPOLINE_C = { k: '#3A3F47', b: '#1E88E5' };
const BALLOON = ['..OOOOO..', '.OOWOOOO.', 'OOWOOOOOO', 'OOOOOOOOO', 'OOOOOOOOO', '.OOOOOOO.', '..OOOOO..', '....O....'];
const BALLOON_C = { O: '#F06292', W: '#FFD1E1' };

// ---------- shared helpers ----------
function blitRows(s, rows, colors, x, y, m = 1) {
  // x, y: screen coords of the sprite's top-left; m = pixel size multiplier
  const w = Math.max(...rows.map((r) => r.length));
  const b = new PixelBuffer(w + 2, rows.length + 2);
  b.clear();
  b.sprite(rows, 1, 1, colors);
  const k = s.S * m;
  const ox = Math.round(x - s.wa.x - k);
  const oy = Math.round(y - s.wa.y - k);
  b.forEachCell((gx, gy, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(ox + gx * k, oy + gy * k, k, k);
  });
}

function drawClawdAt(s, p, now, shadow = false) {
  clawdBuf.clear();
  const g = drawClawd(clawdBuf, p);
  drawOutfit(clawdBuf, g, p, s.outfit, now);
  if (!shadow) clawdBuf.under = clawdBuf.under.map((c) => (c === C.shadow ? null : c));
  const ox = Math.round(s.P.x - s.wa.x - 20 * s.S);
  const oy = Math.round(s.P.y - s.wa.y - 19 * s.S);
  clawdBuf.forEachCell((gx, gy, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(ox + gx * s.S, oy + gy * s.S, s.S, s.S);
  });
  return g;
}

function puff(s, x, y, color, n, spread = 120, up = 60, life = 600) {
  for (let i = 0; i < n; i++) {
    s.parts.push({ x, y, vx: (Math.random() - 0.5) * spread, vy: -Math.random() * up, life, max: life, color, g: 0 });
  }
}

// normal falling / bouncing / sliding, like after a portal exit
function ballistic(s, dt, now) {
  const { P, V, S, wa } = s;
  const FEET = 8 * S;
  const HW = 11 * S;
  if (s.mode === 'air') {
    V.y += G * dt;
    P.x += V.x * dt;
    P.y += V.y * dt;
    if (V.y > 0 && P.y + FEET >= s.ground) {
      P.y = s.ground - FEET;
      if (V.y > 650) {
        V.y = -V.y * 0.3;
        V.x *= 0.7;
        s.bonks++;
        s.bonkUntil = now + 380;
      } else {
        V.y = 0;
        s.mode = 'slide';
      }
    }
  } else if (s.mode === 'slide') {
    V.x -= Math.sign(V.x) * Math.min(Math.abs(V.x), 1700 * dt);
    P.x += V.x * dt;
    if (Math.abs(V.x) < 6) s.mode = 'done';
  }
  if (P.x - HW < wa.x) {
    P.x = wa.x + HW;
    V.x = Math.abs(V.x) * 0.45;
  } else if (P.x + HW > wa.x + wa.width) {
    P.x = wa.x + wa.width - HW;
    V.x = -Math.abs(V.x) * 0.45;
  }
}

function airPose(s, now) {
  const dir = Math.sign(s.V.x) || s.side;
  const fast = Math.hypot(s.V.x, s.V.y) > 1000;
  if (s.mode === 'slide') return { squash: 1, eyes: s.bonks ? 'x' : 'happy', look: [dir, 0], armL: 'mid', armR: 'mid' };
  if (s.mode === 'done') return { eyes: s.bonks ? 'x' : 'happy', squash: 1 };
  return { eyes: now < s.bonkUntil ? 'x' : fast ? 'wide' : 'happy', look: [dir, s.V.y < 0 ? -1 : 0], armL: 'up', armR: 'up', legSpread: [-1, 0, 0, 1] };
}

const phaseT = (s, now) => now - s.phaseAt;
const setPhase = (s, phase, now) => {
  s.phase = phase;
  s.phaseAt = now;
};

// ---------- the stunts ----------
const EXTRA_STUNTS = {
  // he climbs into a rocket, blasts off the top of the screen, and parachutes back down elsewhere
  rocket: {
    start(s, now) {
      const S = s.S;
      s.rocket = { x: s.P.x + s.side * 28 * S, y: s.ground, vy: 0, at: now };
      setPhase(s, 'appear', now);
    },
    step(s, dt, now) {
      const S = s.S;
      const R = s.rocket;
      const t = phaseT(s, now);
      if (s.phase === 'appear' && t > 700) {
        setPhase(s, 'board', now);
        s.from = { ...s.P };
      } else if (s.phase === 'board') {
        // hop into the hatch
        const k = Math.min(1, t / 600);
        const to = { x: R.x, y: R.y - 17 * S };
        s.P.x = s.from.x + (to.x - s.from.x) * k;
        s.P.y = s.from.y + (to.y - s.from.y) * k - Math.sin(Math.PI * k) * 60;
        if (k >= 1) {
          s.inside = true;
          setPhase(s, 'countdown', now);
        }
      } else if (s.phase === 'countdown') {
        if (Math.random() < 0.5) puff(s, R.x, R.y, '#BDBDBD', 1, 160, 30, 700);
        if (t > 1000) setPhase(s, 'launch', now);
      } else if (s.phase === 'launch') {
        R.vy -= 1500 * dt;
        R.y += R.vy * dt;
        puff(s, R.x + (Math.random() - 0.5) * 3 * S, R.y, Math.random() < 0.5 ? '#FFB300' : '#FF7043', 2, 60, -200, 350);
        if (R.y + 24 * S < s.wa.y - 40) setPhase(s, 'away', now);
      } else if (s.phase === 'away' && t > 900) {
        // comes back down by parachute somewhere else
        const { wa } = s;
        let x;
        do x = wa.x + 120 + Math.random() * (wa.width - 240);
        while (Math.abs(x - s.from.x) < 300 && wa.width > 800);
        s.P = { x, y: wa.y - 30 };
        s.inside = false;
        setPhase(s, 'chute', now);
      } else if (s.phase === 'chute') {
        s.P.y += Math.max(120, (s.ground - s.wa.y) / 6) * dt; // ~6 s down, whatever the screen height
        s.P.x += Math.sin(t / 650) * 45 * dt;
        if (s.P.y + 8 * S >= s.ground) {
          s.P.y = s.ground - 8 * S;
          setPhase(s, 'landed', now);
        }
      } else if (s.phase === 'landed' && t > 500) {
        s.mode = 'done';
      }
    },
    draw(s, now) {
      const S = s.S;
      const R = s.rocket;
      const t = phaseT(s, now);
      if (s.phase === 'appear' && t < 200) return; // pops in
      if (['appear', 'board', 'countdown', 'launch'].includes(s.phase)) {
        const shake = s.phase === 'countdown' ? (Math.floor(now / 50) % 2 ? S : -S) : 0;
        blitRows(s, ROCKET, ROCKET_C, R.x - 10 * S + shake, R.y - 24 * S, 2); // twice Clawd's pixel size: he fits inside
      }
      if (!s.inside && s.phase !== 'away') {
        let p = { squash: 1, eyes: 'wide', look: [s.side, 0], armL: 'mid', armR: 'mid' };
        if (s.phase === 'board') p = { eyes: 'happy', armL: 'up', armR: 'up', legSpread: [-1, 0, 0, 1] };
        if (s.phase === 'chute') p = { eyes: 'happy', armL: 'up', armR: 'up', legH: 4, legSpread: [-1, 0, 0, 1], ox: Math.round(Math.sin(t / 650)) };
        if (s.phase === 'landed') p = { eyes: 'happy', squash: 1 };
        const g = drawClawdAt(s, p, now, s.phase === 'landed');
        if (s.phase === 'chute' || (s.phase === 'landed' && t < 300)) {
          // long lines down to his raised hands, canopy well above any hat
          blitRows(s, CHUTE, CHUTE_C, s.P.x - 20 * S + (g.L - 3) * S, s.P.y - 19 * S + (g.top - 15) * S);
        }
      }
    },
  },

  // a trampoline appears under him: higher and higher, then he flies off sideways
  trampoline: {
    start(s, now) {
      s.tramp = { x: s.P.x, squish: 0 };
      s.bounce = 0;
      setPhase(s, 'appear', now);
    },
    step(s, dt, now) {
      const S = s.S;
      const FEET = 8 * S;
      const t = phaseT(s, now);
      if (s.phase === 'appear') {
        if (t > 500) {
          s.V = { x: 0, y: -520 };
          s.mode = 'air';
          setPhase(s, 'bounce', now);
        }
        return;
      }
      if (s.phase === 'bounce') {
        s.V.y += G * dt;
        s.P.y += s.V.y * dt;
        s.P.x += s.V.x * dt;
        if (s.V.y > 0 && s.P.y + FEET >= s.ground) {
          s.P.y = s.ground - FEET;
          s.bounce++;
          s.tramp.squish = now + 140;
          if (s.bounce >= 5) {
            // the big one: launched off to the side
            s.V = { x: s.side * (280 + Math.random() * 220), y: -1550 };
            setPhase(s, 'launched', now);
          } else s.V.y = -(520 + 280 * s.bounce);
        }
        return;
      }
      ballistic(s, dt, now);
    },
    draw(s, now) {
      const S = s.S;
      const t = phaseT(s, now);
      const gone = s.phase === 'launched' && t > 400;
      if (!(s.phase === 'appear' && t < 150) && !gone) {
        const sq = now < s.tramp.squish ? S : 0;
        blitRows(s, TRAMPOLINE, TRAMPOLINE_C, s.tramp.x - 13 * S, s.ground - 2 * S + sq);
      }
      let p;
      if (s.phase === 'appear') p = { squash: 1, eyes: 'wide', look: [0, 1], armL: 'mid', armR: 'mid' };
      else if (s.phase === 'bounce') {
        const high = s.bounce >= 3;
        p = { eyes: high ? 'wide' : 'happy', armL: 'up', armR: 'up', legSpread: [-1, 0, 0, 1], squash: now < s.tramp.squish ? 2 : 0, look: [0, s.V.y < 0 ? -1 : 1] };
      } else p = airPose(s, now);
      drawClawdAt(s, p, now, s.mode === 'slide' || s.mode === 'done');
    },
  },

  // he blows up a balloon, floats away holding it… until it pops
  balloon: {
    start(s, now) {
      s.drift = s.side * (20 + Math.random() * 30);
      setPhase(s, 'inflate', now);
    },
    step(s, dt, now) {
      const t = phaseT(s, now);
      if (s.phase === 'inflate' && t > 1300) setPhase(s, 'float', now);
      else if (s.phase === 'float') {
        const vy = -Math.min(150, 40 + t * 0.06);
        s.P.y += vy * dt;
        s.P.x += (s.drift + Math.sin(t / 700) * 50) * dt;
        s.P.x = Math.max(s.wa.x + 60, Math.min(s.wa.x + s.wa.width - 60, s.P.x));
        if (t > 3800 || s.P.y < s.wa.y + 220) {
          // POP
          puff(s, s.P.x + 6 * s.S, s.P.y - 22 * s.S, BALLOON_C.O, 14, 300, 160, 500);
          s.V = { x: s.drift, y: 0 };
          s.mode = 'air';
          setPhase(s, 'fall', now);
        }
      } else if (s.phase === 'fall') ballistic(s, dt, now);
    },
    draw(s, now) {
      const S = s.S;
      const t = phaseT(s, now);
      let p;
      if (s.phase === 'inflate') p = { eyes: 'focus', armR: 'up', mouth: Math.floor(t / 250) % 2 ? 'o' : null, squash: Math.floor(t / 250) % 2 };
      else if (s.phase === 'float') p = { eyes: 'happy', armR: 'up', legH: 4, legSpread: [-1, 0, 0, 1], look: [Math.sign(s.drift), 0] };
      else p = airPose(s, now);
      const g = drawClawdAt(s, p, now, s.phase === 'inflate' || s.mode === 'slide' || s.mode === 'done');
      if (s.phase === 'inflate' || s.phase === 'float') {
        // balloon on a string from his raised right hand
        const handX = s.P.x - 20 * S + (g.armR.x + 2) * S;
        const handY = s.P.y - 19 * S + g.armR.y * S;
        const grow = s.phase === 'inflate' ? Math.min(1, t / 1200) : 1;
        if (grow > 0.25) {
          // balloon (twice his pixel size) high above his hand, on a real string
          const big = grow >= 0.7;
          const bx = handX + 3 * S + Math.round(Math.sin(now / 500)) * S;
          const knotY = handY - (big ? 10 : 6) * S;
          if (big) blitRows(s, BALLOON, BALLOON_C, bx - 9 * S, knotY - 15 * S, 2);
          else blitRows(s, ['.OOO.', 'OOWOO', 'OOOOO', '.OOO.', '..O..'], BALLOON_C, bx - 2 * S, knotY - 4 * S);
          ctx.fillStyle = '#5F6873';
          const steps = Math.max(1, Math.round((handY - knotY) / S));
          for (let i = 0; i <= steps; i++) {
            const k = i / steps;
            ctx.fillRect(Math.round(handX + S + (bx - handX - S) * k - s.wa.x), Math.round(knotY + (handY - knotY) * k - s.wa.y), Math.max(2, S / 2), S);
          }        }
      }
    },
  },
};

// entry point (called from stage.js for anything that isn't the portal)
function playStunt(m) {
  const now = performance.now();
  const s = {
    kind: m.kind,
    S: m.scale,
    wa: m.work,
    P: { x: m.x, y: m.y },
    V: { x: 0, y: 0 },
    ground: m.ground,
    side: m.side,
    outfit: m.outfit || {},
    mode: 'stunt',
    bonks: 0,
    bonkUntil: 0,
    parts: [],
    last: now,
  };
  cv.width = s.wa.width;
  cv.height = s.wa.height;
  const def = EXTRA_STUNTS[m.kind];
  def.start(s, now);
  show = s;
  const frame = (t) => {
    if (show !== s) return;
    const dt = Math.min(0.033, (t - s.last) / 1000);
    s.last = t;
    if (s.mode !== 'done') def.step(s, dt, t);
    if (t - (s.phaseAt0 ??= t) > 25000 && s.mode !== 'done') {
      // safety net
      s.P.y = s.ground - 8 * s.S;
      s.mode = 'done';
      s.inside = false;
    }
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const q of s.parts) {
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.life -= dt * 1000;
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.color;
      ctx.fillRect(Math.round(q.x - s.wa.x), Math.round(q.y - s.wa.y), s.S, s.S);
    }
    ctx.globalAlpha = 1;
    s.parts = s.parts.filter((q) => q.life > 0);
    def.draw(s, t);
    if (s.mode === 'done' && !s.reported) {
      s.reported = true;
      setTimeout(() => api.stageDone({ x: s.P.x, y: s.P.y, bonks: s.bonks }), 250);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
