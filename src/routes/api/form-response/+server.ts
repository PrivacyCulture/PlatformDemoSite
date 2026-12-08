import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { contentStore } from '$lib/server/content-store';
import type { RequestHandler } from './$types';

/**
 * A Saved form (added-sections.ts, 'form'): the visitor's answers go to Sorted (POST
 * /api/platform-form) with the shared content token, which checks them against the form as this
 * channel serves the page, records them, and emails / sends them on. Same-origin only; the token
 * never reaches a browser, and the body passed on is rebuilt from the fields Sorted reads.
 */
export const POST: RequestHandler = async ({ request, url }) => {
	const origin = request.headers.get('origin');
	if (origin && origin !== url.origin) return json({ ok: false, message: 'Forbidden' }, { status: 403 });

	const base = (env.CONTENT_API_URL ?? '').trim().replace(/\/+$/, '');
	const token = (env.CONTENT_API_TOKEN ?? '').trim();
	if (!base || !token) return json({ ok: false, message: 'This form is not available right now. Please try again later.' }, { status: 503 });

	let body: Record<string, unknown>;
	try {
		const text = await request.text();
		if (text.length > 16384) return json({ ok: false, message: 'That is too long to send.' }, { status: 413 });
		const parsed = JSON.parse(text);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
		body = parsed as Record<string, unknown>;
	} catch {
		return json({ ok: false, message: 'Please check the form.' }, { status: 400 });
	}
	// A box people cannot see: only a bot fills it. Refused before Sorted records anything.
	if (typeof body.website === 'string' && body.website.trim()) return json({ ok: false, message: 'Please try again.' }, { status: 400 });

	const str = (v: unknown) => (typeof v === 'string' ? v : '');
	const answers = body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers) ? body.answers : {};
	try {
		const res = await fetch(`${base}/api/platform-form`, {
			method: 'POST',
			headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
			body: JSON.stringify({ channel: contentStore.channel(), page: str(body.page), blockId: str(body.blockId), answers, consent: body.consent === true }),
			signal: AbortSignal.timeout(15_000)
		});
		const answer = (await res.json().catch(() => null)) as Record<string, unknown> | null;
		if (!answer) return json({ ok: false, message: 'Something went wrong. Please try again.' }, { status: 503 });
		return json(answer, { status: res.status === 401 ? 503 : res.status });
	} catch (e) {
		console.warn('[form-response] could not reach Sorted:', e instanceof Error ? e.message : e);
		return json({ ok: false, message: 'Something went wrong. Please try again.' }, { status: 503 });
	}
};
