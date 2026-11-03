<script lang="ts">
	/** Release tracker band — the three approaches under one another, state by state. */
	import StateSheet from '../shared/StateSheet.svelte';
	import QuietLine from '../q1/Band.svelte';
	import LampRail from '../l2/Band.svelte';
	import StagePlates from '../s3/Band.svelte';
</script>

<StateSheet
	title="Release tracker band — compare"
	standfirst="Quiet line, lamp rail and stage plates in each state, at the band's real width of 840px."
	bands={[
		{ title: 'q1 · Quiet line', band: QuietLine },
		{ title: 'l2 · Lamp rail', band: LampRail },
		{ title: 's3 · Stage plates', band: StagePlates }
	]}
/>
