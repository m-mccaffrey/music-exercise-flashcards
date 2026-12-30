const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../js/theory.js');

const names = (notes) => notes.filter(n => !n.rest).map(n => T.noteName(n) + n.octave);
const pcs = (notes) => notes.filter(n => !n.rest).map(n => T.noteName(n));

// Deterministic RNG for reproducible tests.
function seeded(seed) {
    return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

test('scales are spelled with one letter per degree', () => {
    assert.deepEqual(T.buildScale('F', 'major').notes.map(T.noteName), ['F', 'G', 'A', 'Bb', 'C', 'D', 'E']);
    assert.deepEqual(T.buildScale('Eb', 'major').notes.map(T.noteName), ['Eb', 'F', 'G', 'Ab', 'Bb', 'C', 'D']);
    assert.deepEqual(T.buildScale('C', 'altered').notes.map(T.noteName), ['C', 'Db', 'Eb', 'Fb', 'Gb', 'Ab', 'Bb']);
    assert.deepEqual(T.buildScale('F#', 'major').notes.map(T.noteName), ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#']);
});

test('every 7-note scale in every key is spelled with each letter once and correct pitches', () => {
    for (const scale of Object.keys(T.SCALES)) {
        const formula = T.parseFormula(T.SCALES[scale].formula);
        for (let pc = 0; pc < 12; pc++) {
            const root = T.bestRootName(pc, scale);
            const s = T.buildScale(root, scale);
            assert.equal(T.pitchClassOf(root), pc);
            s.notes.forEach((n, i) => {
                assert.ok(n, `${root} ${scale} degree ${i} spelled`);
                assert.equal(T.toMidi(n) - T.toMidi(s.notes[0]), formula[i].semis, `${root} ${scale} degree ${i}`);
            });
            if (s.len === 7) assert.equal(new Set(s.notes.map(n => n.letter)).size, 7);
        }
    }
});

test('preferred root spelling avoids needless sharps', () => {
    assert.equal(T.bestRootName(10, 'major'), 'Bb');
    assert.equal(T.bestRootName(3, 'major'), 'Eb');
    assert.equal(T.bestRootName(1, 'aeolian'), 'C#');
    assert.equal(T.bestRootName(8, 'major'), 'Ab');
});

test('bebop and pentatonic scales were removed', () => {
    for (const s of ['bebop-dominant', 'bebop-major', 'pentatonic-major', 'pentatonic-minor']) {
        assert.equal(T.SCALES[s], undefined);
    }
});

test('tertian patterns are disallowed on non-7-note scales', () => {
    for (const s of ['diminished-wh', 'diminished-hw', 'whole-tone', 'blues']) {
        for (const p of ['thirds', 'fourths', 'triads', 'chords', 'arpeggios', 'pivot-arpeggios', 'melodic-cells']) {
            assert.equal(T.patternAllowed(p, s), false, `${p} on ${s}`);
        }
        assert.equal(T.patternAllowed('4-note', s), true);
    }
});

test('full C major scale, forward and alternating', () => {
    assert.deepEqual(names(T.generateExercise('C', 'major', 'scale', 'forward', 'up')),
        ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']);
    assert.deepEqual(names(T.generateExercise('C', 'major', 'scale', 'forward-backward-alt', 'up')),
        ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'B4', 'A4', 'G4', 'F4', 'E4', 'D4', 'C4']);
});

test('thirds up and down', () => {
    assert.deepEqual(names(T.generateExercise('C', 'major', 'thirds', 'forward', 'up')),
        ['C4', 'E4', 'D4', 'F4', 'E4', 'G4', 'F4', 'A4', 'G4', 'B4', 'A4', 'C5', 'B4', 'D5', 'C5']);
    // Backward cells going down: back on the C chord, the next cell starts on E.
    assert.deepEqual(names(T.generateExercise('C', 'major', 'thirds', 'backward', 'down')),
        ['E5', 'C5', 'D5', 'B4', 'C5', 'A4', 'B4', 'G4', 'A4', 'F4', 'G4', 'E4', 'F4', 'D4', 'E4']);
    // Down = cells built on the octave, then each degree below it.
    assert.deepEqual(names(T.generateExercise('C', 'major', '3-note', 'forward', 'down')).slice(0, 6),
        ['C5', 'D5', 'E5', 'B4', 'C5', 'D5']);
});

test('chord patterns start on the tonic chord in both progressions', () => {
    for (const scale of ['major', 'lydian', 'harmonic-minor', 'altered']) {
        const sc = T.buildScale('Eb', scale).notes.map(n => T.mod(T.toMidi(n), 12));
        const tonicChord = [sc[0], sc[2], sc[4], sc[6]];
        for (const pattern of ['triads', 'chords', 'arpeggios', 'pivot-arpeggios']) {
            for (const direction of Object.keys(T.DIRECTIONS)) {
                for (const progression of ['up', 'down']) {
                    const notes = T.generateExercise('Eb', scale, pattern, direction, progression);
                    const size = pattern === 'triads' ? 3 : 4;
                    const firstCell = notes.slice(0, size).map(n => T.mod(T.toMidi(n), 12));
                    assert.ok(firstCell.every(pc => tonicChord.includes(pc)), [scale, pattern, direction, progression].join(' '));
                }
            }
        }
    }
    // The reported case: Eb Lydian pivot arpeggios going down start on Ebmaj7.
    const piv = names(T.generateExercise('Eb', 'lydian', 'pivot-arpeggios', 'forward', 'down')).slice(0, 4);
    assert.deepEqual(piv.map(n => n.replace(/\d/, '')), ['Eb', 'G', 'Bb', 'D']);
    // Descending 7th chords: Cmaj7 (octave), Bm7b5, Am7, ...
    const ch = names(T.generateExercise('C', 'major', 'chords', 'forward', 'down'));
    assert.deepEqual(ch.slice(0, 8).map(n => n.replace(/\d/, '')), ['C', 'E', 'G', 'B', 'B', 'D', 'F', 'A']);
    assert.equal(ch.at(-1).replace(/\d/, ''), 'C');
});

test('3-note groups, alternating, up', () => {
    assert.deepEqual(names(T.generateExercise('C', 'major', '3-note', 'forward-backward-alt', 'up')).slice(0, 9),
        ['C4', 'D4', 'E4', 'F4', 'E4', 'D4', 'E4', 'F4', 'G4']);
});

test('seventh chords and pivot arpeggios', () => {
    assert.deepEqual(names(T.generateExercise('C', 'major', 'chords', 'forward', 'up')).slice(0, 8),
        ['C4', 'E4', 'G4', 'B4', 'D4', 'F4', 'A4', 'C5']);
    assert.deepEqual(names(T.generateExercise('C', 'major', 'pivot-arpeggios', 'forward', 'up')).slice(0, 4),
        ['C5', 'E4', 'G4', 'B4']);
    assert.deepEqual(names(T.generateExercise('C', 'major', 'pivot-arpeggios', 'backward', 'up')).slice(0, 4).map(n => n.replace(/\d/, '')),
        ['B', 'G', 'E', 'C']);
});

test('exercises end on the first note of the next tonic cell', () => {
    const last = (...a) => names(T.generateExercise(...a)).at(-1);
    // Forward stamps start on their degree, so the line lands on the tonic.
    assert.equal(last('C', 'major', 'thirds', 'forward', 'up'), 'C5');
    assert.equal(last('C', 'major', 'chords', 'forward', 'down'), 'C4');
    // Backward cells start on their top note.
    assert.equal(last('C', 'major', 'thirds', 'backward', 'up'), 'E5');
    assert.equal(last('C', 'major', 'pivot-arpeggios', 'backward', 'up').replace(/\d/, ''), 'B'); // the 7 below the root
    // Alternating: 7 stamps, so the 8th is the other direction from the 1st.
    assert.equal(last('C', 'major', 'thirds', 'forward-backward-alt', 'up'), 'E5'); // next cell is backward (E5 C5)
    assert.equal(last('C', 'major', 'thirds', 'backward-forward-alt', 'up'), 'C5');
});

test('exercises stay in a guitar-friendly written range (E3..E6, at most a semitone over)', () => {
    const rng = seeded(11);
    for (let i = 0; i < 2000; i++) {
        const c = T.drawCard(i % 2 ? 'pro' : 'hard', rng);
        for (const n of T.generateExercise(c.root, c.scale, c.pattern, c.direction, c.progression, { cell: c.cell })) {
            if (n.rest) continue;
            const m = T.toMidi(n);
            assert.ok(m >= 51 && m <= 89, `${T.noteName(n)}${n.octave} in ${JSON.stringify(c)}`);
        }
    }
});

test('random cells follow the shape rules and join cleanly', () => {
    const rng = seeded(3);
    const lib = new Set(T.CELL_LIBRARY.map(String));
    for (const direction of Object.keys(T.DIRECTIONS)) {
        for (const progression of ['up', 'down']) {
            for (let i = 0; i < 1000; i++) {
                const cell = T.randomCell(rng, direction, progression);
                assert.ok([2, 3, 4, 6].includes(cell.length + 1), 'length: ' + cell);
                assert.ok(lib.has(String(cell)) || T.cellOk(cell), String(cell));
                // Check the join on real notes, not just the formula.
                const notes = T.generateExercise('C', 'major', 'melodic-cells', direction, progression, { cell });
                const size = cell.length + 1;
                for (let k = size; k < size * 7; k += size) {
                    const jump = Math.abs(T.toMidi(notes[k]) - T.toMidi(notes[k - 1]));
                    assert.ok(jump >= 1 && jump <= 8, [direction, progression, cell].join(' '));
                }
            }
        }
    }
});

test('cell shape rules', () => {
    assert.equal(T.cellOk([2, -1, 2]), true);
    assert.equal(T.cellOk([2, -1, 2, -1]), false, '5 notes');
    assert.equal(T.cellOk([1, 1, 2, -1, -1]), true, '6 notes');
    assert.equal(T.cellOk([-2]), true, '2 notes');
    assert.equal(T.cellOk([2]), false, 'same as Thirds');
    assert.equal(T.cellOk([1, 1, 1]), false, 'scale run');
    assert.equal(T.cellOk([2, 2]), false, 'triad');
    assert.equal(T.cellOk([2, 3]), false, 'stacked leaps');
    assert.equal(T.cellOk([3, -3, 1]), false, 'undone leap');
    assert.equal(T.cellOk([5, -3, 1]), false, 'two big leaps');
});

test('library cells are distinct and each works in every progression somehow', () => {
    assert.equal(new Set(T.CELL_LIBRARY.map(String)).size, T.CELL_LIBRARY.length);
    for (const c of T.CELL_LIBRARY) {
        for (const p of ['up', 'down']) {
            assert.ok(T.cellJoinOk(c, 'forward', p) || T.cellJoinOk(c, 'backward', p), String(c));
        }
    }
});

test('cells are described by degree and by interval', () => {
    assert.equal(T.describeCell([2, -1, 3]), '↑3 ↓2 ↑4');
    assert.equal(T.describeCellDegrees([2, -1, 3]), '1 3 2 5');
    assert.equal(T.describeCellDegrees([-1, 1, 2]), '1 low 7 1 3');
});

test('melodic cells are sequenced through the scale', () => {
    const notes = T.generateExercise('C', 'major', 'melodic-cells', 'forward', 'up', { cell: [2, -1, 3] });
    assert.deepEqual(names(notes).slice(0, 8), ['C4', 'E4', 'D4', 'G4', 'D4', 'F4', 'E4', 'A4']);
    assert.equal(names(notes).at(-1), 'C5');
    const back = T.generateExercise('C', 'major', 'melodic-cells', 'backward', 'up', { cell: [2, -1, 3] });
    assert.deepEqual(names(back).slice(0, 4), ['G4', 'D4', 'E4', 'C4']);
});

test('levels only draw from their allowed material', () => {
    const rng = seeded(5);
    for (let i = 0; i < 500; i++) {
        const e = T.drawCard('easy', rng);
        assert.equal(e.scale, 'major');
        assert.ok(['scale', 'thirds', 'fourths', 'fifths'].includes(e.pattern));
        assert.ok(T.NATURAL_KEYS.includes(e.root));
        if (e.pattern !== 'scale') { assert.equal(e.direction, 'forward'); assert.equal(e.progression, 'up'); }
        const m = T.drawCard('medium', rng);
        assert.equal(m.scale, 'major');
        assert.ok(T.NATURAL_KEYS.includes(m.root));
        const h = T.drawCard('hard', rng);
        assert.equal(T.SCALES[h.scale].family, 'major-modes');
        const p = T.drawCard('pro', rng);
        assert.ok(T.patternAllowed(p.pattern, p.scale));
    }
});

test('pivot arpeggios: fixed shapes, no alternating, small joins', () => {
    const pcs = (ns) => ns.map(n => n.replace(/\d/, ''));
    assert.deepEqual(pcs(names(T.generateExercise('C', 'major', 'pivot-arpeggios', 'forward', 'up')).slice(0, 4)), ['C', 'E', 'G', 'B']);
    assert.deepEqual(pcs(names(T.generateExercise('C', 'major', 'pivot-arpeggios', 'backward', 'up')).slice(0, 4)), ['B', 'G', 'E', 'C']);
    assert.equal(T.directionAllowed('pivot-arpeggios', 'forward-backward-alt'), false);
    assert.equal(T.directionAllowed('thirds', 'forward-backward-alt'), true);
    const rng = seeded(9);
    for (let i = 0; i < 3000; i++) {
        const c = T.drawCard('pro', rng);
        assert.ok(T.directionAllowed(c.pattern, c.direction), JSON.stringify(c));
    }
    for (const scale of ['major', 'dorian', 'altered', 'harmonic-minor']) {
        for (let pc = 0; pc < 12; pc++) {
            const root = T.bestRootName(pc, scale);
            for (const direction of ['forward', 'backward']) {
                for (const progression of ['up', 'down']) {
                    const m = T.generateExercise(root, scale, 'pivot-arpeggios', direction, progression).map(T.toMidi);
                    for (let i = 4; i < m.length; i += 4) {
                        assert.ok(Math.abs(m[i] - m[i - 1]) <= 6, [root, scale, direction, progression, i].join(' '));
                    }
                }
            }
        }
    }
});

test('drone chords: one per cell, on its first note, built on its degree', () => {
    const pcs = (n) => n.chord.map(m => m % 12);
    const run = (pattern, direction, progression, opts) =>
        T.generateExercise('C', 'major', pattern, direction, progression, opts);
    const at = (notes) => notes.flatMap((n, i) => n.chord ? [i] : []);
    const thirds = run('thirds', 'backward', 'up');
    assert.deepEqual(at(thirds), [0, 2, 4, 6, 8, 10, 12, 14]);
    assert.deepEqual(pcs(thirds[0]), [0, 4, 7, 11]);
    assert.deepEqual(pcs(thirds[2]), [2, 5, 9, 0]);
    // Down starts on the tonic chord, then the 7 chord; the last tonic gets the tonic chord.
    const triads = run('triads', 'forward', 'down');
    assert.deepEqual(pcs(triads[3]), [11, 2, 5, 9]);
    assert.deepEqual(pcs(triads.at(-1)), [0, 4, 7, 11]);
    const chords = run('chords', 'forward', 'up');
    assert.deepEqual(at(chords).slice(0, 3), [0, 4, 8]);
    assert.deepEqual(at(run('scale', 'forward-backward-alt', 'up')), [0]);
    for (const n of chords) if (n.chord) assert.ok(n.chord[0] >= 40 && n.chord[0] <= 51 && n.chord.slice(1).every(m => m >= 55 && m <= 66));
});

test('every exercise ends when the starting chord comes back', () => {
    const rng = seeded(31);
    for (let i = 0; i < 4000; i++) {
        const c = T.drawCard(['easy', 'medium', 'hard', 'pro'][i % 4], rng);
        if (c.pattern === 'scale') continue;
        const notes = T.generateExercise(c.root, c.scale, c.pattern, c.direction, c.progression, { cell: c.cell });
        assert.deepEqual(notes.at(-1).chord, notes[0].chord, JSON.stringify(c));
        assert.equal(notes.filter(n => n.chord).length, T.buildScale(c.root, c.scale).len + 1);
    }
    const back = T.generateExercise('C', 'major', 'triads', 'backward', 'up');
    assert.deepEqual(names(back).slice(-4), ['F5', 'D5', 'B4', 'G5']);
});

test('new exercise keeps the key and scale; new key keeps the exercise', () => {
    const rng = seeded(41);
    const exercise = (c) => [c.pattern, c.direction, c.progression, String(c.cell)].join('|');
    for (const level of Object.keys(T.LEVELS)) {
        const pools = T.LEVELS[level].pools;
        const inLevel = (c) => pools.some(p => p.scales.includes(c.scale) && p.patterns.includes(c.pattern));
        const changed = { key: 0, exercise: 0 };
        for (let i = 0; i < 500; i++) {
            const c = T.drawCard(level, rng);
            const e = T.drawCard(level, rng, { key: c });
            assert.deepEqual([e.root, e.scale], [c.root, c.scale]);
            if (exercise(e) !== exercise(c)) changed.exercise++;
            const k = T.drawCard(level, rng, { exercise: c });
            assert.equal(exercise(k), exercise(c));
            if (k.root !== c.root || k.scale !== c.scale) changed.key++;
            for (const x of [e, k]) {
                assert.ok(inLevel(x) && T.patternAllowed(x.pattern, x.scale), JSON.stringify(x));
                T.generateExercise(x.root, x.scale, x.pattern, x.direction, x.progression, { cell: x.cell });
            }
        }
        assert.ok(changed.key > 300 && changed.exercise > 300, level + JSON.stringify(changed));
    }
});
