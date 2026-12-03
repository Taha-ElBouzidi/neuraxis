import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { grepMemories, memoryManual } from './memory-grep.mjs';
test('plain case-insensitive search: slug and matching lines, capped, never a pattern', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grep-'));
    const mem = join(dir, 'memory');
    mkdirSync(mem);
    writeFileSync(join(mem, 'reference_a.md'), 'line one\nThe Router address is 192.168.11.1\nnothing\nrouter again\nrouter thrice\nrouter four\n');
    writeFileSync(join(mem, 'reference_b.md'), 'no match here\n');
    writeFileSync(join(mem, 'reference_c.md'), 'a ROUTER too\n');
    writeFileSync(join(mem, 'MEMORY.md'), 'router in the generated router file\n');
    const r = await grepMemories(mem, 'router');
    assert.deepEqual(r.matches.map((m) => m.slug), ['reference_a', 'reference_c']);
    assert.equal(r.matches[0].lines.length, 3, 'three lines per memory at most');
    assert.equal(r.matches[0].lines[0].n, 2);
    const one = await grepMemories(mem, 'router', { limit: 1 });
    assert.equal(one.matches.length, 1);
    assert.equal(one.total, 2);
    assert.equal(one.capped, true);
    assert.equal((await grepMemories(mem, '.*')).total, 0, 'a pattern is plain text');
    assert.ok((await grepMemories(mem, 'x')).error);
    rmSync(dir, { recursive: true, force: true });
});
test('a long line is cut around the match', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grep-'));
    writeFileSync(join(dir, 'reference_long.md'), 'x'.repeat(1000) + ' needle ' + 'y'.repeat(1000) + '\n');
    const l = (await grepMemories(dir, 'needle')).matches[0].lines[0].text;
    assert.ok(l.includes('needle') && l.length <= 246, l.length);
    rmSync(dir, { recursive: true, force: true });
});
test('the manual is the "## Writing a memory" section of CLAUDE.md', () => {
    const dir = mkdtempSync(join(tmpdir(), 'man-'));
    writeFileSync(join(dir, 'CLAUDE.md'), '# Brain\n\n## Tiers\nt\n\n## Writing a memory\n\nOne fact.\n\n## Layout\nl\n');
    assert.equal(memoryManual(dir), '## Writing a memory\n\nOne fact.\n');
    assert.equal(memoryManual(join(dir, 'nope')), '');
    rmSync(dir, { recursive: true, force: true });
});
test('the scan lets other work run while it reads, and stops at its time cap', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const d = mkdtempSync(join(tmpdir(), 'grep-yield-'));
    for (let i = 0; i < 400; i++)
        writeFileSync(join(d, `reference_m${i}.md`), 'common word here\n'.repeat(50));
    let ticks = 0;
    const t = setInterval(() => { ticks++; }, 1);
    const r = await grepMemories(d, 'common');
    clearInterval(t);
    assert.equal(r.total, 400);
    assert.ok(ticks > 0, 'a timer ran during the scan, so the event loop was not held');
    const cut = await grepMemories(d, 'common', { maxMs: 0 });
    assert.equal(cut.timedOut, true);
    assert.ok(cut.scanned < 400);
});
