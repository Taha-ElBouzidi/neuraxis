import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
const dirOf = (brain) => join(brain, '.pending-memory');
const ID_RE = /^[a-z0-9_]+--[A-Za-z0-9-]+--\d{13}$/;
export function savePending(brain, { slug, text, machine, by = {} }) {
    mkdirSync(dirOf(brain), { recursive: true });
    const id = slug + '--' + String(machine || 'unknown').replace(/[^A-Za-z0-9-]/g, '-') + '--' + Date.now();
    writeFileSync(join(dirOf(brain), id + '.md'), text, 'utf8');
    writeFileSync(join(dirOf(brain), id + '.json'), JSON.stringify({ id, slug, machine, by, at: new Date().toISOString() }, null, 2));
    return id;
}
export function listPending(brain) {
    if (!existsSync(dirOf(brain)))
        return [];
    return readdirSync(dirOf(brain)).filter((f) => f.endsWith('.json')).map((f) => {
        try {
            return JSON.parse(readFileSync(join(dirOf(brain), f), 'utf8'));
        }
        catch {
            return null;
        }
    }).filter(Boolean).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
export function readPending(brain, id) {
    if (!ID_RE.test(String(id)))
        return null;
    const f = join(dirOf(brain), id + '.md');
    if (!existsSync(f))
        return null;
    let meta = {};
    try {
        meta = JSON.parse(readFileSync(join(dirOf(brain), id + '.json'), 'utf8'));
    }
    catch { }
    return { ...meta, id, text: readFileSync(f, 'utf8') };
}
export function removePending(brain, id) {
    if (!ID_RE.test(String(id)))
        return false;
    let gone = false;
    for (const ext of ['.md', '.json']) {
        const f = join(dirOf(brain), id + ext);
        if (existsSync(f)) {
            unlinkSync(f);
            gone = true;
        }
    }
    return gone;
}
export function firstWriter(brain, slug) {
    try {
        const want = '"slug":"' + slug + '"';
        for (const l of readFileSync(join(brain, 'provenance', 'ledger.jsonl'), 'utf8').split('\n')) {
            if (!l.includes(want))
                continue;
            try {
                const r = JSON.parse(l);
                if (r.slug === slug && r.machine)
                    return String(r.machine);
            }
            catch { }
        }
    }
    catch { }
    return '';
}
let writersCache = { mtime: 0, size: 0, map: new Map() };
export function writerMap(brain) {
    try {
        const f = join(brain, 'provenance', 'ledger.jsonl');
        const st = statSync(f);
        if (st.mtimeMs === writersCache.mtime && st.size === writersCache.size)
            return writersCache.map;
        const map = new Map();
        for (const l of readFileSync(f, 'utf8').split('\n')) {
            const m = /"slug":"([^"]+)"/.exec(l);
            if (!m || map.has(m[1]))
                continue;
            const mm = /"machine":"([^"]+)"/.exec(l);
            if (mm)
                map.set(m[1], mm[1]);
        }
        writersCache = { mtime: st.mtimeMs, size: st.size, map };
        return map;
    }
    catch {
        return writersCache.map;
    }
}
