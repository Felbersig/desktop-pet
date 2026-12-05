// Hidden "terminal": runs Claude Code through the Agent SDK and turns its
// message stream into small, UI-friendly events for the pet.
import { query } from '@anthropic-ai/claude-agent-sdk';
import path from 'node:path';

const PET_PROMPT = `You are Clawd, a small pixel desktop pet living on the user's Windows desktop.
You can act on the user's PC through your tools (shell, files, web). The user only sees short
thought bubbles of what you do, so keep replies concise and friendly, and reply in the user's language.`;

const PERM_TITLES = {
  Bash: 'Je peux lancer cette commande ?',
  PowerShell: 'Je peux lancer cette commande ?',
  Write: 'Je peux écrire ce fichier ?',
  Edit: 'Je peux modifier ce fichier ?',
  MultiEdit: 'Je peux modifier ce fichier ?',
  WebFetch: 'Je peux ouvrir cette page ?',
  WebSearch: 'Je peux chercher sur le web ?',
};

const clip = (s, n) => {
  s = String(s ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};
const base = (p) => (p ? path.basename(String(p)) : '');

export function summarizeTool(name, input = {}) {
  switch (name) {
    case 'Bash':
    case 'PowerShell':
      return { icon: '$', text: clip(input.command, 90) };
    case 'Read':
      return { icon: 'cat', text: base(input.file_path) };
    case 'Write':
      return { icon: 'write', text: base(input.file_path) };
    case 'Edit':
    case 'MultiEdit':
      return { icon: 'edit', text: base(input.file_path) };
    case 'Glob':
      return { icon: 'find', text: clip(input.pattern, 60) };
    case 'Grep':
      return { icon: 'grep', text: clip(input.pattern, 60) };
    case 'WebSearch':
      return { icon: 'web', text: clip(input.query, 70) };
    case 'WebFetch':
      return { icon: 'web', text: clip(input.url, 70) };
    case 'Task':
    case 'Agent':
      return { icon: 'agent', text: clip(input.description || input.prompt, 70) };
    case 'TodoWrite':
      return { icon: 'todo', text: `${(input.todos || []).length} tâches` };
    default:
      return { icon: '>', text: clip(`${name} ${JSON.stringify(input)}`, 80) };
  }
}

function resultText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((c) => (c.type === 'text' ? c.text : `[${c.type}]`)).join('\n');
  }
  return '';
}

export class Agent {
  constructor(emit, getSettings) {
    this.emit = emit;
    this.getSettings = getSettings;
    this.sessionId = null;
    this.q = null;
    this.abort = null;
    this.busy = false;
    this.pending = new Map();
    this.nextPermId = 1;
  }

  newSession() {
    this.stop();
    this.sessionId = null;
    this.emit({ type: 'session', sessionId: null });
  }

  async send(text) {
    if (!text?.trim()) return this.busy || this.emit({ type: 'status', state: 'idle' });
    if (this.busy) return; // the UI queues while busy; it gets 'idle' when this run ends
    this.busy = true;
    const run = {};
    this.run = run;
    this.runDone = new Promise((r) => (run.done = r));
    const s = this.getSettings();
    this.abort = new AbortController();
    this.emit({ type: 'status', state: 'thinking' });
    this.emit({ type: 'user', text });

    const options = {
      cwd: s.cwd,
      model: s.model,
      thinking: { type: 'adaptive', display: 'summarized' },
      permissionMode: s.permissionMode,
      allowDangerouslySkipPermissions: s.permissionMode === 'bypassPermissions',
      includePartialMessages: true,
      abortController: this.abort,
      settingSources: ['user', 'project', 'local'],
      systemPrompt: { type: 'preset', preset: 'claude_code', append: PET_PROMPT },
      // The pet has no UI for multiple-choice questions; Claude asks in plain text instead.
      disallowedTools: ['AskUserQuestion'],
      canUseTool: (toolName, input, opts) => this.askPermission(toolName, input, opts),
      stderr: (d) => this.emit({ type: 'stderr', text: String(d) }),
    };
    if (!s.model.includes('haiku')) options.effort = s.effort;
    if (this.sessionId) options.resume = this.sessionId;

    const blocks = new Map(); // stream index -> block type
    try {
      const q = (this.q = query({ prompt: text, options }));
      for await (const msg of q) if (this.run === run) this.handle(msg, blocks);
    } catch (err) {
      if (!run.stopped) this.emit({ type: 'error', message: err?.message || String(err) });
    } finally {
      run.done();
      // a forced stop may already have handed the pet over to a new run
      if (this.run === run) this.finishRun();
    }
  }

  handle(msg, blocks) {
    switch (msg.type) {
      case 'system':
        if (msg.subtype === 'init') {
          this.sessionId = msg.session_id;
          this.emit({ type: 'init', model: msg.model, cwd: msg.cwd, sessionId: msg.session_id });
        }
        break;

      case 'stream_event': {
        if (msg.parent_tool_use_id) break; // sub-agent chatter stays hidden
        const ev = msg.event;
        if (ev.type === 'message_start') {
          this.emit({ type: 'status', state: 'thinking' });
        } else if (ev.type === 'content_block_start') {
          const t = ev.content_block.type;
          blocks.set(ev.index, t);
          if (t === 'thinking') this.emit({ type: 'thinking-start' });
          else if (t === 'text') {
            this.emit({ type: 'status', state: 'talking' });
            this.emit({ type: 'text-start' });
          } else if (t === 'tool_use' || t === 'server_tool_use') {
            this.emit({ type: 'status', state: 'working', tool: ev.content_block.name });
          }
        } else if (ev.type === 'content_block_delta') {
          const d = ev.delta;
          if (d.type === 'thinking_delta' && d.thinking) this.emit({ type: 'thinking', delta: d.thinking });
          else if (d.type === 'text_delta') this.emit({ type: 'text', delta: d.text });
        } else if (ev.type === 'content_block_stop') {
          const t = blocks.get(ev.index);
          if (t === 'text') this.emit({ type: 'text-end' });
          if (t === 'thinking') this.emit({ type: 'thinking-end' });
        }
        break;
      }

      case 'assistant':
        if (msg.parent_tool_use_id) break;
        for (const b of msg.message?.content || []) {
          if (b.type === 'tool_use') {
            this.emit({ type: 'status', state: 'working', tool: b.name });
            this.emit({ type: 'tool', id: b.id, name: b.name, ...summarizeTool(b.name, b.input) });
          }
        }
        break;

      case 'user':
        if (msg.parent_tool_use_id) break;
        for (const b of Array.isArray(msg.message?.content) ? msg.message.content : []) {
          if (b.type === 'tool_result') {
            this.emit({
              type: 'tool-result',
              id: b.tool_use_id,
              isError: !!b.is_error,
              text: resultText(b.content).slice(0, 4000),
            });
          }
        }
        break;

      case 'result':
        if (this.run?.stopped) break; // the "interrupted" result after Stop isn't a failure
        this.sessionId = msg.session_id || this.sessionId;
        this.emit({
          type: 'result',
          ok: msg.subtype === 'success' && !msg.is_error,
          text: msg.subtype === 'success' ? msg.result : (msg.errors || []).join('\n') || msg.subtype,
          cost: msg.total_cost_usd,
          durationMs: msg.duration_ms,
          turns: msg.num_turns,
        });
        break;
    }
  }

  askPermission(toolName, input, opts) {
    const id = this.nextPermId++;
    const sum = summarizeTool(toolName, input);
    return new Promise((resolve) => {
      this.pending.set(id, { resolve, suggestions: opts.suggestions });
      opts.signal?.addEventListener('abort', () => this.reply(id, 'deny'));
      this.emit({ type: 'status', state: 'waiting' });
      this.emit({
        type: 'permission',
        id,
        toolName,
        title: PERM_TITLES[toolName] || opts.title || `Utiliser ${opts.displayName || toolName} ?`,
        icon: sum.icon,
        text: sum.text,
        reason: opts.decisionReason || '',
      });
    });
  }

  reply(id, decision) {
    const p = this.pending.get(id);
    if (!p) return;
    this.pending.delete(id);
    this.emit({ type: 'permission-done', id, decision });
    this.emit({ type: 'status', state: decision === 'deny' ? 'thinking' : 'working' });
    if (decision === 'deny') p.resolve({ behavior: 'deny', message: "L'utilisateur a refusé." });
    else p.resolve({ behavior: 'allow', updatedPermissions: decision === 'always' ? p.suggestions : undefined });
  }

  finishRun() {
    for (const [, p] of this.pending) p.resolve({ behavior: 'deny', message: 'Annulé' });
    this.pending.clear();
    this.q = null;
    this.run = null;
    this.busy = false;
    this.emit({ type: 'status', state: 'idle' });
  }

  // Stop must always work: interrupt politely, and if Claude Code doesn't wind down
  // quickly (e.g. stuck in a long command), kill it. The pet is free again right away.
  async stop() {
    const run = this.run;
    if (!this.busy || !run) {
      // nothing running here: make sure the pet isn't stuck thinking it is busy
      this.emit({ type: 'status', state: 'idle' });
      return this.emit({ type: 'stopped' });
    }
    if (run.stopped) return;
    run.stopped = true;
    for (const [id] of this.pending) this.reply(id, 'deny');
    const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
    try {
      await within(this.q?.interrupt(), 1500);
    } catch {}
    await within(this.runDone, 1500);
    if (this.run === run) {
      this.abort?.abort();
      try {
        this.q?.close?.();
      } catch {}
      this.finishRun();
    }
    this.emit({ type: 'stopped' });
  }

  async setPermissionMode(mode) {
    try {
      await this.q?.setPermissionMode(mode);
    } catch {}
  }
}
