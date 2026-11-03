<script lang="ts">
	/** Release tracker band — Quiet line, in every state. See ../BRIEF.md. */
	import StateSheet from '../shared/StateSheet.svelte';
	import Band from './Band.svelte';
</script>

<StateSheet
	title="Release tracker band — Quiet line"
	standfirst="One line of text, nothing drawn: slug, count, next step. Colour only when the step waits on you."
	bands={[{ title: 'Quiet line', band: Band }]}
/>
