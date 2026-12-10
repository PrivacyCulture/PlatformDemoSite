<!--
	Shows a shared widget: one of the widgets built once in Sorted and shown on both websites
	(Sorted's widgets/ folder, copied into static/widgets/ by its `npm run widgets:publish`; the
	list of files and their hashes is $lib/site/shared-widgets.json, checked by
	scripts/test-shared-widgets.ts).

	The widget's file is loaded from this site's own origin once the page is in the browser, and its
	settings are handed over as one property (`config`) — never as attributes. Until it loads, the
	element keeps the space given by `reserve` so the page does not jump. A widget's own events
	arrive as `pcl-widget` events and go to `onevent`.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import list from '$lib/site/shared-widgets.json';

	type Config = { props?: Record<string, unknown>; api?: string };
	type WidgetEl = HTMLElement & { config?: Config };

	let {
		id,
		props = {},
		api = '',
		reserve = '',
		onevent
	}: {
		/** The widget's id in Sorted's widget list, e.g. 'ropa-slider'. */
		id: string;
		/** Its settings and content. */
		props?: Record<string, unknown>;
		/** Where its server actions go on this site ('' = it has none). */
		api?: string;
		/** CSS aspect-ratio to hold while the widget loads, e.g. '16 / 10'. */
		reserve?: string;
		onevent?: (name: string, detail: Record<string, unknown>) => void;
	} = $props();

	const entry = $derived((list.widgets as Record<string, { tag: string; file: string } | undefined>)[id]);
	let el = $state<WidgetEl>();
	let loaded = $state(false);
	let failed = $state(false);

	onMount(() => {
		const file = entry?.file;
		if (!file) {
			failed = true;
			return;
		}
		import(/* @vite-ignore */ new URL(`/widgets/${file}`, location.origin).href)
			.then(() => (loaded = true))
			.catch(() => (failed = true));
	});

	// Hand the settings over whenever they change (a page refresh in the builder's preview).
	$effect(() => {
		if (el && loaded) el.config = { props: $state.snapshot(props) as Record<string, unknown>, api };
	});

	$effect(() => {
		if (!el || !onevent) return;
		const handler = (e: Event) => {
			const detail = ((e as CustomEvent).detail ?? {}) as Record<string, unknown>;
			onevent?.(String(detail.name ?? ''), detail);
		};
		el.addEventListener('pcl-widget', handler);
		return () => el?.removeEventListener('pcl-widget', handler);
	});
</script>

{#if entry && !failed}
	<svelte:element
		this={entry.tag}
		bind:this={el}
		class="shared-widget"
		style={!loaded && reserve ? `aspect-ratio: ${reserve}` : undefined}
		data-hj-suppress
	></svelte:element>
{/if}

<style>
	.shared-widget {
		display: block;
		width: 100%;
		/* The site's colours, which the widget reads through CSS custom properties. */
		--pcl-widget-accent: var(--color-lens, #009bcc);
		--pcl-widget-link: var(--color-lens, #009bcc);
		--pcl-widget-ink: var(--color-ink, #0b1220);
		--pcl-widget-highlight: #f9b502;
		--pcl-widget-font: inherit;
	}
</style>
