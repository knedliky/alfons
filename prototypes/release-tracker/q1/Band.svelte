<script lang="ts">
	/**
	 * Quiet line — one line of text and nothing drawn.
	 *
	 * Slug, count, next step, in the host's own type, at one size, with weight
	 * and dimness as the only hierarchy: what a mod's Text can do today. Colour
	 * appears only on the next step, and only when it waits on Simon, so a
	 * coloured word on this band always means "you".
	 */
	import { doneCount, nextStep, type BandState } from '../shared/release.ts';

	interface Props {
		state: BandState;
	}

	let { state }: Props = $props();

	const step = $derived(nextStep(state));
</script>

<div class="band">
	<span class="slug">{state.slug}</span>
	<span class="count">{doneCount(state)}/{state.tasks.length}</span>
	<span class="separator" aria-hidden="true">·</span>
	<span class="next" data-kind={step.kind} data-needs-simon={step.needsSimon ? 'true' : undefined}>
		{step.phrase}
	</span>
</div>

<style>
	.band {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		white-space: nowrap;
		overflow: hidden;
	}

	.slug {
		font-weight: 600;
		cursor: pointer;
	}

	.slug:hover {
		text-decoration: underline;
		text-underline-offset: var(--sp-05);
	}

	.count {
		color: var(--host-dim);
		font-variant-numeric: tabular-nums;
	}

	.separator,
	.next {
		color: var(--host-dim);
	}

	.next[data-kind='blocked'] {
		color: var(--band-blocked-text);
		font-weight: 600;
	}

	.next[data-kind='accept'] {
		color: var(--band-done-text);
		font-weight: 600;
	}
</style>
