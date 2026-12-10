import type { Handle } from '@sveltejs/kit';
import { contentStore, runWithContent } from '$lib/server/content-store';
import { takeWidgetCode } from '$lib/site/widget-forward';

/**
 * Pins one content snapshot to the whole request, so a refresh that lands
 * mid-render cannot mix old and new copy on one page.
 */
export const handle: Handle = async ({ event, resolve }) => {
	// A shared widget's contact code on an outreach link (?c=…) is taken off the address before
	// anything else runs, so the page's scripts and analytics never see it. It goes into an httpOnly
	// cookie only that widget's own forwarder (/api/widgets/<id>) receives. See widget-forward.ts.
	if (event.request.method === 'GET' && !event.url.pathname.startsWith('/api/') && !event.url.pathname.startsWith('/_app/')) {
		const taken = takeWidgetCode(event.url);
		if (taken) {
			const https = event.url.protocol === 'https:' || event.request.headers.get('x-forwarded-proto') === 'https';
			const headers = new Headers({ location: taken.location, 'cache-control': 'no-store' });
			for (const c of taken.cookies) {
				headers.append('set-cookie', `${c.name}=${c.value}; Path=${c.path}; Max-Age=${c.maxAge}; HttpOnly; SameSite=Lax${https ? '; Secure' : ''}`);
			}
			return new Response(null, { status: 303, headers });
		}
	}

	const snap = await contentStore.get();
	const channel = contentStore.channel();
	event.locals.content = snap.content;
	event.locals.contentMeta = { channel, source: snap.source, fetchedAt: snap.fetchedAt };

	const response = await runWithContent(snap.content, () => resolve(event));
	// Draft content changes by the minute and must never be cached by a CDN or browser — and the
	// preview site serves unapproved copy under a public hostname, so it must never be indexed
	// either, or it competes with the live site for the same words. SeoHead draws the matching
	// meta tag; this header covers what has no head (the sitemap, files, API answers).
	if (channel === 'draft') {
		try {
			response.headers.set('cache-control', 'no-store');
			response.headers.set('x-robots-tag', 'noindex, nofollow');
		} catch {
			/* immutable headers (e.g. a proxied fetch response) */
		}
	}
	return response;
};
