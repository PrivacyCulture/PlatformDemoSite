/**
 * Sections added to a page in the CMS, each made from a template. Drawn by AddedSection.svelte;
 * placed by a page's layout list (page-layout.ts) or, on a page created in the CMS, in order.
 *
 * Keep in step with SECTION_TEMPLATES in Sorted's platform-structure.ts: the ids, and the shape
 * each template's element takes. A template this file does not know is dropped by `addedSection`
 * — silently, so the CMS must never offer one before the site draws it.
 *
 * Coerced item by item, never validated as a whole: the CMS can send a section mid-edit (an
 * image with no file yet, a card with no words), and one thin section must cost only that
 * section, never the page.
 */

import { readSavedForm, type SavedFormView } from './saved-form';
import { productPanel, readCopyButtons, readCopyPoints, type CopyButton, type CopyPoint, type ProductPanelId } from './copy-picture';

export const SECTION_TEMPLATE_IDS = ['text', 'copyImage', 'cards', 'quote', 'cta', 'image', 'foldout'] as const;
export type SectionTemplateId = (typeof SECTION_TEMPLATE_IDS)[number];

/**
 * A Download form, made only by Sorted's page builder (block-pages.ts writes it from a
 * 'download-form' block), so it is not one of the templates the old editor offers. It carries the
 * file's name, never its address: the visitor gives a name and email, the site's server asks Sorted
 * for the file (POST /api/download-request), and only then is the address handed over.
 * Keep the keys in step with Sorted's src/lib/page-builder/download-form.ts.
 */
export type DownloadSection = {
	template: 'download';
	id: string;
	/** The block page this sits on ('platform', 'custom-x') — what Sorted finds the file by. */
	pageKey: string;
	eyebrow: string;
	title: string;
	body: string;
	image: AddedImage;
	fileName: string;
	fileKind: string;
	hasFile: boolean;
	buttonLabel: string;
	formOpen: boolean;
	askConsent: boolean;
	consentLabel: string;
	thankYou: string;
};

/**
 * A form built in Sorted (Website → Forms), made only by Sorted's page builder (block-pages.ts
 * writes it from a 'saved-form' block). See ./saved-form.ts.
 */
export type FormSide = 'left' | 'centre' | 'right';
/** 'centre' or 'right' as given; anything else (a block saved before these existed) is left. */
export const formSide = (v: unknown): FormSide => (v === 'centre' || v === 'right' ? v : 'left');

export type FormSection = {
	template: 'form';
	id: string;
	/** The block page this sits on — what Sorted finds the form by. */
	pageKey: string;
	eyebrow: string;
	title: string;
	body: string;
	form: SavedFormView;
	/** Set on the block in Sorted: where heading, copy and form sit across the page. */
	position: FormSide;
	/** Where the send button sits under the form. */
	buttonPosition: FormSide;
};

/**
 * A widget built once in Sorted and shown on both websites (SharedWidget.svelte), made only by
 * Sorted's page builder (block-pages.ts writes it from a 'widget' block). `props` are the widget's
 * settings from Website → Tools → Widgets, attached by Sorted when it serves the page.
 */
export type WidgetSection = {
	template: 'widget';
	id: string;
	eyebrow: string;
	title: string;
	body: string;
	widget: string;
	props: Record<string, unknown>;
};

/** An image as an added section holds it. `src` blank = no image is drawn. */
export type AddedImage = { src: string; webp: string; alt: string; width: number; height: number };

export type AddedSection =
	| { template: 'text'; id: string; title: string; body: string }
	| {
			template: 'copyImage';
			id: string;
			eyebrow: string;
			title: string;
			body: string;
			image: AddedImage;
			imageSide: 'left' | 'right';
			/** The picture under the copy rather than beside it (the builder's "Picture below the copy"). */
			below: boolean;
			/** A product panel drawn in the picture's place ('' = the picture). */
			panel: ProductPanelId | '';
			buttons: CopyButton[];
			points: CopyPoint[];
	  }
	| { template: 'cards'; id: string; eyebrow: string; title: string; body: string; items: { title: string; body: string }[] }
	| { template: 'quote'; id: string; title: string; quote: string; attribution: string }
	| { template: 'cta'; id: string; eyebrow: string; title: string; body: string; label: string; href: string }
	| { template: 'image'; id: string; title: string; image: AddedImage; caption: string }
	| { template: 'foldout'; id: string; title: string; intro: string; items: { title: string; body: string }[] }
	| DownloadSection
	| FormSection
	| WidgetSection;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : 0);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function image(v: unknown): AddedImage {
	const r = isObject(v) ? v : {};
	return { src: str(r.src).trim(), webp: str(r.webp).trim(), alt: str(r.alt), width: num(r.width), height: num(r.height) };
}

/** Only an address a page may safely link to — never javascript: or a protocol-relative //. */
export function safeHref(v: string): string {
	const s = v.trim();
	return /^(\/(?!\/)|https?:\/\/|mailto:|tel:|#)/i.test(s) ? s : '';
}

/**
 * One section, or null when it is not one. A section written before templates existed has no
 * `template` and is text — the shape it always had.
 */
export function addedSection(v: unknown): AddedSection | null {
	if (!isObject(v)) return null;
	const id = str(v.id).trim();
	if (!id) return null;
	// A section linked to the CMS's library is swapped for the library's content before it is
	// served. One that arrives as the bare link has nothing to draw, so it is not drawn.
	if (typeof v.link === 'string') return null;
	const template = str(v.template) || 'text';
	const title = str(v.title);
	switch (template) {
		case 'text':
			return { template, id, title, body: str(v.body) };
		case 'copyImage':
			return {
				template,
				id,
				eyebrow: str(v.eyebrow),
				title,
				body: str(v.body),
				image: image(v.image),
				imageSide: v.imageSide === 'left' ? 'left' : 'right',
				below: v.below === true,
				panel: productPanel(v.panel),
				buttons: readCopyButtons(v.buttons),
				points: readCopyPoints(v.points)
			};
		case 'cards': {
			const items = Array.isArray(v.items) ? v.items.filter(isObject).map((it) => ({ title: str(it.title), body: str(it.body) })) : [];
			return { template, id, eyebrow: str(v.eyebrow), title, body: str(v.body), items };
		}
		case 'quote':
			return { template, id, title, quote: str(v.quote), attribution: str(v.attribution) };
		case 'cta':
			return { template, id, eyebrow: str(v.eyebrow), title, body: str(v.body), label: str(v.label), href: safeHref(str(v.href)) };
		case 'image':
			return { template, id, title, image: image(v.image), caption: str(v.caption) };
		case 'foldout': {
			const items = Array.isArray(v.items) ? v.items.filter(isObject).map((it) => ({ title: str(it.title), body: str(it.body) })) : [];
			return { template, id, title, intro: str(v.intro), items };
		}
		case 'download': {
			const pageKey = str(v.pageKey).trim();
			// With no page to name, Sorted could never find the file: nothing worth drawing.
			if (!/^[a-z0-9-]+$/.test(pageKey)) return null;
			return {
				template,
				id,
				pageKey,
				eyebrow: str(v.eyebrow),
				title,
				body: str(v.body),
				image: image(v.image),
				fileName: str(v.fileName),
				fileKind: str(v.fileKind),
				hasFile: v.hasFile === true,
				buttonLabel: str(v.buttonLabel),
				formOpen: v.formOpen === true,
				askConsent: v.askConsent !== false,
				consentLabel: str(v.consentLabel),
				thankYou: str(v.thankYou)
			};
		}
		case 'form': {
			const pageKey = str(v.pageKey).trim();
			const form = readSavedForm(v.form);
			// No page to name, or no form on this channel: nothing to draw.
			if (!/^[a-z0-9-]+$/.test(pageKey) || !form) return null;
			return { template, id, pageKey, eyebrow: str(v.eyebrow), title, body: str(v.body), form, position: formSide(v.position), buttonPosition: formSide(v.buttonPosition) };
		}
		case 'widget': {
			const widget = str(v.widget).trim();
			// No widget named: nothing to draw. One this site's build does not have draws nothing too.
			if (!/^[a-z0-9-]+$/.test(widget)) return null;
			return { template, id, eyebrow: str(v.eyebrow), title, body: str(v.body), widget, props: isObject(v.props) ? v.props : {} };
		}
		default:
			return null;
	}
}

/**
 * The saved form beside a hero's copy: a form built in Sorted, chosen on the hero block ("Or one of
 * your own forms beside the copy"). block-pages.ts writes it as `sideForm` beside the hero's words,
 * in the form section's own shape. Null when none is chosen, or the form is not on this channel (never
 * published), so the hero falls back to what it would draw without one.
 */
export function heroSideForm(holder: unknown): FormSection | null {
	const s = isObject(holder) ? addedSection(holder.sideForm) : null;
	return s?.template === 'form' ? s : null;
}

/**
 * Every added section under a page's `sections` key, by id. Ids are each-keys on the page, so a
 * repeat keeps the first — a duplicate key throws during hydration and takes the router down.
 */
export function addedSections(copy: unknown): Map<string, AddedSection> {
	const out = new Map<string, AddedSection>();
	const list = isObject(copy) ? copy.sections : undefined;
	if (!Array.isArray(list)) return out;
	for (const raw of list) {
		const s = addedSection(raw);
		if (s && !out.has(s.id)) out.set(s.id, s);
	}
	return out;
}
