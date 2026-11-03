<script lang="ts">
	/** Release tracker band — Stage plates, in every state. See ../BRIEF.md. */
	import StateSheet from '../shared/StateSheet.svelte';
	import Band from './Band.svelte';
</script>

<StateSheet
	title="Release tracker band — Stage plates"
	standfirst="The release as three numbered steps: build, report, accept. Only the current step is at full strength, with a lamp."
	bands={[{ title: 'Stage plates', band: Band }]}
/>
