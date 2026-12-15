<!--
	A form built in Sorted (added-sections.ts, 'form'; $lib/site/saved-form.ts). The answers go to
	this site's /api/form-response, which forwards them to Sorted; Sorted checks them, records them
	and emails / sends them on. A field Sorted refuses comes back under its own box. Once sent, the
	thank-you message takes the form's place.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { rich } from '$lib/site/rich';
	import type { FormSection } from '$lib/site/added-sections';
	import { trackConversion } from '$lib/site/linkedin-tag';
	import { gaEvent } from '$lib/site/ga4';
	import { checkSavedForm, emptyAnswers, autocompleteFor, safeRedirect, CHECKBOX_YES, type SavedFormField } from '$lib/site/saved-form';

	/** `beside`: the card beside a hero's copy (HeroSavedForm) — narrower, and lifted off the page like the Book a demo form. */
	let { section, beside = false }: { section: FormSection; beside?: boolean } = $props();

	const form = $derived(section.form);
	const centre = $derived(section.position === 'centre');
	const right = $derived(section.position === 'right');
	const buttonSelf = $derived(section.buttonPosition === 'centre' ? 'self-center' : section.buttonPosition === 'right' ? 'self-end' : 'self-start');
	let answers = $state(untrack(() => emptyAnswers(section.form)));
	let consent = $state(false);
	let website = $state('');
	let errors = $state<Record<string, string>>({});
	let message = $state('');
	let sending = $state(false);
	/** Set once the form is sent and the page is about to change: the button stays disabled. */
	let leaving = false;
	let thankYou = $state('');
	let thanks = $state<HTMLElement | null>(null);

	const uid = $derived(`sf-${section.id}`);
	const fieldClass =
		'mt-1.5 min-h-11 w-full rounded-lg border border-ink/15 bg-white px-3 text-[16px] text-ink outline-none transition-colors focus:border-lens aria-[invalid=true]:border-red-500';
	const labelClass = 'block text-[13px] font-medium text-ink/75';
	const errorClass = 'mt-1 block text-[12px] text-red-600';

	function toggle(id: string, option: string, on: boolean) {
		const list = Array.isArray(answers[id]) ? (answers[id] as string[]) : [];
		answers[id] = on ? [...list.filter((o) => o !== option), option] : list.filter((o) => o !== option);
	}

	function blurCheck(f: SavedFormField) {
		const e = checkSavedForm([f], answers);
		const next = { ...errors };
		if (e[f.id]) next[f.id] = e[f.id];
		else delete next[f.id];
		errors = next;
	}

	async function submit(e: Event) {
		e.preventDefault();
		message = '';
		errors = checkSavedForm(form.fields, answers);
		if (Object.keys(errors).length) {
			message = 'Please check the form.';
			await tick();
			document.getElementById(`${uid}-${Object.keys(errors)[0]}`)?.focus();
			return;
		}
		sending = true;
		try {
			const res = await fetch('/api/form-response', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ page: section.pageKey, blockId: section.id, answers, consent: form.askConsent && consent, website })
			});
			const answer = (await res.json().catch(() => null)) as { ok?: boolean; thankYou?: string; redirect?: string; message?: string; errors?: Record<string, string> } | null;
			if (!res.ok || !answer?.ok) {
				if (answer?.errors) errors = answer.errors;
				message = answer?.message || 'Something went wrong. Please try again.';
				return;
			}
			const go = safeRedirect(answer.redirect) || form.redirectUrl;
			// Recorded like the demo form: the LinkedIn conversion (only with a conversion ID set in Sorted
			// and Marketing consent) and a GA4 event (only with Statistics consent). Neither ever throws.
			trackConversion('form_submitted');
			gaEvent('generate_lead', { form_name: form.name || 'Saved form', page_key: section.pageKey });
			if (go) {
				// A moment for the analytics to leave before the page does.
				leaving = true;
				await new Promise((r) => setTimeout(r, 600));
				window.location.assign(go);
				return;
			}
			thankYou = answer.thankYou?.trim() || form.thankYou;
			await tick();
			thanks?.focus();
		} catch {
			message = 'Something went wrong. Please check your connection and try again.';
		} finally {
			if (!leaving) sending = false;
		}
	}
</script>

<div class={beside ? 'w-full rounded-[1.25rem] bg-white p-6 shadow-[0_24px_70px_rgba(11,18,32,0.12)] ring-1 ring-ink/5 sm:p-8' : 'rounded-2xl border border-ink/10 bg-white/60 p-6 sm:p-10'}>
	{#if section.eyebrow}
		<p class={['mb-3 text-[12px] tracking-[0.22em] text-lens uppercase', centre && 'text-center', right && 'text-right']}>{section.eyebrow}</p>
	{/if}
	{#if section.title}
		<h2 class={[beside ? 'mb-5 text-[1.35rem] leading-snug font-bold tracking-tight text-heading sm:text-[1.5rem]' : 'max-w-[24ch] text-[clamp(1.5rem,3vw,2.1rem)] leading-tight font-bold tracking-tight', centre && 'mx-auto text-center', right && 'ml-auto text-right']}>{@html rich(section.title)}</h2>
	{/if}
	{#if section.body}
		<p class={['rt mt-4 max-w-[62ch] text-[15px] leading-relaxed font-light whitespace-pre-line text-ink/70', centre && 'mx-auto text-center', right && 'ml-auto text-right']}>{@html rich(section.body)}</p>
	{/if}

	{#if thankYou}
		<div bind:this={thanks} tabindex="-1" class={['max-w-[40rem] rounded-2xl border border-gold/35 bg-gold/10 p-5 outline-none', !beside && 'mt-8', centre && 'mx-auto text-center', right && 'ml-auto text-right']} role="status">
			<p class="text-[15px] leading-relaxed whitespace-pre-line text-ink/80">{thankYou}</p>
		</div>
	{:else}
		<form id={uid} onsubmit={submit} class={['flex max-w-[40rem] flex-col gap-5', !beside && 'mt-8', centre && 'mx-auto', right && 'ml-auto']} novalidate>
			<div class="grid gap-4 sm:grid-cols-2">
				{#each form.fields as f (f.id)}
					{@const fid = `${uid}-${f.id}`}
					<div class={['min-w-0', f.width === 'half' ? '' : 'sm:col-span-2']}>
						{#if f.type === 'content'}
							<!-- Words to read: cleaned to the article grammar by readSavedForm. -->
							<div class="saved-form-text rt text-[14px] leading-relaxed font-light text-ink/80">{@html f.html}</div>
						{:else if f.type === 'checkbox'}
							<label class="{labelClass} flex cursor-pointer items-start gap-2.5">
								<input
									id={fid}
									type="checkbox"
									checked={answers[f.id] === CHECKBOX_YES}
									onchange={(e) => (answers[f.id] = e.currentTarget.checked ? CHECKBOX_YES : '')}
									aria-invalid={Boolean(errors[f.id])}
									class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-lens"
								/>
								<span>{f.label}{#if f.required}<span class="text-red-600" aria-hidden="true"> *</span>{/if}</span>
							</label>
						{:else if f.type === 'radio' || f.type === 'checkboxes'}
							<fieldset aria-describedby={errors[f.id] ? `${fid}-err` : undefined}>
								<legend class={labelClass}>{f.label}{#if f.required}<span class="text-red-600" aria-hidden="true"> *</span>{/if}</legend>
								<div class="mt-2 flex flex-col gap-2">
									{#each f.options as o, i (i)}
										<label class="flex cursor-pointer items-start gap-2.5 text-[14px] font-light text-ink/80">
											{#if f.type === 'radio'}
												<input id={i === 0 ? fid : undefined} type="radio" name={fid} value={o} bind:group={answers[f.id]} class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-lens" />
											{:else}
												<input
													id={i === 0 ? fid : undefined}
													type="checkbox"
													checked={Array.isArray(answers[f.id]) && (answers[f.id] as string[]).includes(o)}
													onchange={(e) => toggle(f.id, o, e.currentTarget.checked)}
													class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-lens"
												/>
											{/if}
											<span>{o}</span>
										</label>
									{/each}
								</div>
							</fieldset>
						{:else}
							<label class={labelClass} for={fid}>{f.label}{#if f.required}<span class="text-red-600" aria-hidden="true"> *</span>{/if}</label>
							{#if f.type === 'textarea'}
								<textarea id={fid} rows="5" maxlength="5000" bind:value={answers[f.id] as string} placeholder={f.placeholder} aria-invalid={Boolean(errors[f.id])} onblur={() => blurCheck(f)} class="{fieldClass} py-2.5 leading-relaxed"></textarea>
							{:else if f.type === 'select'}
								<select id={fid} bind:value={answers[f.id] as string} aria-invalid={Boolean(errors[f.id])} onblur={() => blurCheck(f)} class="{fieldClass} cursor-pointer">
									<option value="" disabled={f.required}>{f.placeholder || 'Choose…'}</option>
									{#each f.options as o (o)}<option value={o}>{o}</option>{/each}
								</select>
							{:else}
								<input
									id={fid}
									type={f.type === 'email' ? 'email' : f.type === 'phone' ? 'tel' : 'text'}
									inputmode={f.type === 'email' ? 'email' : f.type === 'phone' ? 'tel' : undefined}
									autocomplete={autocompleteFor(f.type) as never}
									maxlength="500"
									bind:value={answers[f.id] as string}
									placeholder={f.placeholder}
									aria-invalid={Boolean(errors[f.id])}
									onblur={() => blurCheck(f)}
									class={fieldClass}
								/>
							{/if}
						{/if}
						{#if f.help}<span class="mt-1 block text-[12px] font-light text-ink/55">{f.help}</span>{/if}
						{#if errors[f.id]}<span id="{fid}-err" class={errorClass}>{errors[f.id]}</span>{/if}
					</div>
				{/each}
			</div>
			<!-- Hidden from people; a bot fills every box. -->
			<label class="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
				Website
				<input tabindex="-1" autocomplete="off" bind:value={website} />
			</label>
			{#if form.notice}
				<p class="text-[13px] leading-relaxed font-light text-ink/75">
					{form.notice} See our <a href="/privacy-policy" target="_blank" rel="noopener" class="underline underline-offset-2 hover:text-ink">privacy policy</a>.
				</p>
			{:else if form.askConsent}
				<label class="{labelClass} flex cursor-pointer items-start gap-2.5">
					<input type="checkbox" bind:checked={consent} class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-lens" />
					<span class="font-light">{form.consentLabel}</span>
				</label>
			{/if}
			{#if message}<p class="text-[13px] text-red-600" role="alert">{message}</p>{/if}
			<button
				type="submit"
				disabled={sending}
				class={['mt-1 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-gold px-7 py-3 text-[14px] font-semibold tracking-wide text-gold-ink transition-all hover:-translate-y-0.5 hover:bg-[#e0c07a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold disabled:cursor-wait disabled:opacity-70', buttonSelf]}
			>
				{sending ? 'Sending…' : form.submitLabel}
			</button>
		</form>
	{/if}
</div>

<style>
	/* A Text block's paragraphs and lists; links, bold and italic come from the site's .rt rules. */
	.saved-form-text :global(p),
	.saved-form-text :global(ul),
	.saved-form-text :global(ol) {
		margin: 0 0 0.75em;
	}
	.saved-form-text :global(ul),
	.saved-form-text :global(ol) {
		padding-left: 1.25em;
	}
	.saved-form-text :global(ul) {
		list-style: disc;
	}
	.saved-form-text :global(ol) {
		list-style: decimal;
	}
	.saved-form-text :global(> :last-child) {
		margin-bottom: 0;
	}
	.saved-form-text :global(h2),
	.saved-form-text :global(h3) {
		margin: 0 0 0.4em;
		font-size: 16px;
		font-weight: 600;
	}
</style>
