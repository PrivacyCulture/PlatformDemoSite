// GA4 events from the site's code: held until Statistics consent, sent after it, never without it.
// npx tsx scripts/test-ga4.ts
import { cleanGaParams, createGaSender, MAX_QUEUED, type GaHost } from '../src/lib/site/ga4.ts';

let failures = 0;
function check(name: string, cond: boolean, detail = '') {
	console.log(`  ${cond ? '✓' : '✗'} ${name}${cond || !detail ? '' : `\n      ${detail}`}`);
	if (!cond) failures++;
}

function fakeWindow() {
	const listeners = new Map<string, (() => void)[]>();
	const sent: unknown[][] = [];
	const w: GaHost & { fire(type: string): void; sent: unknown[][]; accept(): void; decline(): void } = {
		sent,
		addEventListener(type, fn) {
			listeners.set(type, [...(listeners.get(type) ?? []), fn]);
		},
		fire(type) {
			for (const fn of listeners.get(type) ?? []) fn();
		},
		accept() {
			w.Cookiebot = { hasResponse: true, consent: { statistics: true } };
			w.gtag = (...args: unknown[]) => sent.push(args);
			w.fire('CookiebotOnAccept');
		},
		decline() {
			w.Cookiebot = { hasResponse: true, consent: { statistics: false } };
			w.fire('CookiebotOnConsentReady');
		}
	};
	return w;
}
const immediate = (fn: () => void) => fn();

check('empty parameters are dropped', JSON.stringify(cleanGaParams({ a: '', b: null, c: undefined, d: 'x', e: 0 })) === '{"d":"x","e":0}');
check('long values are cut to 100', (cleanGaParams({ a: 'x'.repeat(150) }).a as string).length === 100);

{
	const w = fakeWindow();
	w.gtag = (...args: unknown[]) => w.sent.push(args);
	const ga = createGaSender(w, immediate);
	check('sent at once when gtag is there', ga.send('keyword_content_served', { variant_id: 'a' }) === 'sent');
	check('… as a gtag event', JSON.stringify(w.sent[0]) === '["event","keyword_content_served",{"variant_id":"a"}]');
}
{
	const w = fakeWindow();
	const ga = createGaSender(w, immediate);
	check('held before consent', ga.send('demo_booked', { utm_term: 'x' }) === 'queued' && w.sent.length === 0);
	w.accept();
	check('sent once the visitor accepts', w.sent.length === 1 && ga.pending() === 0);
}
{
	const w = fakeWindow();
	const ga = createGaSender(w, immediate);
	ga.send('demo_booked');
	w.decline();
	check('thrown away when the visitor declines', ga.pending() === 0 && w.sent.length === 0);
	check('nothing is held after declining', ga.send('demo_booked') === 'dropped');
}
{
	const w = fakeWindow();
	const ga = createGaSender(w, immediate);
	for (let i = 0; i < MAX_QUEUED + 5; i++) ga.send('e');
	check(`at most ${MAX_QUEUED} are held`, ga.pending() === MAX_QUEUED);
}
{
	// Cookiebot can fire its event before it has run the gtag snippet.
	const w = fakeWindow();
	const later: (() => void)[] = [];
	const ga = createGaSender(w, (fn) => later.push(fn));
	ga.send('e');
	w.Cookiebot = { hasResponse: true, consent: { statistics: true } };
	w.fire('CookiebotOnAccept');
	check('waits for gtag to appear', w.sent.length === 0 && later.length === 1);
	w.gtag = (...args: unknown[]) => w.sent.push(args);
	later.shift()!();
	check('… and sends when it does', w.sent.length === 1);
}

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
