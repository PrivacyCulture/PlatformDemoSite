// Offline: the shared widgets in static/widgets/ are exactly what Sorted built and published.
// Run: npx tsx scripts/test-shared-widgets.ts
//
// The widgets are built once in Sorted (its widgets/ folder) and copied here by its
// `npm run widgets:publish`, which also writes src/lib/site/shared-widgets.json: every file and
// its SHA-256. A file edited here, missing, or left over from an older build fails this test.
// Never edit these files here: change the widget in Sorted, build, publish, and commit the result.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import list from '../src/lib/site/shared-widgets.json';

let failures = 0;
let passes = 0;
function check(cond: unknown, msg: string) {
	if (cond) passes++;
	else {
		failures++;
		console.error('✗', msg);
	}
}

const dir = join(import.meta.dirname, '..', 'static', 'widgets');
const files = list.files as Record<string, string>;
const widgets = list.widgets as Record<string, { tag: string; file: string }>;

function under(d: string): string[] {
	if (!existsSync(d)) return [];
	return readdirSync(d).flatMap((n) => {
		const p = join(d, n);
		return statSync(p).isDirectory() ? under(p) : [relative(dir, p).split(sep).join('/')];
	});
}

const present = under(dir).sort();
check(present.length > 0, 'static/widgets/ holds the published widgets');
for (const [rel, sha] of Object.entries(files)) {
	const p = join(dir, rel);
	check(existsSync(p), `${rel} is there`);
	if (existsSync(p)) check(createHash('sha256').update(readFileSync(p)).digest('hex') === sha, `${rel} is exactly the file Sorted published`);
}
check(present.every((rel) => rel in files), `nothing in static/widgets/ that Sorted did not publish (${present.filter((r) => !(r in files)).join(', ') || 'none'})`);
for (const [id, w] of Object.entries(widgets)) {
	check(w.file in files, `the ${id} widget's file is in the list`);
	check(/^pcl-[a-z0-9-]+$/.test(w.tag), `the ${id} widget's element name is a valid custom element name`);
}
check('ropa-slider' in widgets, 'the RoPA slider is published');
check('operations-pulse' in widgets, 'the Operations Pulse is published');

// The contract (what a widget's actions may carry to Sorted) is Sorted's own file, byte for byte.
const contractPath = join(import.meta.dirname, '..', 'src', 'lib', 'site', 'widget-contract.json');
check(existsSync(contractPath), 'the widget contract is there');
if (existsSync(contractPath)) check(createHash('sha256').update(readFileSync(contractPath)).digest('hex') === (list as { contract?: string }).contract, 'the widget contract is exactly the one Sorted published');

console.log(`test-shared-widgets: ${passes} passed${failures ? `, ${failures} failed` : ''}`);
if (failures) process.exit(1);
