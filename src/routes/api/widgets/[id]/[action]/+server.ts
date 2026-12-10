import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { contentStore } from '$lib/server/content-store';
import { CONTRACT, actionRule, isCode, overLimit, pickFields, widgetApiPath } from '$lib/site/widget-forward';
import type { RequestHandler, RequestEvent } from './$types';

/**
 * A shared widget's action (widgets built once in Sorted, see SharedWidget.svelte), passed on to
 * Sorted's /api/website-widgets/<id>/<action> with the content token, under the contract Sorted
 * publishes: only the fields the action may carry, a size limit, same-origin only, and the
 * contact code from this widget's cookie only where the action may read it. Never the visitor's
 * IP address or user agent. The token never reaches a browser.
 */
async function handle(event: RequestEvent, method: 'GET' | 'POST'): Promise<Response> {
	const { params, request, url, cookies } = event;
	const widget = Object.prototype.hasOwnProperty.call(CONTRACT.widgets, params.id) ? CONTRACT.widgets[params.id] : null;
	const rule = actionRule(params.id, params.action);
	if (!widget || !rule) return json({ error: 'Not found' }, { status: 404 });
	if (rule.method !== method) return json({ error: 'Method not allowed' }, { status: 405 });
	const origin = request.headers.get('origin');
	if (method === 'POST' && origin && origin !== url.origin) return json({ error: 'Forbidden' }, { status: 403 });
	const noStore = { 'cache-control': 'no-store' };

	const codeRule = widget.code;
	const cookieOpts = { path: widgetApiPath(params.id) };
	if (rule.cookie === 'delete') {
		if (codeRule) cookies.delete(codeRule.cookie, cookieOpts);
		return new Response(null, { status: 204, headers: noStore });
	}
	if (rule.local) return new Response(null, { status: 204, headers: noStore });

	let body: Record<string, unknown> = {};
	if (method === 'POST') {
		const text = await request.text();
		if (text.length > widget.maxBytes) return json({ error: 'Too large' }, { status: 413 });
		try {
			const parsed = text ? JSON.parse(text) : {};
			body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
		} catch {
			return json({ error: 'Not JSON' }, { status: 400 });
		}
	}
	if (rule.perMinute) {
		let who = 'unknown';
		try {
			who = event.getClientAddress();
		} catch {
			/* no address in this adapter */
		}
		if (overLimit(`${params.id}:${params.action}:${who}`, rule.perMinute)) return json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
	}

	const base = (env.CONTENT_API_URL ?? '').trim().replace(/\/+$/, '');
	const token = (env.CONTENT_API_TOKEN ?? '').trim();
	if (!base || !token) return json({ error: 'Not available right now.' }, { status: 503 });

	const fromCookie = rule.cookie === 'read' && codeRule ? cookies.get(codeRule.cookie) : undefined;
	const code = isCode(codeRule, fromCookie) ? fromCookie : '';
	try {
		const res = await fetch(`${base}/api/website-widgets/${encodeURIComponent(params.id)}/${encodeURIComponent(params.action)}`, {
			method: 'POST',
			headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
			body: JSON.stringify({ site: 'platform', channel: contentStore.channel(), origin: url.origin, ...(code ? { code } : {}), ...pickFields(rule, body) }),
			signal: AbortSignal.timeout(20_000)
		});
		const answer = (await res.json().catch(() => null)) as Record<string, unknown> | null;
		if (!answer) return json({ error: 'Something went wrong. Please try again.' }, { status: 503, headers: noStore });
		// Sorted says when a code is no longer anybody's: it goes, as it would on "keep it anonymous".
		if (answer.forgetCode === true && codeRule) cookies.delete(codeRule.cookie, cookieOpts);
		delete answer.forgetCode;
		return json(answer, { status: res.status === 401 ? 503 : res.status, headers: noStore });
	} catch (e) {
		console.warn('[widgets] could not reach Sorted:', e instanceof Error ? e.message : e);
		return json({ error: 'Something went wrong. Please try again.' }, { status: 503, headers: noStore });
	}
}

export const GET: RequestHandler = (event) => handle(event, 'GET');
export const POST: RequestHandler = (event) => handle(event, 'POST');
