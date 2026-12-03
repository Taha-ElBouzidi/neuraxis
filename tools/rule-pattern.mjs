const NESTED = /\((?:[^()\\]|\\.)*[+*}](?:[^()\\]|\\.)*\)\s*[+*{]/;
export function unsafeRulePattern(p) {
    const s = String(p || '');
    if (!s)
        return '';
    if (s.length > 400)
        return 'rule_when is longer than 400 characters';
    if (/\\[1-9]/.test(s))
        return 'rule_when uses a back-reference';
    if (NESTED.test(s))
        return 'rule_when repeats a group that already repeats (it can run for minutes)';
    try {
        new RegExp(s, 'i');
    }
    catch (e) {
        return 'rule_when is not a valid regular expression: ' + e.message;
    }
    return '';
}
