/**
 * Sorted's Saved form block, as this site draws it: a form built in Sorted (Website → Tools →
 * Forms). Sorted attaches the form to the block as this channel serves it — the draft on the dev
 * site, the published copy on live — with nothing private in it. block-pages.ts writes it as the
 * 'form' added section; components/site/SavedForm.svelte draws it and posts to /api/form-response,
 * which forwards to Sorted (POST /api/platform-form). Sorted checks the answers again and records,
 * emails and sends them on.
 *
 * Keep the field types in step with Sorted's src/lib/website-form.ts: an unknown type is dropped
 * here, never drawn as a broken box. Pure: no $lib alias, no fetch, no env.
 */

import { cleanArticleHtml } from './article-html';

export const SAVED_FORM_TYPES = ['email', 'first_name', 'last_name', 'phone', 'company', 'role', 'text', 'textarea', 'select', 'radio', 'checkboxes', 'checkbox', 'content'] as const;
export type SavedFormFieldType = (typeof SAVED_FORM_TYPES)[number];
export const CHECKBOX_YES = 'Yes';
export const EMAIL_PATTERN = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

export type SavedFormField = {
	id: string;
	type: SavedFormFieldType;
	label: string;
	required: boolean;
	placeholder: string;
	help: string;
	options: string[];
	width: 'full' | 'half';
	/** A Text block's words, cleaned to the article grammar; '' on every other type. */
	html: string;
};

export type SavedFormView = {
	/** The form's name in Sorted, for analytics. '' when not served. */
	name: string;
	fields: SavedFormField[];
	submitLabel: string;
	thankYou: string;
	/** Where to go once sent ('' = show the thank-you message). */
	redirectUrl: string;
	askConsent: boolean;
	consentLabel: string;
	/** Legitimate interest: the notice shown in place of the tick box; '' on a consent form. */
	notice: string;
};

/** Shown on a legitimate-interest form when Sorted sends no wording of its own (keep in step with Sorted's FORM_DEFAULTS.notice). */
export const LEGITIMATE_INTEREST_NOTICE =
	'Privacy Culture will use the details you give here to reply to you, and may send you occasional updates about our services that we think are relevant to your work. You can unsubscribe at any time.';

export type SavedFormAnswers = Record<string, string | string[]>;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function readField(v: unknown): SavedFormField | null {
	if (!isObject(v)) return null;
	const type = str(v.type) as SavedFormFieldType;
	const id = str(v.id);
	if (!(SAVED_FORM_TYPES as readonly string[]).includes(type) || !/^[a-z0-9_-]{1,60}$/i.test(id)) return null;
	const options = Array.isArray(v.options) ? v.options.map(str).map((o) => o.trim()).filter(Boolean) : [];
	if ((type === 'select' || type === 'radio' || type === 'checkboxes') && options.length < 2) return null;
	// A Text block: words to read. Sorted cleans it; it is cleaned again here, as every other piece
	// of rich text from Sorted is. Collects nothing. One with no words is not drawn.
	const html = type === 'content' ? cleanArticleHtml(str(v.html)) : '';
	if (type === 'content' && !html) return null;
	return {
		id,
		type,
		label: str(v.label).trim(),
		required: type === 'email' || v.required === true,
		placeholder: str(v.placeholder),
		help: str(v.help),
		options,
		width: v.width === 'half' ? 'half' : 'full',
		html
	};
}

/**
 * A page this site may send someone to after a form: a path on the site (not //host) or a whole
 * http(s) address. Anything else — javascript:, data:, a bare word — is '' (show the message).
 */
export function safeRedirect(v: unknown): string {
	const t = typeof v === 'string' ? v.trim() : '';
	if (!t || t.length > 500 || /[\s<>"']/.test(t)) return '';
	if (t.startsWith('/')) return t.startsWith('//') || t.startsWith('/\\') ? '' : t;
	try {
		const u = new URL(t);
		return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname ? t : '';
	} catch {
		return '';
	}
}

/** The served form, or null when there is none to draw (not published, deleted, or no email field). */
export function readSavedForm(v: unknown): SavedFormView | null {
	if (!isObject(v)) return null;
	const fields = Array.isArray(v.fields) ? v.fields.map(readField).filter((f): f is SavedFormField => !!f) : [];
	if (!fields.some((f) => f.type === 'email')) return null;
	return {
		name: str(v.name).trim(),
		fields,
		submitLabel: str(v.submitLabel).trim() || 'Send',
		thankYou: str(v.thankYou).trim() || 'Thank you — we have your message and will be in touch.',
		redirectUrl: safeRedirect(v.redirectUrl),
		// Legitimate interest (set on the form in Sorted): no tick box, a notice in its place.
		askConsent: v.lawfulBasis !== 'legitimate_interest' && v.askConsent === true,
		consentLabel: str(v.consentLabel).trim() || 'Send me occasional updates from Privacy Culture. You can unsubscribe at any time.',
		notice: v.lawfulBasis === 'legitimate_interest' ? str(v.notice).trim() || LEGITIMATE_INTEREST_NOTICE : ''
	};
}

export function emptyAnswers(form: SavedFormView): SavedFormAnswers {
	const out: SavedFormAnswers = {};
	for (const f of form.fields) if (f.type !== 'content') out[f.id] = f.type === 'checkboxes' ? [] : '';
	return out;
}

/** The form's own checks, the same as Sorted's. Errors keyed by field id. */
export function checkSavedForm(fields: readonly SavedFormField[], answers: SavedFormAnswers): Record<string, string> {
	const errors: Record<string, string> = {};
	for (const f of fields) {
		if (f.type === 'content') continue;
		const v = answers[f.id];
		const empty = Array.isArray(v) ? v.length === 0 : !str(v).trim();
		if (empty) {
			if (f.required) errors[f.id] = f.type === 'checkbox' ? 'Tick this to send the form.' : 'This needs an answer.';
			continue;
		}
		const s = Array.isArray(v) ? '' : str(v).trim();
		if (f.type === 'email' && !EMAIL_PATTERN.test(s)) errors[f.id] = 'Enter a valid email address.';
		else if ((f.type === 'select' || f.type === 'radio') && !f.options.includes(s)) errors[f.id] = 'Choose one of the options.';
	}
	return errors;
}

export function autocompleteFor(type: SavedFormFieldType): string {
	const map: Partial<Record<SavedFormFieldType, string>> = { email: 'email', first_name: 'given-name', last_name: 'family-name', phone: 'tel', company: 'organization', role: 'organization-title' };
	return map[type] ?? 'off';
}
