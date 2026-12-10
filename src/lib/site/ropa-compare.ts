/**
 * The RoPA before/after slider (RopaCompareSlider.svelte): the spreadsheet it draws, and the rules
 * for where the handle is. Pure — no DOM — so the timeline and the key steps are tested offline
 * (scripts/test-ropa-compare.ts).
 */
import sample from './ropa-sample.json';

export type RopaCellStyle = 'warning' | 'error' | 'muted' | 'selected' | 'comment';
export type RopaCell = { text: string; style: RopaCellStyle[] };
export type RopaStickyNote = { text: string; left: string; top: string; rotate: number };
export type RopaSheet = {
	fileName: string;
	fileMeta: string;
	formulaBar: { cell: string; text: string };
	columns: string[];
	header: string[];
	rows: RopaCell[][];
	sheetTabs: string[];
	stickyNotes: RopaStickyNote[];
};

const STYLES: readonly RopaCellStyle[] = ['warning', 'error', 'muted', 'selected', 'comment'];
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
// A sticky note's position is a length in the sheet's own container units; anything else is dropped
// rather than written into a style attribute.
const LENGTH = /^-?\d+(\.\d+)?(cqw|%|px)$/;

function cell(v: unknown): RopaCell {
	if (typeof v === 'string') return { text: v, style: [] };
	const r = rec(v);
	const style = arr(r.style).filter((s): s is RopaCellStyle => STYLES.includes(s as RopaCellStyle));
	return { text: str(r.text), style };
}

/** The spreadsheet, read defensively: a malformed row or note costs only itself. */
export function readRopaSheet(v: unknown): RopaSheet {
	const r = rec(v);
	const formula = rec(r.formulaBar);
	return {
		fileName: str(r.fileName),
		fileMeta: str(r.fileMeta),
		formulaBar: { cell: str(formula.cell), text: str(formula.text) },
		columns: arr(r.columns).map(str),
		header: arr(r.header).map(str),
		rows: arr(r.rows).filter(Array.isArray).map((row) => (row as unknown[]).map(cell)),
		sheetTabs: arr(r.sheetTabs).map(str).filter(Boolean),
		stickyNotes: arr(r.stickyNotes)
			.map(rec)
			.filter((n) => str(n.text) && LENGTH.test(str(n.left)) && LENGTH.test(str(n.top)))
			.map((n) => ({
				text: str(n.text),
				left: str(n.left),
				top: str(n.top),
				rotate: typeof n.rotate === 'number' && Number.isFinite(n.rotate) ? Math.max(-10, Math.min(10, n.rotate)) : 0
			}))
	};
}

export const ROPA_SAMPLE: RopaSheet = readRopaSheet(sample);

/** The class names a cell carries in the sheet (see the component's styles). */
export function cellClass(c: RopaCell): string {
	return c.style.map((s) => `c-${s}`).join(' ');
}

// ── the handle ─────────────────────────────────────────────────────────────────────────────

/** Where the sweep rests: mostly spreadsheet, then mostly Estate View (percent of the width). */
export const SWEEP_HIGH = 88;
export const SWEEP_LOW = 12;
/** After a drag or a key press, the loop waits this long and carries on from where the handle is. */
export const RESUME_AFTER_MS = 3500;
/** Where the handle starts with reduced motion (no autoplay). */
export const STILL_POSITION = 50;

type Leg = { seconds: number; from: number; to: number };
/** One cycle: hold on the spreadsheet, sweep, hold on the Estate View, sweep back (9.6 s). */
export const SWEEP: readonly Leg[] = [
	{ seconds: 1.6, from: SWEEP_HIGH, to: SWEEP_HIGH },
	{ seconds: 2.6, from: SWEEP_HIGH, to: SWEEP_LOW },
	{ seconds: 2.8, from: SWEEP_LOW, to: SWEEP_LOW },
	{ seconds: 2.6, from: SWEEP_LOW, to: SWEEP_HIGH }
];
export const SWEEP_SECONDS = SWEEP.reduce((s, l) => s + l.seconds, 0);

/** Cubic ease-in-out. */
export function ease(t: number): number {
	const x = Math.max(0, Math.min(1, t));
	return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** The handle's position `seconds` into the loop (any number of cycles in). */
export function sweepAt(seconds: number): number {
	let t = ((seconds % SWEEP_SECONDS) + SWEEP_SECONDS) % SWEEP_SECONDS;
	for (const leg of SWEEP) {
		if (t <= leg.seconds) return leg.from + (leg.to - leg.from) * ease(t / leg.seconds);
		t -= leg.seconds;
	}
	return SWEEP_HIGH;
}

/**
 * The point in the loop to carry on from so the handle does not jump: on the sweep towards the
 * Estate View, at the moment it passes `pos`. A position outside the sweep's range starts at the
 * nearer rest (the hold on the spreadsheet, or the hold on the Estate View).
 */
export function phaseFor(pos: number): number {
	const [hold, sweep] = SWEEP;
	if (pos >= SWEEP_HIGH) return 0;
	if (pos <= SWEEP_LOW) return hold.seconds + sweep.seconds;
	let lo = 0;
	let hi = 1;
	for (let i = 0; i < 40; i++) {
		const m = (lo + hi) / 2;
		if (sweep.from + (sweep.to - sweep.from) * ease(m) > pos) lo = m;
		else hi = m;
	}
	return hold.seconds + ((lo + hi) / 2) * sweep.seconds;
}

export function clampPosition(p: number): number {
	return Number.isFinite(p) ? Math.max(0, Math.min(100, p)) : STILL_POSITION;
}

/** Where a key moves the handle to, or null for a key the slider does not use. */
export function positionForKey(key: string, shift: boolean, pos: number): number | null {
	const step = shift ? 10 : 3;
	if (key === 'ArrowLeft' || key === 'ArrowDown') return clampPosition(pos - step);
	if (key === 'ArrowRight' || key === 'ArrowUp') return clampPosition(pos + step);
	if (key === 'PageDown') return clampPosition(pos - 10);
	if (key === 'PageUp') return clampPosition(pos + 10);
	if (key === 'Home') return 0;
	if (key === 'End') return 100;
	return null;
}
