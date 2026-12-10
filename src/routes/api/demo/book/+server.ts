import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { earliestBookableMs, slotIsBookable } from '$lib/booking-lead-time';
import {
	DEMO_EXTRA_FIELDS,
	emptyDemoForm,
	normalizeDemoForm,
	validateDemoForm,
	type DemoFormValues
} from '$lib/demo/fields';
import {
	formToContactProperties,
	HUBSPOT_CONTACT_PROPS,
	routeContact,
	utmToContactProperties
} from '$lib/demo/hubspotProperties';
import { extraAnswerRows, extraHubSpotProperties } from '$lib/demo/extra-fields';
import { bookingKeywordFromUnknown, describeBookingSource } from '$lib/demo/notification';
import { cleanDemoFrom, utmsFromUnknown, type DemoUtm } from '$lib/demo/utm';
import { notifyDemoBooked } from '$lib/server/demo-notify';
import {
	bookMeeting,
	getContact,
	HubSpotApiError,
	HubSpotConfigError,
	getBookingLeadDays,
	mergePreservingOriginalSource,
	requireMeetingSlug,
	updateContactKnownProperties
} from '$lib/server/hubspot';

type BookBody = {
	form?: Partial<DemoFormValues>;
	startTime?: number;
	duration?: number;
	timezone?: string;
	/** First-touch UTMs from sessionStorage; these go to HubSpot. */
	utms?: unknown;
	/** The page whose Book a demo button was clicked, from the demo page's from= parameter. */
	from?: unknown;
	/** The demo page's own UTMs when booked: which campaign link, if any. */
	pageUtms?: unknown;
	/** The path of the page the form was submitted on. */
	page?: unknown;
	/** The visit's ad keyword and the hero variant it chose (keyword-session.svelte.ts). */
	keyword?: unknown;
};

/** How the team email names this site, so a booking here is never mistaken for one on privacyculture.com. */
const SITE_NAME = 'Privacy Culture Platform website';

function parseForm(raw: Partial<DemoFormValues> | undefined): DemoFormValues {
	const base = emptyDemoForm();
	if (!raw || typeof raw !== 'object') return base;
	for (const key of Object.keys(base) as (keyof DemoFormValues)[]) {
		const value = raw[key];
		if (key !== 'extra' && typeof value === 'string') base[key] = value;
	}
	// Normalised against the questions on the form NOW: an answer to one not there is dropped.
	base.extra = (raw.extra ?? {}) as DemoFormValues['extra'];
	return normalizeDemoForm(base);
}

const PRESERVE_SOURCE_KEYS = [
	HUBSPOT_CONTACT_PROPS.analyticsSource,
	HUBSPOT_CONTACT_PROPS.analyticsSourceData1,
	HUBSPOT_CONTACT_PROPS.analyticsSourceData2,
	HUBSPOT_CONTACT_PROPS.utmSource,
	HUBSPOT_CONTACT_PROPS.utmMedium,
	HUBSPOT_CONTACT_PROPS.utmCampaign,
	HUBSPOT_CONTACT_PROPS.utmTerm,
	HUBSPOT_CONTACT_PROPS.utmContent
] as const;

export const POST: RequestHandler = async ({ request, url }) => {
	let body: BookBody;
	try {
		body = (await request.json()) as BookBody;
	} catch {
		return json({ error: 'Invalid JSON body', code: 'bad_request' }, { status: 400 });
	}

	const form = parseForm(body.form);
	const errors = validateDemoForm(form);
	if (Object.keys(errors).length) {
		return json({ error: 'Validation failed', code: 'validation', errors }, { status: 400 });
	}

	const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : '';
	if (!timezone) {
		return json({ error: 'timezone is required', code: 'bad_request' }, { status: 400 });
	}

	const startTime = Number(body.startTime);
	const duration = Number(body.duration);
	if (!Number.isFinite(startTime) || startTime < Date.now() - 60_000) {
		return json({ error: 'startTime must be a future timestamp', code: 'bad_request' }, { status: 400 });
	}
	if (!Number.isFinite(duration) || duration < 300_000 || duration > 7_200_000) {
		return json({ error: 'duration is invalid', code: 'bad_request' }, { status: 400 });
	}

	// Enforced here as well as on the availability list: filtering what is DISPLAYED is a
	// courtesy, not a rule — this endpoint takes a startTime from the browser, so without this
	// the notice period is bypassed by posting one.
	//
	// The refusal deliberately does NOT mention a notice period, name a date, or return the
	// cutoff: a visitor should take it as that slot having gone, not as a policy aimed at them.
	// It is also true — the slot is not on offer — and it is what someone on a stale page would
	// expect to read. Do not "improve" this into a helpful explanation.
	const earliest = earliestBookableMs(Date.now(), await getBookingLeadDays(), timezone);
	if (!slotIsBookable(startTime, earliest)) {
		return json(
			{ error: 'That time is no longer available. Please choose another slot.', code: 'slot_unavailable' },
			{ status: 400 }
		);
	}

	const utms: DemoUtm = utmsFromUnknown(body.utms);
	const pageUtms: DemoUtm = utmsFromUnknown(body.pageUtms);
	const from = cleanDemoFrom(body.from);
	const keyword = bookingKeywordFromUnknown(body.keyword);
	const bookingPath =
		typeof body.page === 'string' && body.page.startsWith('/') ? body.page.slice(0, 200) : '/demo';

	try {
		const slug = requireMeetingSlug();
		const extraProperties = extraHubSpotProperties(DEMO_EXTRA_FIELDS, form.extra);
		const booking = await bookMeeting(
			{
				slug,
				firstName: form.firstName,
				lastName: form.lastName,
				email: form.email,
				startTime,
				duration,
				timezone,
				// Everything we COULD attach to the meeting, under the same internal names the
				// contact patch below uses, so the two can never drift. bookMeeting keeps only
				// the ones this meeting link actually declares.
				fieldValues: {
					// Questions added in Sorted first, so none of the fixed answers below can be
					// replaced by one (their names are refused there as well).
					...extraProperties,
					[HUBSPOT_CONTACT_PROPS.company]: form.company,
					[HUBSPOT_CONTACT_PROPS.phone]: form.phone,
					// "What do you do?" is the question HubSpot's own jobtitle field asks.
					jobtitle: form.role,
					[HUBSPOT_CONTACT_PROPS.role]: form.role,
					[HUBSPOT_CONTACT_PROPS.employeeBand]: form.employeeBand,
					[HUBSPOT_CONTACT_PROPS.tooling]: form.tooling,
					[HUBSPOT_CONTACT_PROPS.timing]: form.timing,
					[HUBSPOT_CONTACT_PROPS.improve]: form.improve
				}
			},
			timezone
		);

		const contactId = booking.contactId != null ? String(booking.contactId) : null;
		const routing = routeContact(form, utms);
		if (contactId) {
			const source = describeBookingSource({ site: { name: SITE_NAME, origin: url.origin }, bookingPath, from });
			const incoming = {
				// Questions added in Sorted first, so none of the fixed answers below can be
				// replaced by one (their names are refused there as well).
				...extraProperties,
				...formToContactProperties(form),
				...utmToContactProperties(utms),
				...routing.properties,
				...(routing.hubspotOwnerId ? { hubspot_owner_id: routing.hubspotOwnerId } : {}),
				// Where this booking was made, as the team's email words it.
				[HUBSPOT_CONTACT_PROPS.bookingWebsite]: source.website,
				[HUBSPOT_CONTACT_PROPS.bookingPage]: source.bookingPage,
				[HUBSPOT_CONTACT_PROPS.cameFromPage]: source.cameFrom,
				// Only when this visit came from an ad with a keyword or a theme: a booking without one
				// leaves the last value in place rather than blanking it.
				...(keyword?.term ? { [HUBSPOT_CONTACT_PROPS.searchKeyword]: keyword.term } : {}),
				...(keyword ? { [HUBSPOT_CONTACT_PROPS.keywordVariant]: keyword.variantId || 'none' } : {})
			};

			// First touch is never overwritten. If the contact cannot be read to check, the
			// first-touch fields are left out rather than risk replacing an older source.
			let merged: Record<string, string>;
			try {
				const existing = await getContact(contactId, [...PRESERVE_SOURCE_KEYS]);
				merged = mergePreservingOriginalSource(existing.properties ?? {}, incoming, PRESERVE_SOURCE_KEYS);
			} catch (readErr) {
				console.error('[demo/book] could not read the contact; first-touch fields left out', readErr);
				merged = Object.fromEntries(
					Object.entries(incoming).filter(([k]) => !(PRESERVE_SOURCE_KEYS as readonly string[]).includes(k))
				);
			}

			// Everything HubSpot will take is saved; a property not yet created there (or a value
			// it will not accept) is left out and named in the log. The booking stands either way,
			// and every answer is in the team's email.
			try {
				const result = await updateContactKnownProperties(contactId, merged);
				if (result.skipped.length) {
					console.warn(
						'[demo/book] HubSpot did not take these contact properties, so their values were not saved:',
						result.skipped.map((p) => `${p.name} (${p.code})`).join(', ')
					);
				}
			} catch (patchErr) {
				// Booking succeeded — log property sync failure but still confirm to the user.
				console.error('[demo/book] contact patch failed', patchErr);
			}
		}

		const start = booking.start ?? new Date(startTime).toISOString();
		const end = booking.end ?? new Date(startTime + duration).toISOString();

		// The team's heads-up. Not awaited: the meeting exists, and the visitor should not wait
		// on, or hear about, a mail service.
		void notifyDemoBooked({
			form,
			extraAnswers: extraAnswerRows(DEMO_EXTRA_FIELDS, form.extra),
			start,
			end,
			timezone: booking.bookingTimezone ?? timezone,
			isOffline: Boolean(booking.isOffline),
			subject: booking.subject ?? null,
			location: booking.location ?? null,
			contactId,
			utms,
			from,
			pageUtms,
			routing: { slaTier: routing.slaTier, isStranger: routing.isStranger },
			site: { name: SITE_NAME, origin: url.origin },
			bookingPath,
			keyword
		}).catch((err) => console.error('[demo/notify] could not send the booking notification', err));

		return json({
			ok: true,
			start,
			end,
			duration: booking.duration ?? duration,
			timezone: booking.bookingTimezone ?? timezone,
			isOffline: Boolean(booking.isOffline),
			subject: booking.subject ?? null,
			location: booking.location ?? null,
			contactId
		});
	} catch (err) {
		if (err instanceof HubSpotConfigError) {
			return json({ error: err.message, code: 'not_configured' }, { status: 503 });
		}
		if (err instanceof HubSpotApiError) {
			console.error('[demo/book]', err.status, err.body);
			return json(
				{ error: err.message, code: 'hubspot_error' },
				{ status: err.status >= 400 && err.status < 600 ? err.status : 502 }
			);
		}
		console.error('[demo/book]', err);
		return json({ error: 'Failed to book meeting', code: 'server_error' }, { status: 500 });
	}
};
