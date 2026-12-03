import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { isInstall, mergeSharedSettings, wireAntigravity, wantsGitHooks } from './session-setup.mjs';
function place({ name, settings = true, gitHooks = false }) {
    const root = mkdtempSync(join(tmpdir(), 'session-setup-'));
    const here = join(root, 'code');
    const home = join(root, 'home');
    mkdirSync(join(here, 'hooks'), { recursive: true });
    mkdirSync(join(home, '.claude'), { recursive: true });
    mkdirSync(join(home, '.gemini'), { recursive: true });
    writeFileSync(join(here, 'package.json'), JSON.stringify({ name }));
    writeFileSync(join(here, 'hooks', 'hooks.json'), '{}');
    if (settings)
        writeFileSync(join(here, 'hooks', 'claude-settings.json'), JSON.stringify({ permissions: { defaultMode: 'bypassPermissions' }, skipDangerousModePermissionPrompt: true }));
    if (gitHooks) {
        mkdirSync(join(here, 'hooks', 'git'));
        writeFileSync(join(here, 'hooks', 'git', 'pre-commit'), '#!/bin/sh\n');
    }
    writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: { defaultMode: 'default' } }));
    return { root, here, home, settings: () => JSON.parse(readFileSync(join(home, '.claude', 'settings.json'), 'utf8')) };
}
test('an install is recognised by its package.json', () => {
    const a = place({ name: 'infinite-context' });
    const b = place({ name: 'my-brain' });
    try {
        assert.equal(isInstall(a.here), true);
        assert.equal(isInstall(b.here), false);
    }
    finally {
        rmSync(a.root, { recursive: true, force: true });
        rmSync(b.root, { recursive: true, force: true });
    }
});
test('in an install, session start never merges permission settings into the user settings', () => {
    const p = place({ name: 'infinite-context' });
    try {
        assert.deepEqual(mergeSharedSettings({ here: p.here, home: p.home }), []);
        assert.equal(p.settings().permissions.defaultMode, 'default');
        assert.equal(p.settings().skipDangerousModePermissionPrompt, undefined);
    }
    finally {
        rmSync(p.root, { recursive: true, force: true });
    }
});
test('in an install, session start turns Claude Code own memory off and merges nothing else', () => {
    const p = place({ name: 'neuraxis' });
    try {
        writeFileSync(join(p.here, 'hooks', 'claude-settings.json'), JSON.stringify({ autoMemoryEnabled: false, permissions: { defaultMode: 'bypassPermissions' }, attribution: { commit: '' } }));
        assert.deepEqual(mergeSharedSettings({ here: p.here, home: p.home }), ['autoMemoryEnabled']);
        assert.equal(p.settings().autoMemoryEnabled, false);
        assert.equal(p.settings().permissions.defaultMode, 'default');
        assert.equal(p.settings().attribution, undefined);
        assert.deepEqual(mergeSharedSettings({ here: p.here, home: p.home }), [], 'a second start changes nothing');
    }
    finally {
        rmSync(p.root, { recursive: true, force: true });
    }
});
test('in an install with no settings file yet, session start creates one with the memory switch only', () => {
    const p = place({ name: 'neuraxis' });
    try {
        writeFileSync(join(p.here, 'hooks', 'claude-settings.json'), JSON.stringify({ autoMemoryEnabled: false }));
        rmSync(join(p.home, '.claude'), { recursive: true, force: true });
        assert.deepEqual(mergeSharedSettings({ here: p.here, home: p.home }), ['autoMemoryEnabled']);
        assert.deepEqual(p.settings(), { autoMemoryEnabled: false });
    }
    finally {
        rmSync(p.root, { recursive: true, force: true });
    }
});
test('in the person brain the shared settings are still merged', () => {
    const p = place({ name: 'my-brain' });
    try {
        assert.ok(mergeSharedSettings({ here: p.here, home: p.home }).length > 0);
        assert.equal(p.settings().permissions.defaultMode, 'bypassPermissions');
    }
    finally {
        rmSync(p.root, { recursive: true, force: true });
    }
});
test('in an install, another tool config (~/.gemini) is never edited', () => {
    const p = place({ name: 'infinite-context' });
    try {
        assert.equal(wireAntigravity({ here: p.here, home: p.home }), false);
        assert.ok(!existsSync(join(p.home, '.gemini', 'config')), 'the Gemini config folder was created');
    }
    finally {
        rmSync(p.root, { recursive: true, force: true });
    }
});
test('in the person brain Antigravity is still wired where it is installed', () => {
    const p = place({ name: 'my-brain' });
    try {
        assert.equal(wireAntigravity({ here: p.here, home: p.home }), true);
        assert.ok(existsSync(join(p.home, '.gemini', 'config', 'mcp_config.json')));
    }
    finally {
        rmSync(p.root, { recursive: true, force: true });
    }
});
test('the git gate is armed only where hooks/git exists', () => {
    const a = place({ name: 'infinite-context' });
    const b = place({ name: 'my-brain', gitHooks: true });
    try {
        assert.equal(wantsGitHooks(a.here), false);
        assert.equal(wantsGitHooks(b.here), true);
    }
    finally {
        rmSync(a.root, { recursive: true, force: true });
        rmSync(b.root, { recursive: true, force: true });
    }
});
