/**
 * The extras a "Copy and picture" block carries beyond its heading, copy and picture: where the
 * picture sits, a product panel in its place, buttons under the copy, and points under it all.
 * Shared by a problem page's "In the platform" part and the `copyImage` added section, which are
 * the two things Sorted's page builder writes that block into. Pure; never throws.
 *
 * PRODUCT_PANELS must match PLATFORM_PANELS in Sorted (src/lib/page-builder/sites/platform.ts).
 */

export const PRODUCT_PANELS = [
	'auditChecklist',
	'trustSnapshot',
	'aiInventory',
	'architecture',
	'boardDashboard',
	'breachClock',
	'cultureMatrix',
	'ropaMap',
	'sourceReconciliation'
] as const;
export type ProductPanelId = (typeof PRODUCT_PANELS)[number];

export type CopyButton = { label: string; href: string; style: string };
export type CopyPoint = { title: string; body: string };

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A panel the site can draw, or '' (an unknown name draws the picture instead). */
export function productPanel(v: unknown): ProductPanelId | '' {
	return (PRODUCT_PANELS as readonly string[]).includes(str(v)) ? (str(v) as ProductPanelId) : '';
}

/** Only an address a page may safely link to — never javascript: or a protocol-relative //. */
function safeHref(v: string): string {
	const s = v.trim();
	return /^(\/(?!\/)|https?:\/\/|mailto:|tel:|#)/i.test(s) ? s : '';
}

/** Buttons with words and a safe address; anything else is not a button. */
export function readCopyButtons(v: unknown): CopyButton[] {
	if (!Array.isArray(v)) return [];
	return v
		.filter(isObject)
		.map((b) => ({ label: str(b.label).trim(), href: safeHref(str(b.href)), style: str(b.style) }))
		.filter((b) => b.label && b.href);
}

/** Points with a title or some words; empty ones are not drawn. */
export function readCopyPoints(v: unknown): CopyPoint[] {
	if (!Array.isArray(v)) return [];
	return v
		.filter(isObject)
		.map((p) => ({ title: str(p.title), body: str(p.body) }))
		.filter((p) => p.title.trim() || p.body.trim());
}

/** 'left' | 'right' = beside the copy; 'below' = under it. */
export type PictureSide = 'left' | 'right' | 'below';
