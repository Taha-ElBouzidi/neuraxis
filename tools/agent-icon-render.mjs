import { spawn } from 'node:child_process';
import { existsSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const CANDIDATES = [process.env.AGENT_ICON_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function renderPNGs(svgs, sizes = [256, 48, 32, 16]) {
    const browser = CANDIDATES.find((p) => existsSync(p));
    if (!browser)
        throw new Error('no Edge or Chrome found; set AGENT_ICON_BROWSER to its path');
    const keys = Object.keys(svgs), cells = [];
    let html = '<!doctype html><html><body style="margin:0;background:transparent">';
    keys.forEach((k, i) => sizes.forEach((s, j) => { const x = j * 270, y = i * 270; cells.push({ k, s, x, y }); html += `<img src="data:image/svg+xml;base64,${Buffer.from(svgs[k]).toString('base64')}" style="position:absolute;left:${x}px;top:${y}px;width:${s}px;height:${s}px">`; }));
    const page = join(tmpdir(), `agent-icons-${process.pid}-${Date.now()}.html`), prof = page + '.profile';
    writeFileSync(page, html + '</body></html>');
    const port = 9300 + Math.floor(Math.random() * 400);
    const proc = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
    let ws;
    try {
        for (let i = 0; i < 60 && !ws; i++) {
            await sleep(250);
            try {
                const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page');
                if (t)
                    ws = new WebSocket(t.webSocketDebuggerUrl);
            }
            catch { }
        }
        if (!ws)
            throw new Error('the browser did not start');
        await new Promise((r) => ws.addEventListener('open', r));
        let id = 0;
        const pending = new Map();
        ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) {
            pending.get(d.id)(d);
            pending.delete(d.id);
        } });
        const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
        await send('Emulation.setDeviceMetricsOverride', { width: sizes.length * 270, height: keys.length * 270, deviceScaleFactor: 1, mobile: false });
        await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
        await send('Page.navigate', { url: 'file:///' + page.replace(/\\/g, '/') });
        await sleep(1200);
        const out = {};
        for (const c of cells) {
            const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: c.x, y: c.y, width: c.s, height: c.s, scale: 1 }, captureBeyondViewport: true });
            (out[c.k] ||= {})[c.s] = Buffer.from(r.result.data, 'base64');
        }
        return out;
    }
    finally {
        try {
            ws && ws.close();
        }
        catch { }
        proc.kill();
        await sleep(600);
        try {
            rmSync(prof, { recursive: true, force: true });
        }
        catch { }
        try {
            rmSync(page, { force: true });
        }
        catch { }
    }
}
export function ico(pngBySize) {
    const imgs = Object.entries(pngBySize).map(([s, b]) => [+s, b]).sort((a, b) => a[0] - b[0]);
    const head = Buffer.alloc(6);
    head.writeUInt16LE(0, 0);
    head.writeUInt16LE(1, 2);
    head.writeUInt16LE(imgs.length, 4);
    let off = 6 + 16 * imgs.length;
    const dirs = [];
    for (const [s, b] of imgs) {
        const e = Buffer.alloc(16);
        e.writeUInt8(s >= 256 ? 0 : s, 0);
        e.writeUInt8(s >= 256 ? 0 : s, 1);
        e.writeUInt16LE(1, 4);
        e.writeUInt16LE(32, 6);
        e.writeUInt32LE(b.length, 8);
        e.writeUInt32LE(off, 12);
        off += b.length;
        dirs.push(e);
    }
    return Buffer.concat([head, ...dirs, ...imgs.map(([, b]) => b)]);
}
