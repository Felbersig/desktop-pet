import { app, BrowserWindow, ipcMain, dialog, screen, globalShortcut, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { Agent } from './agent.mjs';
import { Transcript } from './transcript.mjs';
import { Activity } from './activity.mjs';
import { createRequire } from 'node:module';
const i18n = createRequire(import.meta.url)('./i18n.js');
const { t } = i18n;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// If Clawd was started from inside a Claude Code session (desktop app, terminal…), it inherits
// that session's auth plumbing (proxy URL, short-lived tokens). Those expire, so drop them and
// always use the normal Claude Code login from ~/.claude.
for (const k of Object.keys(process.env)) {
  if (/^(CLAUDECODE$|CLAUDE_CODE_|CLAUDE_AGENT_SDK_|CLAUDE_PID$|CLAUDE_PREVIEW_|ANTHROPIC_BASE_URL$)/.test(k)) delete process.env[k];
}
const W = 460;
const H = 620;
const SUMMON_KEY = 'Control+Alt+C';

const BUILTIN_DEFAULTS = {
  cwd: app.getPath('home'),
  language: 'en', // en | fr
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  alwaysOnTop: true,
  wander: true,
  showThoughts: true,
  scale: 5,
  afkSeconds: 60,
  fidgets: true,
  portals: true,
  animFreq: 'normal', // idle animations: souvent | normal | rare | tres-rare
  interFreq: 'normal', // portals, window jumps, noticing windows: same scale
  watch: true, // react to the foreground app
  perch: true, // sit on top of the active window
  appOutfit: true, // dress up for the active app
  hideFullscreen: true,
  chatty: 'normal', // normal | calme | muet
  sessionsDir: path.join(app.getPath('desktop'), 'session'),
  launcher: path.join(__dirname, '..', 'Launcher.bat'),
};

// Defaults live in an editable file next to the app; current settings live in userData.
const configPath = path.join(__dirname, '..', 'clawd.config.json');
const settingsPath = path.join(app.getPath('userData'), 'settings.json');
let defaults = loadDefaults();
let settings = loadSettings();
i18n.setLang(settings.language);
let win = null;
let dragTimer = null;
let saveTimer = null;

function writeDefaults(d) {
  const { x, y, ...rest } = d;
  fs.writeFileSync(configPath, JSON.stringify(rest, null, 2) + '\n');
}

function loadDefaults() {
  try {
    return { ...BUILTIN_DEFAULTS, ...JSON.parse(fs.readFileSync(configPath, 'utf8')) };
  } catch (err) {
    if (err.code === 'ENOENT') writeDefaults(BUILTIN_DEFAULTS);
    else console.error(`clawd.config.json ignored: ${err.message}`);
    return { ...BUILTIN_DEFAULTS };
  }
}

function loadSettings() {
  try {
    const s = { ...defaults, ...JSON.parse(fs.readFileSync(settingsPath, 'utf8')) };
    if (!fs.existsSync(s.cwd)) s.cwd = defaults.cwd;
    return s;
  } catch {
    return { ...defaults, x: null, y: null };
  }
}

function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  }, 400);
}

// Keep the pet itself on screen; the transparent margins of the window may go off-screen.
function clampPos(x, y) {
  const wa = screen.getDisplayMatching({ x, y, width: W, height: H }).workArea;
  const cx = Math.min(Math.max(x, wa.x - W / 2 + 60), wa.x + wa.width - W / 2 - 60);
  const cy = Math.min(Math.max(y, wa.y - H + 200), wa.y + wa.height - H + 6);
  return [Math.round(cx), Math.round(cy)];
}

function setPos(x, y) {
  const [cx, cy] = clampPos(x, y);
  win.setPosition(cx, cy);
  settings.x = cx;
  settings.y = cy;
  saveSettings();
  return { x: cx, y: cy, clamped: cx !== Math.round(x) || cy !== Math.round(y) };
}

const transcript = new Transcript(() => settings);
const emit = (ev) => {
  transcript.handle(ev);
  win?.webContents.send('agent:event', ev);
};
const agent = new Agent(emit, () => settings);

// --- what the user is doing (foreground app), and stepping aside during fullscreen
let hiddenForFullscreen = false;
const activity = new Activity((a) => {
  if (!win) return;
  const petDisplay = screen.getDisplayMatching(win.getBounds()).id;
  const quiet = settings.hideFullscreen && a.fullscreen && !a.own && a.displayId === petDisplay;
  if (quiet && !hiddenForFullscreen && agent.pending.size === 0) {
    hiddenForFullscreen = true;
    win.hide();
  } else if ((!quiet || agent.pending.size > 0) && hiddenForFullscreen) {
    hiddenForFullscreen = false;
    win.showInactive();
  }
  win.webContents.send('activity', { ...a, quiet });
});

// --- inventory (accessories) lives next to the settings
const invPath = path.join(app.getPath('userData'), 'inventory.json');
ipcMain.handle('inv:get', () => {
  try {
    return JSON.parse(fs.readFileSync(invPath, 'utf8'));
  } catch {
    return null;
  }
});
ipcMain.handle('inv:set', (_e, inv) => {
  fs.mkdirSync(path.dirname(invPath), { recursive: true });
  // never lose an unlocked item, even if an older copy of the inventory saves over it
  let onDisk = {};
  try {
    onDisk = JSON.parse(fs.readFileSync(invPath, 'utf8')).unlocked || {};
  } catch {}
  const unlocked = { ...onDisk };
  for (const [id, t] of Object.entries(inv.unlocked || {})) unlocked[id] = Math.min(t, unlocked[id] ?? t);
  fs.writeFileSync(invPath, JSON.stringify({ ...inv, unlocked }, null, 2));
  return unlocked;
});

function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea;
  const [x, y] = clampPos(settings.x ?? wa.x + wa.width - W + 40, settings.y ?? wa.y + wa.height - H + 6);

  win = new BrowserWindow({
    width: W,
    height: H,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: settings.alwaysOnTop,
    backgroundColor: '#00000000',
    title: 'Clawd',
    icon: path.join(__dirname, '..', 'assets', 'clawd.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  if (settings.alwaysOnTop) win.setAlwaysOnTop(true, 'floating');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('closed', () => {
    win = null;
    app.quit(); // the hidden portal windows must not keep the app alive
  });
  if (process.env.CLAWD_SNAP) devSnapshots();
}

// --- stage: a click-through overlay covering the screen, used for the portal stunt
let stageWin = null;

function stageWindow() {
  if (stageWin && !stageWin.isDestroyed()) return stageWin;
  stageWin = new BrowserWindow({
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, backgroundThrottling: false },
  });
  stageWin.setIgnoreMouseEvents(true);
  stageWin.setAlwaysOnTop(true, 'floating');
  stageWin.ready = new Promise((r) => stageWin.webContents.once('did-finish-load', r));
  stageWin.loadFile(path.join(__dirname, 'renderer', 'stage.html'));
  return stageWin;
}

ipcMain.handle('stage:prepare', () => stageWindow().ready.then(() => true));
// resolves with where Clawd landed, once the stunt is over
ipcMain.handle('stage:play', async (_e, params) => {
  const w = stageWindow();
  await w.ready;
  const work = screen.getDisplayMatching(win.getBounds()).workArea;
  w.setBounds(work);
  return new Promise((resolve) => {
    const fallback = setTimeout(() => resolve({ x: params.x, y: params.y, bonks: 0 }), 20000);
    ipcMain.once('stage:done', (_e2, result) => {
      clearTimeout(fallback);
      resolve(result);
    });
    w.webContents.send('stage:cmd', { type: 'play', ...params, work });
    w.showInactive();
  });
});
ipcMain.on('stage:clear', () => {
  if (!stageWin || stageWin.isDestroyed()) return;
  stageWin.webContents.send('stage:cmd', { type: 'clear' });
  setTimeout(() => !stageWin.isDestroyed() && stageWin.hide(), 60);
});

// Dev only: CLAWD_SNAP=<dir> saves window captures, CLAWD_EVAL / CLAWD_PROMPT drive the pet.
function devSnapshots() {
  const env = process.env;
  win.webContents.on('console-message', (e) => console.log(`[renderer] ${e.message} (${e.sourceId}:${e.lineNumber})`));
  win.webContents.once('did-finish-load', () => {
    if (env.CLAWD_EVAL) setTimeout(() => win.webContents.executeJavaScript(env.CLAWD_EVAL), 1200);
    if (env.CLAWD_PROMPT) setTimeout(() => win.webContents.executeJavaScript(`submit(${JSON.stringify(env.CLAWD_PROMPT)})`), 1500);
    let i = 0;
    const iv = setInterval(async () => {
      const n = i++;
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(env.CLAWD_SNAP, `snap-${n}.png`), img.toPNG());
      if (stageWin && !stageWin.isDestroyed() && stageWin.isVisible()) {
        const simg = await stageWin.webContents.capturePage();
        fs.writeFileSync(path.join(env.CLAWD_SNAP, `stage-${n}.png`), simg.toPNG());
      }
      if (i >= Number(env.CLAWD_SNAP_N || 6)) clearInterval(iv);
    }, Number(env.CLAWD_SNAP_MS || 2000));
  });
}

// --- window -----------------------------------------------------------------
ipcMain.on('win:ignore', (_e, ignore) => win?.setIgnoreMouseEvents(ignore, { forward: true }));
ipcMain.handle('win:move-by', (_e, dx, dy) => {
  const [x, y] = win.getPosition();
  return setPos(x + dx, y + dy);
});
ipcMain.on('win:drag-start', () => {
  clearInterval(dragTimer);
  const c = screen.getCursorScreenPoint();
  const [wx, wy] = win.getPosition();
  const off = { x: c.x - wx, y: c.y - wy };
  dragTimer = setInterval(() => {
    if (!win) return clearInterval(dragTimer);
    const p = screen.getCursorScreenPoint();
    setPos(p.x - off.x, p.y - off.y);
  }, 16);
});
ipcMain.on('win:drag-end', () => clearInterval(dragTimer));
// free movement for animations (no clamping); finish with win:move-by(0, 0) to clamp + save
ipcMain.on('win:set-raw', (_e, x, y) => win?.setPosition(Math.round(x), Math.round(y)));
ipcMain.handle('win:geometry', () => {
  const [x, y] = win.getPosition();
  return { x, y, width: W, height: H, work: screen.getDisplayMatching(win.getBounds()).workArea };
});

// --- settings ---------------------------------------------------------------
function applySettings(patch) {
  const prev = settings;
  settings = { ...settings, ...patch };
  if (patch.language) i18n.setLang(settings.language);
  if (patch.alwaysOnTop !== undefined) win.setAlwaysOnTop(settings.alwaysOnTop, 'floating');
  if (patch.cwd && patch.cwd !== prev.cwd) agent.newSession();
  if (patch.permissionMode) agent.setPermissionMode(settings.permissionMode);
  if (patch.watch !== undefined) settings.watch ? activity.start() : activity.stop();
  saveSettings();
  return settings;
}

ipcMain.handle('settings:get', () => settings);
ipcMain.handle('settings:set', (_e, patch) => applySettings(patch));
ipcMain.handle('settings:save-default', () => {
  writeDefaults(settings);
  defaults = loadDefaults();
});
ipcMain.handle('settings:reset', () => {
  defaults = loadDefaults(); // picks up hand edits of clawd.config.json
  if (!fs.existsSync(defaults.cwd)) defaults.cwd = BUILTIN_DEFAULTS.cwd;
  return applySettings(defaults);
});
ipcMain.on('settings:open-config', () => shell.openPath(configPath));
ipcMain.handle('dialog:folder', async () => {
  fs.mkdirSync(settings.sessionsDir, { recursive: true });
  const r = await dialog.showOpenDialog(win, {
    title: t('dialog.folder'),
    defaultPath: settings.sessionsDir,
    properties: ['openDirectory', 'createDirectory'],
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('dialog:launcher', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: t('dialog.launcher'),
    defaultPath: settings.launcher,
    filters: [{ name: 'Scripts', extensions: ['bat', 'cmd', 'exe', 'vbs'] }],
    properties: ['openFile'],
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.on('shell:open-cwd', () => shell.openPath(settings.cwd));
ipcMain.on('shell:open-sessions', () => {
  fs.mkdirSync(settings.sessionsDir, { recursive: true });
  shell.openPath(settings.sessionsDir);
});

// Orange play button: runs the launcher script without a console window.
ipcMain.handle('launcher:run', () => {
  const bat = settings.launcher;
  if (!bat || !fs.existsSync(bat)) return { ok: false, error: t('launcher.missing', { path: bat }) };
  if (!/\.(bat|cmd)$/i.test(bat)) return shell.openPath(bat).then((e) => (e ? { ok: false, error: e } : { ok: true }));
  spawn('cmd.exe', ['/c', bat], { cwd: path.dirname(bat), detached: true, windowsHide: true, stdio: 'ignore' }).unref();
  return { ok: true };
});

// --- agent ------------------------------------------------------------------
ipcMain.on('agent:send', (_e, text) => {
  if (/^\/log(in|out)\s*$/i.test(text?.trim() || '')) return openLogin(text.trim().toLowerCase());
  agent.send(text);
});

// /login (or /logout): opens a visible terminal on the bundled Claude Code to sign in again
function openLogin(cmd) {
  const exe = path.join(__dirname, '..', 'node_modules', '@anthropic-ai', 'claude-agent-sdk-win32-x64', 'claude.exe');
  // `start "title" "exe" args` opens the exe in its own console window (no nested cmd quoting)
  spawn('cmd.exe', ['/c', 'start', `"${t('login.window')}"`, `"${exe}"`, cmd], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
  win?.webContents.send('agent:event', { type: 'status', state: 'idle' });
  win?.webContents.send('agent:event', { type: 'say', text: t(cmd === '/login' ? 'login.open' : 'logout.open') });
}
ipcMain.on('agent:stop', () => agent.stop());
ipcMain.on('agent:new', () => agent.newSession());
ipcMain.on('agent:permission', (_e, id, decision) => agent.reply(id, decision));
ipcMain.on('app:quit', () => app.quit());

function summon() {
  if (!win) return;
  win.show();
  win.focus();
  win.webContents.send('pet:summon');
}

// One Clawd at a time: launching again (desktop shortcut, autostart) just wakes him up.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', summon);
  app.whenReady().then(() => {
    createWindow();
    globalShortcut.register(SUMMON_KEY, summon);
    if (settings.watch) activity.start();
  });
}
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  activity.stop();
});
app.on('window-all-closed', () => app.quit());
