/**
 * Pages built in Sorted's page builder, turned back into the content the routes already draw.
 *
 * Sorted serves `blockPages` (page key → block page) once a page has been converted there. Rather
 * than a second set of page components, each block page is written back over the page's own copy
 * — the hero's words, the "In the platform" picture, the cards — and anything the builder added
 * becomes one of the seven added-section templates, placed by the page's `layout`. So every route
 * draws a block page exactly as it draws the page today, and a page with no block page is never
 * touched.
 *
 * The rules, each asserted in scripts/test-block-pages.ts:
 * - A block page that has not been edited gives back the page exactly as it was.
 * - Only what a block says is written; every other key of the page is kept.
 * - A part of the page with no block is left off it (Sorted already removes hidden blocks).
 * - A block a page cannot draw (a second hero, a problems list on the FAQ) is skipped, never thrown.
 *
 * Keep in step with Sorted's src/lib/page-builder/platform-convert.ts, which is the inverse of this.
 * Pure: no $env, no server imports.
 */

import { pageCopyKind, PAGE_COPY_PAGES_KEY, type PageCopyKind } from './page-copies';
import { splitFromBlock } from './split-hero';

type Rec = Record<string, unknown>;

const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const rec = (v: unknown): Rec => (isRec(v) ? v : {});
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export interface BlockPageBlock {
	id: string;
	type: string;
	layout: string;
	swap: boolean;
	header: { heading: string; body: string; buttons: { label: string; url: string; style: string }[] };
	data: Rec;
}

export interface BlockPage {
	title: string;
	slug: string;
	summary: string;
	seo: { title: string; description: string; keywords: string };
	blocks: BlockPageBlock[];
	/** The header shows no menu links on this page (see nav-hidden.ts). */
	hideNavigation?: boolean;
	/** On a copy of a one-of-a-kind page (see page-copies.ts): which page it copies. */
	pageKind?: PageCopyKind;
	/** The page key Sorted served it under (set by validBlockPages): a Download form names it. */
	key?: string;
}

/** One block page from Sorted, coerced field by field; null when it is not one. */
export function readBlockPage(v: unknown): BlockPage | null {
	if (!isRec(v) || v.v !== 2) return null;
	const seo = rec(v.seo);
	const blocks: BlockPageBlock[] = [];
	const seen = new Set<string>();
	for (const b of arr(v.blocks)) {
		if (!isRec(b) || b.hidden === true || typeof b.link === 'string') continue;
		const id = str(b.id);
		const type = str(b.type);
		if (!id || !type || seen.has(id)) continue;
		seen.add(id);
		const h = rec(b.header);
		blocks.push({
			id,
			type,
			layout: str(b.layout),
			swap: b.swap === true,
			header: {
				heading: str(h.heading),
				body: str(h.body),
				buttons: arr(h.buttons)
					.filter(isRec)
					.map((x) => ({ label: str(x.label), url: str(x.url), style: str(x.style) }))
			},
			data: rec(b.data)
		});
	}
	return { title: str(v.title), slug: str(v.slug), summary: str(v.summary), seo: { title: str(seo.title), description: str(seo.description), keywords: str(seo.keywords) }, blocks, ...(v.hideNavigation === true ? { hideNavigation: true } : {}), ...(pageCopyKind(v.pageKind) ? { pageKind: pageCopyKind(v.pageKind)! } : {}) };
}

/** Every block page Sorted served, by page key. One bad page costs only that page. */
export function validBlockPages(v: unknown): Record<string, BlockPage> {
	const out: Record<string, BlockPage> = {};
	for (const [key, p] of Object.entries(rec(v))) {
		const page = readBlockPage(p);
		if (page && /^[a-z0-9-]+$/.test(key)) out[key] = { ...page, key };
	}
	return out;
}

// ── small writers ───────────────────────────────────────────────────────────────────────────

/** A picture as the content file holds it, written over what was there so its other keys survive. */
function image(m: unknown, before: unknown): Rec | null {
	const r = rec(m);
	const url = str(r.url).trim();
	if (!url) return null;
	const out: Rec = isRec(before) ? clone(before) : {};
	out.src = url;
	if (str(r.webp)) out.webp = str(r.webp);
	else if (str(rec(before).src) !== url) delete out.webp;
	out.alt = str(r.alt);
	if (typeof r.width === 'number') out.width = r.width;
	if (typeof r.height === 'number') out.height = r.height;
	return out;
}

function lines(heading: string): string[] {
	return heading
		.split(/<br\s*\/?>/i)
		.map((s) => s.trim())
		.filter(Boolean);
}

/** A heading back into a part's `title` / `titleLines`, whichever the part already used. */
function writeHeading(target: Rec, heading: string): void {
	const ls = lines(heading);
	if (Array.isArray(target.titleLines) || ls.length > 1) {
		target.titleLines = ls;
		if ('title' in target && ls.length) target.title = target.title && ls.join(' ') === str(target.title) ? target.title : ls.join(' ');
	} else target.title = heading;
}

function items(v: unknown, keepIds = false, title = 'title', body = 'body'): Rec[] {
	return arr(v)
		.filter(isRec)
		.map((i) => {
			const out: Rec = {};
			if (keepIds && str(i.id)) out.id = str(i.id);
			out[title] = str(i.title);
			out[body] = str(i.body);
			return out;
		});
}

function button(b: { label: string; url: string } | undefined, before: unknown): Rec | undefined {
	if (!b) return undefined;
	const out: Rec = isRec(before) ? clone(before) : {};
	out.label = b.label;
	if (b.url || 'href' in out) out.href = b.url;
	return out;
}

/** A block's header buttons as a copy-and-picture part stores them; ones with no words are dropped. */
function copyButtons(bs: BlockPageBlock['header']['buttons']): Rec[] {
	return bs.filter((b) => b.label.trim()).map((b, i) => ({ label: b.label, href: b.url, style: b.style || (i ? 'secondary' : 'primary') }));
}

function seo(target: Rec, page: BlockPage): void {
	const meta: Rec = isRec(target.meta) ? clone(target.meta) : {};
	meta.title = page.seo.title;
	meta.description = page.seo.description;
	if (page.seo.keywords || 'keywords' in meta) meta.keywords = page.seo.keywords;
	target.meta = meta;
}

/** The page's own explainer from the hero block; absent when nothing is set and nothing was there. */
function explainer(target: Rec, d: Rec): void {
	const before = rec(target.explainer);
	const src = str(rec(d.video).url);
	const poster = str(rec(d.poster).url);
	const captions = str(rec(d.captions).url);
	const chapters = str(rec(d.chapters).url);
	const label = str(d.videoLabel);
	const uploadDate = str(d.uploadDate);
	const duration = str(d.durationSeconds);
	if (!src && !poster && !captions && !chapters && !label && !uploadDate && !duration && !isRec(target.explainer)) return;
	const out: Rec = clone(before);
	const set = (k: string, v: string) => {
		if (v || k in out) out[k] = v;
	};
	set('src', src);
	set('poster', poster);
	set('captions', captions);
	// The chapter player's file (a film from the Explainer Studio). Cleared with the video it came with.
	set('chapters', chapters);
	set('label', label);
	set('uploadDate', uploadDate);
	if (duration) out.durationSeconds = /^\d+(\.\d+)?$/.test(duration) && typeof before.durationSeconds === 'number' ? Number(duration) : duration;
	else if ('durationSeconds' in out) out.durationSeconds = typeof before.durationSeconds === 'number' ? before.durationSeconds : '';
	target.explainer = out;
}

/** A block the page has no part for, as an added section — or null when no template can draw it. */
function asSection(b: BlockPageBlock, pageKey = ''): Rec | null {
	const h = b.header;
	const d = b.data;
	switch (b.type) {
		case 'text':
			return { id: b.id, template: 'text', title: h.heading, body: h.body };
		case 'copy-image': {
			const out: Rec = { id: b.id, template: 'copyImage', eyebrow: str(d.eyebrow), title: h.heading, body: h.body, image: image(d.media, null) ?? { src: '', alt: '' }, imageSide: b.swap ? 'left' : 'right' };
			// The extras are written only when set, so a section made before they existed reads the same.
			if (b.layout === 'below') out.below = true;
			const panel = str(d.panel);
			if (panel) out.panel = panel;
			const buttons = copyButtons(h.buttons);
			if (buttons.length) out.buttons = buttons;
			const points = items(d.items);
			if (points.length) out.points = points;
			return out;
		}
		case 'cards':
			return { id: b.id, template: 'cards', eyebrow: str(d.eyebrow), title: h.heading, body: h.body, items: items(d.items) };
		case 'quote':
			return { id: b.id, template: 'quote', title: h.heading, quote: str(d.quote), attribution: str(d.attribution) };
		case 'cta':
			return { id: b.id, template: 'cta', eyebrow: str(d.eyebrow), title: h.heading, body: h.body, label: h.buttons[0]?.label ?? '', href: h.buttons[0]?.url ?? '' };
		case 'image':
			return { id: b.id, template: 'image', title: h.heading, image: image(d.media, null) ?? { src: '', alt: '' }, caption: str(d.caption) };
		case 'foldout':
			return { id: b.id, template: 'foldout', title: h.heading, intro: h.body, items: items(d.items) };
		case 'saved-form':
			// Sorted attaches the channel's version of the form (saved-form.ts there); none = not drawn.
			if (!pageKey || !d.form) return null;
			return { id: b.id, template: 'form', pageKey, eyebrow: str(d.eyebrow), title: h.heading, body: h.body, form: d.form, position: d.position, buttonPosition: d.buttonPosition };
		case 'widget': {
			// Sorted attaches what the site draws for the widget (served-widget.ts there): only a
			// shared widget is drawn here — the Platform site has no older copies of its own.
			const served = isRec(d.served) ? d.served : null;
			if (!served || served.shared !== true || typeof served.id !== 'string') return null;
			return { id: b.id, template: 'widget', eyebrow: str(d.eyebrow), title: h.heading, body: h.body, widget: served.id, props: isRec(served.props) ? served.props : {} };
		}
		case 'download-form':
			// Sorted serves this block without the file's address (download-form.ts there); the form
			// asks for it by page key and block id once a name and email are given.
			if (!pageKey) return null;
			return {
				id: b.id,
				template: 'download',
				pageKey,
				eyebrow: str(d.eyebrow),
				title: h.heading,
				body: h.body,
				image: image(d.image, null) ?? { src: '', alt: '' },
				fileName: str(d.fileName),
				fileKind: str(d.fileKind),
				hasFile: d.hasFile === true,
				buttonLabel: str(d.buttonLabel),
				formOpen: d.formOpen === true,
				askConsent: d.askConsent !== false,
				consentLabel: str(d.consentLabel),
				thankYou: str(d.thankYou)
			};
	}
	return null;
}

/**
 * Writes a page's order: its own parts that have blocks, and the blocks it has no part for as
 * added sections. Leaves `layout` and `sections` out when they say no more than the defaults, so
 * an unedited page comes back exactly as it was.
 */
function writeLayout(target: Rec, page: BlockPage, own: Record<string, (b: BlockPageBlock) => boolean>, defaults: readonly string[], skip: Set<string>): void {
	const order: string[] = [];
	const sections: Rec[] = [];
	for (const b of page.blocks) {
		if (skip.has(b.id)) continue;
		if (own[b.id]?.(b)) {
			order.push(b.id);
			continue;
		}
		const s = asSection(b, page.key);
		if (s) {
			sections.push(s);
			order.push(b.id);
		}
	}
	const isDefault = !sections.length && order.length === defaults.length && order.every((id, i) => id === defaults[i]);
	if (isDefault && !Array.isArray(target.layout)) {
		if (Array.isArray(target.sections) && !target.sections.length) return;
		delete target.sections;
		return;
	}
	target.layout = order.map((id) => ({ id }));
	if (sections.length || Array.isArray(target.sections)) target.sections = sections;
}

const byId = (page: BlockPage, id: string, type: string) => page.blocks.find((b) => b.id === id && b.type === type);

/** The hero block's "Show the Book a demo form beside the copy" switch (HeroDemoForm on the site). */
const demoForm = (hero: BlockPageBlock) => hero.data.showDemoForm === true;

/**
 * The hero block's "Or one of your own forms beside the copy": a form built in Sorted, which Sorted
 * attaches to the block as this channel serves it. Written as `sideForm`, a form section whose id is the
 * hero's own (what Sorted finds the form by when it is sent); heroSideForm (added-sections.ts) reads it.
 * The Book a demo form wins when both are set, and the split hero has room for neither. None = no key,
 * so an unedited page comes back exactly as it was.
 */
function writeSideForm(target: Rec, hero: BlockPageBlock, page: BlockPage): void {
	if (str(hero.data.formId) && isRec(hero.data.form) && !demoForm(hero) && hero.layout !== 'split')
		target.sideForm = { id: hero.id, template: 'form', pageKey: page.key, eyebrow: '', title: str(hero.data.formHeading), body: '', form: hero.data.form };
	else delete target.sideForm;
}

/**
 * The hero block's "Split: pitch and services" layout (split-hero.ts), written as `split` beside the
 * hero's words. Any other layout = the ordinary hero, which is a page with no `split` at all, so the
 * key goes rather than says so and an unedited page comes back exactly as it was.
 */
function writeSplit(target: Rec, hero: BlockPageBlock): void {
	const split = splitFromBlock(hero, (m) => image(m, null));
	if (split) target.split = split;
	else delete target.split;
}

// ── the pages ───────────────────────────────────────────────────────────────────────────────

const PLATFORM_DEFAULT = ['trusted', 'fit', 'ropaCompare', 'problems', 'articles', 'pricing', 'cta'];
const PROBLEM_DEFAULT = ['quote', 'inPlatform', 'functionality', 'pricing', 'cta'];

/** `isCopy`: a copy of /platform (a page added in Sorted). Its list is its own, so it never reorders
 *  the problem pages or rewrites their lines — that belongs to /platform's list alone. */
function applyPlatform(copy: Rec, page: BlockPage, problemItems: unknown[], isCopy = false): void {
	seo(copy, page);
	const hero = byId(page, 'hero', 'hero');
	if (hero) {
		const h: Rec = clone(rec(copy.hero));
		h.eyebrow = str(hero.data.eyebrow);
		writeHeading(h, hero.header.heading);
		if (str(hero.data.plainTitle)) h.title = str(hero.data.plainTitle);
		h.body = hero.header.body;
		const [primary, secondary] = hero.header.buttons;
		if (primary) h.primary = button(primary, h.primary);
		if (secondary) h.secondary = { ...rec(h.secondary), label: secondary.label };
		// The Book a demo form beside the copy, in the explainer's place. Off = the explainer, which is
		// what the page draws with no `sharedElement` at all, so the key goes rather than says so.
		if (demoForm(hero)) h.sharedElement = 'demo-form';
		else if (h.sharedElement === 'demo-form') delete h.sharedElement;
		writeSplit(h, hero);
		writeSideForm(h, hero, page);
		copy.hero = h;
		explainer(copy, hero.data);
	}
	const fit = byId(page, 'fit', 'copy-image');
	if (fit) {
		const f: Rec = clone(rec(copy.fit));
		f.eyebrow = str(fit.data.eyebrow);
		writeHeading(f, fit.header.heading);
		f.body = fit.header.body;
		const img = image(fit.data.media, f.image);
		if (img) f.image = img;
		f.pillars = items(fit.data.items);
		copy.fit = f;
	}
	const problems = byId(page, 'problems', 'problems');
	if (problems) {
		const list: Rec = { ...rec(copy.problems), eyebrow: str(problems.data.eyebrow), title: problems.header.heading };
		if (!isCopy) applyProblemRows(problemItems, problems.data.items);
		const entries = listEntries(problemItems, problems.data.items);
		// Written only when the list holds a row that is not a problem page: otherwise the list is
		// the problem pages in their order, exactly what the page drew before. A copy always keeps its
		// own order, since it does not set the problem pages' order.
		if (isCopy || entries.some((e) => 'href' in e)) list.entries = entries;
		else delete list.entries;
		copy.problems = list;
	}
	const articles = byId(page, 'articles', 'articles');
	if (articles && (isRec(copy.articles) || articles.header.heading || str(articles.data.eyebrow) || str(articles.data.loadMore))) {
		const a: Rec = clone(rec(copy.articles));
		const set = (k: string, v: string) => {
			if (v || k in a) a[k] = v;
		};
		set('eyebrow', str(articles.data.eyebrow));
		set('title', articles.header.heading);
		set('loadMore', str(articles.data.loadMore));
		if (Object.keys(a).length) copy.articles = a;
	}
	const ropa = byId(page, 'ropaCompare', 'ropa-compare');
	if (ropa) {
		const r: Rec = clone(rec(copy.ropaCompare));
		const set = (k: string, v: string) => {
			if (v || k in r) r[k] = v;
		};
		set('eyebrow', str(ropa.data.eyebrow));
		set('title', ropa.header.heading);
		set('body', ropa.header.body);
		set('beforeLabel', str(ropa.data.beforeLabel));
		set('afterLabel', str(ropa.data.afterLabel));
		// A blank picture is the slider's own (the spreadsheet, the Estate View), so the key goes.
		for (const k of ['before', 'after']) {
			const img = image(ropa.data[k], r[k]);
			if (img) r[k] = img;
			else delete r[k];
		}
		if (Object.keys(r).length) copy.ropaCompare = r;
	}
	writeLayout(
		copy,
		page,
		{
			trusted: (b) => b.type === 'logos',
			ropaCompare: (b) => b.type === 'ropa-compare',
			fit: (b) => b.type === 'copy-image',
			problems: (b) => b.type === 'problems',
			articles: (b) => b.type === 'articles',
			pricing: (b) => b.type === 'pricing',
			cta: (b) => b.type === 'cta'
		},
		PLATFORM_DEFAULT,
		new Set(['hero'])
	);
}

/**
 * The problems list owns the problem pages' order (the list and the pager follow it) and the line
 * under each. Sorted in place, so references to the items stay good. A problem page the list does
 * not name — added to the file after the list was last saved — keeps its place after the named ones.
 */
function applyProblemRows(problemItems: unknown[], rows: unknown): void {
	const slugs = new Set(problemItems.map((i) => str(rec(i).slug)));
	// A row stands for a problem page when it names one (`ref`), or — rows saved before `ref`
	// existed — when its id is a problem's slug. Every other row is a link to some other page.
	const list = arr(rows)
		.filter(isRec)
		.flatMap((r) => {
			const slug = str(r.ref).startsWith('problem-') ? str(r.ref).slice('problem-'.length) : !str(r.ref) && slugs.has(str(r.id)) ? str(r.id) : '';
			return slug ? [{ id: slug, body: str(r.body) }] : [];
		});
	if (!list.length) return;
	const order = new Map(list.map((r, i) => [str(r.id), i]));
	const line = new Map(list.map((r) => [str(r.id), str(r.body)]));
	for (const item of problemItems) {
		if (isRec(item) && line.has(str(item.slug))) item.summary = line.get(str(item.slug));
	}
	const rank = (i: unknown) => order.get(str(rec(i).slug)) ?? Number.MAX_SAFE_INTEGER;
	const sorted = [...problemItems].map((v, i) => ({ v, i })).sort((a, b) => rank(a.v) - rank(b.v) || a.i - b.i).map((x) => x.v);
	problemItems.splice(0, problemItems.length, ...sorted);
}

/** The list's rows in order: a problem page by its slug, any other page as a link with its own words. */
function listEntries(problemItems: unknown[], rows: unknown): Rec[] {
	const slugs = new Set(problemItems.map((i) => str(rec(i).slug)));
	return arr(rows)
		.filter(isRec)
		.flatMap((r): Rec[] => {
			const ref = str(r.ref);
			if (ref.startsWith('problem-')) return [{ slug: ref.slice('problem-'.length) }];
			if (!ref && slugs.has(str(r.id))) return [{ slug: str(r.id) }];
			const href = str(r.buttonUrl).trim();
			return href && str(r.title).trim() ? [{ href, title: str(r.title), summary: str(r.body) }] : [];
		});
}

/** A problem page made in the page builder, which the content file does not have: the shape ProblemPage reads, empty. */
/** A page made in Sorted, empty: its block page fills every word of it. */
function newCustomItem(slug: string): Rec {
	return { slug, meta: { title: '', description: '' }, eyebrow: '', title: '', intro: '', sections: [], cta: { eyebrow: '', title: '', body: '', micro: '' } };
}

function newProblemItem(slug: string): Rec {
	return {
		slug,
		href: `/${slug}`,
		title: '',
		summary: '',
		meta: { title: '', description: '' },
		hero: { title: '', body: '', sharedElement: 'none' },
		functionality: { title: '', items: [] },
		cta: { title: '', body: '' }
	};
}

function applyProblem(item: Rec, page: BlockPage): void {
	seo(item, page);
	if (page.title) item.title = page.title;
	// The line under it in the problems list is /platform's to edit (applyProblemRows), not this page's.
	const hero = byId(page, 'hero', 'hero');
	if (hero) {
		const h: Rec = clone(rec(item.hero));
		h.title = hero.header.heading;
		h.body = hero.header.body;
		const show = hero.data.showExplainer === true;
		const own = !!str(rec(hero.data.video).url) || !!str(rec(hero.data.poster).url);
		// The form switched off again: the explainer switch below decides, as if it had never been on.
		if (h.sharedElement === 'demo-form') h.sharedElement = 'none';
		// Off = nothing beside the hero. The page's own video would show regardless (the site reads
		// one as the request), so the served copy leaves it out; Sorted still keeps it.
		// On = the page's own video when it has one, else the shared one.
		if (!show) h.sharedElement = 'none';
		else if (!own) h.sharedElement = 'explainer-video';
		else if (!('sharedElement' in h)) h.sharedElement = 'none';
		// The Book a demo form beside the copy wins over the video (the page keeps its video for later).
		if (demoForm(hero)) h.sharedElement = 'demo-form';
		writeSplit(h, hero);
		writeSideForm(h, hero, page);
		item.hero = h;
		explainer(item, show ? hero.data : { ...hero.data, video: null, poster: null });
	}
	const quote = byId(page, 'quote', 'quote');
	if (quote) item.quote = str(quote.data.quote);
	const inP = byId(page, 'inPlatform', 'copy-image');
	if (inP) {
		const panel = str(inP.data.panel);
		const buttons = copyButtons(inP.header.buttons);
		const points = items(inP.data.items);
		const eyebrow = str(inP.data.eyebrow);
		const beside = inP.layout === 'beside';
		// A page that is only a panel (no "In the platform" words) keeps the shape it always had.
		const panelOnly = panel && !isRec(item.inPlatform) && !inP.header.heading && !inP.header.body && !str(rec(inP.data.media).url) && !buttons.length && !points.length && !eyebrow && !beside;
		if (panelOnly) item.panel = panel;
		else {
			const p: Rec = clone(rec(item.inPlatform));
			p.title = inP.header.heading;
			p.body = inP.header.body;
			const img = image(inP.data.media, p.image);
			if (img) p.image = img;
			// Each extra is written only when set or already there, so an unedited page reads the same.
			if (eyebrow || 'eyebrow' in p) p.eyebrow = eyebrow;
			if (beside) p.imageSide = inP.swap ? 'left' : 'right';
			else delete p.imageSide;
			if (panel || 'panel' in p) p.panel = panel;
			if (buttons.length || 'buttons' in p) p.buttons = buttons;
			if (points.length || 'points' in p) p.points = points;
			item.inPlatform = p;
		}
	}
	const fn = byId(page, 'functionality', 'cards');
	if (fn) item.functionality = { ...rec(item.functionality), title: fn.header.heading, items: items(fn.data.items) };
	const cta = byId(page, 'cta', 'cta');
	if (cta) {
		const c: Rec = clone(rec(item.cta));
		c.title = cta.header.heading;
		c.body = cta.header.body;
		if (str(cta.data.eyebrow) || 'eyebrow' in c) c.eyebrow = str(cta.data.eyebrow);
		if (str(cta.data.micro) || 'micro' in c) c.micro = str(cta.data.micro);
		item.cta = c;
	}
	writeLayout(
		item,
		page,
		{
			quote: (b) => b.type === 'quote',
			inPlatform: (b) => b.type === 'copy-image',
			functionality: (b) => b.type === 'cards',
			pricing: (b) => b.type === 'pricing',
			cta: (b) => b.type === 'cta'
		},
		PROBLEM_DEFAULT.filter((id) => id !== 'quote' || !!item.quote),
		new Set(['hero'])
	);
}

function applyFaq(copy: Rec, page: BlockPage): void {
	seo(copy, page);
	const hero = byId(page, 'hero', 'hero');
	if (hero) {
		copy.eyebrow = str(hero.data.eyebrow);
		copy.title = hero.header.heading;
		copy.intro = hero.header.body;
		writeSplit(copy, hero);
	}
	const q = byId(page, 'questions', 'faq');
	if (q) {
		copy.items = items(q.data.items, false, 'q', 'a');
		if (str(q.data.countLabel) || 'countLabel' in copy) copy.countLabel = str(q.data.countLabel);
		const pack: Rec = clone(rec(copy.securityPack));
		const map: [string, string][] = [['lead', 'packLead'], ['trustLabel', 'packTrustLabel'], ['trustHref', 'packTrustHref'], ['or', 'packOr'], ['demoLabel', 'packDemoLabel'], ['demoHref', 'packDemoHref']];
		for (const [k, from] of map) pack[k] = str(q.data[from]);
		copy.securityPack = pack;
	}
	const cta = byId(page, 'cta', 'cta');
	if (cta) copy.cta = { ...rec(copy.cta), eyebrow: str(cta.data.eyebrow), title: cta.header.heading, body: cta.header.body, micro: str(cta.data.micro) };
	writeLayout(copy, page, { questions: (b) => b.type === 'faq', cta: (b) => b.type === 'cta' }, ['questions', 'cta'], new Set(['hero']));
}

function applyPricing(copy: Rec, page: BlockPage): void {
	seo(copy, page);
	const plans = byId(page, 'plans', 'pricing');
	if (plans && (Array.isArray(copy.notes) || arr(plans.data.notes).length)) copy.notes = items(plans.data.notes);
	const modules = byId(page, 'modules', 'foldout');
	if (modules) {
		const m: Rec = clone(rec(copy.modules));
		m.title = modules.header.heading;
		m.intro = modules.header.body;
		if (str(modules.data.eyebrow) || 'eyebrow' in m) m.eyebrow = str(modules.data.eyebrow);
		m.items = items(modules.data.items);
		copy.modules = m;
	}
	writeLayout(copy, page, { modules: (b) => b.type === 'foldout' && isRec(copy.modules), cta: (b) => b.type === 'cta' }, isRec(copy.modules) ? ['modules', 'cta'] : ['cta'], new Set(['plans']));
}

function applyTrust(copy: Rec, page: BlockPage): void {
	seo(copy, page);
	const hero = byId(page, 'hero', 'hero');
	if (hero) {
		const h: Rec = clone(rec(copy.hero));
		h.eyebrow = str(hero.data.eyebrow);
		h.title = hero.header.heading;
		h.body = hero.header.body;
		const [primary, secondary] = hero.header.buttons;
		if (primary) h.primary = button(primary, h.primary);
		if (secondary) h.secondary = button(secondary, h.secondary);
		writeSplit(h, hero);
		copy.hero = h;
	}
	const pillars = byId(page, 'pillars', 'cards');
	if (pillars) {
		copy.pillarsEyebrow = str(pillars.data.eyebrow);
		copy.pillars = items(pillars.data.items, true);
		const ctas: Rec = clone(rec(copy.ctas));
		const keys = Object.keys(ctas);
		pillars.header.buttons.forEach((b, i) => {
			const k = keys[i] ?? `cta${i + 1}`;
			ctas[k] = button(b, ctas[k]);
		});
		copy.ctas = ctas;
	}
}

const LEGAL_HEAD = ['meta', 'eyebrow', 'title', 'dateline', 'contentsLabel', 'printLabel', 'cta'];

function applyLegal(copy: Rec, page: BlockPage): void {
	seo(copy, page);
	const doc = byId(page, 'document', 'legal');
	if (doc) {
		copy.title = doc.header.heading;
		for (const k of ['eyebrow', 'dateline', 'contentsLabel', 'printLabel']) if (str(doc.data[k]) || k in copy) copy[k] = str(doc.data[k]);
		let body: unknown = null;
		try {
			body = JSON.parse(str(doc.data.document) || '{}');
		} catch {
			body = null;
		}
		// A document that no longer reads as JSON keeps what the page had: losing the policy text
		// to a typo would be worse than an edit that does not show.
		if (isRec(body)) for (const [k, v] of Object.entries(body)) if (!LEGAL_HEAD.includes(k)) copy[k] = v;
	}
	const cta = byId(page, 'cta', 'cta');
	if (cta && isRec(copy.cta)) copy.cta = { ...rec(copy.cta), eyebrow: str(cta.data.eyebrow), title: cta.header.heading, body: cta.header.body, micro: str(cta.data.micro) };
}

/**
 * The wording a fixed-shape block holds, by block type, as paths into the page's content. Keep in
 * step with PLATFORM_WORDING in Sorted's src/lib/page-builder/sites/platform.ts.
 */
const WORDING: Record<string, string[]> = {
	booking: [
		'steps.qualify.eyebrow', 'steps.qualify.title', 'steps.qualify.intro',
		'steps.calendar.eyebrow', 'steps.calendar.title', 'steps.calendar.intro',
		'steps.confirm.eyebrow', 'steps.confirm.title',
		'confirmation.eyebrow', 'confirmation.onlineBefore', 'confirmation.onlineAfter', 'confirmation.offline',
		'confirmation.backLabel', 'confirmation.backHref'
	],
	'blog-index': [
		'recent.eyebrow', 'recent.title', 'hero.eyebrow', 'hero.readLabel', 'hero.browseLabel',
		'featured.eyebrow', 'featured.cta', 'archive.eyebrow', 'archive.title', 'archive.loadMore',
		'search.label', 'search.placeholder', 'search.button', 'search.resultsTitle', 'search.noResults', 'search.clear',
		'empty.title', 'empty.body'
	],
	'blog-article': [
		'article.readMore', 'article.onThisPage', 'article.takeaways', 'article.questions', 'article.relatedChallenge',
		'article.relatedLink', 'article.tags', 'article.share', 'article.copyLink', 'article.copied',
		'article.keepReadingEyebrow', 'article.keepReadingTitle', 'article.allArticles',
		'article.sideCtaEyebrow', 'article.sideCtaTitle', 'article.sideCtaBody', 'article.sideCtaLabel'
	]
};

/**
 * Writes a block's wording over the page's own. A path whose parent is missing is created; a blank
 * value where the page had none is not written, so an unedited page comes back exactly as it was.
 */
function applyWording(copy: Rec, b: BlockPageBlock | undefined): void {
	if (!b) return;
	for (const path of WORDING[b.type] ?? []) {
		if (!(path in b.data)) continue;
		const value = str(b.data[path]);
		const keys = path.split('.');
		let target = copy;
		for (const k of keys.slice(0, -1)) {
			if (!isRec(target[k])) target[k] = {};
			target = target[k] as Rec;
		}
		const last = keys[keys.length - 1];
		if (value || last in target) target[last] = value;
	}
}

function applyDemo(copy: Rec, source: BlockPage): void {
	// A booking form deleted and added again in the builder has a new id. It is still the page's
	// booking form: drawn as `form`, with its own id kept for the builder's preview to point at.
	const added = source.blocks.some((b) => b.id === 'form') ? undefined : source.blocks.find((b) => b.type === 'booking');
	const page: BlockPage = added ? { ...source, blocks: source.blocks.map((b) => (b === added ? { ...b, id: 'form' } : b)) } : source;
	if (added) copy.formBlockId = added.id;
	seo(copy, page);
	const hero = byId(page, 'hero', 'hero');
	if (hero) {
		const h: Rec = { ...rec(copy.hero), title: hero.header.heading, body: hero.header.body };
		// On: the two-step form beside the words, and the booking form block is not drawn (demoRows).
		if (demoForm(hero)) h.sharedElement = 'demo-form';
		else delete h.sharedElement;
		// A saved form beside the words is a form of its own: the booking form block stays as the builder has it.
		writeSideForm(h, hero, page);
		copy.hero = h;
	}
	applyWording(copy, byId(page, 'form', 'booking'));
	const aside = byId(page, 'aside', 'cards');
	if (aside) {
		const a: Rec = { ...rec(copy.aside), eyebrow: str(aside.data.eyebrow), items: items(aside.data.items) };
		if (aside.header.heading || 'title' in a) a.title = aside.header.heading;
		if (aside.header.body || 'body' in a) a.body = aside.header.body;
		copy.aside = a;
	}
	// The order of the blocks, the ones hidden or removed left off, and any added in the builder.
	writeLayout(copy, page, { form: (b) => b.type === 'booking', aside: (b) => b.type === 'cards' }, ['form', 'aside'], new Set(['hero']));
}

function applyBlog(copy: Rec, page: BlockPage): void {
	seo(copy, page);
	applyWording(copy, byId(page, 'index', 'blog-index'));
	applyWording(copy, byId(page, 'article', 'blog-article'));
}

function applyNotFound(copy: Rec, page: BlockPage): void {
	seo(copy, page);
	const hero = byId(page, 'hero', 'hero');
	if (hero) {
		const h: Rec = clone(rec(copy.hero));
		h.eyebrow = str(hero.data.eyebrow);
		h.title = hero.header.heading;
		h.body = hero.header.body;
		if (str(hero.data.micro) || 'micro' in h) h.micro = str(hero.data.micro);
		const [primary, secondary] = hero.header.buttons;
		// The error page always draws both buttons, so one taken off in the builder is left blank, not absent.
		h.primary = button(primary ?? { label: '', url: '' }, h.primary);
		h.secondary = button(secondary ?? { label: '', url: '' }, h.secondary);
		const show = hero.data.showExplainer === true;
		h.sharedElement = demoForm(hero) ? 'demo-form' : show ? 'explainer-video' : 'none';
		writeSplit(h, hero);
		writeSideForm(h, hero, page);
		copy.hero = h;
		explainer(copy, show ? hero.data : { ...hero.data, video: null, poster: null });
	}
	const where = byId(page, 'whereNext', 'link-cards');
	if (where) {
		copy.whereNext = {
			...rec(copy.whereNext),
			eyebrow: str(where.data.eyebrow),
			title: where.header.heading,
			items: arr(where.data.items)
				.filter(isRec)
				.map((i) => ({ label: str(i.title), body: str(i.body), href: str(i.buttonUrl) }))
		};
	}
	const error = byId(page, 'error', 'error');
	if (error) copy.error = { ...rec(copy.error), eyebrow: str(error.data.eyebrow), title: error.header.heading, body: error.header.body };
}

/** A page added in Sorted: an ordinary one, or a copy of a one-of-a-kind page (see page-copies.ts). */
function applyCopy(item: Rec, page: BlockPage, problemItems: unknown[]): void {
	switch (pageCopyKind(item.pageKind)) {
		case 'platform':
			return applyPlatform(item, page, problemItems, true);
		case 'faq':
			return applyFaq(item, page);
		case 'pricing':
			return applyPricing(item, page);
		case 'trust':
			return applyTrust(item, page);
		case 'dpa':
		case 'cookie-notice':
		case 'privacy-policy':
			return applyLegal(item, page);
		default:
			return applyCustom(item, page);
	}
}

function applyCustom(copy: Rec, page: BlockPage): void {
	seo(copy, page);
	if (page.title) copy.title = page.title;
	const hero = byId(page, 'hero', 'hero');
	if (hero) {
		copy.eyebrow = str(hero.data.eyebrow);
		copy.title = hero.header.heading || str(copy.title);
		copy.intro = hero.header.body;
		// The page's own video (a page made in Sorted never borrows the default); off = none.
		explainer(copy, hero.data.showExplainer === true ? hero.data : { ...hero.data, video: null, poster: null });
		// The Book a demo form beside the copy. The page's own video, if any, stays under the hero.
		if (demoForm(hero)) copy.sharedElement = 'demo-form';
		else delete copy.sharedElement;
		writeSplit(copy, hero);
		writeSideForm(copy, hero, page);
	}
	const sections: Rec[] = [];
	for (const b of page.blocks) {
		if (b.id === 'hero' || (b.id === 'cta' && b.type === 'cta')) continue;
		const s = asSection(b, page.key);
		if (s) sections.push(s);
	}
	copy.sections = sections;
	const cta = byId(page, 'cta', 'cta');
	if (cta) {
		copy.cta = { ...rec(copy.cta), eyebrow: str(cta.data.eyebrow), title: cta.header.heading, body: cta.header.body, micro: str(cta.data.micro) };
		delete copy.showCta;
	} else copy.showCta = false; // removed in the builder: the route would otherwise draw the default box
}

/**
 * The content with every block page written over its page. Returns the same object untouched when
 * there are none — the site with no block pages renders exactly as it always has.
 */
export function applyBlockPages<T>(content: T, blockPages: Record<string, BlockPage>): T {
	const keys = Object.keys(blockPages);
	if (!keys.length) return content;
	const out = clone(content) as unknown as Rec;
	const pages = rec(out.pages);
	const problemItems = arr(rec(out.problems).items);
	const custom = arr(out.customPages);
	// Problem pages made in the page builder are created first, so /platform's list can place them.
	for (const key of keys) {
		const slug = key.startsWith('problem-') ? key.slice('problem-'.length) : '';
		if (slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !problemItems.some((i) => str(rec(i).slug) === slug)) problemItems.push(newProblemItem(slug));
	}
	// So are pages made in Sorted: one published from the page builder is live even when the content
	// area behind it never was, so the live content has no entry for it to be written over.
	let addedCustom = false;
	for (const key of keys) {
		const slug = key.startsWith('custom-') ? key.slice('custom-'.length) : '';
		if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
		const kind = blockPages[key].pageKind;
		const existing = custom.find((i) => str(rec(i).slug) === slug);
		if (!existing) {
			// A copy of a one-of-a-kind page starts from that page, so whatever its blocks do not hold
			// is the original's; an ordinary page added here starts empty.
			custom.push(kind && isRec(pages[PAGE_COPY_PAGES_KEY[kind]]) ? { ...clone(pages[PAGE_COPY_PAGES_KEY[kind]] as Rec), slug, pageKind: kind } : newCustomItem(slug));
			addedCustom = true;
		} else if (kind && isRec(existing) && !str(existing.pageKind)) existing.pageKind = kind;
	}
	if (addedCustom) out.customPages = custom;
	for (const key of keys) {
		const page = blockPages[key];
		try {
			if (key === 'platform' && isRec(pages.platform)) applyPlatform(pages.platform, page, problemItems);
			else if (key.startsWith('problem-')) {
				const item = problemItems.find((i) => `problem-${str(rec(i).slug)}` === key);
				if (isRec(item)) applyProblem(item, page);
			} else if (key.startsWith('custom-')) {
				const item = custom.find((i) => `custom-${str(rec(i).slug)}` === key);
				// A copy of a one-of-a-kind page is written back as that page is.
				if (isRec(item)) applyCopy(item, page, problemItems);
			} else if (key === 'faq' && isRec(pages.faq)) applyFaq(pages.faq, page);
			else if (key === 'pricing' && isRec(pages.pricing)) applyPricing(pages.pricing, page);
			else if (key === 'trust' && isRec(pages.trust)) applyTrust(pages.trust, page);
			else if (key === 'demo' && isRec(pages.demo)) applyDemo(pages.demo, page);
			else if (key === 'blog' && isRec(pages.blog)) applyBlog(pages.blog, page);
			else if (key === 'not-found' && isRec(pages.notFound)) applyNotFound(pages.notFound, page);
			else if (key === 'dpa' && isRec(pages.dpa)) applyLegal(pages.dpa, page);
			else if (key === 'cookie-notice' && isRec(pages.cookieNotice)) applyLegal(pages.cookieNotice, page);
			else if (key === 'privacy-policy' && isRec(pages.privacyPolicy)) applyLegal(pages.privacyPolicy, page);
		} catch (e) {
			// One page that cannot be written back costs only that page: it is drawn as it was.
			console.error(`[block-pages] could not draw ${key} from its block page`, e);
		}
	}
	return out as unknown as T;
}
