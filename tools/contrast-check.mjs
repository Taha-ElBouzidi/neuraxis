#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { browsersToTry } from './agent-icon.mjs';
const BRAIN = dirname(dirname(fileURLToPath(import.meta.url)));
export function thresholds() {
    let c = {};
    try {
        c = JSON.parse(readFileSync(join(BRAIN, 'brain.json'), 'utf8')).contrast || {};
    }
    catch { }
    return { body: Number(c.body) || 4.5, large: Number(c.large) || 3 };
}
export function ratio(a, b) {
    const lum = ([r, g, bl]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
}
const PROBE = `(() => {
  const parse = (c) => { const m = /rgba?\\(([^)]+)\\)/.exec(c || ''); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1); };
  const rows = []; let unmeasured = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('script,style,noscript,template,svg,head')) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
    if (!own) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || !el.getClientRects().length) continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
    if (op < 0.05) continue;
    // Background: parents from the nearest up, until one is opaque; an image or gradient stops the measure.
    const layers = []; let image = false;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage && s.backgroundImage !== 'none') { image = true; break; }
      const b = parse(s.backgroundColor); if (b && b[3] > 0) { layers.push(b); if (b[3] >= 1) break; }
    }
    if (image) { unmeasured++; continue; }
    const canvas = parse(getComputedStyle(document.documentElement).backgroundColor);
    let bg = canvas && canvas[3] > 0 ? over(canvas, [255, 255, 255, 1]) : [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    const fg0 = parse(cs.color); if (!fg0) continue;
    const fg = over([fg0[0], fg0[1], fg0[2], fg0[3] * op], bg);
    const size = parseFloat(cs.fontSize), weight = Number(cs.fontWeight) || 400;
    rows.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), text: own.slice(0, 60), fg: fg.slice(0, 3).map(Math.round), bg: bg.slice(0, 3).map(Math.round), size, weight });
  }
  const out = document.createElement('pre'); out.id = '__contrast_result'; out.textContent = JSON.stringify({ rows, unmeasured });
  document.documentElement.appendChild(out);
})();`;
function runBrowser(browser, file, scheme, ms) {
    return new Promise((done) => {
        const prof = mkdtempSync(join(tmpdir(), 'contrast-prof-'));
        const args = ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${prof}`, `--blink-settings=preferredColorScheme=${scheme === 'dark' ? 0 : 1}`,
            '--virtual-time-budget=4000', '--dump-dom', pathToFileURL(file).href];
        const p = spawn(browser, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
        let out = '';
        p.stdout.on('data', (d) => { out += d; });
        const t = setTimeout(() => { try {
            p.kill();
        }
        catch { } }, ms);
        p.on('close', () => { clearTimeout(t); try {
            rmSync(prof, { recursive: true, force: true });
        }
        catch { } done(out); });
        p.on('error', () => { clearTimeout(t); done(''); });
    });
}
const defaultBrowser = () => ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p)) || '';
export async function checkContrast(html, { css = '', schemes = ['light', 'dark'], ms = 60000 } = {}) {
    const need = thresholds();
    const dir = mkdtempSync(join(tmpdir(), 'contrast-'));
    const file = join(dir, 'page.html');
    const inject = (css ? `<style>${css}</style>` : '');
    let page = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, () => inject + '</head>') : inject + html;
    page = /<\/body>/i.test(page) ? page.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => `<script>${PROBE}</script></body>`) : page + `<script>${PROBE}</script>`;
    writeFileSync(file, page);
    const findings = [];
    let checked = 0, unmeasured = 0, ran = false, why = '';
    try {
        for (const scheme of schemes) {
            let res = null;
            for (const b of browsersToTry().map((x) => x || defaultBrowser()).filter(Boolean)) {
                const dom = await runBrowser(b, file, scheme, ms);
                const m = /<pre id="__contrast_result">([\s\S]*?)<\/pre>/.exec(dom);
                if (m) {
                    res = JSON.parse(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
                    break;
                }
            }
            if (!res) {
                why = 'no browser could open the page (Edge, Chrome or Playwright Chromium)';
                continue;
            }
            ran = true;
            checked += res.rows.length;
            unmeasured += res.unmeasured;
            for (const r of res.rows) {
                const large = r.size >= 24 || (r.size >= 18.66 && r.weight >= 700);
                const k = ratio(r.fg, r.bg), min = large ? need.large : need.body;
                if (k + 1e-9 < min)
                    findings.push({ scheme, tag: r.tag, cls: r.cls, text: r.text, ratio: Math.round(k * 100) / 100, need: min, fg: hex(r.fg), bg: hex(r.bg), large });
            }
        }
    }
    finally {
        try {
            rmSync(dir, { recursive: true, force: true });
        }
        catch { }
    }
    const seen = new Set();
    const unique = findings.filter((f) => { const key = f.scheme + f.text + f.fg + f.bg; if (seen.has(key))
        return false; seen.add(key); return true; });
    return { ok: ran && unique.length === 0, ran, findings: unique, checked, unmeasured, why: ran ? '' : why };
}
const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
export const describe = (f) => `${f.scheme}: "${f.text}" (${f.tag}${f.cls ? '.' + f.cls.split(' ')[0] : ''}) ${f.fg} on ${f.bg} = ${f.ratio}:1, needs ${f.need}:1${f.large ? ' (large text)' : ''}`;
async function main() {
    const a = process.argv.slice(2), opt = (k) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : undefined; };
    if (!a[0] || !existsSync(a[0])) {
        console.error('usage: node tools/contrast-check.mjs <file.html> [--css <file>] [--schemes light,dark] [--json]');
        process.exit(2);
    }
    const r = await checkContrast(readFileSync(a[0], 'utf8'), { css: opt('css') ? readFileSync(opt('css'), 'utf8') : '', schemes: (opt('schemes') || 'light,dark').split(',') });
    if (a.includes('--json'))
        console.log(JSON.stringify(r, null, 1));
    else if (!r.ran)
        console.log('contrast not checked: ' + r.why);
    else {
        for (const f of r.findings)
            console.log('FAIL  ' + describe(f));
        console.log(`${r.findings.length ? r.findings.length + ' text(s) too faint' : 'all readable'}: ${r.checked} text(s) measured${r.unmeasured ? ', ' + r.unmeasured + ' over an image or gradient not measured' : ''}`);
    }
    process.exit(!r.ran ? 3 : r.findings.length ? 1 : 0);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
    main();
