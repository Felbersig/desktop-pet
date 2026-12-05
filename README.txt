CLAWD - A DESKTOP PET FOR CLAUDE CODE
=====================================

A small pixel-art companion living on the Windows desktop. It wanders around,
reacts to what you are doing, and can act on your PC by driving Claude Code
through the Claude Agent SDK
(https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk).

What the agent does is shown as small thought bubbles. By default, every
sensitive action (running a command, writing a file, browsing the web) asks
for your permission first.

Unofficial personal project, not affiliated with Anthropic.


REQUIREMENTS
------------
- Windows, Node.js 20+
- Claude Code installed and logged in (run "claude" once in a terminal):
  Clawd reuses that login.


RUN
---
  npm install
  npm start

Or double-click Clawd.vbs (no console window).
Ctrl+Alt+C summons Clawd.


CONFIGURATION
-------------
Optional: copy clawd.config.example.json to clawd.config.json and adjust it.
Without that file, safe defaults are used (permissionMode "default", which
asks before every action).

  language                          "en" (default) or "fr", also in Settings
  cwd                               working folder for the agent
  model, effort                     Claude model and reasoning effort
  permissionMode                    "default" (recommended) asks before each action
  wander, perch, portals, fidgets   pet behaviors
  scale                             sprite size
  launcher                          .bat script run by the orange play button (optional)

The UI is available in English and French (Settings > Language).


PROJECT LAYOUT
--------------
  src/main.mjs       Electron main process, windows, settings
  src/i18n.js        UI texts (English and French), shared by both processes
  src/agent.mjs      Claude Code session (Agent SDK) -> events for the pet
  src/renderer/      sprite, animations, interface
  src/watcher.ps1    detects the foreground application
  tools/             previews and icon generation for development
