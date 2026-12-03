export const KINDS = ['moon', 'planet', 'ring', 'sun', 'star', 'comet', 'pulsar', 'coins', 'crystal', 'satellite', 'rocket', 'cluster'];
export const SYMBOLS = ['wrench', 'code', 'letter', 'heart', 'dollar', 'book', 'gear', 'film', 'blocks', 'compass', 'level', 'panel', 'chart', 'chat', 'shield', 'search'];
const WORDS = [
    [/dev|code|engineer|build|tech/i, 'code'], [/mail|inbox|post|router|message/i, 'letter'], [/health|fitness|medic|care/i, 'heart'],
    [/financ|money|pay|account|invoice|budget|cost/i, 'dollar'], [/learn|course|teach|book|academ/i, 'book'], [/support|help|desk|ticket/i, 'chat'],
    [/market|video|film|media|content|brand/i, 'film'], [/project|plan|pm\b|manager|roadmap/i, 'compass'], [/level|survey|laser/i, 'level'],
    [/solar|energy|power|panel/i, 'panel'], [/data|report|analytic|stat|bi\b/i, 'chart'], [/legal|security|guard|audit|vault/i, 'shield'],
    [/research|search|scout|find/i, 'search'], [/ops|server|infra|machine|tool|fix|repair/i, 'wrench'], [/onboard|client|customer/i, 'blocks'], [/engine|gear|auto/i, 'gear'],
];
const KIND_FOR = { code: 'moon', letter: 'satellite', heart: 'pulsar', dollar: 'coins', book: 'sun', chat: 'ring', film: 'comet', compass: 'star', level: 'planet', panel: 'sun', chart: 'crystal', shield: 'crystal', search: 'comet', wrench: 'moon', blocks: 'cluster', gear: 'sun' };
const hex2 = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (h, w, k) => { const a = hex2(h), b = hex2(w); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const light = (c, k = 0.45) => mix(c, '#ffffff', k), dark = (c, k = 0.45) => mix(c, '#000000', k);
const lum = (c) => { const [r, g, b] = hex2(c).map((v) => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const hue = (c) => { const [r, g, b] = hex2(c).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d)
    return -1; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
const hsl2hex = (h, s, l) => { const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); };
export function freeColour(taken = []) {
    const hs = taken.map(hue).filter((h) => h >= 0);
    let best = 0, bestD = -1;
    for (let h = 0; h < 360; h += 3) {
        const d = hs.length ? Math.min(...hs.map((x) => Math.min(Math.abs(h - x), 360 - Math.abs(h - x)))) : 180;
        if (d > bestD) {
            bestD = d;
            best = h;
        }
    }
    return hsl2hex(best, 0.65, 0.52);
}
export function symbolFor(text = '') { for (const [re, s] of WORDS)
    if (re.test(text))
        return s; const L = (text.replace(/^[A-Za-z]+\s+-\s+/, '').match(/[A-Za-z]/) || ['A'])[0].toUpperCase(); return 'letter:' + L; }
export function iconFor({ name, job = '', colour, kind, symbol, taken = [], takenKinds = [] }) {
    const sym = symbol || symbolFor(name + ' ' + job);
    let k = kind || KIND_FOR[sym] || KINDS[[...name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % KINDS.length];
    if (!kind && takenKinds.includes(k))
        k = KINDS.find((x) => !takenKinds.includes(x)) || k;
    const c = colour || freeColour(taken);
    return { kind: k, symbol: sym, colour: c, svg: renderIcon({ kind: k, colour: c, symbol: sym }), svgOutline: renderIcon({ kind: k, colour: c, symbol: sym, outline: true }) };
}
function symbolSVG(sym, ink) {
    const S = `fill="none" stroke="${ink}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"`;
    if (sym.startsWith('letter:'))
        return `<text x="50" y="68" text-anchor="middle" font-family="Segoe UI,Helvetica,Arial,sans-serif" font-weight="700" font-size="58" fill="${ink}">${sym.slice(7).replace(/[<&>]/g, '')}</text>`;
    switch (sym) {
        case 'wrench': return `<g transform="rotate(-40 50 50)"><path d="M28 50 h50" ${S}/><path d="M14 50 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0" ${S}/></g>`;
        case 'code': return `<path d="M34 28 L14 50 L34 72 M66 28 L86 50 L66 72 M57 22 L43 78" ${S}/>`;
        case 'letter': return `<rect x="14" y="26" width="72" height="50" rx="7" fill="${ink}"/><path d="M16 30 L50 56 L84 30" fill="none" stroke="#00000055" stroke-width="8" stroke-linejoin="round"/>`;
        case 'heart': return `<path d="M8 52 H28 L36 38 L48 70 L60 24 L70 52 H92" ${S}/>`;
        case 'dollar': return `<path d="M66 32 c-4-8-11-10-17-10 c-10 0-16 5-16 13 c0 18 36 9 36 28 c0 8-8 14-19 14 c-9 0-16-4-19-12 M50 12 v76" ${S}/>`;
        case 'book': return `<path d="M50 34 C38 26 22 24 10 26 V76 C22 74 38 76 50 84 C62 76 78 74 90 76 V26 C78 24 62 26 50 34 Z M50 34 V84" ${S}/>`;
        case 'gear': return `<g fill="${ink}">${[...Array(8)].map((_, k) => `<rect x="44" y="6" width="12" height="20" rx="3" transform="rotate(${k * 45} 50 50)"/>`).join('')}</g><circle cx="50" cy="50" r="24" fill="none" stroke="${ink}" stroke-width="12"/>`;
        case 'film': return `<rect x="10" y="26" width="80" height="48" rx="6" fill="${ink}"/>${[0, 1, 2, 3].map((k) => `<rect x="${17 + k * 19}" y="31" width="9" height="7" rx="2" fill="#00000066"/><rect x="${17 + k * 19}" y="62" width="9" height="7" rx="2" fill="#00000066"/>`).join('')}`;
        case 'blocks': return `<rect x="12" y="52" width="34" height="34" rx="6" fill="${ink}"/><rect x="54" y="52" width="34" height="34" rx="6" fill="${ink}"/><rect x="33" y="12" width="34" height="34" rx="6" fill="${ink}"/>`;
        case 'compass': return `<path d="M50 6 L60 40 L94 50 L60 60 L50 94 L40 60 L6 50 L40 40 Z" fill="${ink}"/>`;
        case 'level': return `<rect x="4" y="42" width="92" height="16" rx="8" fill="${ink}"/><circle cx="50" cy="50" r="12" fill="#00000066"/>`;
        case 'panel': return `<rect x="16" y="24" width="68" height="52" rx="6" fill="${ink}"/><path d="M16 50 H84 M39 24 V76 M62 24 V76" stroke="#00000055" stroke-width="6"/>`;
        case 'chart': return `<path d="M18 82 V60 M40 82 V40 M62 82 V52 M84 82 V20" ${S}/>`;
        case 'chat': return `<path d="M14 22 H86 V66 H48 L28 84 V66 H14 Z" fill="${ink}"/>`;
        case 'shield': return `<path d="M50 8 L86 22 V48 C86 70 70 86 50 94 C30 86 14 70 14 48 V22 Z" fill="${ink}"/>`;
        case 'search': return `<circle cx="42" cy="42" r="24" ${S}/><path d="M60 60 L86 86" ${S}/>`;
    }
    return '';
}
export function renderIcon({ kind = 'planet', colour: c = '#64748B', symbol = 'letter:A', outline = false }) {
    const lightOnDark = lum(c) < 0.18;
    const ink = lum(c) > 0.62 ? dark(c, 0.7) : '#ffffff';
    const rim = light(c, 0.7), id = 'b' + Math.abs([...kind + c].reduce((a, ch) => (a * 33 + ch.charCodeAt(0)) | 0, 5)).toString(36);
    const grad = `<radialGradient id="${id}" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="${light(c, 0.55)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${dark(c, 0.5)}"/></radialGradient>`;
    const glowG = `<radialGradient id="${id}g"><stop offset=".55" stop-color="${lightOnDark ? '#e6e6ee' : c}" stop-opacity=".32"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
    const ball = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/><circle cx="${cx}" cy="${cy}" r="${r - 2}" fill="none" stroke="${rim}" stroke-opacity="${lightOnDark ? 0.95 : 0.55}" stroke-width="${lightOnDark ? 8 : 5}"/>`;
    const sym = (x, y, size) => `<g transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})">${symbolSVG(symbol, ink)}</g>`;
    let body = '';
    switch (kind) {
        case 'moon':
            body = ball(128, 128, 80) + `<circle cx="176" cy="92" r="10" fill="${dark(c, 0.35)}"/><circle cx="90" cy="182" r="8" fill="${dark(c, 0.35)}"/>` + sym(128, 128, 92);
            break;
        case 'planet':
            body = ball(128, 128, 80) + sym(128, 128, 88);
            break;
        case 'ring':
            body = ball(128, 128, 66) + `<g transform="rotate(-18 128 128)"><ellipse cx="128" cy="128" rx="118" ry="34" fill="none" stroke="${light(c, 0.55)}" stroke-width="16"/></g><path d="M62 128 a66 66 0 0 1 132 0" fill="url(#${id})"/>` + sym(128, 112, 66);
            break;
        case 'sun':
            body = `<g fill="${light(c, 0.3)}">${[...Array(10)].map((_, k) => `<path d="M116 34 L128 4 L140 34 Z" transform="rotate(${k * 36} 128 128)"/>`).join('')}</g>` + ball(128, 128, 74) + sym(128, 128, 82);
            break;
        case 'star':
            body = `<path d="M128 6 L152 104 L250 128 L152 152 L128 250 L104 152 L6 128 L104 104 Z" fill="${c}" stroke="${rim}" stroke-width="8" stroke-linejoin="round"/>` + `<circle cx="128" cy="128" r="46" fill="${dark(c, 0.25)}"/>` + sym(128, 128, 60);
            break;
        case 'comet':
            body = `<linearGradient id="${id}t" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light(c, 0.45)}" stop-opacity=".95"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient><path d="M122 46 L210 134 L22 238 Z" fill="url(#${id}t)"/>` + ball(166, 90, 62) + sym(166, 90, 70);
            break;
        case 'pulsar':
            body = `<circle cx="128" cy="128" r="112" fill="none" stroke="${light(c, 0.4)}" stroke-width="6" opacity=".55"/>` + ball(128, 128, 66) + sym(128, 128, 104);
            break;
        case 'coins':
            body = `<circle cx="96" cy="152" r="62" fill="${dark(c, 0.1)}" stroke="${rim}" stroke-width="10"/><circle cx="96" cy="152" r="42" fill="none" stroke="${light(c, 0.35)}" stroke-width="5"/>` + `<circle cx="166" cy="98" r="64" fill="${light(c, 0.12)}" stroke="${rim}" stroke-width="10"/>` + sym(166, 98, 76);
            break;
        case 'crystal':
            body = `<path d="M128 14 L210 92 L170 236 H86 L46 92 Z" fill="${c}" stroke="${rim}" stroke-width="9" stroke-linejoin="round"/><path d="M46 92 H210 M128 14 L106 92 L128 236 L150 92 Z" fill="none" stroke="${light(c, 0.35)}" stroke-width="5" opacity=".7"/>` + sym(128, 140, 64);
            break;
        case 'satellite':
            body = `<rect x="10" y="106" width="60" height="44" rx="6" fill="${dark(c, 0.15)}" stroke="${rim}" stroke-width="6"/><rect x="186" y="106" width="60" height="44" rx="6" fill="${dark(c, 0.15)}" stroke="${rim}" stroke-width="6"/><path d="M70 128 H186" stroke="${rim}" stroke-width="8"/><rect x="78" y="78" width="100" height="100" rx="20" fill="${c}" stroke="${rim}" stroke-width="7"/>` + sym(128, 128, 64);
            break;
        case 'rocket':
            body = `<g transform="rotate(40 128 128)"><path d="M128 16 C166 50 172 112 162 172 H94 C84 112 90 50 128 16 Z" fill="${c}" stroke="${rim}" stroke-width="8"/><path d="M94 140 L60 192 L98 180 Z M162 140 L196 192 L158 180 Z" fill="${dark(c, 0.2)}"/><path d="M108 174 L128 234 L148 174 Z" fill="#ffd28a"/></g>` + sym(122, 118, 54);
            break;
        case 'cluster':
            body = [[128, 66, 50], [70, 170, 42], [188, 172, 42]].map(([x, y, r], k) => `<path d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z" fill="${k ? c : light(c, 0.3)}" stroke="${rim}" stroke-width="6" stroke-linejoin="round"/>`).join('') + sym(128, 66, 40);
            break;
    }
    const halo = outline ? `<filter id="${id}o" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="9" result="d"/><feFlood flood-color="#ffffff"/><feComposite in2="d" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><defs>${grad}${glowG}${halo}</defs>${outline ? '' : `<circle cx="128" cy="128" r="124" fill="url(#${id}g)"/>`}<g${outline ? ` filter="url(#${id}o)"` : ''}>${body}</g></svg>`;
}
