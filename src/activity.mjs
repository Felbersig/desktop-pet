// Watches the foreground window (via watcher.ps1) and tells the pet what the user is up to.
// Everything stays local: only the app category and window bounds are used.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, screen } from 'electron';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'watcher.ps1');
const BROWSERS = /^(brave|opera|chrome|firefox|msedge|vivaldi)$/;
const PLAYERS = /^(vlc|mpc-hc64|mpc-hc|mpc-be64|mpv|potplayermini64|potplayer|wmplayer|video\.ui|microsoft\.media\.player|plex|jellyfin|stremio|kodi|netflix|disney\+?|primevideo)$/;
// streaming sites (as they appear in the tab title)
const STREAMING = /youtube|netflix|twitch|prime video|disney\+|crunchyroll|\badn\b|anime digital network|canal\+|mycanal|molotov|france\.tv|\barte\b|dailymotion|vimeo|\bkick\b|\bplex\b|jellyfin|\bmax\b|\bhbo\b|apple tv|paramount\+|tf1\+|m6\+|6play|pluto tv|rakuten tv|\bhulu\b|peacock|\bmubi\b|wakanim|streaming|épisode|episode|saison \d|\bs\d{1,2}e\d{1,2}\b/i;

// process name (lowercase, no .exe) + window title -> app category
const RULES = [
  ['minecraft', (p, t) => /^(javaw|java|minecraft\.windows|minecraft)$/.test(p) && /minecraft/i.test(t)],
  ['code', (p) => /^(code|cursor|windsurf|devenv|idea64|studio64|pycharm64|webstorm64|rider64|zed)$/.test(p)],
  ['discord', (p) => p === 'discord'],
  ['rdr2', (p) => p === 'rdr2'],
  ['forza', (p) => p.includes('forza')],
  ['gta', (p) => /^(gta5|gtav|playgtav)$/.test(p) || p.startsWith('fivem')],
  ['sims', (p) => p.startsWith('ts4')],
  ['worldbox', (p) => p.includes('worldbox')],
  ['space', (p) => p.includes('universe sandbox')],
  ['steam', (p) => p === 'steam' || p === 'steamwebhelper'],
  ['resolve', (p) => p === 'resolve'],
  ['photoshop', (p) => p === 'photoshop'],
  ['builder', (p) => /^(unity|unity hub|robloxstudiobeta|blockbench|mcreator)$/.test(p)],
  ['music', (p, t) => /^(spotify|deezer|tidal|itunes)$/.test(p) || (BROWSERS.test(p) && /youtube music|soundcloud|spotify|deezer/i.test(t))],
  ['video', (p, t) => PLAYERS.test(p) || (BROWSERS.test(p) && STREAMING.test(t))],
  ['voice', (p, t) => /^(voicemod|obs64|obs|tiktok live studio|audacity)$/.test(p) || /mic fx/i.test(t)],
  ['ai', (p) => /^(claude|ollama app|ollama|lm studio|chatgpt)$/.test(p)],
  ['terminal', (p) => /^(windowsterminal|powershell|pwsh|cmd|wt|conhost|mintty)$/.test(p)],
  ['office', (p) => /^(winword|excel|powerpnt|outlook|onenote|olk)$/.test(p)],
  ['privacy', (p, t) => /^(protonvpn|protonvpn\.client|tor|zenmap|nmap|burpsuite|burp suite community edition)$/.test(p) || (p === 'firefox' && /tor browser/i.test(t))],
  ['python', (p, t) => /^(python|pythonw|py)$/.test(p) || /idle shell/i.test(t)],
  ['browser', (p) => BROWSERS.test(p)],
];

export function classify(proc, title) {
  for (const [id, test] of RULES) if (test(proc, title || '')) return id;
  return null;
}

const SHELL_CLASSES = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd']);

export class Activity {
  constructor(onUpdate) {
    this.onUpdate = onUpdate;
    this.proc = null;
    this.stopped = true;
    this.ownPids = new Set([process.pid]);
    this.pidsAt = 0;
    this.lastSig = '';
    this.sigSince = Date.now();
  }

  start() {
    this.stopped = false;
    if (this.proc) return;
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT], {
      windowsHide: true,
    });
    let buf = '';
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) this.handle(line);
      }
    });
    this.proc.stderr.on('data', (d) => console.error(`[watcher] ${d}`));
    this.proc.on('exit', () => {
      this.proc = null;
      if (!this.stopped) setTimeout(() => !this.stopped && this.start(), 5000);
    });
  }

  stop() {
    this.stopped = true;
    this.proc?.kill();
    this.proc = null;
  }

  isOwn(pid) {
    if (Date.now() - this.pidsAt > 10000) {
      this.pidsAt = Date.now();
      this.ownPids = new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)]);
    }
    return this.ownPids.has(pid);
  }

  handle(line) {
    let w;
    try {
      w = JSON.parse(line);
    } catch {
      return;
    }
    const proc = (w.proc || '').toLowerCase();
    const own = this.isOwn(w.pid);
    const shell = SHELL_CLASSES.has(w.cls);
    let rect = null;
    let display = null;
    if (w.w > 0 && w.hgt > 0 && !shell) {
      rect = screen.screenToDipRect(null, { x: w.x, y: w.y, width: w.w, height: w.hgt });
      display = screen.getDisplayMatching(rect);
    }
    // how long this exact window + title has stayed in front (a long video keeps the same title)
    const sig = `${w.h}|${w.title}`;
    if (sig !== this.lastSig) {
      this.lastSig = sig;
      this.sigSince = Date.now();
    }
    const b = display?.bounds;
    const fullscreen = !!(b && rect.x <= b.x + 1 && rect.y <= b.y + 1 && rect.width >= b.width - 1 && rect.height >= b.height - 1);
    this.onUpdate({
      hwnd: w.h,
      proc,
      app: own || shell ? null : classify(proc, w.title),
      own,
      shell,
      rect,
      work: display?.workArea || null,
      displayId: display?.id ?? null,
      fullscreen,
      minimized: !!w.min,
      maximized: !!w.max,
      idle: w.idle || 0,
      media: BROWSERS.test(proc) || PLAYERS.test(proc), // could be playing a video
      sameFor: Math.round((Date.now() - this.sigSince) / 1000),
    });
  }
}
