/**
 * The order a page draws its blocks in, and the sections added to it in the CMS.
 *
 * Both keys are optional and read defensively: `layout` (`[{ id }]`) names the page's own blocks
 * and the added sections, in drawing order; `sections` holds the added sections themselves (see
 * added-sections.ts). No layout = the order the page always had, with nothing added. An id that
 * names neither a block nor an added section is skipped, as is a repeat — a repeated id is a
 * duplicate {#each} key, which throws during hydration and takes the client router down.
 *
 * Keep in step with the CMS: PLATFORM_LAYOUT_BLOCKS / PLATFORM_LAYOUT_DEFAULT,
 * PROBLEM_LAYOUT_BLOCKS, FAQ_LAYOUT_BLOCKS and PRICING_LAYOUT_BLOCKS in Sorted's platform-structure.ts. A block the site does not know is
 * skipped here, silently.
 */
import { addedSections, type AddedSection } from './added-sections';

export const PLATFORM_BLOCKS = ['fit', 'problems', 'pricing', 'cta', 'explainer', 'trusted', 'articles', 'ropaCompare'] as const;
export type PlatformBlockId = (typeof PLATFORM_BLOCKS)[number];
// `trusted` leads: first, it is drawn INSIDE the hero exactly as it always was (see
// logosInHero); moved anywhere else, it becomes a band of its own there. `articles` is the newest
// blog posts; with none published it draws nothing. `ropaCompare` is the RoPA spreadsheet → Estate
// View slider, straight after the block that promises "not five spreadsheets and a guess".
export const PLATFORM_DEFAULT_LAYOUT: readonly PlatformBlockId[] = ['trusted', 'fit', 'ropaCompare', 'problems', 'articles', 'pricing', 'cta'];

export type LayoutEntry<B extends string> = { kind: 'block'; id: B } | { kind: 'section'; id: string; section: AddedSection };

export type PlatformEntry = LayoutEntry<PlatformBlockId>;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * A page's blocks and added sections in drawing order. `blocks` are the ids the page can draw;
 * `defaultLayout` is what it draws when the copy carries no `layout` at all.
 */
export function pageLayout<B extends string>(copy: unknown, blocks: readonly B[], defaultLayout: readonly B[]): LayoutEntry<B>[] {
	const rec = copy && typeof copy === 'object' ? (copy as Record<string, unknown>) : {};
	const added = addedSections(rec);
	const ids = Array.isArray(rec.layout)
		? rec.layout.map((e) => (e && typeof e === 'object' ? str((e as Record<string, unknown>).id) : ''))
		: [...defaultLayout];
	const seen = new Set<string>();
	const out: LayoutEntry<B>[] = [];
	for (const id of ids) {
		if (!id || seen.has(id)) continue;
		if ((blocks as readonly string[]).includes(id)) {
			seen.add(id);
			out.push({ kind: 'block', id: id as B });
		} else if (added.has(id)) {
			seen.add(id);
			out.push({ kind: 'section', id, section: added.get(id)! });
		}
	}
	return out;
}

export function platformLayout(copy: unknown): PlatformEntry[] {
	return pageLayout(copy, PLATFORM_BLOCKS, PLATFORM_DEFAULT_LAYOUT);
}

/**
 * /faq's blocks: the questions (with the security pack beside them) and the call to action.
 * Keep in step with FAQ_LAYOUT_BLOCKS in Sorted's platform-structure.ts.
 */
export const FAQ_BLOCKS = ['questions', 'cta'] as const;
export type FaqBlockId = (typeof FAQ_BLOCKS)[number];

export function faqLayout(copy: unknown): LayoutEntry<FaqBlockId>[] {
	return pageLayout(copy, FAQ_BLOCKS, FAQ_BLOCKS);
}

/**
 * /pricing's blocks under the plans: the launch modules and the call to action. The plans are not
 * a block — they carry the page's heading, so they are always first and cannot be taken off.
 * Keep in step with PRICING_LAYOUT_BLOCKS in Sorted's platform-structure.ts.
 */
export const PRICING_BLOCKS = ['modules', 'cta'] as const;
export type PricingBlockId = (typeof PRICING_BLOCKS)[number];

export function pricingLayout(copy: unknown): LayoutEntry<PricingBlockId>[] {
	return pageLayout(copy, PRICING_BLOCKS, PRICING_BLOCKS);
}

/**
 * /demo's blocks under the hero: the booking form and the list of what a visitor gets. The ids are
 * the block ids Sorted's page builder gives them (convertDemo in its platform-convert.ts).
 */
export const DEMO_BLOCKS = ['form', 'aside'] as const;
export type DemoBlockId = (typeof DEMO_BLOCKS)[number];
export type DemoEntry = LayoutEntry<DemoBlockId>;

/** The hero shows the two-step form beside its words (HeroDemoForm). */
export function demoFormInHero(copy: unknown): boolean {
	const hero = copy && typeof copy === 'object' ? (copy as { hero?: { sharedElement?: unknown } }).hero : undefined;
	return hero?.sharedElement === 'demo-form';
}

/**
 * /demo's blocks in rows. The booking form and the list next to each other share a row, in the order
 * they come, as the page has always drawn them; anything else has a row of its own. With the form in
 * the hero the booking form block is left out: one page never asks for the same booking twice.
 */
export function demoRows(copy: unknown): DemoEntry[][] {
	const inHero = demoFormInHero(copy);
	const rows: DemoEntry[][] = [];
	for (const e of pageLayout(copy, DEMO_BLOCKS, DEMO_BLOCKS)) {
		if (inHero && e.kind === 'block' && e.id === 'form') continue;
		const last = rows[rows.length - 1];
		if (e.kind === 'block' && last?.length === 1 && last[0].kind === 'block') last.push(e);
		else rows.push([e]);
	}
	return rows;
}

/** Whether the logo strip stays in the hero: only while it is the first block, as it always was. */
export function logosInHero(entries: readonly PlatformEntry[]): boolean {
	return entries[0]?.kind === 'block' && entries[0].id === 'trusted';
}
