const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  setIgnore: (ignore) => ipcRenderer.send('win:ignore', ignore),
  moveBy: (dx, dy) => ipcRenderer.invoke('win:move-by', dx, dy),
  dragStart: () => ipcRenderer.send('win:drag-start'),
  dragEnd: () => ipcRenderer.send('win:drag-end'),
  setRaw: (x, y) => ipcRenderer.send('win:set-raw', x, y),
  winGeometry: () => ipcRenderer.invoke('win:geometry'),

  stagePrepare: () => ipcRenderer.invoke('stage:prepare'),
  stagePlay: (params) => ipcRenderer.invoke('stage:play', params),
  stageClear: () => ipcRenderer.send('stage:clear'),
  stageDone: (result) => ipcRenderer.send('stage:done', result),
  onStage: (cb) => ipcRenderer.on('stage:cmd', (_e, m) => cb(m)),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  saveDefaults: () => ipcRenderer.invoke('settings:save-default'),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  openConfig: () => ipcRenderer.send('settings:open-config'),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  openCwd: () => ipcRenderer.send('shell:open-cwd'),
  openSessions: () => ipcRenderer.send('shell:open-sessions'),
  pickLauncher: () => ipcRenderer.invoke('dialog:launcher'),
  runLauncher: () => ipcRenderer.invoke('launcher:run'),

  send: (text) => ipcRenderer.send('agent:send', text),
  stop: () => ipcRenderer.send('agent:stop'),
  newSession: () => ipcRenderer.send('agent:new'),
  permission: (id, decision) => ipcRenderer.send('agent:permission', id, decision),
  quit: () => ipcRenderer.send('app:quit'),

  onEvent: (cb) => ipcRenderer.on('agent:event', (_e, ev) => cb(ev)),
  onActivity: (cb) => ipcRenderer.on('activity', (_e, a) => cb(a)),
  invGet: () => ipcRenderer.invoke('inv:get'),
  invSet: (inv) => ipcRenderer.invoke('inv:set', inv),
  onSummon: (cb) => ipcRenderer.on('pet:summon', () => cb()),
});
