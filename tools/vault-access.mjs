export const OWN_SECRET_PREFIX = 'wa_bridge_token_';
export const ownSecretName = (machine) => OWN_SECRET_PREFIX + String(machine || '');
const SECRET_NAME = /^[A-Za-z0-9_.-]+$/;
export function readList(meta) {
    const r = Array.isArray(meta && meta.read) ? meta.read : [];
    return [...new Set(r.filter((n) => typeof n === 'string' && SECRET_NAME.test(n) && !/[*?]/.test(n)))];
}
const getName = (path) => { try {
    return decodeURIComponent(path.slice('/vault/get/'.length));
}
catch {
    return '';
} };
export function vaultAccess(caller, method, path) {
    if (!path.startsWith('/vault/'))
        return 'allow';
    if (caller.scope === 'full')
        return 'allow';
    if (method === 'GET' && caller.name && path === '/vault/get/' + ownSecretName(caller.name))
        return 'allow';
    const granted = readList(caller);
    if (method === 'GET' && path.startsWith('/vault/get/') && granted.includes(getName(path)))
        return 'allow';
    if (caller.store === true) {
        if (method === 'POST' && path.startsWith('/vault/set/'))
            return 'store';
        if (method === 'GET' && path === '/vault/list')
            return 'own-list';
    }
    if (method === 'GET' && path === '/vault/list' && granted.length)
        return 'own-list';
    return 'deny';
}
export function listFor(entries, caller) {
    const granted = readList(caller);
    const own = caller.store === true ? ownEntries(entries, caller.name) : [];
    return entries.filter((e) => own.includes(e) || granted.includes(e.name));
}
const NEW_ONLY_PREFIXES = ['contact', 'reference', 'project'];
export const PROTECTED_PREFIXES = ['feedback', 'user'];
export const hasRuleKey = (head) => /^s*rule(_when)?s*:/m.test(String(head || ''));
export function memoryAccess(caller, { method, slug, exists, force, head = '', writtenBy = '', appended = false }) {
    if (caller && caller.scope === 'full')
        return 'allow';
    if (method === 'DELETE' && force)
        return 'a delete with force needs a full token: remove the links first';
    if (method !== 'DELETE' && (PROTECTED_PREFIXES.includes(String(slug || '').split('_')[0]) || hasRuleKey(head)))
        return 'queue';
    if (caller && caller.memoryWrites === 'append') {
        if (method === 'DELETE')
            return 'this token never deletes';
        if (exists && !appended)
            return 'this token may only add to the end of a memory, never change its text';
    }
    if (caller && caller.memoryWrites === 'own' && exists && writtenBy && writtenBy !== caller.name)
        return 'this token may change only memories its own machine created; ' + slug + ' was written by ' + writtenBy;
    if (caller && caller.memoryWrites === 'new-only') {
        if (method === 'DELETE')
            return 'this token may only add new memories, never delete one';
        if (exists)
            return 'this token may only add new memories, never change one';
        if (!NEW_ONLY_PREFIXES.includes(String(slug || '').split('_')[0]))
            return 'this token may only add new ' + NEW_ONLY_PREFIXES.join(', ') + ' memories';
    }
    return 'allow';
}
export function mayReplace(caller, body) {
    return caller.scope === 'full' && body.replace === true;
}
export function ownEntries(entries, callerName) {
    const mark = '(stored by ' + callerName + ' ';
    return entries.filter((e) => String(e.note || '').includes(mark));
}
export const OUTLOOK_READ = new Set(['help', 'accounts', 'folders', 'list', 'search', 'read', 'contacts', 'calendars', 'events']);
export function outlookList(meta) {
    const r = Array.isArray(meta && meta.outlook) ? meta.outlook : [];
    return [...new Set(r.filter((a) => typeof a === 'string' && /^[^@\s]+@[^@\s]+$/.test(a)).map((a) => a.toLowerCase()))];
}
export function outlookAccess(caller, command, account) {
    if (caller && caller.scope === 'full')
        return 'allow';
    const cmd = String(command || '');
    if (cmd === 'help')
        return 'allow';
    if (!OUTLOOK_READ.has(cmd))
        return 'only a full token may ' + cmd + '; another machine reads mail only';
    const granted = outlookList(caller);
    if (!granted.length)
        return 'no mail account is granted to this machine (the main assistant grants one on the person\u2019s word)';
    if (cmd === 'accounts')
        return 'allow';
    const a = String(account || '').toLowerCase();
    if (!a)
        return 'name the account with -Account: this machine may read ' + granted.join(', ');
    if (!granted.some((g) => g === a || g.split('@')[0] === a || g.startsWith(a)))
        return 'this machine may read ' + granted.join(', ') + ' only';
    return 'allow';
}
