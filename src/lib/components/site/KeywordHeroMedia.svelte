<!-- A keyword variant's picture or video beside a hero (see keyword-session.svelte.ts). A video
     plays muted on a loop like a moving picture; for a visitor who asks for reduced motion it stays
     on its first frame, with controls to play it. The variant's alt tag names either. -->
<script lang="ts">
	import { onMount } from 'svelte';

	let {
		src,
		alt,
		isVideo,
		class: className = '',
		style = ''
	}: { src: string; alt: string; isVideo: boolean; class?: string; style?: string } = $props();

	let videoEl = $state<HTMLVideoElement | null>(null);
	let still = $state(false);
	onMount(() => {
		if (!isVideo || !videoEl) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			still = true;
			videoEl.pause();
		}
	});
</script>

{#if isVideo}
	<video
		bind:this={videoEl}
		{src}
		class={className}
		{style}
		autoplay
		muted
		loop
		playsinline
		preload="auto"
		controls={still}
		aria-label={alt || undefined}
		aria-hidden={alt ? undefined : 'true'}
	></video>
{:else}
	<img {src} {alt} class={className} {style} fetchpriority="high" decoding="async" />
{/if}
