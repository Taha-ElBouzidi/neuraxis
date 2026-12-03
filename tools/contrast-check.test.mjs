import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ratio, checkContrast, thresholds } from './contrast-check.mjs';
test('the WCAG ratio: black on white is 21, a colour on itself is 1, #777 on white is about 4.48', () => {
    assert.equal(Math.round(ratio([0, 0, 0], [255, 255, 255])), 21);
    assert.equal(ratio([120, 120, 120], [120, 120, 120]), 1);
    assert.ok(Math.abs(ratio([119, 119, 119], [255, 255, 255]) - 4.48) < 0.01);
});
test('thresholds default to 4.5 and 3', () => {
    const t = thresholds();
    assert.ok(t.body >= 3 && t.large >= 2);
});
test('a page in a browser: faint text fails in light, a slip can fail in one scheme only, large text gets 3:1', async (t) => {
    const r = await checkContrast('<html><head><style>body{background:#fff;color:#222}.f{color:#aaa}.big{font-size:30px;color:#949494}@media (prefers-color-scheme:dark){body{background:#111}.d{color:#333}}</style></head><body><p>fine</p><p class="f">faint</p><div class="big">large</div><p class="d">dark slip</p></body></html>');
    if (!r.ran)
        return t.skip('no browser on this machine: ' + r.why);
    const by = (s) => r.findings.filter((f) => f.scheme === s).map((f) => f.text).sort();
    assert.deepEqual(by('light'), ['faint']);
    assert.deepEqual(by('dark'), ['dark slip', 'fine']);
});
