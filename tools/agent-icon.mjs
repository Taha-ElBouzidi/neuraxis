#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync, spawn } from 'node:child_process';
import { iconFor } from './agent-icon-template.mjs';
import { renderPNGs, ico } from './agent-icon-render.mjs';
import { menuPath, readSettings, findProfile, changeMenu, machineName, colorOf, ROBOT } from './agent-menu.mjs';
const BRAIN = dirname(dirname(fileURLToPath(import.meta.url)));
export const OUT = process.env.AGENT_ICON_DIR || join(BRAIN, '.agent-icons');
const FLEET = join(BRAIN, 'fleet', 'agent-icons');
const COLOURS_MEMORY = 'reference_agent_colours';
const HEX = /#[0-9A-Fa-f]{6}\b/g;
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function handDrawn(slug, name) {
    let list = [];
    try {
        list = JSON.parse(readFileSync(join(FLEET, 'index.json'), 'utf8'));
    }
    catch {
        return null;
    }
    const hit = list.find((a) => a.slug === slug) || list.find((a) => norm(a.name) === norm(name));
    if (!hit || !existsSync(join(FLEET, hit.slug + '.svg')))
        return null;
    const o = join(FLEET, hit.slug + '-outline.svg');
    return { ...hit, svg: readFileSync(join(FLEET, hit.slug + '.svg'), 'utf8'), outline: existsSync(o) ? readFileSync(o, 'utf8') : '' };
}
export function readColourList(read = () => brainClient(['read', COLOURS_MEMORY])) {
    const r = read();
    if (!r || !r.ok || !/\|\s*Agent\s*\|/.test(r.text))
        return null;
    const rows = [];
    for (const line of r.text.split(/\r?\n/)) {
        const m = /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*(#[0-9A-Fa-f]{6})/.exec(line);
        if (m)
            rows.push({ name: m[1].replace(/\s*\(.*\)\s*$/, ''), machine: m[2], colour: m[3].toUpperCase() });
    }
    return { rows, text: r.text };
}
function brainClient(args, input) {
    const r = spawnSync(process.execPath, [join(BRAIN, 'tools', 'brain-client.mjs'), ...args], { encoding: 'utf8', input, windowsHide: true, timeout: 60000 });
    return { ok: r.status === 0, text: String(r.stdout || ''), err: String(r.stderr || '') };
}
export function withRow(text, { name, machine, colour }) {
    const lines = text.split(/\r?\n/);
    let last = -1;
    lines.forEach((l, i) => { if (/^\|.*#[0-9A-Fa-f]{6}/.test(l))
        last = i; });
    if (last < 0)
        return null;
    lines.splice(last + 1, 0, `| ${name} | ${machine} | ${colour} |`);
    return lines.join(text.includes('\r\n') ? '\r\n' : '\n');
}
export function browsersToTry(env = process.env, home = homedir()) {
    if (env.AGENT_ICON_BROWSER)
        return [env.AGENT_ICON_BROWSER];
    const list = [''];
    for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'])
        if (existsSync(p))
            list.push(p);
    const pw = join(env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'ms-playwright');
    try {
        const dirs = readdirSync(pw).filter((d) => /^chromium-\d+$/.test(d)).sort((x, y) => Number(y.split('-')[1]) - Number(x.split('-')[1]));
        for (const d of dirs)
            for (const sub of ['chrome-win64', 'chrome-win']) {
                const f = join(pw, d, sub, 'chrome.exe');
                if (existsSync(f)) {
                    list.push(f);
                    break;
                }
            }
    }
    catch { }
    return [...new Set(list)];
}
export async function renderWithDeadline(svgs, ms) {
    let last;
    for (const browser of browsersToTry()) {
        try {
            return await renderOnce(svgs, ms, browser);
        }
        catch (e) {
            last = new Error((browser ? browser + ': ' : 'Edge: ') + e.message);
        }
    }
    throw last;
}
async function renderOnce(svgs, ms = Number(process.env.AGENT_ICON_RENDER_MS) || 90000, browser = '') {
    const tmp = join(OUT, 'render-' + process.pid + '-' + Date.now());
    mkdirSync(OUT, { recursive: true });
    writeFileSync(tmp + '.in.json', JSON.stringify(svgs));
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'render-child', tmp + '.in.json', tmp + '.out.json'], { windowsHide: true, stdio: 'ignore', env: { ...process.env, ...(browser ? { AGENT_ICON_BROWSER: browser } : {}) } });
    const ended = await new Promise((done) => {
        const t = setTimeout(() => done(false), ms);
        child.on('exit', (code) => { clearTimeout(t); done(code === 0); });
    });
    const clean = () => { for (const f of [tmp + '.in.json', tmp + '.out.json']) {
        try {
            rmSync(f, { force: true });
        }
        catch { }
    } };
    if (!ended) {
        try {
            child.kill();
        }
        catch { }
        const mark = 'agent-icons-' + child.pid + '-';
        if (process.platform === 'win32')
            spawnSync('powershell.exe', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${mark}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { windowsHide: true, timeout: 30000 });
        else
            spawnSync('pkill', ['-f', mark], { timeout: 10000 });
        clean();
        throw new Error(`the browser did not finish drawing within ${Math.round(ms / 1000)} s (stopped)`);
    }
    let out;
    try {
        out = JSON.parse(readFileSync(tmp + '.out.json', 'utf8'));
    }
    catch {
        clean();
        throw new Error('the drawing process ended without its pictures');
    }
    clean();
    if (out.error)
        throw new Error(out.error);
    return Object.fromEntries(Object.entries(out).map(([k, bySize]) => [k, Object.fromEntries(Object.entries(bySize).map(([s, b]) => [s, Buffer.from(b, 'base64')]))]));
}
const tabColours = () => { try {
    return (readSettings(menuPath()).s?.profiles?.list || []).map((p) => p.tabColor).filter((c) => /^#[0-9a-f]{6}$/i.test(c || ''));
}
catch {
    return [];
} };
export async function make({ slug, name, job = '', colour, kind, symbol, list = undefined, render = renderWithDeadline }) {
    if (!/^[a-z0-9-]+$/.test(slug || '') || !name)
        throw new Error('give a slug (a-z, 0-9, -) and --name');
    for (const d of ['svg', 'png', 'ico'])
        mkdirSync(join(OUT, d), { recursive: true });
    const cl = list === undefined ? readColourList() : list;
    const hand = handDrawn(slug, name);
    const row = cl && (cl.rows.find((r) => norm(r.name) === norm(name)) || (hand && cl.rows.find((r) => norm(r.name) === norm(hand.name))));
    let svgs, out;
    if (hand) {
        svgs = { [slug]: hand.svg };
        if (hand.outline)
            svgs[slug + '-outline'] = hand.outline;
        out = { slug, colour: (row && row.colour) || hand.colour, source: 'hand-drawn', kind: '', symbol: '', icon: hand.outline ? slug + '-outline' : slug };
    }
    else {
        const taken = [...new Set([...(cl ? cl.rows.map((r) => r.colour) : []), ...tabColours()].map((c) => c.toUpperCase()))];
        const i = iconFor({ name, job, colour: colour || (row && row.colour), kind, symbol, taken });
        svgs = { [slug]: i.svg, [slug + '-outline']: i.svgOutline };
        out = { slug, colour: String(i.colour).toUpperCase(), source: 'generated', kind: i.kind, symbol: i.symbol, icon: slug + '-outline' };
    }
    for (const [k, svg] of Object.entries(svgs))
        writeFileSync(join(OUT, 'svg', k + '.svg'), svg);
    const png = await render(svgs);
    for (const [k, bySize] of Object.entries(png)) {
        for (const [s, b] of Object.entries(bySize))
            writeFileSync(join(OUT, 'png', `${k}-${s}.png`), b);
        writeFileSync(join(OUT, 'ico', k + '.ico'), ico(bySize));
    }
    out.files = { ico: join(OUT, 'ico', out.icon + '.ico'), svg: join(OUT, 'svg', slug + '.svg'), png256: join(OUT, 'png', slug + '-256.png') };
    out.hadRow = !!row;
    return out;
}
const isFile = (icon) => /\.(ico|png|svg)$/i.test(String(icon || ''));
export function setProfile({ slug, name, icon, colour, file = menuPath(), machine = machineName() }) {
    return changeMenu(file, (s) => {
        const p = findProfile(s, { machine, slug, name });
        if (!p)
            return { changed: false, what: 'no terminal profile for this agent on this machine' };
        const ours = (f) => String(f).replace(/\\/g, '/').toLowerCase().startsWith(OUT.replace(/\\/g, '/').toLowerCase());
        if (isFile(p.icon) && existsSync(p.icon) && p.icon !== icon && !ours(p.icon))
            return { changed: false, what: 'kept the icon file already set by hand' };
        let what = [];
        if (p.icon !== icon) {
            p.icon = icon;
            what.push('icon');
        }
        const auto = !p.tabColor || p.tabColor.toUpperCase() === colorOf(name).toUpperCase();
        if (auto && colour && p.tabColor !== colour) {
            p.tabColor = colour;
            what.push('tab colour');
        }
        return { changed: what.length > 0, what: what.length ? 'set ' + what.join(' and ') : 'already set' };
    });
}
function failMark(slug) { return join(OUT, 'failed-' + slug); }
export function recentlyFailed(slug, now = Date.now()) {
    try {
        return now - statSync(failMark(slug)).mtimeMs < 24 * 3600 * 1000;
    }
    catch {
        return false;
    }
}
export async function apply({ slug, name, job = '', machine = machineName(), menu = menuPath() }) {
    const res = { ok: true, slug, name };
    let m;
    try {
        m = await make({ slug, name, job });
    }
    catch (e) {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(failMark(slug), new Date().toISOString() + ' ' + e.message + '\n');
        return { ok: false, slug, why: 'the icon could not be made, the profile keeps its emoji: ' + e.message };
    }
    Object.assign(res, { colour: m.colour, source: m.source, kind: m.kind, symbol: m.symbol, files: m.files });
    try {
        res.profile = setProfile({ slug, name, icon: m.files.ico, colour: m.colour, file: menu, machine });
    }
    catch (e) {
        res.profile = { changed: false, what: 'settings not changed: ' + e.message };
    }
    if (m.hadRow)
        res.colourRow = 'present';
    else {
        const cl = readColourList();
        const text = cl && withRow(cl.text, { name, machine, colour: m.colour });
        if (!text)
            res.colourRow = 'skipped: no colour list in this brain';
        else {
            const tmp = join(OUT, 'colours-' + slug + '.md');
            writeFileSync(tmp, text);
            const w = brainClient(['write', COLOURS_MEMORY, '--file', tmp]);
            res.colourRow = w.ok ? 'added' : 'not added: ' + (w.err || w.text).trim().slice(0, 160);
        }
    }
    return res;
}
async function main() {
    const [cmd, slug, ...rest] = process.argv.slice(2);
    if (cmd === 'render-child') {
        try {
            const png = await renderPNGs(JSON.parse(readFileSync(slug, 'utf8')));
            writeFileSync(rest[0], JSON.stringify(Object.fromEntries(Object.entries(png).map(([k, b]) => [k, Object.fromEntries(Object.entries(b).map(([sz, buf]) => [sz, Buffer.from(buf).toString('base64')]))]))));
            process.exit(0);
        }
        catch (e) {
            writeFileSync(rest[0], JSON.stringify({ error: String(e.message || e).slice(0, 300) }));
            process.exit(0);
        }
    }
    const opt = (k) => { const i = rest.indexOf('--' + k); return i >= 0 ? rest[i + 1] : undefined; };
    if (cmd === 'make') {
        const r = await make({ slug, name: opt('name'), job: opt('job') || '', colour: opt('colour'), kind: opt('kind'), symbol: opt('symbol') }).then((x) => ({ ok: true, ...x }), (e) => ({ ok: false, why: e.message }));
        console.log(JSON.stringify(r, null, 1));
        process.exit(r.ok ? 0 : 1);
    }
    if (cmd === 'apply') {
        const r = await apply({ slug, name: opt('name'), job: opt('job') || '' });
        console.log(JSON.stringify(r, null, 1));
        process.exit(r.ok ? 0 : 1);
    }
    console.error('usage: node tools/agent-icon.mjs make|apply <slug> --name "<Name>" [--job ..] [--colour #hex] [--kind ..] [--symbol ..] | sync');
    process.exit(2);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
    main();
void copyFileSync;
void ROBOT;
