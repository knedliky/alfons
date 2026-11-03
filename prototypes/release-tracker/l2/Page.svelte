<script lang="ts">
	/** Release tracker band — Lamp rail, in every state. See ../BRIEF.md. */
	import StateSheet from '../shared/StateSheet.svelte';
	import Band from './Band.svelte';
</script>

<StateSheet
	title="Release tracker band — Lamp rail"
	standfirst="Your indicator lamps, one per chartered task, as the progress. The count and the next step say the same in text."
	bands={[{ title: 'Lamp rail', band: Band }]}
/>
