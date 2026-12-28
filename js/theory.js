// Music theory + exercise generation. Pure functions, no DOM.
// Works as a browser global (window.Theory) and as a Node module (for tests).
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.Theory = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
    const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const ACC_TEXT = { '-2': 'bb', '-1': 'b', '0': '', '1': '#', '2': '##' };

    const mod = (n, m) => ((n % m) + m) % m;

    // ---------- Notes ----------
    // A note is { letter, acc, octave } using scientific pitch (octave follows the
    // letter, so Cb4 sounds as B3). Optional fields: duration ('8','q','h'), rest.

    function noteName(n) { return n.letter + ACC_TEXT[n.acc]; }

    function toMidi(n) { return 12 * (n.octave + 1) + LETTER_PC[n.letter] + n.acc; }

    function parseRoot(name) {
        const letter = name[0];
        const rest = name.slice(1);
        const acc = rest === '#' ? 1 : rest === 'b' ? -1 : 0;
        return { letter, acc };
    }

    // Spell a MIDI pitch using a given letter (returns null if it needs > 2 accidentals).
    function spellWithLetter(midi, letter) {
        const pc = mod(midi, 12);
        let acc = pc - LETTER_PC[letter];
        if (acc > 6) acc -= 12;
        if (acc < -6) acc += 12;
        if (Math.abs(acc) > 2) return null;
        const octave = Math.floor((midi - LETTER_PC[letter] - acc) / 12) - 1;
        return { letter, acc, octave };
    }

    function shiftLetter(letter, steps) {
        return LETTERS[mod(LETTERS.indexOf(letter) + steps, 7)];
    }

    // ---------- Scales ----------
    // Spelling comes from the degree formula: degree N always uses the Nth letter
    // above the root, so F major gets Bb (not A#) and C altered gets Fb.
    const SCALES = {
        'major':             { name: 'Major (Ionian)',            formula: '1 2 3 4 5 6 7',       family: 'major-modes' },
        'dorian':            { name: 'Dorian',                    formula: '1 2 b3 4 5 6 b7',     family: 'major-modes' },
        'phrygian':          { name: 'Phrygian',                  formula: '1 b2 b3 4 5 b6 b7',   family: 'major-modes' },
        'lydian':            { name: 'Lydian',                    formula: '1 2 3 #4 5 6 7',      family: 'major-modes' },
        'mixolydian':        { name: 'Mixolydian',                formula: '1 2 3 4 5 6 b7',      family: 'major-modes' },
        'aeolian':           { name: 'Aeolian (Natural Minor)',   formula: '1 2 b3 4 5 b6 b7',    family: 'major-modes' },
        'locrian':           { name: 'Locrian',                   formula: '1 b2 b3 4 b5 b6 b7',  family: 'major-modes' },
        'melodic-minor':     { name: 'Melodic Minor',             formula: '1 2 b3 4 5 6 7',      family: 'melodic-minor' },
        'dorian-b2':         { name: 'Dorian b2',                 formula: '1 b2 b3 4 5 6 b7',    family: 'melodic-minor' },
        'lydian-augmented':  { name: 'Lydian Augmented',          formula: '1 2 3 #4 #5 6 7',     family: 'melodic-minor' },
        'lydian-dominant':   { name: 'Lydian Dominant',           formula: '1 2 3 #4 5 6 b7',     family: 'melodic-minor' },
        'mixolydian-b6':     { name: 'Mixolydian b6',             formula: '1 2 3 4 5 b6 b7',     family: 'melodic-minor' },
        'locrian-nat2':      { name: 'Locrian ♮2',                formula: '1 2 b3 4 b5 b6 b7',   family: 'melodic-minor' },
        'altered':           { name: 'Altered (Super Locrian)',   formula: '1 b2 b3 b4 b5 b6 b7', family: 'melodic-minor' },
        'harmonic-minor':    { name: 'Harmonic Minor',            formula: '1 2 b3 4 5 b6 7',     family: 'harmonic' },
        'phrygian-dominant': { name: 'Phrygian Dominant',         formula: '1 b2 3 4 5 b6 b7',    family: 'harmonic' },
        'harmonic-major':    { name: 'Harmonic Major',            formula: '1 2 3 4 5 b6 7',      family: 'harmonic' },
        'double-harmonic':   { name: 'Double Harmonic (Byzantine)', formula: '1 b2 3 4 5 b6 7',   family: 'ethnic' },
        'hungarian-minor':   { name: 'Hungarian Minor',           formula: '1 2 b3 #4 5 b6 7',    family: 'ethnic' },
        'neapolitan-minor':  { name: 'Neapolitan Minor',          formula: '1 b2 b3 4 5 b6 7',    family: 'ethnic' },
        'neapolitan-major':  { name: 'Neapolitan Major',          formula: '1 b2 b3 4 5 6 7',     family: 'ethnic' },
        'persian':           { name: 'Persian',                   formula: '1 b2 3 4 b5 b6 7',    family: 'ethnic' },
        'diminished-wh':     { name: 'Diminished (Whole-Half)',   formula: '1 2 b3 4 b5 b6 6 7',  family: 'symmetric' },
        'diminished-hw':     { name: 'Diminished (Half-Whole)',   formula: '1 b2 b3 3 #4 5 6 b7', family: 'symmetric' },
        'whole-tone':        { name: 'Whole Tone',                formula: '1 2 3 #4 #5 b7',      family: 'symmetric' },
        'blues':             { name: 'Blues',                     formula: '1 b3 4 b5 5 b7',      family: 'symmetric' }
    };

    function parseFormula(formula) {
        return formula.split(' ').map(tok => {
            const m = tok.match(/^(bb|b|##|#|♮)?(\d+)$/);
            const acc = { bb: -2, b: -1, '##': 2, '#': 1 }[m[1]] || 0;
            const degree = parseInt(m[2], 10);
            return { letterStep: degree - 1, semis: [0, 2, 4, 5, 7, 9, 11][degree - 1] + acc };
        });
    }

    // Tertian = 7 notes, one per letter: thirds/chords/intervals/melodic cells make sense.
    function isTertian(scaleType) { return parseFormula(SCALES[scaleType].formula).length === 7; }

    const PITCH_CLASSES = ['C', 'C#/Db', 'D', 'D#/Eb', 'E', 'F', 'F#/Gb', 'G', 'G#/Ab', 'A', 'A#/Bb', 'B'];
    const NATURAL_KEYS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

    // Spell a scale (one octave, root at octave 0 reference) from a concrete root name.
    function spellScaleFromRoot(rootName, scaleType, rootOctave) {
        const root = parseRoot(rootName);
        const rootNote = { letter: root.letter, acc: root.acc, octave: rootOctave };
        const rootMidi = toMidi(rootNote);
        return parseFormula(SCALES[scaleType].formula).map(d =>
            spellWithLetter(rootMidi + d.semis, shiftLetter(root.letter, d.letterStep)));
    }

    function accidentalCost(notes) {
        if (notes.some(n => n === null)) return Infinity;
        return notes.reduce((s, n) => s + (Math.abs(n.acc) === 2 ? 10 : Math.abs(n.acc)), 0);
    }

    // Pick the enharmonic root spelling (e.g. Db vs C#) with the fewest accidentals.
    function bestRootName(pitchClass, scaleType) {
        const options = PITCH_CLASSES[pitchClass].split('/');
        let best = options[0], bestCost = Infinity;
        for (const opt of options) {
            const cost = accidentalCost(spellScaleFromRoot(opt, scaleType, 4)) + (opt.length > 1 ? 0.5 : 0);
            if (cost < bestCost) { bestCost = cost; best = opt; }
        }
        return best;
    }

    function pitchClassOf(rootName) {
        const r = parseRoot(rootName);
        return mod(LETTER_PC[r.letter] + r.acc, 12);
    }

    // Keep exercises comfortably on the treble staff: roots C..F# in octave 4, G..B in octave 3.
    function defaultRootOctave(rootName) { return 'GAB'.includes(rootName[0]) ? 3 : 4; }

    function buildScale(rootName, scaleType) {
        const octave = defaultRootOctave(rootName);
        const notes = spellScaleFromRoot(rootName, scaleType, octave);
        const len = notes.length;
        // degree(k): any integer scale degree, k = 0 is the root, k = len is the octave.
        const degree = (k) => {
            const n = notes[mod(k, len)];
            return { letter: n.letter, acc: n.acc, octave: n.octave + Math.floor(k / len) };
        };
        return { rootName, scaleType, notes, len, degree };
    }

    // ---------- Patterns ----------
    const PATTERNS = {
        'scale':           { name: 'Full Scale',            tertian: false },
        '3-note':          { name: '3-Note Groups',         tertian: false, shape: [0, 1, 2] },
        '4-note':          { name: '4-Note Groups',         tertian: false, shape: [0, 1, 2, 3] },
        '6-note':          { name: '6-Note Groups',         tertian: false, shape: [0, 1, 2, 3, 4, 5] },
        'thirds':          { name: 'Thirds',                tertian: true,  shape: [0, 2] },
        'fourths':         { name: 'Fourths',               tertian: true,  shape: [0, 3] },
        'fifths':          { name: 'Fifths',                tertian: true,  shape: [0, 4] },
        'sixths':          { name: 'Sixths',                tertian: true,  shape: [0, 5] },
        'sevenths':        { name: 'Sevenths',              tertian: true,  shape: [0, 6] },
        'triads':          { name: 'Triads',                tertian: true,  shape: [0, 2, 4] },
        'chords':          { name: 'Seventh Chords',        tertian: true,  shape: [0, 2, 4, 6] },
        'arpeggios':       { name: 'Arpeggios (1-3-5-8)',   tertian: true,  shape: [0, 2, 4, 7] },
        // Pivot: forward = root, then 3-5-7 rising from below it (C5 E4 G4 B4);
        // backward = the 7 below the root, then up to 5-3-1 falling (B3 G4 E4 C4). Mirror
        // images: forward repeats a note between chords going down, backward going up. Not offered
        // alternating: switching shapes every chord forces big leaps between chords.
        'pivot-arpeggios': { name: 'Pivot Arpeggios',       tertian: true, directions: ['forward', 'backward'],  fwd: [7, 2, 4, 6], bwd: [-1, 4, 2, 0] },
        'melodic-cells':   { name: 'Melodic Cell', tertian: true }
    };

    const DIRECTIONS = {
        'forward':              'Forward',
        'backward':             'Backward',
        'forward-backward-alt': 'Forward / Backward Alternating',
        'backward-forward-alt': 'Backward / Forward Alternating'
    };

    const PROGRESSIONS = { 'up': 'Up', 'down': 'Down' };

    function directionAllowed(pattern, direction) {
        const d = PATTERNS[pattern].directions;
        return !d || d.includes(direction);
    }

    function patternAllowed(pattern, scaleType) {
        return !PATTERNS[pattern].tertian || isTertian(scaleType);
    }

    // Full scale: forward = up an octave, backward = down, alternating = up+down / down+up.
    function fullScaleDegrees(len, direction) {
        const up = [], down = [];
        for (let k = 0; k <= len; k++) up.push(k);
        for (let k = len; k >= 0; k--) down.push(k);
        if (direction === 'forward') return up;
        if (direction === 'backward') return down;
        if (direction === 'forward-backward-alt') return up.concat(down.slice(1));
        return down.concat(up.slice(1));
    }

    // Cell patterns: one cell (run, interval, chord, motif) is built on each scale
    // degree, starting from the tonic: "Up" steps through degrees 0, 1, .. len-1,
    // "Down" through len (the octave), len-1, .. 1. Forward/backward only sets the
    // order of notes inside each cell. Nothing is added that the description doesn't
    // imply: the line ends on the next stamp's first note if that note is the tonic,
    // otherwise on the last note of the last stamp.
    //
    // The shape is always written in forward order; backward reads it right to left.
    function forwardShape(pattern, direction, cell) {
        if (pattern === 'melodic-cells') return cellOffsets(cell);
        const p = PATTERNS[pattern];
        if (p.shape) return p.shape;
        return direction === 'backward' ? p.bwd.slice().reverse() : p.fwd;
    }

    // Returns { cells, ending }: notes are { k: scale degree, ornament, chordOn }; chordOn
    // is the cell's degree on its first note, otherwise null. The ornament
    // comes from the card's plan (one entry per note of the shape, same in every cell).
    function cellDegrees(len, direction, progression, shape, plan) {
        const fwd = shape.map((off, i) => ({ off, ornament: plan ? plan[i] : PLAIN }));
        const bwd = fwd.slice().reverse();
        const alternating = direction.endsWith('-alt');
        const forwardFirst = direction === 'forward-backward-alt';
        const cells = [];
        const stamp = (i) => {
            const base = progression === 'up' ? i : len - i;
            const isFwd = alternating ? (i % 2 === 0) === forwardFirst : direction === 'forward';
            return (isFwd ? fwd : bwd).map((n, j) =>
                ({ k: base + n.off, off: n.off, ornament: n.ornament, chordOn: j === 0 ? base : null }));
        };
        for (let i = 0; i < len; i++) cells.push(stamp(i));
        // The exercise ends where the next stamp (back on the tonic) would begin, but
        // only if that stamp starts on the tonic; otherwise the line is left unresolved.
        const next = stamp(len)[0];
        return { cells, ending: mod(next.k, len) === 0 ? next : null };
    }

    // ---------- Approach tones (Barry Harris style) ----------
    // approach:  half step below the target, unless that pitch is already in the scale,
    //            in which case the scale tone above the target.
    // enclosure: scale tone above, then half step below; if the half step below is a
    //            scale tone, the chromatic half step above, then that scale tone below.
    const PLAIN = 0, APPROACH = 1, ENCLOSURE = 2;
    const ORNAMENT_LENGTH = [0, 1, 2];

    function spellApproach(targetMidi, targetLetter, fromBelow) {
        const midi = fromBelow ? targetMidi - 1 : targetMidi + 1;
        const neighbour = shiftLetter(targetLetter, fromBelow ? -1 : 1);
        const n = spellWithLetter(midi, neighbour);
        if (n && Math.abs(n.acc) <= 1) return n;
        return spellWithLetter(midi, targetLetter);
    }

    function approachNotes(scale, k, kind) {
        const target = scale.degree(k);
        const tMidi = toMidi(target);
        const pcs = new Set(scale.notes.map(n => mod(toMidi(n), 12)));
        const belowInScale = pcs.has(mod(tMidi - 1, 12));
        const aboveInScale = pcs.has(mod(tMidi + 1, 12));
        const chromBelow = () => spellApproach(tMidi, target.letter, true);
        const chromAbove = () => spellApproach(tMidi, target.letter, false);
        if (kind === APPROACH) return [belowInScale ? scale.degree(k + 1) : chromBelow()];
        if (kind === ENCLOSURE) {
            if (!belowInScale) return [scale.degree(k + 1), chromBelow()];
            if (!aboveInScale) return [chromAbove(), scale.degree(k - 1)];
            return [scale.degree(k + 1), scale.degree(k - 1)];
        }
        return [];
    }

    // ---------- Ornament plans ----------
    // A plan says which notes of the shape are approached or enclosed, and is the same
    // in every cell, so the card's text gives the whole exercise. Lines are in eighths;
    // an approach before the very first note is a pickup. A plan fits when:
    // - every approached or enclosed note is a chord tone (1 3 5 7 of the chord built on
    //   the cell's degree) and lands on a beat
    // - every other beat has a chord tone, or the first note of an enclosure
    function isChordTone(off) { return [0, 2, 4, 6].includes(mod(off, 7)); }

    function planFits(shape, direction, plan) {
        const { cells } = cellDegrees(7, direction, 'up', shape, plan);
        let pos = cells[0][0].ornament === APPROACH ? -1 : 0;
        for (const cell of cells) {
            for (const n of cell) {
                pos += ORNAMENT_LENGTH[n.ornament];
                const onBeat = mod(pos, 2) === 0;
                if (n.ornament !== PLAIN && !(onBeat && isChordTone(n.off))) return false;
                if (onBeat && !isChordTone(n.off)) return false;
                pos++;
            }
        }
        return true;
    }

    // All plans that suit a card: they fit the beat, have at most one enclosure per cell,
    // and never make an ornament repeat the note next to it.
    function validPlans(card) {
        if (card.pattern === 'scale' || !isTertian(card.scale)) return [];
        const shape = forwardShape(card.pattern, card.direction, card.cell);
        let plans = [[]];
        for (let i = 0; i < shape.length; i++) {
            plans = plans.flatMap(p => [PLAIN, APPROACH, ENCLOSURE].map(o => p.concat(o)));
        }
        return plans.filter(plan => {
            if (plan.every(o => o === PLAIN) || plan.filter(o => o === ENCLOSURE).length > 1) return false;
            if (!planFits(shape, card.direction, plan)) return false;
            const notes = generateExercise(card.root, card.scale, card.pattern, card.direction, card.progression,
                { cell: card.cell, plan });
            return !notes.some((n, i) => i > 0 && (n.ornament || notes[i - 1].ornament) && toMidi(n) === toMidi(notes[i - 1]));
        });
    }

    // A random plan using only the allowed ornaments, or null if none suits the card.
    // Plans with and without an enclosure are equally likely when both exist.
    function randomPlan(card, rng, allowEnclosures) {
        rng = rng || Math.random;
        const plans = validPlans(card);
        const enclosed = allowEnclosures ? plans.filter(p => p.includes(ENCLOSURE)) : [];
        const approached = plans.filter(p => !p.includes(ENCLOSURE));
        const groups = [enclosed, approached].filter(g => g.length);
        return groups.length ? pick(pick(groups, rng), rng) : null;
    }

    // Shape as degrees of the chord/scale on each note: "1 →3 (5) low 7".
    // → marks an approached note, ( ) an enclosed one.
    function describeShape(shape, plan) {
        return shape.map((o, i) => {
            const name = o === 7 ? '8' : (o < 0 ? 'low ' : '') + (mod(o, 7) + 1);
            const orn = plan ? plan[i] : PLAIN;
            return orn === APPROACH ? '→' + name : orn === ENCLOSURE ? '(' + name + ')' : name;
        }).join(' ');
    }

    // The text a card needs beyond its name, direction and progression:
    // the shape (when the name doesn't already give it) and how to read it.
    function describeCard(card) {
        const plan = card.plan;
        if (card.pattern === 'scale') return { shape: '', rules: [] };
        if (!plan && !card.cell && !PATTERNS[card.pattern].fwd) return { shape: '', rules: [] };
        const rules = [];
        const startsWithPickup = plan && plan[card.direction.startsWith('backward') ? plan.length - 1 : 0] === APPROACH;
        if (plan && plan.includes(APPROACH)) {
            rules.push('→ Approach: play the half step below first. If that is in the scale, play the scale tone above instead.' +
                (startsWithPickup ? ' The first one is a pickup.' : ''));
        }
        if (plan && plan.includes(ENCLOSURE)) {
            rules.push('( ) Enclosure: play the scale tone above, then the half step below first. ' +
                'If the half step below is in the scale, play the half step above, then the scale tone below.');
        }
        if (card.direction !== 'forward') {
            rules.push((card.direction === 'backward' ? 'Backward' : 'Backward cells') + ': read right to left' +
                (plan ? '; approaches and enclosures still come before their note.' : '.'));
        }
        return { shape: describeShape(forwardShape(card.pattern, card.direction, card.cell), plan), rules };
    }

    // MIDI notes of the 1 3 5 7 chord on a scale degree, voiced for a backing drone: root
    // in the bass (E2..D#3), the rest in one octave above it (G3..F#4) so chords move little.
    function droneChord(scale, k) {
        return [0, 2, 4, 6].map((off, i) => {
            const low = i === 0 ? 40 : 55;
            return low + mod(toMidi(scale.degree(k + off)) - low, 12);
        });
    }

    // Returns an array of notes (with durations) ready to render and play.
    // The first note of each cell carries `chord`, the drone that starts there; an approach
    // or enclosure before it still sounds over the previous chord and resolves into it.
    // opts: { cell: interval list for melodic cells, plan: ornament per note of the shape }
    function generateExercise(rootName, scaleType, pattern, direction, progression, opts) {
        opts = Object.assign({}, opts);
        if (pattern === 'melodic-cells' && !opts.cell) opts.cell = randomCell(Math.random, direction, progression);
        const scale = buildScale(rootName, scaleType);
        const asNote = (n) => Object.assign(n, { duration: '8' });
        let notes = [];
        if (pattern === 'scale') {
            notes = fullScaleDegrees(scale.len, direction).map(k => asNote(scale.degree(k)));
            notes[0].chord = droneChord(scale, 0);
        } else {
            const shape = forwardShape(pattern, direction, opts.cell);
            const { cells, ending } = cellDegrees(scale.len, direction, progression, shape, opts.plan);
            for (const n of [].concat(...cells, ending || [])) {
                for (const a of approachNotes(scale, n.k, n.ornament)) notes.push(Object.assign(asNote(a), { ornament: true }));
                const note = asNote(scale.degree(n.k));
                if (n.chordOn !== null) note.chord = droneChord(scale, n.chordOn);
                notes.push(note);
            }
            if (cells[0][0].ornament === APPROACH) notes[0].pickup = true;
        }
        notes[notes.length - 1].duration = 'q';
        return fitRange(notes);
    }

    // ---------- Melodic cells ----------
    // A cell is a short motif of diatonic intervals, given as signed scale steps
    // (+2 = up a third, -1 = down a second), sequenced through the scale like the
    // other patterns.
    function cellOffsets(cell) {
        const out = [0];
        for (const step of cell) out.push(out[out.length - 1] + step);
        return out;
    }

    function describeCell(cell) {
        return cell.map(st => (st > 0 ? '↑' : '↓') + (Math.abs(st) + 1)).join(' ');
    }

    // The cell as scale degrees when built on the tonic, e.g. "1 3 2 5". Notes under
    // the tonic are marked "low".
    function describeCellDegrees(cell, plan) { return describeShape(cellOffsets(cell), plan); }

    // Common cells, written as offsets from the degree they're built on.
    const CELL_LIBRARY = [
        [0, 1, 2, 4],     // 1 2 3 5
        [0, 2, 1, 3],     // 1 3 2 4
        [0, 2, 3, 4],     // 1 3 4 5
        [0, 2, 1, 0],     // 1 3 2 1
        [0, 2, 4, 2],     // 1 3 5 3
        [0, 2, 4, 3],     // 1 3 5 4
        [0, 4, 3, 2],     // 1 5 4 3
        [0, 4, 2, 1],     // 1 5 3 2
        [0, 4, 2, 3],     // 1 5 3 4
        [0, 3, 2, 1],     // 1 4 3 2
        [0, 3, 2, 4],     // 1 4 3 5
        [0, 1, 4, 2],     // 1 2 5 3
        [0, 4, 5, 4],     // 1 5 6 5
        [0, -1, 0, 2],    // 1 low-7 1 3   (lower neighbour)
        [0, 1, 0, 2],     // 1 2 1 3       (upper neighbour)
        [0, 1, -1, 0],    // 1 2 low-7 1   (turn around the note)
        [0, 2, 1, -1, 0]  // 1 3 2 low-7 1
    ].map(offs => offs.slice(1).map((o, i) => o - offs[i]));

    // Scale steps from the last note of one cell to the first note of the next.
    // 0 means the same note twice in a row. Alternating cells always join by step.
    function cellJoin(cell, direction, progression) {
        const move = progression === 'up' ? 1 : -1;
        if (direction.endsWith('-alt')) return move;
        const net = cellOffsets(cell).pop();
        return direction === 'forward' ? move - net : move + net;
    }

    // Consecutive cells must not repeat a note or leap more than a 5th between them.
    function cellJoinOk(cell, direction, progression) {
        const j = Math.abs(cellJoin(cell, direction, progression));
        return j >= 1 && j <= 4;
    }

    // Shape rules for random cells:
    // - 3 to 5 notes covering no more than a 6th
    // - at least one leap (otherwise it's a scale run), at most one of a 4th or more
    // - not just stacked thirds (those are the Triads and Seventh Chords patterns)
    // - a leap of a 4th or more is never extended by another leap the same way
    // - a leap is never immediately undone, and at most one note is revisited
    function cellOk(cell) {
        const offs = cellOffsets(cell), size = cell.map(Math.abs);
        if (cell.length < 2 || cell.length > 4 || size.some(n => n < 1)) return false;
        if (Math.max(...offs) - Math.min(...offs) > 5) return false;
        if (!size.some(n => n >= 2) || size.filter(n => n >= 3).length > 1) return false;
        if (cell.every(st => st === cell[0])) return false;
        for (let i = 1; i < cell.length; i++) {
            const sameWay = cell[i] * cell[i - 1] > 0;
            if (sameWay && Math.min(size[i], size[i - 1]) >= 2 && Math.max(size[i], size[i - 1]) >= 3) return false;
            if (cell[i] === -cell[i - 1] && size[i] >= 2) return false;
        }
        return new Set(offs).size >= offs.length - 1;
    }

    // A cell suited to the direction and progression: half the time a common one from
    // the library, otherwise a new random shape (mostly 4 notes).
    function randomCell(rng, direction, progression) {
        rng = rng || Math.random;
        direction = direction || 'forward';
        progression = progression || 'up';
        const joins = (c) => cellJoinOk(c, direction, progression);
        const library = CELL_LIBRARY.filter(joins);
        const fromLibrary = () => library[Math.floor(rng() * library.length)].slice();
        if (rng() < 0.5) return fromLibrary();
        const SIZES = [1, 1, 1, 2, 2, 2, 3, 3, 4, 5]; // weight toward steps and thirds
        const r = rng();
        const n = r < 0.2 ? 2 : r < 0.8 ? 3 : 4; // intervals; notes = n + 1
        for (let tries = 0; tries < 500; tries++) {
            const cell = [];
            for (let i = 0; i < n; i++) cell.push(SIZES[Math.floor(rng() * SIZES.length)] * (rng() < 0.55 ? 1 : -1));
            if (cellOk(cell) && joins(cell)) return cell;
        }
        return fromLibrary();
    }

    // Shift a whole line by octaves so it sits within the guitar's comfortable written
    // range (E3..E6, a 24-fret neck) when possible.
    const LOW = 52, HIGH = 88;
    function fitRange(notes) {
        const midis = notes.filter(n => !n.rest).map(toMidi);
        const lo = Math.min(...midis), hi = Math.max(...midis);
        // Pick the octave shift that leaves the fewest semitones outside the range
        // (ties: the smallest shift). Wide lines may poke out by a note or two.
        let best = 0, bestOver = Infinity;
        for (const shift of [0, -1, 1, -2, 2]) {
            const over = Math.max(0, LOW - (lo + 12 * shift)) + Math.max(0, hi + 12 * shift - HIGH);
            if (over < bestOver) { bestOver = over; best = shift; }
        }
        if (best) notes.forEach(n => { if (!n.rest) n.octave += best; });
        return notes;
    }

    // ---------- Difficulty levels (auto mode) ----------
    const ALL_KEYS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const MAJOR_MODES = ['major', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'];
    const ALL_DIRS = Object.keys(DIRECTIONS);
    const RUNS = ['scale', '3-note', '4-note', '6-note'];
    const INTERVALS = ['thirds', 'fourths', 'fifths', 'sixths', 'sevenths'];
    const CHORDAL = ['triads', 'chords', 'arpeggios', 'pivot-arpeggios'];

    const PRO_ORNAMENTS = { chance: 0.5, patterns: INTERVALS.concat(RUNS, CHORDAL, 'melodic-cells'), enclosures: true };

    // Each level is a list of pools; a card picks a pool (by weight), then one
    // option from each field of that pool. `ornaments` is how often cards with those
    // patterns get approaches (and enclosures), when any plan suits the card.
    const LEVELS = {
        easy: {
            name: 'Easy',
            description: 'Major scales and thirds, fourths and fifths on every natural root.',
            pools: [
                { weight: 1, keys: NATURAL_KEYS, scales: ['major'], patterns: ['scale'],
                  directions: ['forward', 'forward-backward-alt'], progressions: ['up'] },
                { weight: 2, keys: NATURAL_KEYS, scales: ['major'], patterns: ['thirds', 'fourths', 'fifths'],
                  directions: ['forward'], progressions: ['up'] }
            ]
        },
        medium: {
            name: 'Medium',
            description: 'Major scales on every natural root: runs, groups and all intervals.',
            pools: [
                { weight: 1, keys: NATURAL_KEYS, scales: ['major'], patterns: RUNS.concat(INTERVALS),
                  directions: ALL_DIRS, progressions: ['up', 'down'] }
            ]
        },
        hard: {
            name: 'Hard',
            description: 'Every major-scale mode in all 12 keys, including triads and arpeggios, some with approach notes.',
            pools: [
                { weight: 1, ornaments: { chance: 0.4, patterns: CHORDAL, enclosures: false }, keys: ALL_KEYS, scales: MAJOR_MODES, patterns: RUNS.concat(INTERVALS, CHORDAL),
                  directions: ALL_DIRS, progressions: ['up', 'down'] }
            ]
        },
        pro: {
            name: 'Pro',
            description: 'Melodic & harmonic minor modes, ethnic and symmetric scales, melodic cells, approaches and enclosures.',
            pools: [
                { weight: 3, ornaments: PRO_ORNAMENTS, keys: ALL_KEYS,
                  scales: Object.keys(SCALES).filter(s => isTertian(s)),
                  patterns: RUNS.concat(INTERVALS, CHORDAL), directions: ALL_DIRS, progressions: ['up', 'down'] },
                { weight: 2, ornaments: PRO_ORNAMENTS, keys: ALL_KEYS,
                  scales: Object.keys(SCALES).filter(s => isTertian(s)),
                  patterns: ['melodic-cells'], directions: ALL_DIRS, progressions: ['up', 'down'] },
                { weight: 1, keys: ALL_KEYS, scales: Object.keys(SCALES).filter(s => !isTertian(s)),
                  patterns: RUNS, directions: ALL_DIRS, progressions: ['up', 'down'] }
            ]
        }
    };

    function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

    // Returns { root, scale, pattern, direction, progression, cell?, plan? }. `key` entries are either
    // pitch-class numbers (spelled per scale) or explicit root names.
    function drawCard(level, rng) {
        rng = rng || Math.random;
        const pools = LEVELS[level].pools;
        const total = pools.reduce((s, p) => s + p.weight, 0);
        let r = rng() * total, pool = pools[0];
        for (const p of pools) { if ((r -= p.weight) < 0) { pool = p; break; } }
        const scale = pick(pool.scales, rng);
        const key = pick(pool.keys, rng);
        const root = typeof key === 'number' ? bestRootName(key, scale) : key;
        const card = {
            root, scale,
            pattern: pick(pool.patterns, rng),
            direction: null,
            progression: pick(pool.progressions, rng)
        };
        const dirs = pool.directions.filter(d => directionAllowed(card.pattern, d));
        card.direction = pick(dirs.length ? dirs : ['forward'], rng);
        if (card.pattern === 'melodic-cells') card.cell = randomCell(rng, card.direction, card.progression);
        const orn = pool.ornaments;
        if (orn && orn.patterns.includes(card.pattern) && rng() < orn.chance) {
            const plan = randomPlan(card, rng, orn.enclosures);
            if (plan) card.plan = plan;
        }
        return card;
    }

    function cardId(c) { return [c.root, c.scale, c.pattern, c.direction, c.progression, (c.cell || []).join(',')].concat(c.plan ? c.plan.join(',') : []).join('|'); }

    return {
        describeCard, validPlans, randomPlan, planFits, approachNotes, APPROACH, ENCLOSURE,
        describeCell, describeCellDegrees, randomCell, cellOk, cellJoin, cellJoinOk, cellOffsets, CELL_LIBRARY,
        LETTERS, SCALES, PATTERNS, DIRECTIONS, PROGRESSIONS, LEVELS, PITCH_CLASSES, NATURAL_KEYS,
        noteName, toMidi, parseFormula, isTertian, patternAllowed, directionAllowed, bestRootName, pitchClassOf,
        buildScale, generateExercise, drawCard, cardId, mod
    };
});
