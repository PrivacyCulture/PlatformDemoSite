/**
 * The rules for passing a shared widget's actions on to Sorted, read from the contract Sorted
 * publishes with the widgets ($lib/site/widget-contract.json, byte for byte Sorted's own — checked
 * by scripts/test-shared-widgets.ts). Pure. `npx tsx scripts/test-widget-forward.ts`.
 *
 * Used by /api/widgets/[id]/[action] (the forwarder) and hooks.server.ts (the contact code).
 */
import contractJson from './widget-contract.json';

export type CookieRule = 'read' | 'never' | 'delete';

export interface ActionRule {
	method: 'GET' | 'POST';
	cookie: CookieRule;
	fields: string[];
	local?: boolean;
	perMinute?: number;
}

export interface CodeRule {
	param: string;
	pattern: string;
	cookie: string;
	maxAgeSeconds: number;
}

export interface WidgetRules {
	maxBytes: number;
	code?: CodeRule;
	actions: Record<string, ActionRule>;
}

export const CONTRACT = contractJson as unknown as { v: number; widgets: Record<string, WidgetRules> };

/** The forwarder's own path for a widget: its contact-code cookie is sent to nothing else. */
export const widgetApiPath = (id: string) => `/api/widgets/${id}`;

/** Whether a widget has any actions to send to Sorted (so a page gives it an `api`). */
export function widgetHasActions(id: string): boolean {
	return Object.prototype.hasOwnProperty.call(CONTRACT.widgets, id);
}

export function actionRule(id: string, action: string): ActionRule | null {
	const w = Object.prototype.hasOwnProperty.call(CONTRACT.widgets, id) ? CONTRACT.widgets[id] : null;
	return w && Object.prototype.hasOwnProperty.call(w.actions, action) ? w.actions[action] : null;
}

export function isCode(rule: CodeRule | undefined, value: unknown): value is string {
	return !!rule && typeof value === 'string' && new RegExp(rule.pattern).test(value);
}

/** Only the fields the action may carry. */
export function pickFields(rule: ActionRule, body: unknown): Record<string, unknown> {
	const b = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
	const out: Record<string, unknown> = {};
	for (const f of rule.fields) if (Object.prototype.hasOwnProperty.call(b, f)) out[f] = b[f];
	return out;
}

/**
 * A page address carrying a widget's contact code (an outreach link: `?c=…`), as the address
 * without it and the cookies to set. Taken off before the page loads, so the code never reaches the
 * page's scripts or any analytics tag. Only a well-formed code is taken; any other `c` is left.
 * Null when there is nothing to take.
 */
export function takeWidgetCode(url: URL): { location: string; cookies: { name: string; value: string; path: string; maxAge: number }[] } | null {
	const cookies: { name: string; value: string; path: string; maxAge: number }[] = [];
	const rest = new URLSearchParams(url.search);
	for (const [id, w] of Object.entries(CONTRACT.widgets)) {
		const rule = w.code;
		if (!rule || !rest.has(rule.param)) continue;
		const value = rest.get(rule.param);
		if (!isCode(rule, value)) continue;
		rest.delete(rule.param);
		cookies.push({ name: rule.cookie, value, path: widgetApiPath(id), maxAge: rule.maxAgeSeconds });
	}
	if (!cookies.length) return null;
	const qs = rest.toString();
	return { location: `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`, cookies };
}

/** A small per-visitor limit for actions that send email. In this process only. */
const hits = new Map<string, number[]>();
export function overLimit(key: string, perMinute: number, now = Date.now()): boolean {
	const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
	if (recent.length >= perMinute) {
		hits.set(key, recent);
		return true;
	}
	recent.push(now);
	hits.set(key, recent);
	if (hits.size > 5000) hits.clear();
	return false;
}
