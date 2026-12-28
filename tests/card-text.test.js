// Reads a card the way a player does, from its text alone, and checks that this gives
// exactly the generated notes (up to the starting octave).
const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/theory.js');

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const mod = (a, n) => ((a % n) + n) % n;
const acc = (s) => [...s].reduce((a, c) => a + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0);
const NAMED = {
    '3-Note Groups': '1 2 3', '4-Note Groups': '1 2 3 4', '6-Note Groups': '1 2 3 4 5 6',
    'Thirds': '1 3', 'Fourths': '1 4', 'Fifths': '1 5', 'Sixths': '1 6', 'Sevenths': '1 7',
    'Triads': '1 3 5', 'Seventh Chords': '1 3 5 7', 'Arpeggios (1-3-5-8)': '1 3 5 8'
};

function readCard(t) {
    const root = PC[t.root[0]] + acc(t.root.slice(1));
    const f = t.formula.split(' ').map(x => MAJOR[parseInt(x.replace(/\D/g, ''), 10) - 1] + acc(x));
    const len = f.length;
    const pitch = (k) => root + f[mod(k, len)] + 12 * Math.floor(k / len);
    const inScale = (m) => f.some(x => mod(root + x - m, 12) === 0);
    const forwardFirst = t.direction.startsWith('Forward'), alt = t.direction.includes('Alternating');
    if (t.pattern === 'Full Scale') {
        const up = [...Array(len + 1).keys()], down = up.slice().reverse();
        const first = forwardFirst ? up : down, second = forwardFirst ? down : up;
        return (alt ? first.concat(second.slice(1)) : first).map(pitch);
    }
    const shape = (t.shape || NAMED[t.pattern]).match(/→?\(?(low )?\d\)?/g).map(tok => ({
        step: +tok.match(/\d/)[0] - 1 - (tok.includes('low') ? 7 : 0),
        approach: tok.includes('→'), enclosure: tok.includes('(')
    }));
    const out = [];
    const play = (n, base) => {
        const k = base + n.step, target = pitch(k), below = inScale(target - 1);
        if (n.approach) out.push(below ? pitch(k + 1) : target - 1);
        if (n.enclosure) out.push(...(below ? [target + 1, pitch(k - 1)] : [pitch(k + 1), target - 1]));
        out.push(target);
    };
    const cell = (i) => (alt ? (i % 2 === 0) === forwardFirst : forwardFirst) ? shape : shape.slice().reverse();
    const base = (i) => t.progression === 'Up' ? i : len - i;
    for (let i = 0; i < len; i++) cell(i).forEach(n => play(n, base(i)));
    const next = cell(len)[0];
    if (mod(base(len) + next.step, len) === 0) play(next, base(len));
    return out;
}

function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

test('the card text alone gives every note', () => {
    const rng = seeded(21);
    let ornamented = 0;
    for (const level of Object.keys(T.LEVELS)) {
        for (let i = 0; i < 3000; i++) {
            const c = T.drawCard(level, rng);
            const notes = T.generateExercise(c.root, c.scale, c.pattern, c.direction, c.progression, c).map(T.toMidi);
            const read = readCard({ root: c.root, formula: T.SCALES[c.scale].formula, pattern: T.PATTERNS[c.pattern].name,
                direction: T.DIRECTIONS[c.direction], progression: T.PROGRESSIONS[c.progression], shape: T.describeCard(c).shape });
            const shift = notes[0] - read[0];
            assert.equal(mod(shift, 12), 0, JSON.stringify(c));
            assert.deepEqual(notes, read.map(m => m + shift), JSON.stringify(c));
            if (c.plan) ornamented++;
        }
    }
    assert.ok(ornamented > 500, String(ornamented));
});

test('ornamented cards: chord tones on the beat, no repeats, right levels', () => {
    const rng = seeded(22);
    const seen = { hard: 0, pro: 0, enclosed: 0 };
    for (const level of Object.keys(T.LEVELS)) {
        for (let i = 0; i < 3000; i++) {
            const c = T.drawCard(level, rng);
            if (!c.plan) continue;
            assert.ok(level in seen, level);
            seen[level]++;
            if (c.plan.includes(T.ENCLOSURE)) { seen.enclosed++; assert.equal(level, 'pro'); }
            const notes = T.generateExercise(c.root, c.scale, c.pattern, c.direction, c.progression, c);
            const start = notes[0].pickup ? 1 : 0;
            notes.forEach((n, k) => {
                const afterOrnament = k > 0 && notes[k - 1].ornament && !n.ornament;
                const onBeat = (k - start) % 2 === 0;
                if (afterOrnament) assert.ok(onBeat, JSON.stringify(c));
                // Only an enclosure's first note may put an ornament on a beat.
                if (k >= start && onBeat && n.ornament) assert.ok(notes[k + 1].ornament, JSON.stringify(c));
                if (k > 0 && (n.ornament || notes[k - 1].ornament)) {
                    assert.notEqual(T.toMidi(n), T.toMidi(notes[k - 1]), JSON.stringify(c));
                }
            });
        }
    }
    assert.ok(seen.hard > 100 && seen.pro > 500 && seen.enclosed > 100, JSON.stringify(seen));
});

test('plans: known fits and misfits', () => {
    const plans = (pattern, extra) => T.validPlans(Object.assign({ root: 'C', scale: 'major', pattern,
        direction: 'forward', progression: 'up' }, extra)).map(String);
    assert.ok(plans('triads').includes('0,1,0'));
    assert.ok(plans('chords').includes('1,1,0,0'));
    assert.ok(plans('chords').includes('0,0,2,0'));
    assert.ok(!plans('chords').includes('1,0,0,0'), 'odd cell drifts off the beat');
    assert.ok(!plans('thirds').includes('1,1'), 'repeats a note');
    assert.deepEqual(plans('scale'), []);
    assert.deepEqual(plans('3-note', { scale: 'whole-tone' }), []);
    const names = T.generateExercise('C', 'major', 'triads', 'forward', 'up', { plan: [0, 1, 0] }).map(T.noteName);
    assert.deepEqual(names.slice(0, 8), ['C', 'D#', 'E', 'G', 'D', 'G', 'F', 'A']);
});
