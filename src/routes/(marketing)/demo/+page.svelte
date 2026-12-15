<script lang="ts">
	import SeoHead from '$lib/components/site/SeoHead.svelte';
	import KeywordHeroMedia from '$lib/components/site/KeywordHeroMedia.svelte';
	import AddedSection from '$lib/components/site/AddedSection.svelte';
	import HeroDemoForm from '$lib/components/site/HeroDemoForm.svelte';
	import HeroSavedForm from '$lib/components/site/HeroSavedForm.svelte';
	import { heroSideForm } from '$lib/site/added-sections';
	import PreviewBlock from '$lib/components/site/PreviewBlock.svelte';
	import { demoFormInHero, demoRows } from '$lib/site/page-layout';
	import { rich } from '$lib/site/rich';
	import { metaKeywords } from '$lib/site/seo';
	import { onMount } from 'svelte';
	import { pushState } from '$app/navigation';
	import BookDemoCalendar from '$lib/components/BookDemoCalendar.svelte';
	import BookDemoForm from '$lib/components/BookDemoForm.svelte';
	import { emptyDemoForm, type DemoFormValues } from '$lib/demo/fields';
	import { captureUtmsFromLocation } from '$lib/demo/utm';
	import { trackConversion } from '$lib/site/linkedin-tag';
	import { gaEvent } from '$lib/site/ga4';
	import { getKeywordContent, keywordGaParams, reportKeywordServed } from '$lib/site/keyword-session.svelte';
	import { site } from '$lib/site/content';
	import { pages, pageTitle } from '$lib/content';

	const copy = pages.demo;

	type Step = 'qualify' | 'calendar' | 'confirm';

	let step = $state<Step>('qualify');
	let form = $state<DemoFormValues>(emptyDemoForm());
	let formEpoch = $state(0);
	let confirmation = $state<{
		start: string;
		end: string;
		timezone: string;
		isOffline: boolean;
	} | null>(null);

	onMount(() => {
		captureUtmsFromLocation();
	});

	function formatWhen(iso: string, tz: string) {
		return new Intl.DateTimeFormat(undefined, {
			timeZone: tz,
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit',
			timeZoneName: 'short'
		}).format(new Date(iso));
	}

	const stepCopy = $derived(copy.steps[step]);

	// The theme of the visit (?theme=<variant id>, or the ad's search keyword) picks the headline,
	// line and picture above the form; without one the page shows its own words. Every variant
	// applies here — the form is what every ad leads to. Its button is not used: the form is the action.
	const kw = $derived(
		getKeywordContent('demo', {
			headlineLines: [copy.hero.title],
			subheadline: copy.hero.body,
			ctaLabel: '',
			ctaHref: ''
		})
	);
	$effect(() => reportKeywordServed(kw, 'demo'));
	// "Show the Book a demo form beside the copy" in Sorted's page builder: the two-step form beside
	// the hero's words, as on the other pages (a theme's picture gives way to it). The page's own
	// booking form is then not drawn.
	const formBeside = $derived(demoFormInHero(copy));
	// Or a form built in Sorted, chosen on the hero. It is not the booking, so the booking form block
	// stays wherever the builder has it.
	const sideForm = $derived(formBeside ? null : heroSideForm(copy.hero));
	// The blocks under the hero, in the order set in the builder; a hidden one is not served at all.
	const rows = $derived(demoRows(copy));
	// The id the builder knows the booking form by, when it was added again there (block-pages.ts).
	const formBlockId = $derived((copy as { formBlockId?: string }).formBlockId ?? 'form');
	const aside = $derived(copy.aside as typeof copy.aside & { title?: string; body?: string });
	const heroImage = $derived(formBeside || sideForm ? '' : kw.hero.image);
</script>

<SeoHead
	title={pageTitle(copy.meta.title)}
	description={copy.meta.description}
	keywords={metaKeywords(copy.meta)}
/>

{#snippet bookingCard()}
		<div
			class="rounded-2xl border border-ink/10 bg-white/80 p-5 shadow-[0_20px_60px_rgba(11,18,32,0.06)] backdrop-blur-sm sm:p-8"
		>
			<p class="text-[11px] tracking-[0.2em] text-lens uppercase">
				{stepCopy.eyebrow}
			</p>
			<h2 id="book-step-title" class="mt-2 text-[1.35rem] font-bold tracking-tight text-heading">
				{stepCopy.title}
			</h2>
			{#if step === 'qualify'}
				<p class="mt-2 mb-6 max-w-[42ch] text-[14px] leading-relaxed font-light text-ink/60">
					{copy.steps.qualify.intro}
				</p>
				{#key formEpoch}
					<BookDemoForm
						seed={form}
						tone="light"
						onQualified={(values) => {
							form = values;
							step = 'calendar';
							trackConversion('demo_qualified');
							// GA4, with the search keyword the visit came with, so a lead can be tied to it.
							gaEvent('demo_qualified', keywordGaParams());
						}}
					/>
				{/key}
			{:else if step === 'calendar'}
				<p class="mt-2 mb-6 max-w-[42ch] text-[14px] leading-relaxed font-light text-ink/60">
					{copy.steps.calendar.intro}
				</p>
				<BookDemoCalendar
					{form}
					tone="light"
					onBack={() => {
						step = 'qualify';
						formEpoch += 1;
					}}
					onBooked={(result) => {
						confirmation = result;
						step = 'confirm';
						// The URL below is never loaded, so an ad platform cannot see it as a page —
						// the conversion is reported directly.
						trackConversion('demo_booked');
						gaEvent('demo_booked', keywordGaParams());
						// A URL of its own, so analytics can count completed bookings.
						pushState('/demo-booked', {});
					}}
				/>
			{:else if confirmation}
				<div class="mt-6 rounded-2xl border border-gold/35 bg-gold/10 p-6">
					<p class="text-[12px] tracking-[0.18em] text-gold uppercase">{copy.confirmation.eyebrow}</p>
					<p class="mt-3 text-[1.35rem] leading-snug font-semibold text-heading">
						{formatWhen(confirmation.start, confirmation.timezone)}
					</p>
					<p class="mt-3 max-w-[42ch] text-[15px] leading-relaxed font-light text-ink/70">
						{#if confirmation.isOffline}
							{copy.confirmation.offline}
						{:else}
							{copy.confirmation.onlineBefore}
							<span class="font-medium text-ink">{form.email}</span>{copy.confirmation.onlineAfter}
						{/if}
					</p>
					<a
						href={copy.confirmation.backHref}
						class="mt-6 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-gold px-7 py-3 text-[14px] font-semibold tracking-wide text-gold-ink no-underline transition-all hover:-translate-y-0.5 hover:bg-[#e0c07a]"
					>
						{copy.confirmation.backLabel}
					</a>
				</div>
			{/if}
		</div>
{/snippet}

{#snippet asideHead()}
	{#if aside.eyebrow}<p class="text-[11px] tracking-[0.2em] text-gold uppercase">{aside.eyebrow}</p>{/if}
	{#if aside.title}<h2 class="mt-2 text-[1.35rem] leading-snug font-bold tracking-tight text-heading">{aside.title}</h2>{/if}
	{#if aside.body}<p class="rt mt-3 max-w-[62ch] text-[15px] leading-relaxed font-light text-ink/70">{@html rich(aside.body)}</p>{/if}
{/snippet}

<!-- What they get: a list beside the booking form, or a row of cards when it has the width to itself. -->
{#snippet asideList(wide: boolean)}
		<aside class={wide ? '' : 'lg:pt-2'}>
			{@render asideHead()}
			<ul class="mt-5 text-[15px] leading-relaxed font-light text-ink/70 {wide ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-5'}">
				{#each aside.items as item, i (i)}
					<li class={wide ? 'rounded-2xl border border-lens/50 bg-white/70 p-5' : ''}>
						<span class="block font-semibold text-heading">{item.title}</span>
						{item.body}
					</li>
				{/each}
			</ul>
		</aside>
{/snippet}

<!-- One composition: brand + one idea + one sentence. Form is the action below (or beside, when switched on in Sorted). -->
<PreviewBlock id="hero">
<section
	id={formBeside ? 'book' : undefined}
	class="demo-hero relative w-full pt-4 sm:pt-8 {formBeside || sideForm
		? 'grid items-start gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14'
		: heroImage
			? 'grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14'
			: ''}"
	data-kw-slot="demo"
>
	<div>
		<p
			class="demo-reveal mb-5 text-[13px] font-semibold tracking-[0.02em] text-heading"
			style="animation-delay: 0ms"
		>
			{site.brand}
		</p>
		<h1
			class="demo-reveal text-[clamp(2.4rem,6vw,4.25rem)] leading-[1.02] font-bold tracking-tight text-heading {kw.hero.fromVariant ? 'max-w-[22ch]' : 'max-w-[14ch]'}"
			style="animation-delay: 80ms"
		>
			{#each kw.hero.headlineLines as line, i (i)}{#if i}<br />{/if}{line}{/each}
		</h1>
		<p
			class="demo-reveal mt-6 max-w-[38ch] text-[17px] leading-relaxed font-light text-ink/70 sm:text-[18px]"
			style="animation-delay: 160ms"
		>
			{kw.hero.subheadline}
		</p>
	</div>
	{#if formBeside}
		<div class="demo-reveal min-w-0" style="animation-delay: 240ms"><HeroDemoForm /></div>
	{:else if sideForm}
		<div class="demo-reveal min-w-0" style="animation-delay: 240ms"><HeroSavedForm section={sideForm} /></div>
	{:else if heroImage}
		<KeywordHeroMedia
			src={heroImage}
			alt={kw.hero.imageAlt}
			isVideo={kw.hero.imageIsVideo}
			class="demo-reveal block w-full rounded-2xl border border-ink/10 shadow-[0_20px_60px_rgba(11,18,32,0.08)]"
			style="animation-delay: 240ms"
		/>
	{/if}
</section>

</PreviewBlock>

{#each rows as row (row[0].id)}
	{#if row[0].kind === 'section'}
		<AddedSection section={row[0].section} />
	{:else}
		{@const hasForm = row.some((e) => e.id === 'form')}
		<section
			id={hasForm ? 'book' : undefined}
			class="demo-reveal relative mt-12 w-full sm:mt-16"
			style="animation-delay: 320ms"
			aria-labelledby={hasForm ? 'book-step-title' : undefined}
		>
			<div
				class={row.length > 1
					? row[0].id === 'form'
						? 'grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(15rem,0.8fr)] lg:gap-14'
						: 'grid gap-10 lg:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.2fr)] lg:gap-14'
					: hasForm
						? 'max-w-[44rem]'
						: ''}
			>
				{#each row as entry (entry.id)}
					<PreviewBlock id={entry.id === 'form' ? formBlockId : entry.id}>
						{#if entry.id === 'form'}{@render bookingCard()}{:else}{@render asideList(row.length === 1)}{/if}
					</PreviewBlock>
				{/each}
			</div>
		</section>
	{/if}
{/each}

<style>
	.demo-reveal {
		animation: demo-rise 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@keyframes demo-rise {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.demo-reveal {
			animation: none;
		}
	}
</style>
