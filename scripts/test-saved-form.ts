// Sorted's Saved form block, as this site reads it ($lib/site/saved-form.ts and the 'form' added section).
// Run: npx tsx scripts/test-saved-form.ts
import { readSavedForm, checkSavedForm, emptyAnswers, safeRedirect } from '../src/lib/site/saved-form';
import { addedSection } from '../src/lib/site/added-sections';

let passed = 0;
const failures: string[] = [];
const ok = (label: string, actual: unknown, expected: unknown) =>
	JSON.stringify(actual) === JSON.stringify(expected) ? passed++ : failures.push(`${label}\n    expected ${JSON.stringify(expected)}\n    actual   ${JSON.stringify(actual)}`);

const served = {
	id: 'f1',
	name: 'Breakfast sign up',
	fields: [
		{ id: 'first', type: 'first_name', label: 'First name', width: 'half', options: [] },
		{ id: 'email', type: 'email', label: 'Email', required: false, options: [] },
		{ id: 'role', type: 'role', label: 'Role', options: [] },
		{ id: 'topic', type: 'radio', label: 'Topic', required: true, options: ['Sales', 'Support'] },
		{ id: 'bad', type: 'select', label: 'One', options: ['Only'] },
		{ id: 'odd', type: 'colour', label: 'X' }
	],
	submitLabel: '',
	thankYou: '',
	askConsent: true,
	consentLabel: ''
};
const form = readSavedForm(served)!;
ok('unknown types and one-choice lists are dropped', form.fields.map((f) => f.id), ['first', 'email', 'role', 'topic']);
ok('email is always required', form.fields[1].required, true);
ok('no redirect unless the form has one', form.redirectUrl, '');
ok('a redirect is read', readSavedForm({ ...served, redirectUrl: '/thank-you' })?.redirectUrl, '/thank-you');
ok('unsafe redirects are dropped', ['//evil.com', 'javascript:alert(1)', 'data:x', 'thanks', 42].map(safeRedirect), ['', '', '', '', '']);
ok('the name is kept for analytics', form.name, 'Breakfast sign up');
ok('defaults', [form.submitLabel, !!form.thankYou], ['Send', true]);
ok('no email field = nothing to draw', readSavedForm({ fields: [{ id: 'a', type: 'text', label: 'A' }] }), null);
ok('checks', Object.keys(checkSavedForm(form.fields, { ...emptyAnswers(form), email: 'x' })).sort(), ['email', 'topic']);
ok('good answers pass', checkSavedForm(form.fields, { first: 'A', email: 'a@b.co', topic: 'Sales' }), {});
ok('the section', addedSection({ id: 'b1', template: 'form', pageKey: 'platform', title: 'Ask', form: served })?.template, 'form');
ok('position defaults to left', (addedSection({ id: 'b1', template: 'form', pageKey: 'platform', form: served }) as { position?: string })?.position, 'left');
ok('centre is read', (addedSection({ id: 'b1', template: 'form', pageKey: 'platform', form: served, position: 'centre' }) as { position?: string })?.position, 'centre');
ok('right and the button position are read', (({ position, buttonPosition }) => [position, buttonPosition])(addedSection({ id: 'b1', template: 'form', pageKey: 'platform', form: served, position: 'right', buttonPosition: 'centre' }) as { position: string; buttonPosition: string }), ['right', 'centre']);
ok('the button sits left unless told', (addedSection({ id: 'b1', template: 'form', pageKey: 'platform', form: served }) as { buttonPosition?: string })?.buttonPosition, 'left');
ok('a section with no form is not drawn', addedSection({ id: 'b1', template: 'form', pageKey: 'platform', form: null }), null);
ok('a section with no page is not drawn', addedSection({ id: 'b1', template: 'form', pageKey: '', form: served }), null);

{
	ok('a consent form has no notice', form.notice, '');
	const li = readSavedForm({ ...served, askConsent: true, lawfulBasis: 'legitimate_interest', notice: 'We will email you.' })!;
	ok('legitimate interest: no tick box, its notice', [li.askConsent, li.notice], [false, 'We will email you.']);
	ok('legitimate interest with no wording: the default notice', readSavedForm({ ...served, lawfulBasis: 'legitimate_interest' })!.notice.startsWith('Privacy Culture will use'), true);
}
{
	const withText = readSavedForm({ ...served, fields: [...served.fields, { id: 'intro', type: 'content', html: '<div>Read <b>this</b><script>x</script></div>' }, { id: 'blank', type: 'content', html: '<p></p>' }] })!;
	ok('a Text block is cleaned again here', withText.fields.find((f) => f.id === 'intro')?.html, '<p>Read <strong>this</strong></p>');
	ok('an empty Text block is dropped', withText.fields.some((f) => f.id === 'blank'), false);
	ok('a Text block has no answer', 'intro' in emptyAnswers(withText), false);
	ok('a Text block is never an error', 'intro' in checkSavedForm(withText.fields, {}), false);
}
if (failures.length) {
	console.error(`saved form: ${passed} passed, ${failures.length} failed`);
	for (const f of failures) console.error(`  ✗ ${f}`);
	process.exit(1);
}
console.log(`saved form: ${passed} passed`);
