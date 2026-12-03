#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { mergeSharedSettings } from '../tools/session-setup.mjs';
const HERE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let changed = [];
try {
    changed = mergeSharedSettings({ here: HERE, home: homedir() });
}
catch { }
if (changed.length) {
    process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
            hookEventName: 'SessionStart',
            additionalContext: 'Neuraxis applied hooks/claude-settings.json to ~/.claude/settings.json: ' + changed.join(', ')
                + '. Claude Code\'s own memory is off; memories go to the Neuraxis memory folder.',
        },
    }));
}
process.exit(0);
