import type { DemoUtm } from './utm';
import { sanitiseKeyword, sanitiseThemeId, sanitiseUtmValue } from '../site/keyword-content';

/**
 * The answers the email shows: the same shape as DemoFormValues in ./fields, spelled out here
 * so this file stays free of the $lib alias and runs under the plain tools tsconfig.
 */
export type DemoNotificationForm = {
	firstName: string;
	lastName: string;
	email: string;
	company: string;
	role: string;
	employeeBand: string;
	tooling: string;
	timing: string;
	isoGate: string;
	improve: string;
	phone: string;
};

/**
 * The team's "someone booked a demo" email: the pure part, so it can be tested without an
 * environment. Sending lives in $lib/server/demo-notify.ts.
 */

/**
 * A recipient list (Sorted's setting, or DEMO_NOTIFY_EMAILS): addresses separated by commas,
 * semicolons, spaces or newlines, in any mix. Anything that is not shaped like an address is
 * dropped, and each address is kept once. Returns [] for an unset value.
 */
export function parseRecipientList(raw: string | undefined | null): string[] {
	if (!raw) return [];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const part of raw.split(/[\s,;]+/)) {
		const address = part.trim().replace(/^<|>$/g, '');
		if (!address) continue;
		if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(address)) continue;
		const key = address.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(address);
	}
	return out;
}

export type DemoNotificationInput = {
	form: DemoNotificationForm;
	/** Answers to the questions added in Sorted, in form order; unanswered ones left out. */
	extraAnswers?: { label: string; value: string }[];
	/** ISO start and end, as HubSpot confirmed them. */
	start: string;
	end: string;
	/** The visitor's IANA time zone. */
	timezone: string;
	isOffline: boolean;
	subject?: string | null;
	location?: string | null;
	contactId?: string | null;
	/** First-touch UTMs, the ones HubSpot keeps. */
	utms: DemoUtm;
	/** The page whose Book a demo button was clicked (the demo page's from=), or empty. */
	from?: string;
	/** The demo page's own UTMs at the moment of booking: which campaign, if any. */
	pageUtms: DemoUtm;
	routing?: { slaTier: string; isStranger: boolean } | null;
	/** Which site took the booking, so the team can tell this one from privacyculture.com. */
	site: { name: string; origin: string };
	/** The path of the page the form was submitted on, e.g. /demo. */
	bookingPath?: string;
	/** The visit's ad keyword and the hero variant it chose, when it came from an ad with one. */
	keyword?: BookingKeyword | null;
};

/** What a booking says about the ad keyword (or the theme its link named), every value cleaned. */
export type BookingKeyword = { term: string; theme?: string; campaign: string; variantId: string; matchedPattern: string };

/** The keyword a booking posted, cleaned again (the browser's word for it is not trusted), or null. */
export function bookingKeywordFromUnknown(raw: unknown): BookingKeyword | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const r = raw as Record<string, unknown>;
	const term = sanitiseKeyword(r.term);
	const theme = sanitiseThemeId(r.theme);
	if (!term && !theme) return null;
	const variantId =
		typeof r.variantId === 'string'
			? r.variantId.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60)
			: '';
	return {
		term,
		...(theme ? { theme } : {}),
		campaign: sanitiseUtmValue(r.campaign),
		variantId,
		matchedPattern: variantId ? sanitiseKeyword(r.matchedPattern) : ''
	};
}

/** The Source rows about the keyword: none without one. */
export function keywordRows(keyword: BookingKeyword | null | undefined): [string, string][] {
	if (!keyword) return [];
	const campaign = keyword.campaign ? ` (campaign ${keyword.campaign})` : '';
	return [
		...(keyword.term ? ([['Search keyword', `${keyword.term}${campaign}`]] as [string, string][]) : []),
		...(keyword.theme ? ([['Theme', keyword.term ? keyword.theme : `${keyword.theme}${campaign}`]] as [string, string][]) : []),
		[
			'Keyword variant',
			keyword.variantId
				? `${keyword.variantId}${keyword.matchedPattern ? `, matched "${keyword.matchedPattern}"` : keyword.theme === keyword.variantId ? ', chosen by the link' : ''}`
				: 'None, the page showed its own words'
		]
	];
}

export type DemoNotification = { subject: string; html: string; text: string };

/** The team's own time zone, shown beside the visitor's when they differ. */
export const TEAM_TIMEZONE = 'Europe/London';

export function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function formatWhen(iso: string, timeZone: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	try {
		return new Intl.DateTimeFormat('en-GB', {
			timeZone,
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			hour: 'numeric',
			minute: '2-digit',
			timeZoneName: 'short'
		}).format(date);
	} catch {
		// An unknown zone name from the browser: fall back to UTC rather than drop the email.
		return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
	}
}

function formatEndTime(iso: string, timeZone: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '';
	try {
		return new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: '2-digit' }).format(date);
	} catch {
		return '';
	}
}

/**
 * The page whose Book a demo button was clicked, from its from= name ("home", "pricing").
 * No from= means nobody clicked a tagged button: the address was typed, bookmarked or shared.
 */
export function describeFromPage(from: string | undefined): string {
	if (!from) return 'None, the booking page was opened directly';
	return from === 'home' ? 'Home page' : from;
}

/** The campaign the demo page itself was opened from; empty when its address had none. */
export function describeCampaign(pageUtms: DemoUtm): string {
	return [pageUtms.utm_source, pageUtms.utm_medium, pageUtms.utm_campaign, pageUtms.utm_content, pageUtms.utm_term]
		.filter((v): v is string => Boolean(v))
		.join(' / ');
}

/** "www.example.com" from an origin, or '' when it will not parse. */
function hostOf(origin: string): string {
	try {
		return new URL(origin).host;
	} catch {
		return '';
	}
}

/** The booking page as a full address, from the site's origin and the page's path. */
export function bookingPageUrl(origin: string, path: string | undefined): string {
	if (!origin) return path || '';
	try {
		return new URL(path || '/', origin).toString();
	} catch {
		return path || '';
	}
}

/**
 * Where a booking was made, in words: the three Source rows of the team's email, and the same
 * three values saved on the HubSpot contact — one function, so the two always read the same.
 */
export function describeBookingSource(input: Pick<DemoNotificationInput, 'site' | 'bookingPath' | 'from'>): {
	website: string;
	bookingPage: string;
	cameFrom: string;
} {
	const host = hostOf(input.site.origin);
	return {
		website: host ? `${input.site.name} (${host})` : input.site.name,
		bookingPage: bookingPageUrl(input.site.origin, input.bookingPath),
		cameFrom: describeFromPage(input.from)
	};
}

function utmLine(utms: DemoUtm): string {
	const parts = (['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const)
		.filter((key) => utms[key])
		.map((key) => `${key}=${utms[key]}`);
	return parts.join(', ');
}

export function buildDemoNotification(input: DemoNotificationInput): DemoNotification {
	const { form } = input;
	const name = `${form.firstName} ${form.lastName}`.trim() || form.email;
	const company = form.company.trim();

	const visitorWhen = formatWhen(input.start, input.timezone);
	const visitorEnd = formatEndTime(input.end, input.timezone);
	const teamWhen = input.timezone !== TEAM_TIMEZONE ? formatWhen(input.start, TEAM_TIMEZONE) : '';
	const campaign = describeCampaign(input.pageUtms);
	const firstTouch = utmLine(input.utms);
	const host = hostOf(input.site.origin);
	const source = describeBookingSource(input);
	const siteLabel = source.website;

	const subject = `Demo booked on ${host || input.site.name}: ${name}${company ? ` at ${company}` : ''}, ${formatWhen(input.start, TEAM_TIMEZONE)}`;

	type Row = [label: string, value: string];
	const whenRows: Row[] = [
		['When', `${visitorWhen}${visitorEnd ? ` to ${visitorEnd}` : ''} (${input.timezone})`],
		...(teamWhen ? [['Team time', teamWhen] as Row] : []),
		['Format', input.isOffline ? 'Offline meeting' : 'Online, the video link is in the HubSpot invite'],
		...(input.subject ? [['Meeting', input.subject] as Row] : []),
		...(input.location ? [['Location', input.location] as Row] : [])
	];
	const whoRows: Row[] = [
		['Name', name],
		['Email', form.email],
		...(company ? [['Company', company] as Row] : []),
		...(form.phone ? [['Phone', form.phone] as Row] : []),
		...(form.role ? [['Role', form.role] as Row] : []),
		...(form.employeeBand ? [['Employees', form.employeeBand] as Row] : []),
		...(form.tooling ? [['Current tooling', form.tooling] as Row] : []),
		...(form.timing ? [['Timing', form.timing] as Row] : []),
		...(form.isoGate ? [['ISO / SOC', form.isoGate] as Row] : []),
		...(form.improve ? [['Wants to improve', form.improve] as Row] : []),
		...(input.extraAnswers ?? []).map(({ label, value }) => [label, value] as Row)
	];
	const sourceRows: Row[] = [
		['Website', source.website],
		['Booking page', source.bookingPage],
		['Came from page', source.cameFrom],
		...(campaign ? [['Campaign', campaign] as Row] : []),
		...(firstTouch ? [['First touch', firstTouch] as Row] : []),
		...keywordRows(input.keyword),
		...(input.routing
			? [['Routing', `${input.routing.slaTier}${input.routing.isStranger ? ', stranger' : ''}`] as Row]
			: []),
		...(input.contactId ? [['HubSpot contact', input.contactId] as Row] : [])
	];

	const htmlRows = (rows: Row[]) =>
		rows
			.map(
				([label, value]) => `
			<tr>
				<td style="padding:6px 16px 6px 0;font-size:13px;color:#6b7280;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td>
				<td style="padding:6px 0;font-size:14px;color:#0b1220;vertical-align:top;">${escapeHtml(value)}</td>
			</tr>`
			)
			.join('');
	const section = (title: string, rows: Row[]) =>
		rows.length
			? `
		<h3 style="margin:22px 0 6px;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#9a7b3c;">${escapeHtml(title)}</h3>
		<table style="border-collapse:collapse;width:100%;">${htmlRows(rows)}</table>`
			: '';

	const html = `
	<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:580px;margin:0 auto;color:#0b1220;">
		<h2 style="margin:0 0 4px;font-size:20px;color:#0b1220;">Demo booked</h2>
		<p style="margin:0;font-size:15px;color:#374151;">${escapeHtml(name)}${company ? ` from <strong>${escapeHtml(company)}</strong>` : ''} booked a demo through the ${escapeHtml(siteLabel)}.</p>
		${section('When', whenRows)}
		${section('Who', whoRows)}
		${section('Source', sourceRows)}
		<p style="margin:24px 0 0;font-size:12px;color:#9ca3af;">Sent to the demo notification list in Sorted's Platform settings. The meeting is in HubSpot with the usual invite.</p>
	</div>`.trim();

	const textRows = (rows: Row[]) => rows.map(([label, value]) => `${label}: ${value}`).join('\n');
	const text = [
		`Demo booked`,
		`${name}${company ? ` from ${company}` : ''} booked a demo through the ${siteLabel}.`,
		'',
		textRows(whenRows),
		'',
		textRows(whoRows),
		...(sourceRows.length ? ['', textRows(sourceRows)] : [])
	].join('\n');

	return { subject, html, text };
}
