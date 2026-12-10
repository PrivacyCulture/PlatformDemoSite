<!-- A product panel (a mock of the platform's screens) by name, in place of a screenshot. -->
<script lang="ts">
	import AiInventory from './AiInventory.svelte';
	import ArchitectureDiagram from './ArchitectureDiagram.svelte';
	import AuditChecklist from './AuditChecklist.svelte';
	import BoardDashboard from './BoardDashboard.svelte';
	import BreachClock from './BreachClock.svelte';
	import CultureMatrix from './CultureMatrix.svelte';
	import RopaMap from './RopaMap.svelte';
	import SourceReconciliation from './SourceReconciliation.svelte';
	import TrustSnapshot from './TrustSnapshot.svelte';
	import type { ProductPanelId } from '$lib/site/copy-picture';

	let { panel }: { panel: ProductPanelId } = $props();
</script>

{#if panel === 'auditChecklist'}<AuditChecklist />
{:else if panel === 'trustSnapshot'}<TrustSnapshot />
{:else if panel === 'aiInventory'}<AiInventory />
{:else if panel === 'architecture'}<ArchitectureDiagram />
{:else if panel === 'boardDashboard'}<BoardDashboard />
{:else if panel === 'breachClock'}<BreachClock />
{:else if panel === 'cultureMatrix'}<CultureMatrix />
{:else if panel === 'ropaMap'}<RopaMap />
{:else if panel === 'sourceReconciliation'}<SourceReconciliation />
{/if}
