// Offline: the RoPA before/after slider's rules (src/lib/site/ropa-compare.ts).
// Run: npx tsx scripts/test-ropa-compare.ts
import {
	ROPA_SAMPLE,
	SWEEP,
	SWEEP_HIGH,
	SWEEP_LOW,
	SWEEP_SECONDS,
	cellClass,
	clampPosition,
	ease,
	phaseFor,
	positionForKey,
	readRopaSheet,
	sweepAt
} from '../src/lib/site/ropa-compare';

let failures = 0;
let passes = 0;
function check(cond: unknown, msg: string) {
	if (cond) passes++;
	else {
		failures++;
		console.error('✗', msg);
	}
}
const near = (a: number, b: number, eps = 0.05) => Math.abs(a - b) <= eps;

// ── the sample spreadsheet ──
check(ROPA_SAMPLE.fileName.endsWith('.xlsx'), 'the sample names its file');
check(ROPA_SAMPLE.header.length === 10 && ROPA_SAMPLE.columns.length === 10, 'ten columns, ten headings');
check(ROPA_SAMPLE.rows.length === 23, 'all 23 rows read');
check(ROPA_SAMPLE.rows.every((r) => r.length === 10), 'every row has ten cells');
check(ROPA_SAMPLE.stickyNotes.length === 2, 'both sticky notes read');
check(ROPA_SAMPLE.sheetTabs[0] === 'RoPA', 'the first tab is RoPA');
check(ROPA_SAMPLE.formulaBar.cell === 'G9', 'the formula bar shows G9');
const selected = ROPA_SAMPLE.rows.flat().filter((c) => c.style.includes('selected'));
check(selected.length === 1 && selected[0].text === ROPA_SAMPLE.formulaBar.text, 'the selected cell is the one in the formula bar');

// ── reading is defensive ──
const bad = readRopaSheet({
	rows: [['plain', { text: 'x', style: ['warning', 'bogus'] }, 42], 'not a row'],
	stickyNotes: [
		{ text: 'ok', left: '10cqw', top: '5cqw', rotate: 99 },
		{ text: 'injected', left: '1px;background:url(x)', top: '0' },
		{ text: '', left: '1cqw', top: '1cqw' }
	]
});
check(bad.rows.length === 1, 'a row that is not a list is dropped');
check(bad.rows[0][0].text === 'plain' && bad.rows[0][0].style.length === 0, 'a plain string is a cell');
check(bad.rows[0][1].style.join() === 'warning', 'an unknown style is dropped');
check(bad.rows[0][2].text === '', 'a cell that is neither is blank');
check(bad.stickyNotes.length === 1, 'a note with a position that is not a length, or no words, is dropped');
check(bad.stickyNotes[0].rotate === 10, 'a note’s tilt is capped');
check(readRopaSheet(null).rows.length === 0, 'nothing reads as an empty sheet');
check(cellClass({ text: '', style: ['selected', 'warning'] }) === 'c-selected c-warning', 'cell classes');

// ── the loop ──
check(near(SWEEP_SECONDS, 9.6, 1e-9), 'one cycle is 9.6 s');
check(ease(0) === 0 && ease(1) === 1 && near(ease(0.5), 0.5, 1e-9), 'ease runs 0 → 1 through ½');
check(ease(-1) === 0 && ease(2) === 1, 'ease is clamped');
check(sweepAt(0) === SWEEP_HIGH && sweepAt(1.6) === SWEEP_HIGH, 'it holds on the spreadsheet for 1.6 s');
check(near(sweepAt(1.6 + 1.3), (SWEEP_HIGH + SWEEP_LOW) / 2), 'it is halfway at the middle of the sweep');
check(near(sweepAt(4.2), SWEEP_LOW) && near(sweepAt(7), SWEEP_LOW), 'it holds on the Estate View for 2.8 s');
check(near(sweepAt(9.6), SWEEP_HIGH) && near(sweepAt(9.6 + 2.9), sweepAt(2.9)), 'it loops');
check(near(sweepAt(-1), sweepAt(SWEEP_SECONDS - 1)), 'a negative time wraps');
let prev = sweepAt(1.6);
let monotone = true;
for (let t = 1.6; t <= 4.2; t += 0.05) {
	const v = sweepAt(t);
	if (v > prev + 1e-9) monotone = false;
	prev = v;
}
check(monotone, 'the sweep towards the Estate View only moves one way');
check(SWEEP.every((l) => l.seconds > 0), 'every leg takes time');

// ── resuming from where the reader left it: no jump ──
for (const p of [80, 50, 30, 13, 87]) {
	check(near(sweepAt(phaseFor(p)), p, 0.01), `resuming at ${p}% carries on from ${p}%`);
}
check(phaseFor(95) === 0 && sweepAt(phaseFor(95)) === SWEEP_HIGH, 'beyond the spreadsheet rest it starts at that rest');
check(near(sweepAt(phaseFor(3)), SWEEP_LOW), 'beyond the Estate View rest it starts at that rest');

// ── keys ──
check(positionForKey('ArrowLeft', false, 50) === 47, 'Left moves 3%');
check(positionForKey('ArrowRight', true, 50) === 60, 'Shift+Right moves 10%');
check(positionForKey('ArrowLeft', false, 1) === 0, 'it stops at 0');
check(positionForKey('ArrowRight', true, 95) === 100, 'it stops at 100');
check(positionForKey('Home', false, 50) === 0 && positionForKey('End', false, 50) === 100, 'Home and End');
check(positionForKey('Tab', false, 50) === null, 'other keys are left alone');
check(clampPosition(Number.NaN) === 50 && clampPosition(-5) === 0 && clampPosition(140) === 100, 'positions are clamped');

console.log(`test-ropa-compare: ${passes} passed${failures ? `, ${failures} failed` : ''}`);
if (failures) process.exit(1);
