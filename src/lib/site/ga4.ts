/**
 * GA4 events from the site's own code.
 *
 * gtag.js is loaded by app.html only once Cookiebot has Statistics consent, so `window.gtag` does
 * not exist before that. An event raised earlier is held here (at most MAX_QUEUED) and sent when
 * the visitor accepts; if they decline, it is thrown away. Nothing is ever sent without consent,
 * and nothing here throws.
 *
 * Event names and parameters are what GA4 reports on. A parameter has to be registered as a
 * custom dimension in GA4 Admin before it shows in reports (see the README).
 */

export type GaParams = Record<string, string | number | boolean | null | undefined>;

export interface GaHost {
	gtag?: (...args: unknown[]) => void;
	Cookiebot?: { hasResponse?: boolean; consent?: { statistics?: boolean } };
	addEventListener(type: string, listener: () => void): void;
}

export const MAX_QUEUED = 20;
/** GA4 refuses parameter values over 100 characters. */
const MAX_VALUE = 100;

/** Parameters GA will take: empty ones dropped, text cut to 100 characters. */
export function cleanGaParams(params: GaParams): Record<string, string | number | boolean> {
	const out: Record<string, string | number | boolean> = {};
	for (const [key, value] of Object.entries(params)) {
		if (value === null || value === undefined || value === '') continue;
		out[key] = typeof value === 'string' ? value.slice(0, MAX_VALUE) : value;
	}
	return out;
}

/**
 * A sender for one window. Exported for the tests; pages call gaEvent.
 * `wait` is setTimeout in the browser.
 */
export function createGaSender(w: GaHost, wait: (fn: () => void, ms: number) => void = (fn, ms) => setTimeout(fn, ms)) {
	const queue: [string, Record<string, string | number | boolean>][] = [];
	let listening = false;

	const declined = () => w.Cookiebot?.hasResponse === true && w.Cookiebot?.consent?.statistics !== true;

	function call(name: string, params: Record<string, string | number | boolean>) {
		try {
			w.gtag?.('event', name, params);
		} catch (err) {
			console.warn('[ga4] event not sent', err);
		}
	}

	function flush(): boolean {
		if (typeof w.gtag !== 'function') return false;
		while (queue.length) {
			const [name, params] = queue.shift()!;
			call(name, params);
		}
		return true;
	}

	function onConsent() {
		if (declined()) {
			queue.length = 0;
			return;
		}
		// Cookiebot runs the gtag snippet around the same moment it fires this event, in no fixed
		// order, so look for gtag a few times before giving up for now.
		let tries = 0;
		const attempt = () => {
			if (flush() || ++tries > 25) return;
			wait(attempt, 200);
		};
		attempt();
	}

	function listen() {
		if (listening) return;
		listening = true;
		w.addEventListener('CookiebotOnAccept', onConsent);
		w.addEventListener('CookiebotOnConsentReady', onConsent);
	}

	return {
		send(name: string, params: GaParams = {}): 'sent' | 'queued' | 'dropped' {
			const clean = cleanGaParams(params);
			if (typeof w.gtag === 'function') {
				call(name, clean);
				return 'sent';
			}
			if (declined()) return 'dropped';
			if (queue.length >= MAX_QUEUED) return 'dropped';
			queue.push([name, clean]);
			listen();
			return 'queued';
		},
		pending: () => queue.length
	};
}

let sender: ReturnType<typeof createGaSender> | null = null;

/** Sends a GA4 event now, or once the visitor accepts Statistics cookies. Browser only. */
export function gaEvent(name: string, params: GaParams = {}): void {
	if (typeof window === 'undefined') return;
	sender ??= createGaSender(window as unknown as GaHost);
	sender.send(name, params);
}
