/**
 * Keyword-aware content on the site: the search keyword of the ad that brought the visitor (or the
 * theme its link names, ?theme=<variant id>), kept for the visit, and the hero copy it selects. The rules are in keyword-content.ts (shared with
 * Sorted); this file is the part that touches the page, sessionStorage and GA.
 *
 * Where the keyword comes from, in order:
 * 1. utm_term or theme in THIS page's address — read through page.url, so the server renders the variant on
 *    the landing request and there is nothing to swap.
 * 2. The keyword kept for the visit (sessionStorage `pc_kw`), once the page has mounted — for every
 *    page after the landing one. A client-side navigation renders it straight away; a full reload
 *    of another page starts on the page's own words, with the hero hidden by a few lines in
 *    app.html until this module has put the variant in place (see markApplied).
 *
 * Organic and direct visitors have neither, and see the page as it is.
 */
import { browser } from '$app/environment';
import { tick } from 'svelte';
import { page } from '$app/state';
import { keywordVariants } from '$lib/content';
import { gaEvent } from './ga4';
import {
	heroFromVariant,
	KEYWORD_PAGES,
	keywordRecordFromSearch,
	matchVisit,
	nextKeywordRecord,
	readKeywordRecord,
	type KeywordHero,
	type KeywordHeroCopy,
	type KeywordMatch,
	type KeywordPage,
	type KeywordRecord
} from './keyword-content';

export const KEYWORD_STORAGE_KEY = 'pc_kw';
/** Must match the class names app.html adds and layout.css hides. */
const PENDING_CLASSES = KEYWORD_PAGES.map((p) => `kw-pending-${p}`);

/** The visit's keyword. Written only in the browser, so the server never shares it between requests. */
let stored = $state<KeywordRecord | null>(null);
/** What has been reported to GA on this page view, so a re-render does not report it twice. */
let reported = '';

function readStorage(): KeywordRecord | null {
	try {
		return readKeywordRecord(sessionStorage.getItem(KEYWORD_STORAGE_KEY));
	} catch {
		return null;
	}
}

function writeStorage(record: KeywordRecord): void {
	try {
		sessionStorage.setItem(KEYWORD_STORAGE_KEY, JSON.stringify(record));
	} catch {
		/* private mode or storage blocked: the visit simply forgets it */
	}
}

/**
 * Reads the address, keeps the keyword for the visit (a new utm_term replaces the old one) and
 * shows the hero again. Called by the root layout after every navigation, the first included.
 */
export function captureKeyword(search: string = location.search): void {
	reported = '';
	const next = nextKeywordRecord(readStorage(), search);
	if (next) {
		const pages = KEYWORD_PAGES.filter((p) => matchVisit(next, keywordVariants, p));
		const record = { ...next, pages };
		writeStorage(record);
		stored = record;
	} else {
		stored = null;
	}
	markApplied();
}

/** Takes the head script's hiding off once the variant is on the page; never hides anything itself. */
function markApplied(): void {
	void tick().then(() =>
		requestAnimationFrame(() => document.documentElement.classList.remove(...PENDING_CLASSES))
	);
}

/** The keyword for this page: its own address first, then the visit's. */
export function currentKeyword(): KeywordRecord | null {
	return keywordRecordFromSearch(page.url.searchParams) ?? (browser ? stored : null);
}

export interface KeywordContent {
	hero: KeywordHero;
	match: KeywordMatch | null;
	record: KeywordRecord | null;
}

/** The hero for this page: the page's own words, with any matching variant laid over them. */
export function getKeywordContent(kind: KeywordPage, own: KeywordHeroCopy): KeywordContent {
	const record = currentKeyword();
	const match = matchVisit(record, keywordVariants, kind);
	return { hero: heroFromVariant(match, own), match, record };
}

/** Tells GA a variant was shown, once per page view. Call from an $effect. */
export function reportKeywordServed(content: KeywordContent, kind: KeywordPage): void {
	if (!browser || !content.match || !content.record) return;
	const key = `${location.pathname}|${kind}|${content.match.variant.id}`;
	if (reported === key) return;
	reported = key;
	gaEvent('keyword_content_served', {
		variant_id: content.match.variant.id,
		matched_pattern: content.match.matchedPattern,
		match_type: content.match.matchType,
		page_type: kind,
		utm_term: content.record.term,
		utm_campaign: content.record.campaign,
		theme: content.record.theme
	});
}

/** What a booking or a form carries: the visit's keyword and the variant it selects. */
export interface KeywordAttribution {
	term: string;
	/** The theme the visit's link named; '' when none. */
	theme: string;
	campaign: string;
	variantId: string;
	matchedPattern: string;
}

export function keywordAttribution(): KeywordAttribution | null {
	const record = currentKeyword() ?? (browser ? readStorage() : null);
	if (!record) return null;
	// The home page considers every variant, so it names the variant for the visit itself.
	const match = matchVisit(record, keywordVariants, 'home');
	return {
		term: record.term,
		theme: record.theme,
		campaign: record.campaign,
		variantId: match?.variant.id ?? '',
		matchedPattern: match?.matchedPattern ?? ''
	};
}

/** The keyword parameters for a GA event about a lead (demo qualified, demo booked). */
export function keywordGaParams(): Record<string, string> {
	const k = keywordAttribution();
	return k ? { utm_term: k.term, utm_campaign: k.campaign, variant_id: k.variantId, theme: k.theme } : {};
}
