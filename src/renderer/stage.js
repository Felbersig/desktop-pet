// Portal stunt, drawn on a click-through overlay covering the screen.
// A blue portal opens next to Clawd, an orange one somewhere else (random spot and angle),
// he jumps in, and what goes in fast comes out fast: speed is kept through the portals.
const cv = document.getElementById('stage');
const ctx = cv.getContext('2d');
const G = 2400; // px/s²
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const easeOutBack = (k) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);
const clawdBuf = new PixelBuffer(GW, GH);
let show = null;

api.onStage((m) => {
  if (m.type === 'play') (m.kind && m.kind !== 'portal' ? playStunt(m) : play(m));
  if (m.type === 'clear') {
    show = null;
    ctx.clearRect(0, 0, cv.width, cv.height);
  }
});

function makePortal(c, deg, half, kind, color) {
  const a = (deg * Math.PI) / 180;
  const n = { x: Math.cos(a), y: Math.sin(a) };
  return { c, angle: a, n, t: { x: -n.y, y: n.x }, half, kind, color, openAt: 0, closeAt: 0, buf: null };
}
const isOpen = (p) => p.openAt && !p.closeAt;
const depth = (pt, p) => (pt.x - p.c.x) * p.n.x + (pt.y - p.c.y) * p.n.y;
const along = (pt, p) => (pt.x - p.c.x) * p.t.x + (pt.y - p.c.y) * p.t.y;

// blue portal: a hole in the floor next to him, or standing up like a door
function pickEntry(s) {
  const { P, S, side, ground } = s;
  if (Math.random() < 0.6) return makePortal({ x: P.x + side * rnd(95, 160), y: ground }, -90 + rnd(-5, 5), 13 * S, 'floor', 'blue');
  return makePortal({ x: P.x + side * rnd(160, 240), y: ground - 9 * S }, (side > 0 ? 180 : 0) + rnd(-6, 6), 10 * S, 'wall', 'blue');
}

// orange portal: anywhere else on screen, any of several orientations
function pickExit(s, A) {
  const { P, S, wa, ground } = s;
  const left = wa.x + 100;
  const right = wa.x + wa.width - 100;
  const low = ground - 60;
  const top = Math.min(wa.y + 150, low);
  const mid = (left + right) / 2;
  const span = right - left;
  const c = [];
  const add = (w, x, y, deg, kind) => {
    for (let i = 0; i < w; i++) c.push({ x, y, deg, kind });
  };
  add(3, rnd(left, left + span * 0.35), rnd(top, low), rnd(-15, 15), 'wall'); // shoots right
  add(3, rnd(right - span * 0.35, right), rnd(top, low), 180 + rnd(-15, 15), 'wall'); // shoots left
  add(2, rnd(left, mid), rnd(Math.max(top, low - 240), low), -45 + rnd(-12, 12), 'ramp'); // up-right
  add(2, rnd(mid, right), rnd(Math.max(top, low - 240), low), -135 + rnd(-12, 12), 'ramp'); // up-left
  add(2, rnd(left, right), ground, -90 + rnd(-6, 6), 'floor'); // straight back up
  add(1, rnd(left, right), rnd(top, Math.min(low, top + 160)), 90 + rnd(-10, 10), 'ceiling'); // straight down
  const far = c.filter((o) => Math.hypot(o.x - P.x, o.y - P.y) > 320 && Math.hypot(o.x - A.c.x, o.y - A.c.y) > 280);
  const pool = far.length ? far : c;
  const o = pool[Math.floor(Math.random() * pool.length)];
  const half = (o.kind === 'floor' || o.kind === 'ceiling' ? 13 : 11) * S;
  return makePortal({ x: o.x, y: o.y }, o.deg, half, o.kind, 'orange');
}

async function play(m) {
  const S = m.scale;
  const wa = m.work;
  cv.width = wa.width;
  cv.height = wa.height;
  const s = {
    S,
    wa,
    P: { x: m.x, y: m.y },
    V: { x: 0, y: 0 },
    ground: m.ground,
    side: m.side,
    outfit: m.outfit || {},
    mode: 'ready',
    trail: [],
    trailColor: null,
    tele: 0,
    maxTele: Math.random() < 0.4 ? 2 + Math.floor(Math.random() * 2) : 1,
    lastExit: null,
    exitAt: 0,
    bonks: 0,
    bonkUntil: 0,
    closed: false,
    t0: performance.now(),
    last: performance.now(),
  };
  const A = pickEntry(s);
  const B = pickExit(s, A);
  A.other = B;
  B.other = A;
  s.portals = [A, B];
  show = s;
  requestAnimationFrame((t) => frame(s, t));

  A.openAt = performance.now();
  await wait(380);
  B.openAt = performance.now();
  await wait(650);
  if (show !== s) return;
  launch(s, A);
}

function launch(s, A) {
  const { P, V, S } = s;
  if (A.kind === 'floor') {
    // jump up, fall right into the hole: the higher the jump, the faster he comes out
    const H = rnd(130, 290);
    const vy0 = -Math.sqrt(2 * G * H);
    const T = (-vy0 + Math.sqrt(vy0 * vy0 + 2 * G * 8 * S)) / G;
    V.x = (A.c.x - P.x) / T;
    V.y = vy0;
    s.mode = 'air';
  } else {
    s.mode = 'run';
    s.runDir = Math.sign(A.c.x - P.x);
  }
}

function closePortals(s, now) {
  if (s.closed) return;
  s.closed = true;
  for (const p of s.portals) if (p.openAt) p.closeAt = now;
}

function overFloorPortal(s, x) {
  return s.portals.some((p) => isOpen(p) && p.n.y < -0.9 && Math.abs(p.c.y - s.ground) < 4 && Math.abs(x - p.c.x) <= p.half);
}

function bonk(s, now) {
  s.bonks++;
  s.bonkUntil = now + 380;
}

function step(s, dt, now) {
  const { P, V, S, wa } = s;
  const FEET = 8 * S;
  const HW = 11 * S;
  const HH = 7 * S;
  const prev = { x: P.x, y: P.y };

  if (s.mode === 'run') {
    V.x = Math.max(-820, Math.min(820, V.x + s.runDir * 2600 * dt));
    P.x += V.x * dt;
    const A = s.portals[0];
    if (Math.abs(A.c.x - P.x) < 90) {
      V.y = -260; // dive!
      s.mode = 'air';
    }
  } else if (s.mode === 'air') {
    V.y += G * dt;
    P.x += V.x * dt;
    P.y += V.y * dt;
  } else if (s.mode === 'slide') {
    V.x -= Math.sign(V.x) * Math.min(Math.abs(V.x), 1700 * dt);
    P.x += V.x * dt;
    if (Math.abs(V.x) < 6) s.mode = 'done';
  }

  // speedy thing goes in, speedy thing comes out
  if (!s.closed) {
    for (const p of s.portals) {
      if (!isOpen(p) || (p === s.lastExit && now - s.exitAt < 200)) continue;
      const d0 = depth(prev, p);
      const d1 = depth(P, p);
      const u = along(P, p);
      if (d0 >= 0 && d1 < 0 && Math.abs(u) <= p.half) {
        const q = p.other;
        const vn = -(V.x * p.n.x + V.y * p.n.y);
        const vt = V.x * p.t.x + V.y * p.t.y;
        const speed = Math.min(2000, Math.max(vn, 300));
        V.x = q.n.x * speed - q.t.x * vt * 0.3;
        V.y = q.n.y * speed - q.t.y * vt * 0.3;
        P.x = q.c.x + q.n.x * d1 - q.t.x * u * 0.5;
        P.y = q.c.y + q.n.y * d1 - q.t.y * u * 0.5;
        s.lastExit = q;
        s.exitAt = now;
        s.tele++;
        s.mode = 'air';
        s.trailColor = PORTAL_PAL[q.color].trail;
        break;
      }
    }
    if (s.tele >= s.maxTele && s.lastExit && depth(P, s.lastExit) > 15 * S) closePortals(s, now);
  }

  // ground and screen edges
  if (s.mode === 'air') {
    if (V.y > 0 && P.y + FEET >= s.ground && !overFloorPortal(s, P.x)) {
      P.y = s.ground - FEET;
      if (V.y > 650) {
        V.y = -V.y * 0.3;
        V.x *= 0.7;
        bonk(s, now);
      } else {
        V.y = 0;
        s.mode = 'slide';
      }
    }
    if (P.y - HH < wa.y) {
      P.y = wa.y + HH;
      V.y = Math.abs(V.y) * 0.3;
    }
  }
  if (P.x - HW < wa.x) {
    P.x = wa.x + HW;
    V.x = Math.abs(V.x) * 0.45;
    if (s.mode !== 'run') bonk(s, now);
  } else if (P.x + HW > wa.x + wa.width) {
    P.x = wa.x + wa.width - HW;
    V.x = -Math.abs(V.x) * 0.45;
    if (s.mode !== 'run') bonk(s, now);
  }
  if (s.mode === 'slide' || s.mode === 'done') closePortals(s, now);
  if (now - s.t0 > 12000 && s.mode !== 'done') {
    // safety net: put him back on the ground
    P.y = s.ground - FEET;
    s.mode = 'done';
    closePortals(s, now);
  }

  // speed trail in the color of the last portal he came out of
  for (const tr of s.trail) tr.life -= dt * 1000;
  s.trail = s.trail.filter((tr) => tr.life > 0);
  if (s.trailColor && s.mode === 'air' && Math.hypot(V.x, V.y) > 350) {
    // fill the gap since the last point so the trail stays continuous at high speed
    const last = s.trail[s.trail.length - 1];
    const gap = last ? Math.hypot(P.x - last.x, P.y - last.y) : 0;
    const n = last && gap < 200 ? Math.max(1, Math.floor(gap / S)) : 1;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      s.trail.push({ x: last && n > 1 ? last.x + (P.x - last.x) * k : P.x, y: last && n > 1 ? last.y + (P.y - last.y) * k : P.y, life: 380 - (1 - k) * 16, color: s.trailColor });
    }
  }
}

function pose(s, now) {
  const { V } = s;
  const dir = Math.sign(V.x) || s.side;
  const bonked = now < s.bonkUntil;
  switch (s.mode) {
    case 'ready':
      return { squash: 1, eyes: 'wide', look: [s.side, 0], armL: 'mid', armR: 'mid' }; // same as pet 'portal-ready'
    case 'run': {
      const f = Math.floor(now / 70) % 2;
      return { eyes: 'focus', look: [dir, 0], legLift: f ? [1, 0, 1, 0] : [0, 1, 0, 1], armL: 'mid', armR: 'mid', dy: f ? -1 : 0 };
    }
    case 'air': {
      const fast = Math.hypot(V.x, V.y) > 1000;
      return { eyes: bonked ? 'x' : fast ? 'wide' : 'happy', look: [dir, V.y < 0 ? -1 : 0], armL: 'up', armR: 'up', legSpread: [-1, 0, 0, 1] };
    }
    case 'slide':
      return { squash: 1, eyes: bonked || s.bonks > 1 ? 'x' : 'happy', look: [dir, 0], armL: 'mid', armR: 'mid' };
    default:
      return { eyes: s.bonks ? 'x' : 'happy', squash: 1 };
  }
}

// cells hidden because they are "inside" an open portal
function masked(s, sx, sy) {
  for (const p of s.portals) {
    if (!isOpen(p)) continue;
    const d = depth({ x: sx, y: sy }, p);
    if (d < 0 && d > -18 * s.S && Math.abs(along({ x: sx, y: sy }, p)) <= p.half + s.S) return true;
  }
  return false;
}

function drawPortalAt(s, p, now) {
  if (!p.openAt) return;
  let k = easeOutBack(Math.min(1, (now - p.openAt) / 380));
  if (p.closeAt) k = Math.max(0, 1 - (now - p.closeAt) / 260);
  if (k <= 0) return;
  const S = s.S;
  const n = 2 * Math.ceil(p.half / S + 6);
  if (!p.buf) p.buf = new PixelBuffer(n, n);
  p.buf.clear();
  const c = n / 2 - 0.5;
  drawPortal(p.buf, c, c, p.angle, (p.half / S) * k, 3.4 * k, now, PORTAL_PAL[p.color]);
  const ox = Math.round(p.c.x - s.wa.x - (n * S) / 2);
  const oy = Math.round(p.c.y - s.wa.y - (n * S) / 2);
  p.buf.forEachCell((gx, gy, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(ox + gx * S, oy + gy * S, S, S);
  });
}

function render(s, now) {
  const { S, wa, P } = s;
  ctx.clearRect(0, 0, cv.width, cv.height);
  for (const tr of s.trail) {
    const k = tr.life / 380;
    const sz = Math.max(S, Math.round(2 * S * k));
    ctx.globalAlpha = 0.85 * k;
    ctx.fillStyle = tr.color;
    ctx.fillRect(Math.round(tr.x - wa.x - sz / 2), Math.round(tr.y - wa.y - sz / 2), sz, sz);
  }
  ctx.globalAlpha = 1;
  for (const p of s.portals) drawPortalAt(s, p, now);

  clawdBuf.clear();
  const p = pose(s, now);
  const g = drawClawd(clawdBuf, p);
  drawOutfit(clawdBuf, g, p, s.outfit, now); // keeps his accessories during the stunt
  if (s.mode === 'air' || s.mode === 'run') clawdBuf.under = clawdBuf.under.map((c) => (c === C.shadow ? null : c)); // no ground shadow mid-air
  const ox = Math.round(P.x - wa.x - 20 * S);
  const oy = Math.round(P.y - wa.y - 19 * S);
  clawdBuf.forEachCell((gx, gy, col) => {
    const x = ox + gx * S;
    const y = oy + gy * S;
    if (masked(s, wa.x + x + S / 2, wa.y + y + S / 2)) return;
    ctx.fillStyle = col;
    ctx.fillRect(x, y, S, S);
  });
}

function frame(s, now) {
  if (show !== s) return;
  const dt = Math.min(0.033, (now - s.last) / 1000);
  s.last = now;
  if (s.mode !== 'ready' && s.mode !== 'done') step(s, dt, now);
  render(s, now);
  if (s.mode === 'done' && !s.reported) {
    s.reported = true;
    // keep drawing the final pose until the pet window takes over
    setTimeout(() => api.stageDone({ x: s.P.x, y: s.P.y, bonks: s.bonks }), 250);
  }
  requestAnimationFrame((t) => frame(s, t));
}
