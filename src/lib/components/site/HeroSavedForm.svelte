<!--
	A form built in Sorted (Website → Tools → Forms), beside a hero's copy in place of the explainer.
	Chosen on the hero block in Sorted's page builder and read by heroSideForm (added-sections.ts).
	Keyed by page and form: going from one page to the next keeps the page's component, and the
	answers typed must not follow into a different form.
-->
<script lang="ts">
	import type { FormSection } from '$lib/site/added-sections';
	import SavedForm from './SavedForm.svelte';

	let { section }: { section: FormSection } = $props();
</script>

{#key `${section.pageKey}|${section.form.fields.map((f) => f.id).join(',')}`}
	<SavedForm {section} beside />
{/key}
