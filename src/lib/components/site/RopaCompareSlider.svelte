<script lang="ts">
	/**
	 * A before/after slider: a messy RoPA spreadsheet laid over the Estate View screenshot's window,
	 * with a handle that sweeps across on its own. The screenshot is drawn once, underneath; the
	 * spreadsheet layer on top covers only the window's content area, so the window frame and the
	 * clouds stay put and only the window's contents change as the handle moves.
	 *
	 * The handle's position is one CSS variable (`--pos`) set straight on the box every frame — nothing
	 * re-renders while it moves. The loop stops while the box is off screen, the tab is hidden, the
	 * reader is dragging, or they have paused it; with reduced motion it never starts on its own.
	 */
	import { onMount } from 'svelte';
	import { SIZES, responsive } from '$lib/site/images';
	import {
		ROPA_SAMPLE,
		RESUME_AFTER_MS,
		STILL_POSITION,
		SWEEP_HIGH,
		cellClass,
		clampPosition,
		ease,
		phaseFor,
		positionForKey,
		sweepAt,
		type RopaSheet
	} from '$lib/site/ropa-compare';

	const ESTATE_VIEW = '/Images/ropa/estate-view--w1920.webp';
	const ESTATE_VIEW_ALT = 'PrivacyCulture RoPA Estate View: processing activities mapped to vendors, systems, risks and legal bases';

	let {
		beforeSrc = '',
		beforeAlt = '',
		afterSrc = ESTATE_VIEW,
		afterAlt = ESTATE_VIEW_ALT,
		data = ROPA_SAMPLE,
		autoplay = true,
		beforeLabel,
		afterLabel,
		showControls = true,
		sizes = SIZES.column,
		loading = 'lazy'
	}: {
		/** A picture for the "before" side; blank = the RoPA spreadsheet. */
		beforeSrc?: string;
		beforeAlt?: string;
		/** The "after" picture; the default is the Estate View screenshot. */
		afterSrc?: string;
		afterAlt?: string;
		data?: RopaSheet;
		autoplay?: boolean;
		beforeLabel?: string;
		afterLabel?: string;
		showControls?: boolean;
		/** The `sizes` hint for the screenshot; the default is the full page column. */
		sizes?: string;
		/** `eager` when the slider is the first thing on the page. */
		loading?: 'lazy' | 'eager';
	} = $props();

	const picture = $derived({ src: afterSrc, ...responsive(afterSrc, sizes) });
	const beforePicture = $derived(beforeSrc ? { src: beforeSrc, ...responsive(beforeSrc, sizes) } : null);
	// The spreadsheet is laid into the Estate View's window; over any other after picture there is
	// no window to sit in, so it fills the frame.
	const ownAfter = $derived(afterSrc !== ESTATE_VIEW);
	// The words for each side, in the labels and for screen readers.
	const beforeName = $derived(beforePicture ? 'before' : 'spreadsheet');
	const afterName = $derived(ownAfter ? 'after' : 'Estate View');
	const beforeText = $derived(beforeLabel?.trim() || (beforePicture ? 'Before' : 'Before · Spreadsheet'));
	const afterText = $derived(afterLabel?.trim() || (ownAfter ? 'After' : 'After · Estate View'));
	const groupLabel = $derived(
		!beforePicture && !ownAfter
			? 'Before and after: a RoPA spreadsheet compared with the PrivacyCulture Estate View'
			: `Before and after: ${beforePicture ? beforeAlt || 'the before picture' : 'a RoPA spreadsheet'} compared with ${afterAlt || 'the after picture'}`
	);

	let box: HTMLDivElement;
	let knob: HTMLDivElement;
	let userPaused = $state(false);
	let reducedMotion = $state(false);
	const playing = $derived(autoplay && !userPaused && !reducedMotion);

	// Everything the loop reads each frame lives outside Svelte's state on purpose.
	let pos = SWEEP_HIGH;
	let shownNow = -1;
	let dragging = false;
	let pendingTouch = false;
	let touchStart = { x: 0, y: 0 };
	// How far a finger moves before we decide between a sideways drag and a page scroll.
	const TOUCH_SLOP = 8;
	let visible = false;
	let tabHidden = false;
	let raf = 0;
	let resumeTimer: ReturnType<typeof setTimeout> | undefined;
	let idleUntil = 0;
	let clockStart: number | null = null;
	// A short glide from where the reader left the handle to the loop's own position, when the two
	// differ (a handle left beyond the sweep's rests), so resuming never jumps.
	let glide: { from: number; start: number; ms: number } | null = null;

	function setPos(p: number) {
		pos = clampPosition(p);
		box?.style.setProperty('--pos', `${pos}%`);
		const now = Math.round(pos);
		if (knob && now !== shownNow) {
			shownNow = now;
			knob.setAttribute('aria-valuenow', String(now));
			knob.setAttribute('aria-valuetext', `${now}% ${beforeName}, ${100 - now}% ${afterName}`);
		}
	}

	const canRun = () => playing && visible && !tabHidden && !dragging;

	function stopLoop() {
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
		clockStart = null;
		glide = null;
	}

	function wake() {
		clearTimeout(resumeTimer);
		if (!canRun()) {
			stopLoop();
			return;
		}
		const wait = idleUntil - performance.now();
		if (wait > 0) {
			stopLoop();
			resumeTimer = setTimeout(wake, wait);
			return;
		}
		if (!raf) raf = requestAnimationFrame(tick);
	}

	function tick(now: number) {
		raf = 0;
		if (!canRun()) return stopLoop();
		if (clockStart === null) {
			const phase = phaseFor(pos);
			const target = sweepAt(phase);
			const ms = Math.abs(target - pos) > 0.5 ? 500 : 0;
			glide = ms ? { from: pos, start: now, ms } : null;
			clockStart = now + ms - phase * 1000;
		}
		if (glide && now < glide.start + glide.ms) {
			const target = sweepAt((glide.start + glide.ms - clockStart) / 1000);
			setPos(glide.from + (target - glide.from) * ease((now - glide.start) / glide.ms));
		} else {
			glide = null;
			setPos(sweepAt((now - clockStart) / 1000));
		}
		raf = requestAnimationFrame(tick);
	}

	/** Hand the handle back to the loop a little after the reader lets go. */
	function holdThenResume() {
		idleUntil = performance.now() + RESUME_AFTER_MS;
		stopLoop();
		wake();
	}

	const fromEvent = (e: PointerEvent) => {
		const r = box.getBoundingClientRect();
		return ((e.clientX - r.left) / r.width) * 100;
	};

	function onPointerDown(e: PointerEvent) {
		if (e.button !== 0) return;
		dragging = true;
		stopLoop();
		clearTimeout(resumeTimer);
		box.setPointerCapture(e.pointerId);
		if (e.pointerType === 'touch') {
			// A finger may be scrolling the page past: wait for it to move clearly sideways before
			// the handle follows, so a vertical scroll moves nothing.
			pendingTouch = true;
			touchStart = { x: e.clientX, y: e.clientY };
		} else {
			e.preventDefault();
			setPos(fromEvent(e));
			knob.focus({ preventScroll: true });
		}
	}

	function onPointerMove(e: PointerEvent) {
		if (!dragging) return;
		if (pendingTouch) {
			const dx = Math.abs(e.clientX - touchStart.x);
			const dy = Math.abs(e.clientY - touchStart.y);
			if (dx < TOUCH_SLOP && dy < TOUCH_SLOP) return;
			if (dy >= dx) {
				// A scroll: let the page have it and leave the handle where it was.
				if (box.hasPointerCapture(e.pointerId)) box.releasePointerCapture(e.pointerId);
				onPointerEnd();
				return;
			}
			pendingTouch = false;
		}
		setPos(fromEvent(e));
	}

	function onPointerEnd() {
		if (!dragging) return;
		dragging = false;
		// A touch that never moved sideways was a scroll or a tap: the handle did not move, so the
		// loop carries straight on rather than waiting.
		const moved = !pendingTouch;
		pendingTouch = false;
		if (moved) holdThenResume();
		else wake();
	}

	function onKey(e: KeyboardEvent) {
		const next = positionForKey(e.key, e.shiftKey, pos);
		if (next === null) return;
		e.preventDefault();
		setPos(next);
		holdThenResume();
	}

	function togglePlay() {
		userPaused = !userPaused;
		idleUntil = 0;
	}

	// The loop follows the play state as the reader (or their settings) change it.
	$effect(() => {
		if (playing) wake();
		else {
			clearTimeout(resumeTimer);
			stopLoop();
		}
	});

	onMount(() => {
		const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
		reducedMotion = motion.matches;
		setPos(reducedMotion || !autoplay ? STILL_POSITION : SWEEP_HIGH);
		const onMotion = () => {
			reducedMotion = motion.matches;
		};
		motion.addEventListener('change', onMotion);

		const onVisibility = () => {
			tabHidden = document.hidden;
			wake();
		};
		tabHidden = document.hidden;
		document.addEventListener('visibilitychange', onVisibility);

		const io = new IntersectionObserver((entries) => {
			visible = entries.some((en) => en.isIntersecting);
			wake();
		});
		io.observe(box);

		return () => {
			motion.removeEventListener('change', onMotion);
			document.removeEventListener('visibilitychange', onVisibility);
			io.disconnect();
			clearTimeout(resumeTimer);
			stopLoop();
		};
	});
</script>

<div class="ropa-compare">
	<div
		bind:this={box}
		class="compare"
		role="group"
		aria-label={groupLabel}
		style="--pos: {SWEEP_HIGH}%"
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerEnd}
		onpointercancel={onPointerEnd}
		onlostpointercapture={onPointerEnd}
	>
		<div class="layer after">
			<img class="shot" {...picture} alt={afterAlt} width="1920" height="1080" {loading} decoding="async" draggable="false" />
		</div>

		{#if beforePicture}
			<div class="layer before">
				<img class="shot" {...beforePicture} alt={beforeAlt} width="1920" height="1080" {loading} decoding="async" draggable="false" />
			</div>
		{:else}
		<div class="layer before" aria-hidden="true">
			<div class="sheet" class:full={ownAfter}>
				<div class="xl-title">
					<b>{data.fileName}</b><span class="meta">{data.fileMeta}</span><span class="dots">• • •</span>
				</div>
				<div class="xl-ribbon">
					{#each ['Home', 'Insert', 'Page Layout', 'Formulas', 'Data', 'Review', 'View'] as tab, i (i)}
						<span class:on={i === 0}>{tab}</span>
					{/each}
				</div>
				<div class="xl-formula">
					<div class="ref">{data.formulaBar.cell}</div>
					<div class="fx">ƒx&nbsp;&nbsp;{data.formulaBar.text}</div>
				</div>
				<div class="grid-wrap">
					<table class="xl-grid">
						<colgroup>
							<col style="width: 3cqw" />
							{#each [14, 9, 14, 17, 13, 12, 13, 13, 12, 12] as w, i (i)}<col style="width: {w}cqw" />{/each}
						</colgroup>
						<thead>
							<tr>
								<th></th>
								{#each data.columns as col, i (i)}<th>{col}</th>{/each}
							</tr>
						</thead>
						<tbody>
							<tr class="hdr">
								<td class="rn">1</td>
								{#each data.header as h, i (i)}<td>{h}</td>{/each}
							</tr>
							{#each data.rows as row, r (r)}
								<tr>
									<td class="rn">{r + 2}</td>
									{#each row as c, i (i)}<td class={cellClass(c)}>{c.text}</td>{/each}
								</tr>
							{/each}
						</tbody>
					</table>
					{#each data.stickyNotes as note, i (i)}
						<div class="xl-note" style="left: {note.left}; top: {note.top}; transform: rotate({note.rotate}deg)">{note.text}</div>
					{/each}
				</div>
				<div class="xl-tabs">
					{#each data.sheetTabs as tab, i (i)}<span class:on={i === 0}>{tab}</span>{/each}
				</div>
			</div>
		</div>
		{/if}

		{#snippet tag(label: string, cls: string)}
			<!-- On a narrow slider only the part before " · " is shown, or the two pills collide. -->
			{@const [head, ...rest] = label.split(' · ')}
			<span class="tag {cls}">{head}{#if rest.length}<span class="tag-more">{` · ${rest.join(' · ')}`}</span>{/if}</span>
		{/snippet}
		{@render tag(beforeText, 'tag-before')}
		{@render tag(afterText, 'tag-after')}

		<div class="handle">
			<div
				bind:this={knob}
				class="knob"
				role="slider"
				tabindex="0"
				aria-label="Comparison position: {beforeName} on the left, {afterName} on the right"
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow={SWEEP_HIGH}
				aria-orientation="horizontal"
				onkeydown={onKey}
			>
				<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
				</svg>
			</div>
		</div>
	</div>

	{#if showControls}
		<div class="caption">
			<span>
				{#if autoplay && !reducedMotion}Drag the handle to compare. It plays on its own when left alone.{:else}Drag the handle to compare.{/if}
			</span>
			{#if autoplay}
				<button type="button" onclick={togglePlay}>
					{playing ? 'Pause animation' : 'Play animation'}
				</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.ropa-compare {
		--rc-blue: #0098cc;
		--rc-gold: #f9b502;
		--rc-ink: #10232f;
		width: 100%;
	}

	.compare {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 9;
		container-type: inline-size;
		overflow: hidden;
		user-select: none;
		-webkit-user-select: none;
		touch-action: pan-y;
		cursor: ew-resize;
	}
	.layer {
		position: absolute;
		inset: 0;
	}
	.layer.after {
		z-index: 1;
	}
	.layer.before {
		z-index: 2;
		clip-path: inset(0 calc(100% - var(--pos)) 0 0);
	}
	.shot {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
		-webkit-user-drag: none;
	}

	.tag {
		position: absolute;
		top: 1.9cqw;
		z-index: 4;
		padding: 0.55em 0.95em;
		border-radius: 999px;
		font-size: max(10px, 1.05cqw);
		font-weight: 700;
		letter-spacing: 0.08em;
		line-height: 1.2;
		text-transform: uppercase;
		white-space: nowrap;
		pointer-events: none;
	}
	@container (max-width: 520px) {
		.tag-more {
			display: none;
		}
	}
	.tag-before {
		left: 2cqw;
		background: rgb(16 35 47 / 0.82);
		color: #fff;
	}
	.tag-after {
		right: 2cqw;
		background: var(--rc-gold);
		color: var(--rc-ink);
	}

	.handle {
		position: absolute;
		top: 0;
		bottom: 0;
		left: var(--pos);
		z-index: 5;
		width: 0;
	}
	.handle::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: -1.5px;
		width: 3px;
		background: #fff;
		box-shadow:
			0 0 0 1px rgb(16 35 47 / 0.12),
			0 0 14px rgb(16 35 47 / 0.25);
	}
	.knob {
		position: absolute;
		top: 50%;
		left: 0;
		display: grid;
		place-items: center;
		width: max(40px, 4.4cqw);
		height: max(40px, 4.4cqw);
		border: 3px solid #fff;
		border-radius: 50%;
		background: var(--rc-blue);
		box-shadow: 0 6px 18px rgb(0 0 0 / 0.25);
		transform: translate(-50%, -50%);
		outline: none;
		cursor: grab;
	}
	.knob:focus-visible {
		box-shadow:
			0 0 0 4px var(--rc-gold),
			0 6px 18px rgb(0 0 0 / 0.25);
	}
	.knob svg {
		width: 58%;
		height: 58%;
	}

	/* The spreadsheet sits in the screenshot's window content area: x 120–1805, y 170–1022 of 1920×1080. */
	.sheet {
		position: absolute;
		left: 6.25%;
		top: 15.74%;
		width: 87.76%;
		height: 78.89%;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		container-type: inline-size;
		border-radius: 0 0 1.6cqw 1.6cqw;
		background: #fff;
		color: #222;
		font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif;
		font-size: 0.98cqw;
	}
	.sheet.full {
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: 0;
	}
	.xl-title {
		display: flex;
		flex: none;
		align-items: center;
		gap: 1cqw;
		height: 3.2cqw;
		padding: 0 1.2cqw;
		background: #1f6e43;
		color: #fff;
		font-size: 1.05cqw;
		white-space: nowrap;
	}
	.xl-title b {
		font-weight: 600;
	}
	.xl-title .dots {
		margin-left: auto;
		letter-spacing: 0.3em;
		opacity: 0.8;
	}
	.xl-ribbon {
		display: flex;
		flex: none;
		align-items: center;
		gap: 1.8cqw;
		height: 2.6cqw;
		padding: 0 1.2cqw;
		border-bottom: 1px solid #d4d4d4;
		background: #f3f3f3;
		color: #444;
		font-size: 0.95cqw;
	}
	.xl-ribbon .on {
		padding-bottom: 0.2cqw;
		border-bottom: 2px solid #1f6e43;
		color: #1f6e43;
		font-weight: 700;
	}
	.xl-formula {
		display: flex;
		flex: none;
		align-items: center;
		height: 2.3cqw;
		border-bottom: 1px solid #d4d4d4;
		font-size: 0.95cqw;
	}
	.xl-formula .ref {
		display: flex;
		align-items: center;
		width: 6cqw;
		height: 100%;
		padding: 0 0.6cqw;
		border-right: 1px solid #d4d4d4;
	}
	.xl-formula .fx {
		padding: 0 0.8cqw;
		color: #777;
		font-style: italic;
		white-space: nowrap;
	}
	.grid-wrap {
		position: relative;
		flex: 1;
		overflow: hidden;
	}
	.xl-grid {
		width: 132cqw;
		border-collapse: collapse;
		table-layout: fixed;
	}
	.xl-grid th,
	.xl-grid td {
		height: 2.05cqw;
		padding: 0.25cqw 0.45cqw;
		overflow: hidden;
		border: 1px solid #dcdcdc;
		line-height: 1.25;
		text-overflow: ellipsis;
		vertical-align: top;
		white-space: nowrap;
	}
	.xl-grid thead th {
		height: 1.9cqw;
		background: #f0f0f0;
		color: #555;
		font-weight: 400;
		text-align: center;
	}
	.xl-grid td.rn {
		background: #f0f0f0;
		color: #555;
		text-align: center;
	}
	.xl-grid tr.hdr td:not(.rn) {
		background: #dde8f3;
		font-weight: 700;
	}
	.xl-grid td.c-warning {
		background: #fff59d;
	}
	.xl-grid td.c-error {
		background: #ffcdd2;
	}
	.xl-grid td.c-muted {
		color: #999;
	}
	.xl-grid td.c-selected {
		outline: 2px solid #1f6e43;
		outline-offset: -2px;
	}
	.xl-grid td.c-comment {
		position: relative;
	}
	.xl-grid td.c-comment::after {
		content: '';
		position: absolute;
		top: 0;
		right: 0;
		border-top: 0.55cqw solid #d32f2f;
		border-left: 0.55cqw solid transparent;
	}
	.xl-note {
		position: absolute;
		width: 15cqw;
		padding: 0.6cqw 0.8cqw;
		border: 1px solid #e0d68a;
		background: #fffbcc;
		box-shadow: 0 3px 8px rgb(0 0 0 / 0.12);
		color: #5a4d00;
		font-size: 0.92cqw;
		line-height: 1.3;
	}
	.xl-tabs {
		display: flex;
		flex: none;
		align-items: stretch;
		height: 2.5cqw;
		padding-left: 3cqw;
		border-top: 1px solid #d4d4d4;
		background: #f3f3f3;
		font-size: 0.92cqw;
	}
	.xl-tabs span {
		display: flex;
		align-items: center;
		padding: 0 1.2cqw;
		border-right: 1px solid #d4d4d4;
		color: #555;
		white-space: nowrap;
	}
	.xl-tabs span.on {
		border-bottom: 2px solid #1f6e43;
		background: #fff;
		color: #1f6e43;
		font-weight: 700;
	}

	.caption {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		margin-top: 0.875rem;
		color: color-mix(in srgb, var(--color-ink, #0b1220) 60%, transparent);
		font-size: 13px;
	}
	.caption button {
		padding: 0.25rem 0;
		border: 0;
		background: none;
		color: var(--color-lens, #009bcc);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.caption button:focus-visible {
		outline: 2px solid var(--rc-gold);
		outline-offset: 3px;
	}
</style>
