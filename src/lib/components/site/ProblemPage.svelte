<script lang="ts">
	import KeywordHeroMedia from '$lib/components/site/KeywordHeroMedia.svelte';
	import PreviewBlock from '$lib/components/site/PreviewBlock.svelte';
	import { page as route } from '$app/state';
	import SeoHead from './SeoHead.svelte';
	import { metaKeywords } from '$lib/site/seo';
	import { explainerVideoNode } from '$lib/site/aeo';
	import { pages } from '$lib/content';
	/**
	 * One of the ten problem pages. Every string and image on the page is read
	 * from the site content (`$lib/content`) under `problems`; the route file only
	 * names which entry to render.
	 */
	import AddedSection from './AddedSection.svelte';
	import CopyPicture from './CopyPicture.svelte';
	import ProductPanel from './ProductPanel.svelte';
	import { productPanel, readCopyButtons, readCopyPoints } from '$lib/site/copy-picture';
	import DemoCtaBlock from './DemoCtaBlock.svelte';
	import ExplainerVideo from './ExplainerVideo.svelte';
	import HeroDemoForm from './HeroDemoForm.svelte';
	import HeroSavedForm from './HeroSavedForm.svelte';
	import { heroSideForm } from '$lib/site/added-sections';
	import { isDemoPath } from '$lib/demo/utm';
	import { explainerFor } from '$lib/site/explainer';
	import PageHero from './PageHero.svelte';
	import MountainScene from './MountainScene.svelte';
	import PricingStrip from './PricingStrip.svelte';
	import ProblemPager from './ProblemPager.svelte';
	import { pageTitle } from '$lib/content';
	import { site } from '$lib/site/content';
	import { problemByHref, problemCommon, problemLayout } from '$lib/site/problems';
	import { rich } from '$lib/site/rich';
	import { readHeroSplit } from '$lib/site/split-hero';
	import { escapeHtml } from '$lib/site/rich';
	import { getKeywordContent, reportKeywordServed } from '$lib/site/keyword-session.svelte';

	let { href }: { href: string } = $props();

	const page = $derived(problemByHref(href));
	const common = problemCommon;
	// The explainer shows when the hero asks for it, or when the page has a video or thumbnail of its
	// own: setting one in the CMS is itself the request, so it must not wait on a second switch.
	// Otherwise (the switch absent, "none" or unrecognised) the hero has no side element.
	const explainer = $derived(explainerFor(page));
	const ownExplainer = $derived.by(() => {
		const own = (page as { explainer?: { src?: unknown; poster?: unknown } }).explainer;
		const set = (v: unknown) => typeof v === 'string' && v.trim() !== '';
		return Boolean(own && (set(own.src) || set(own.poster)));
	});
	// The Book a demo form beside the copy, switched on in Sorted, takes the video's place.
	// The split hero (Sorted's "Split: pitch and services" layout) has neither the form nor the video.
	const split = $derived(readHeroSplit(page.hero.split));
	const demoFormBeside = $derived(!split && page.hero.sharedElement === 'demo-form');
	// Or a form built in Sorted, chosen on the hero: it takes the video's place in the same way.
	const sideForm = $derived(!split && !demoFormBeside ? heroSideForm(page.hero) : null);
	// A search keyword's variant of the hero, for a variant set to show on the problem pages (see
	// keyword-session.svelte.ts). Its words are plain text, escaped before the formatted body.
	const kw = $derived(
		getKeywordContent('problem', {
			headlineLines: [page.hero.title],
			subheadline: '',
			ctaLabel: common.primary.label,
			ctaHref: common.primary.href
		})
	);
	$effect(() => reportKeywordServed(kw, 'problem'));
	const kwVariant = $derived(kw.match?.variant ?? null);
	const heroTitle = $derived(kwVariant?.headline ? kw.hero.headlineLines.join(' ') : page.hero.title);
	const heroBody = $derived(kwVariant?.subheadline ? escapeHtml(kw.hero.subheadline) : page.hero.body);
	const ownPrimary = $derived(
		kwVariant?.ctaLabel && kwVariant.ctaHref
			? { label: kw.hero.ctaLabel, href: kw.hero.ctaHref, external: kw.hero.ctaHref.startsWith('https://') }
			: common.primary
	);
	// The variant's picture takes the explainer's place beside the copy (never a form's).
	const kwImage = $derived(!split && !demoFormBeside && !sideForm && kw.hero.image ? kw.hero.image : '');
	const showExplainer = $derived(!split && !demoFormBeside && !sideForm && !kwImage && (page.hero.sharedElement === 'explainer-video' || ownExplainer));
	// With the form beside it, a hero button to the demo page would only lead to the same form.
	const primary = $derived(demoFormBeside && isDemoPath(ownPrimary.href.split(/[?#]/)[0]) ? undefined : ownPrimary);
	// The blocks between the hero and the pager, and the sections added in the CMS, in the order
	// the CMS gives them. A block left out is not drawn (its content stays in the file, so it can
	// be put back); no layout at all is the order the page always had.
	const entries = $derived(problemLayout(page));
	// The explainer this page shows, as structured data — only when it is on the page.
	const videoNode = $derived(
		showExplainer ? explainerVideoNode(route.url.origin, route.url.pathname, explainer, route.data?.videoTranscript) : null
	);
</script>

<SeoHead
	title={pageTitle(page.meta.title)}
	description={page.meta.description}
	keywords={metaKeywords(page.meta)}
	image={page.inPlatform?.image?.src}
	imageWidth={page.inPlatform?.image?.width}
	imageHeight={page.inPlatform?.image?.height}
	imageAlt={page.inPlatform?.image?.alt}
	parents={[{ name: pages.platform.meta.title, href: '/platform' }]}
	heading={page.title}
	schema={[videoNode]}
/>

{#snippet video()}
	<ExplainerVideo compact {...explainer} />
{/snippet}

{#snippet bookForm()}
	<HeroDemoForm />
{/snippet}

{#snippet savedForm()}
	{#if sideForm}<HeroSavedForm section={sideForm} />{/if}
{/snippet}

{#snippet kwPicture()}
	<KeywordHeroMedia src={kwImage} alt={kw.hero.imageAlt} isVideo={kw.hero.imageIsVideo} class="block h-auto w-full rounded-2xl" />
{/snippet}

<!-- The way to the other problem pages: right of the hero text, under the video when there is one. -->
{#snippet stepper()}
	<ProblemPager current={page.href} />
{/snippet}

<PreviewBlock id="hero">
<div data-kw-slot="problem" style="display: contents">
<PageHero
	eyebrow={common.eyebrow}
	title={heroTitle}
	body={heroBody}
	{primary}
	secondary={common.secondary}
	micro={site.pricing.micro}
	children={demoFormBeside ? bookForm : sideForm ? savedForm : kwImage ? kwPicture : showExplainer ? video : undefined}
	under={stepper}
	{split}
/>
</div>
</PreviewBlock>

{#snippet quoteBlock()}
	{#if page.quote}
		<blockquote
			class="mt-12 max-w-4xl border-l-2 border-gold pl-5 text-[clamp(1.2rem,2.4vw,1.55rem)] leading-snug font-bold tracking-tight"
		>
			{@html rich(page.quote)}
		</blockquote>
	{/if}
{/snippet}

{#snippet inPlatformBlock()}
	{#if page.inPlatform}
		<section class="mt-14 w-full sm:mt-20">
			<CopyPicture
				large
				eyebrow={page.inPlatform.eyebrow?.trim() ? page.inPlatform.eyebrow : common.inPlatformEyebrow}
				title={page.inPlatform.title}
				body={page.inPlatform.body}
				image={page.inPlatform.image}
				panel={productPanel(page.inPlatform.panel)}
				side={page.inPlatform.imageSide === 'left' || page.inPlatform.imageSide === 'right' ? page.inPlatform.imageSide : 'below'}
				buttons={readCopyButtons(page.inPlatform.buttons)}
				points={readCopyPoints(page.inPlatform.points)}
			/>
		</section>
	{:else if productPanel(page.panel)}
		<section class="mt-14 w-full sm:mt-20">
			<ProductPanel panel={productPanel(page.panel) || 'auditChecklist'} />
		</section>
	{/if}
{/snippet}

{#snippet functionalityBlock()}
	<MountainScene side="left" class="mt-16 sm:mt-24">
		<section class="w-full">
			<p class="mb-3 text-[12px] tracking-[0.22em] text-gold uppercase">{common.functionalityEyebrow}</p>
			<h2 class="max-w-[18ch] text-[clamp(1.7rem,3.4vw,2.5rem)] leading-tight font-bold tracking-tight">
				{page.functionality.title}
			</h2>
			<ul class="mt-8 grid gap-4 sm:grid-cols-3">
				{#each page.functionality.items as item, i (i)}
					<li class="rounded-2xl border border-lens/50 bg-transparent p-5">
						<p class="font-mono text-[10px] tracking-[0.18em] text-gold tabular-nums">
							{String(i + 1).padStart(2, '0')}
						</p>
						<h3 class="mt-2 text-[1.05rem] leading-snug font-bold tracking-tight">{item.title}</h3>
						<p class="rt mt-2 text-[14px] leading-relaxed font-light text-ink/70">{@html rich(item.body)}</p>
					</li>
				{/each}
			</ul>
		</section>
	</MountainScene>
{/snippet}

{#snippet pricingBlock()}
	<MountainScene side="right" class="mt-16 sm:mt-24">
		<PricingStrip />
	</MountainScene>
{/snippet}

{#snippet ctaBlock()}
	<div class="mt-10 w-full">
		<DemoCtaBlock title={page.cta.title} body={page.cta.body} />
	</div>
{/snippet}

{#each entries as entry (entry.id)}
<PreviewBlock id={entry.id}>
	{#if entry.kind === 'section'}<AddedSection section={entry.section} />
	{:else if entry.id === 'quote'}{@render quoteBlock()}
	{:else if entry.id === 'inPlatform'}{@render inPlatformBlock()}
	{:else if entry.id === 'functionality'}{@render functionalityBlock()}
	{:else if entry.id === 'pricing'}{@render pricingBlock()}
	{:else if entry.id === 'cta'}{@render ctaBlock()}
	{/if}
</PreviewBlock>
{/each}

<ProblemPager current={page.href} />
