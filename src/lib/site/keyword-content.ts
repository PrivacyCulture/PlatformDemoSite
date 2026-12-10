// Keyword-aware content: which hero copy a visitor sees, from the search keyword of the ad that
// brought them (utm_term), or from a theme the link names outright (?theme=<variant id>). Edited in Sorted (Website → Platform → Site settings → Search keyword
// content), served to the site as site.keywordVariants, obeyed by the site.
//
// THIS FILE IS SHARED BYTE FOR BYTE with Sorted (pcl-abm/src/lib/keyword-content.ts) and the site
// (pcl-platform/src/lib/site/keyword-content.ts). Both repos assert its SHA-256. Change it in one,
// copy it to the other. No imports, so it runs anywhere.
//
// The one safety rule: nothing a visitor puts in the address is ever drawn on the page. A variant's
// words come from the CMS, and {keyword} in them becomes the phrase as written in the CMS, never the
// visitor's own text. The visitor's keyword is only matched, stored and reported, and a theme only
// ever selects a variant by its id.

/** The heroes that can change. `demo` is the Book a demo page, where the words sit above the form. */
export type KeywordPage = 'home' | 'platform' | 'problem' | 'demo';

export const KEYWORD_PAGES: readonly KeywordPage[] = ['home', 'platform', 'problem', 'demo'];

/** What each page is called where a person chooses them. */
export const KEYWORD_PAGE_LABELS: Readonly<Record<KeywordPage, string>> = {
	home: 'Home page',
	platform: '/platform',
	problem: 'Problem pages',
	demo: '/demo (Book a demo)'
};

/**
 * Where a variant shows, as stored: the pages it changes, comma separated, in KEYWORD_PAGES order
 * ("home,platform,demo"). The three fixed choices of the first version are still read — 'home',
 * 'home-platform' and 'all' — each with /demo, which every variant changed then.
 */
export const DEFAULT_KEYWORD_SHOWS = 'home,platform,demo';
const LEGACY_SHOWS: Readonly<Record<string, readonly KeywordPage[]>> = {
	home: ['home', 'demo'],
	'home-platform': ['home', 'platform', 'demo'],
	all: ['home', 'platform', 'problem', 'demo']
};

/** The pages a stored "shows" value names, in KEYWORD_PAGES order. Nothing usable → []. */
export function keywordShowsPages(value: unknown): KeywordPage[] {
	if (typeof value !== 'string') return [];
	const v = value.trim().toLowerCase();
	if (LEGACY_SHOWS[v]) return [...LEGACY_SHOWS[v]];
	const named = new Set(v.split(/[\s,]+/));
	return KEYWORD_PAGES.filter((p) => named.has(p));
}

/** A "shows" value in its stored form, or '' when it names no page. */
export function formatKeywordShows(value: unknown): string {
	return keywordShowsPages(value).join(',');
}

/** The address parameters that name a theme (a variant id), in the order they are read. */
export const THEME_PARAMS: readonly string[] = ['theme', 'utm_theme'];

/**
 * One variant. Every value is a string, because that is what Sorted's list editor stores. A blank
 * headline, subheadline or button keeps the page's own; `exact` and `contains` hold one phrase a line.
 */
export interface KeywordVariant {
	id: string;
	label: string;
	exact: string;
	contains: string;
	/** The pages it changes: see DEFAULT_KEYWORD_SHOWS. */
	shows: string;
	headline: string;
	subheadline: string;
	ctaLabel: string;
	ctaHref: string;
	image: string;
	imageAlt: string;
}

export const KEYWORD_MAX_LENGTH = 100;
export const KEYWORD_PLACEHOLDER = '{keyword}';
/** How many variants are read; more is ignored. */
export const KEYWORD_VARIANTS_MAX = 50;

const LIMITS = { label: 80, phrases: 2000, headline: 200, subheadline: 400, ctaLabel: 60, link: 500, imageAlt: 200 };

/**
 * The starting set, from the Search Console queries. Used by the site whenever Sorted has never
 * saved a list, and offered by Sorted as the list before anyone edits it. Most specific first:
 * among "contains" matches, the first variant in the list wins. The copy is a draft for marketing.
 */
export const KEYWORD_VARIANT_SEEDS: KeywordVariant[] = [
	{
		id: 'video-pii',
		label: 'Video with personal data',
		exact: 'privacy compliance software for video with pii',
		contains: 'video with pii\nvideo pii\nvideo privacy',
		shows: 'home,platform,demo',
		headline: 'Privacy compliance software\nthat keeps up with your video',
		subheadline: 'Keep track of the personal data in your recordings alongside everything else you hold, with one record your team can trust.',
		ctaLabel: 'Book a demo',
		ctaHref: '/demo',
		image: '',
		imageAlt: ''
	},
	{
		id: 'best-uk',
		label: 'Best privacy management software UK',
		exact: 'best privacy management software uk\nbest privacy management software',
		contains: 'privacy software uk\nprivacy management uk\nuk privacy software',
		shows: 'home,platform,demo',
		headline: 'Privacy management software\nbuilt in the UK',
		subheadline: 'Made by privacy people for UK and EU teams: records, assessments and requests in one place.',
		ctaLabel: 'Book a demo',
		ctaHref: '/demo',
		image: '',
		imageAlt: ''
	},
	{
		id: 'compliance-software',
		label: 'Data privacy compliance software',
		exact: 'data privacy compliance software\nprivacy compliance software',
		contains: 'privacy compliance\ngdpr compliance software',
		shows: 'home,platform,demo',
		headline: 'Data privacy compliance,\nwithout the spreadsheets',
		subheadline: 'Show your compliance at any moment, with the evidence already gathered.',
		ctaLabel: 'Book a demo',
		ctaHref: '/demo',
		image: '',
		imageAlt: ''
	},
	{
		id: 'management-software',
		label: 'Data privacy management software',
		exact: 'data privacy management software\nprivacy management software',
		contains: 'privacy management\nprivacy software',
		shows: 'home,platform,demo',
		headline: 'Data privacy management\nyour whole team can use',
		subheadline: 'One place for your records, risks and requests, kept up to date by the people who know them.',
		ctaLabel: 'Book a demo',
		ctaHref: '/demo',
		image: '',
		imageAlt: ''
	},
	{
		id: 'data-privacy-platform',
		label: 'Data privacy platform',
		exact: 'data privacy platform\nprivacy platform',
		contains: 'privacy platform\ndata privacy',
		shows: 'home,platform,demo',
		headline: 'The data privacy platform\nbuilt around your people',
		subheadline: 'Everything your privacy programme needs, in one place your whole organisation can use.',
		ctaLabel: 'Book a demo',
		ctaHref: '/demo',
		image: '',
		imageAlt: ''
	}
];

// ── Cleaning what arrives in the address ────────────────────────────────────

/**
 * `+` as a space, and %xx decoded while the value is still encoded (twice at most: an address
 * arrives decoded once already, and a tracking template sometimes encodes the keyword again).
 */
function decodeOnce(raw: string): string {
	let s = raw.replace(/\+/g, ' ');
	for (let i = 0; i < 2 && /%[0-9a-f]{2}/i.test(s); i++) {
		try {
			s = decodeURIComponent(s).replace(/\+/g, ' ');
		} catch {
			break; // a stray % — kept as it is; the filter below removes it
		}
	}
	return s;
}

function cap(s: string, max: number): string {
	if (s.length <= max) return s;
	const cut = s.slice(0, max);
	const space = cut.lastIndexOf(' ');
	return (space > max / 2 ? cut.slice(0, space) : cut).trim();
}

function clean(raw: unknown, keep: RegExp): string {
	if (typeof raw !== 'string') return '';
	let s = decodeOnce(raw.slice(0, 1000)).normalize('NFKC').toLowerCase();
	s = s.replace(keep, ' ');
	// A hyphen only inside a word: "-word" (a negative keyword) and "word -" lose it.
	s = s.replace(/-{2,}/g, '-').replace(/(^|\s)-+/g, '$1').replace(/-+(?=\s|$)/g, '');
	s = s.replace(/\s+/g, ' ').trim();
	return cap(s, KEYWORD_MAX_LENGTH);
}

/**
 * A search keyword as it is matched, stored and reported: decoded, lowercase, letters, numbers,
 * spaces and hyphens only, single spaces, at most 100 characters. Google's match-type marks
 * ("…", […], +word) fall away. Anything else, or nothing, is ''.
 */
export function sanitiseKeyword(raw: unknown): string {
	return clean(raw, /[^\p{L}\p{N}\s-]/gu);
}

/** The other campaign values (source, medium, campaign, content): the same, plus `_` and `.`. */
export function sanitiseUtmValue(raw: unknown): string {
	return clean(raw, /[^\p{L}\p{N}\s._-]/gu);
}

/** A theme as an address names it: a variant id — lowercase letters, numbers and hyphens, at most 60. */
export function sanitiseThemeId(raw: unknown): string {
	if (typeof raw !== 'string') return '';
	return decodeOnce(raw.slice(0, 200))
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, '-')
		.replace(/-{2,}/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60)
		.replace(/-+$/, '');
}

/** The phrases in an exact or contains box: one a line, cleaned like a keyword, each once. */
export function keywordPhrases(text: unknown): string[] {
	if (typeof text !== 'string') return [];
	const out: string[] = [];
	for (const line of text.split(/\r?\n/)) {
		const p = sanitiseKeyword(line);
		if (p && !out.includes(p)) out.push(p);
	}
	return out;
}

/** Whether a variant's picture is a video file (played as a silent loop): by its extension. */
export function isKeywordVideo(url: unknown): boolean {
	return typeof url === 'string' && /\.(mp4|webm|m4v|mov)$/i.test(url.split(/[?#]/)[0]);
}

/**
 * A link a variant may use: a path on the site, or https. Never `//host`, never a script. A plain
 * http address is taken only on this machine (localhost, 127.0.0.1) — what Sorted's media library
 * hands out when it runs on a laptop.
 */
export function isSafeKeywordLink(value: unknown): boolean {
	if (typeof value !== 'string') return false;
	const v = value.trim();
	return (
		(v.startsWith('/') && !v.startsWith('//')) ||
		/^https:\/\/[^\s]+$/i.test(v) ||
		/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/[^\s]*$/i.test(v)
	);
}

function text(v: unknown, max: number): string {
	return typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '';
}

function slugId(v: string): string {
	return v
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
}

/**
 * The variants from the content, in their order, never throwing. An entry with no phrase is
 * dropped; a "shows" naming no page reads as home, /platform and /demo; an unsafe link or picture is blanked.
 * Ids are made unique.
 */
export function normaliseKeywordVariants(value: unknown): KeywordVariant[] {
	if (!Array.isArray(value)) return [];
	const out: KeywordVariant[] = [];
	const ids = new Set<string>();
	for (const raw of value.slice(0, KEYWORD_VARIANTS_MAX)) {
		if (typeof raw !== 'object' || raw === null) continue;
		const r = raw as Record<string, unknown>;
		const exact = text(r.exact, LIMITS.phrases);
		const contains = text(r.contains, LIMITS.phrases);
		if (!keywordPhrases(exact).length && !keywordPhrases(contains).length) continue;
		const label = text(r.label, LIMITS.label);
		let id = slugId(text(r.id, 60)) || slugId(label) || 'variant';
		for (let n = 2; ids.has(id); n++) id = `${slugId(text(r.id, 60)) || slugId(label) || 'variant'}-${n}`;
		ids.add(id);
		const shows = formatKeywordShows(r.shows) || DEFAULT_KEYWORD_SHOWS;
		const ctaHref = text(r.ctaHref, LIMITS.link);
		const image = text(r.image, LIMITS.link);
		out.push({
			id,
			label: label || id,
			exact,
			contains,
			shows,
			headline: text(r.headline, LIMITS.headline),
			subheadline: text(r.subheadline, LIMITS.subheadline),
			ctaLabel: text(r.ctaLabel, LIMITS.ctaLabel),
			ctaHref: isSafeKeywordLink(ctaHref) ? ctaHref : '',
			image: isSafeKeywordLink(image) ? image : '',
			imageAlt: text(r.imageAlt, LIMITS.imageAlt)
		});
	}
	return out;
}

/** Whether a variant changes this hero: one of the pages its "shows" names. */
export function variantShowsOn(variant: KeywordVariant, page: KeywordPage): boolean {
	return keywordShowsPages(variant.shows).includes(page);
}

// ── Matching ────────────────────────────────────────────────────────────────

export interface KeywordMatch {
	variant: KeywordVariant;
	/** The phrase that matched, cleaned as a keyword (what GA is told). '' for a theme. */
	matchedPattern: string;
	/** The same phrase as written in the CMS (what {keyword} becomes). For a theme: the variant's
	 *  first exact keyword, else its first "containing" one, else its name. */
	matchedPhrase: string;
	matchType: 'exact' | 'contains' | 'theme';
}

function writtenPhrase(box: string, pattern: string): string {
	for (const line of box.split(/\r?\n/)) {
		if (sanitiseKeyword(line) === pattern) return line.trim().replace(/\s+/g, ' ');
	}
	return pattern;
}

/**
 * The variant for this keyword on this hero, or null (the page's own words). Exact phrases are
 * tried across every variant first; then "contains", where the first variant in the list with a
 * phrase appearing as whole words wins. `term` is cleaned again here, so any input is safe.
 */
export function matchKeyword(term: unknown, variants: readonly KeywordVariant[], page: KeywordPage): KeywordMatch | null {
	const t = sanitiseKeyword(term);
	if (!t) return null;
	const eligible = variants.filter((v) => variantShowsOn(v, page));
	for (const variant of eligible) {
		const hit = keywordPhrases(variant.exact).find((p) => p === t);
		if (hit) return { variant, matchedPattern: hit, matchedPhrase: writtenPhrase(variant.exact, hit), matchType: 'exact' };
	}
	const padded = ` ${t} `;
	for (const variant of eligible) {
		const hit = keywordPhrases(variant.contains).find((p) => padded.includes(` ${p} `));
		if (hit) return { variant, matchedPattern: hit, matchedPhrase: writtenPhrase(variant.contains, hit), matchType: 'contains' };
	}
	return null;
}

/** What {keyword} becomes when a variant is chosen by theme rather than by a phrase. */
function themePhrase(variant: KeywordVariant): string {
	for (const box of [variant.exact, variant.contains]) {
		const first = box.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, ' ')).find((l) => sanitiseKeyword(l));
		if (first) return first;
	}
	return variant.label;
}

/** The variant a theme names, by id, or null when no variant has that id. */
export function variantForTheme(theme: unknown, variants: readonly KeywordVariant[]): KeywordVariant | null {
	const id = sanitiseThemeId(theme);
	return id ? (variants.find((v) => v.id === id) ?? null) : null;
}

/**
 * The variant for a visit on this hero, or null. A theme that names a variant wins outright: that
 * variant, or the page's own words where it does not show — never another variant picked by the
 * keyword. A theme no variant has is ignored, and the keyword is matched as usual.
 */
export function matchVisit(
	record: { term?: unknown; theme?: unknown } | null,
	variants: readonly KeywordVariant[],
	page: KeywordPage
): KeywordMatch | null {
	if (!record) return null;
	const chosen = variantForTheme(record.theme, variants);
	if (chosen) {
		return variantShowsOn(chosen, page)
			? { variant: chosen, matchedPattern: '', matchedPhrase: themePhrase(chosen), matchType: 'theme' }
			: null;
	}
	return matchKeyword(record.term, variants, page);
}

// ── What the hero shows ─────────────────────────────────────────────────────

export interface KeywordHeroCopy {
	headlineLines: string[];
	subheadline: string;
	ctaLabel: string;
	ctaHref: string;
}

export interface KeywordHero extends KeywordHeroCopy {
	/** '' unless the variant has a picture (or a video: see isKeywordVideo). */
	image: string;
	imageAlt: string;
	/** Whether `image` is a video, to be played muted and looping. */
	imageIsVideo: boolean;
	/** Whether anything here came from a variant. */
	fromVariant: boolean;
}

function fill(s: string, phrase: string): string {
	return s.split(KEYWORD_PLACEHOLDER).join(phrase);
}

/**
 * The hero's words with a match laid over them. A blank field keeps the page's own; the button
 * changes only when the variant has both its label and its link. {keyword} becomes the phrase as
 * written in the CMS.
 */
export function heroFromVariant(match: KeywordMatch | null, own: KeywordHeroCopy): KeywordHero {
	if (!match) return { ...own, image: '', imageAlt: '', imageIsVideo: false, fromVariant: false };
	const v = match.variant;
	const lines = v.headline
		.split('\n')
		.map((l) => fill(l, match.matchedPhrase).trim())
		.filter(Boolean);
	const cta = v.ctaLabel && v.ctaHref;
	return {
		headlineLines: lines.length ? lines : own.headlineLines,
		subheadline: v.subheadline ? fill(v.subheadline, match.matchedPhrase) : own.subheadline,
		ctaLabel: cta ? v.ctaLabel : own.ctaLabel,
		ctaHref: cta ? v.ctaHref : own.ctaHref,
		image: v.image,
		imageAlt: v.imageAlt,
		imageIsVideo: isKeywordVideo(v.image),
		fromVariant: true
	};
}

// ── What is kept for the visit ──────────────────────────────────────────────

/** The keyword and campaign of the visit, kept in sessionStorage. Every value already cleaned. */
export interface KeywordRecord {
	/** The search keyword; '' when the visit came with a theme only. */
	term: string;
	/** The theme the link named (a variant id); '' when none. */
	theme: string;
	source: string;
	medium: string;
	campaign: string;
	content: string;
	/** ISO time it was read from an address. */
	at: string;
	/** The heroes a variant changes for this term, worked out when it was stored. The page head
	 *  hides those heroes, and only those, until the page has put the variant in place. */
	pages?: KeywordPage[];
}

/** The theme an address names, or ''. */
export function themeFromSearch(params: URLSearchParams): string {
	for (const name of THEME_PARAMS) {
		const id = sanitiseThemeId(params.get(name));
		if (id) return id;
	}
	return '';
}

/** The record an address carries: only when it has a usable utm_term or theme. */
export function keywordRecordFromSearch(search: string | URLSearchParams, now: Date = new Date()): KeywordRecord | null {
	const params = typeof search === 'string' ? new URLSearchParams(search) : search;
	const term = sanitiseKeyword(params.get('utm_term'));
	const theme = themeFromSearch(params);
	if (!term && !theme) return null;
	return {
		term,
		theme,
		source: sanitiseUtmValue(params.get('utm_source')),
		medium: sanitiseUtmValue(params.get('utm_medium')),
		campaign: sanitiseUtmValue(params.get('utm_campaign')),
		content: sanitiseUtmValue(params.get('utm_content')),
		at: now.toISOString()
	};
}

/** A stored record, cleaned again (storage is the visitor's to change), or null. */
export function readKeywordRecord(raw: unknown): KeywordRecord | null {
	let v: unknown = raw;
	if (typeof raw === 'string') {
		try {
			v = JSON.parse(raw);
		} catch {
			return null;
		}
	}
	if (typeof v !== 'object' || v === null) return null;
	const r = v as Record<string, unknown>;
	const term = sanitiseKeyword(r.term);
	const theme = sanitiseThemeId(r.theme);
	if (!term && !theme) return null;
	return {
		term,
		theme,
		source: sanitiseUtmValue(r.source),
		medium: sanitiseUtmValue(r.medium),
		campaign: sanitiseUtmValue(r.campaign),
		content: sanitiseUtmValue(r.content),
		at: typeof r.at === 'string' && !Number.isNaN(Date.parse(r.at)) ? r.at : '',
		...(Array.isArray(r.pages)
			? { pages: KEYWORD_PAGES.filter((p) => (r.pages as unknown[]).includes(p)) }
			: {})
	};
}

/** A utm_term or theme in the address replaces what is kept; without either, what is kept stays. */
export function nextKeywordRecord(stored: KeywordRecord | null, search: string | URLSearchParams, now: Date = new Date()): KeywordRecord | null {
	return keywordRecordFromSearch(search, now) ?? stored;
}

// ── For the people editing the list ─────────────────────────────────────────

/** Phrases listed under more than one variant: only the first in the list can ever win them. */
export function keywordConflicts(variants: readonly KeywordVariant[]): { phrase: string; labels: string[] }[] {
	const seen = new Map<string, string[]>();
	for (const v of variants) {
		for (const kind of ['exact', 'contains'] as const) {
			for (const p of keywordPhrases(v[kind])) {
				const key = `${kind}:${p}`;
				const labels = seen.get(key) ?? [];
				if (!labels.includes(v.label)) labels.push(v.label);
				seen.set(key, labels);
			}
		}
	}
	return [...seen.entries()]
		.filter(([, labels]) => labels.length > 1)
		.map(([key, labels]) => ({ phrase: key.slice(key.indexOf(':') + 1), labels }));
}

/** An address to try a phrase with, as a Google Ads click would arrive. */
export function keywordTestUrl(base: string, phrase: string, path = '/'): string {
	const params = new URLSearchParams({
		utm_source: 'google',
		utm_medium: 'cpc',
		utm_campaign: 'keyword-test',
		utm_term: phrase
	});
	return `${base.replace(/\/+$/, '')}${path}?${params.toString()}`;
}

/** The link that shows a variant by theme: /demo by default, the page with the form. */
export function themeUrl(base: string, id: string, path = '/demo'): string {
	return `${base.replace(/\/+$/, '')}${path}?${new URLSearchParams({ theme: sanitiseThemeId(id) }).toString()}`;
}
