// Offline: passing a shared widget's actions on to Sorted, and taking a contact code off an address.
// Run: npx tsx scripts/test-widget-forward.ts
//
// Both directions matter. A field passed that the contract does not list is data sent where it was
// never meant to go; a code left on an address reaches every analytics tag on the page.
import { actionRule, isCode, overLimit, pickFields, takeWidgetCode, widgetApiPath, widgetHasActions, CONTRACT } from '../src/lib/site/widget-forward';

let failures = 0;
let passes = 0;
function check(cond: unknown, msg: string) {
	if (cond) passes++;
	else {
		failures++;
		console.error('✗', msg);
	}
}
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const pulse = CONTRACT.widgets['operations-pulse'];
check(!!pulse, 'the Operations Pulse has actions');
check(widgetHasActions('operations-pulse') && !widgetHasActions('ropa-slider'), 'only widgets with actions are given an api');
check(widgetApiPath('operations-pulse') === '/api/widgets/operations-pulse', 'the forwarder path');
check(actionRule('operations-pulse', 'anonymous')?.cookie === 'never', 'anonymous never reads the contact code');
check(actionRule('operations-pulse', 'session')?.method === 'GET', 'session is a GET');
check(actionRule('operations-pulse', 'constructor') === null && actionRule('nope', 'session') === null, 'no rule for an unknown action or widget');
check(eq(pickFields(actionRule('operations-pulse', 'anonymous')!, { answers: [4], email: 'a@b.co', code: 'x' }), { answers: [4] }), 'an anonymous result carries the answers and nothing else');
check(eq(pickFields(actionRule('operations-pulse', 'link')!, [1, 2]), {}), 'a body that is not an object carries nothing');

const code = 'abcdefghjk';
check(isCode(pulse.code, code) && !isCode(pulse.code, 'ABCDEFGHJK') && !isCode(pulse.code, 'abcdefghil'), 'only a well-formed code counts');

const t = takeWidgetCode(new URL(`https://platform.example/pulse?utm_source=email&c=${code}#top`));
check(t?.location === '/pulse?utm_source=email#top', 'the code is taken off and everything else kept');
check(eq(t?.cookies, [{ name: pulse.code!.cookie, value: code, path: '/api/widgets/operations-pulse', maxAge: pulse.code!.maxAgeSeconds }]), 'it is kept for the Pulse forwarder only');
check(takeWidgetCode(new URL('https://platform.example/pricing?c=nope')) === null, 'a c that is not a code is left alone');
check(takeWidgetCode(new URL('https://platform.example/pricing')) === null, 'nothing to take');
check(takeWidgetCode(new URL(`https://platform.example/?c=${code}`))?.location === '/', 'the home page keeps its slash');

check(!overLimit('k', 2, 1000) && !overLimit('k', 2, 2000) && overLimit('k', 2, 3000), 'a third call in a minute is refused');
check(!overLimit('k', 2, 62_000), 'a minute later it is allowed again');

console.log(`test-widget-forward: ${passes} passed${failures ? `, ${failures} failed` : ''}`);
if (failures) process.exit(1);
