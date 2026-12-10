<!--
	A "Copy and picture" block from Sorted's page builder: eyebrow, heading, copy and buttons, with a
	picture — or a product panel in its place — beside them or under them, then any points. Drawn by a
	problem page's "In the platform" part and by the `copyImage` added section (copy-picture.ts).
	Nothing is drawn from a blank value: no picture and no panel is copy alone.
-->
<script lang="ts">
	import GoldCta from './GoldCta.svelte';
	import LensCta from './LensCta.svelte';
	import ProductPanel from './ProductPanel.svelte';
	import { SIZES, imageSize, responsive, sourceSrcset } from '$lib/site/images';
	import { asset } from '$lib/content/assets';
	import { rich } from '$lib/site/rich';
	import type { CopyButton, CopyPoint, PictureSide, ProductPanelId } from '$lib/site/copy-picture';

	type Img = { src?: string; webp?: string; alt?: string; width?: number; height?: number } | null | undefined;

	let {
		eyebrow = '',
		title = '',
		body = '',
		image = null,
		panel = '',
		side = 'right',
		buttons = [],
		points = [],
		large = false
	}: {
		eyebrow?: string;
		title?: string;
		body?: string;
		image?: Img;
		panel?: ProductPanelId | '';
		side?: PictureSide;
		buttons?: CopyButton[];
		points?: CopyPoint[];
		/** The bigger heading a problem page's own parts use. */
		large?: boolean;
	} = $props();

	const src = $derived(image?.src?.trim() ?? '');
	const hasVisual = $derived(!!panel || !!src);
	const beside = $derived(hasVisual && side !== 'below');
	const external = (href: string) => /^https?:\/\//i.test(href);
</script>

{#snippet copy()}
	{#if eyebrow}
		<p class="mb-3 text-[12px] tracking-[0.22em] text-lens uppercase">{eyebrow}</p>
	{/if}
	{#if title}
		<h2
			class={[
				'leading-tight font-bold tracking-tight',
				large ? 'text-[clamp(1.7rem,3.4vw,2.5rem)]' : 'max-w-[22ch] text-[clamp(1.5rem,3vw,2.1rem)]'
			]}
		>
			{title}
		</h2>
	{/if}
	{#if body}
		<p class={['rt mt-4 leading-relaxed font-light whitespace-pre-line text-ink/70', large ? 'text-[16px]' : 'max-w-[62ch] text-[15px]']}>
			{@html rich(body)}
		</p>
	{/if}
	{#if buttons.length}
		<div class="mt-8 flex flex-wrap items-center gap-3 sm:gap-4">
			{#each buttons as b, i (i)}
				{#if b.style === 'secondary' || (i > 0 && b.style !== 'primary')}
					<LensCta href={b.href} label={b.label} external={external(b.href)} />
				{:else}
					<GoldCta href={b.href} label={b.label} external={external(b.href)} />
				{/if}
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet visual()}
	{#if panel}
		<ProductPanel {panel} />
	{:else if src && image}
		<picture>
			{#if image.webp}
				<source srcset={sourceSrcset(asset(image.webp))} sizes={beside ? SIZES.half : SIZES.column} type="image/webp" />
			{/if}
			<img
				src={asset(src)}
				{...responsive(asset(src), beside ? SIZES.half : SIZES.column)}
				alt={image.alt ?? ''}
				{...imageSize(image)}
				class={['block h-auto w-full drop-shadow-[0_24px_60px_rgba(11,18,32,0.14)]', large ? '' : 'rounded-2xl']}
				loading="lazy"
				decoding="async"
			/>
		</picture>
	{/if}
{/snippet}

{#if beside}
	<div class={['grid items-center gap-8 lg:grid-cols-2 lg:gap-14', side === 'left' ? 'lg:[&>figure]:order-first' : '']}>
		<div class="min-w-0">{@render copy()}</div>
		<figure class="m-0 min-w-0">{@render visual()}</figure>
	</div>
{:else}
	<div class={large ? 'w-full' : 'max-w-[46rem]'}>{@render copy()}</div>
	{#if hasVisual}
		<figure class="m-0 mt-8 w-full sm:mt-10">{@render visual()}</figure>
	{/if}
{/if}

{#if points.length}
	<!-- Keyed by position: two points may share a title while somebody is still writing them. -->
	<ul class={['mt-8 grid gap-4 sm:mt-10', points.length >= 3 ? 'sm:grid-cols-3' : points.length === 2 ? 'sm:grid-cols-2' : '']}>
		{#each points as point, i (i)}
			<li class="rounded-2xl bg-white/80 p-5 ring-1 ring-ink/5">
				{#if point.title}
					<p class="flex items-center gap-2.5">
						<span class="size-2.5 shrink-0 bg-gold" aria-hidden="true"></span>
						<span class="text-[1.05rem] font-bold tracking-tight text-heading">{point.title}</span>
					</p>
				{/if}
				{#if point.body}<p class="rt mt-3 text-[14px] leading-relaxed font-light text-ink/70">{@html rich(point.body)}</p>{/if}
			</li>
		{/each}
	</ul>
{/if}
