// Writes each Clawd session as a readable Markdown file in the sessions folder.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { t } = createRequire(import.meta.url)('./i18n.js');

const pad = (n) => String(n).padStart(2, '0');
const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const time = (d, sep = ':') => `${pad(d.getHours())}${sep}${pad(d.getMinutes())}`;
const slug = (s) => s.replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 40).trim();
const firstLine = (s) => String(s ?? '').trim().split('\n')[0].slice(0, 100);

export class Transcript {
  constructor(getSettings) {
    this.getSettings = getSettings;
    this.file = null;
    this.text = '';
    this.clawdHeader = false;
  }

  write(s) {
    if (this.file) fs.appendFileSync(this.file, s);
  }

  start(prompt) {
    const s = this.getSettings();
    const now = new Date();
    fs.mkdirSync(s.sessionsDir, { recursive: true });
    this.file = path.join(s.sessionsDir, `${day(now)}_${time(now, 'h')} - ${slug(prompt) || 'session'}.md`);
    fs.writeFileSync(
      this.file,
      `# ${t('tr.title')} — ${day(now)} ${time(now)}\n\n- ${t('tr.folder')}: \`${s.cwd}\`\n- ${t('tr.model')}: ${s.model} (effort ${s.effort})\n`,
    );
  }

  clawd() {
    if (this.clawdHeader) return;
    this.clawdHeader = true;
    this.write('\n### Clawd\n\n');
  }

  handle(ev) {
    try {
      switch (ev.type) {
        case 'session':
          this.file = null;
          break;
        case 'user':
          if (!this.file) this.start(ev.text);
          this.clawdHeader = false;
          this.write(`\n## ${time(new Date())} · ${t('tr.you')}\n\n${ev.text}\n`);
          break;
        case 'text-start':
          this.text = '';
          break;
        case 'text':
          this.text += ev.delta;
          break;
        case 'text-end':
          if (!this.text.trim()) break;
          this.clawd();
          this.write(`${this.text.trim()}\n\n`);
          break;
        case 'tool':
          this.clawd();
          this.write(`- \`${ev.icon} ${ev.text.replace(/`/g, "'")}\`\n`);
          break;
        case 'tool-result':
          if (ev.isError) this.write(`  - ✗ ${firstLine(ev.text)}\n`);
          break;
        case 'permission-done':
          if (ev.decision === 'deny') this.write(`  - ✗ ${t('tr.denied')}\n`);
          break;
        case 'result':
          this.write(`\n_${ev.ok ? '✓' : '✗'} ${(ev.durationMs / 1000).toFixed(1)} s · ${t('log.turns', { n: ev.turns })}_\n`);
          if (!ev.ok && ev.text) this.write(`\n> ${firstLine(ev.text)}\n`);
          break;
        case 'error':
          this.write(`\n> ✗ ${firstLine(ev.message)}\n`);
          break;
      }
    } catch (err) {
      console.error(`transcript: ${err.message}`);
    }
  }
}
