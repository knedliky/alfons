<script lang="ts">
	/**
	 * Lamp rail — Simon's indicator lamps as the progress.
	 *
	 * One lamp per chartered task, in charter order: unlit to come, olive done,
	 * brass pulsing while a session builds or verifies it, red when blocked.
	 * The rail is the count made visible, so the count beside it is the same
	 * fact in text, for a reader who cannot see the lamps. The next step says
	 * what the lamps cannot: which stage the release is in.
	 */
	import Lamp, { type LampState } from '../shared/Lamp.svelte';
	import {
		doneCount,
		isInMotion,
		nextStep,
		type BandState,
		type TaskStatus
	} from '../shared/release.ts';

	interface Props {
		state: BandState;
	}

	let { state }: Props = $props();

	const step = $derived(nextStep(state));

	function lampFor(status: TaskStatus): LampState {
		if (status === 'done') return 'done';
		if (status === 'blocked') return 'blocked';
		if (isInMotion(status)) return 'motion';
		return 'off';
	}
</script>

<div class="band">
	<span class="slug">{state.slug}</span>
	<span class="rail">
		{#each state.tasks as task (task.id)}
			<Lamp state={lampFor(task.status)} label="{task.id} {task.status}" />
		{/each}
	</span>
	<span class="count">{doneCount(state)}/{state.tasks.length}</span>
	<span class="separator" aria-hidden="true">·</span>
	<span class="next" data-kind={step.kind}>{step.phrase}</span>
</div>

<style>
	.band {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		white-space: nowrap;
		overflow: hidden;
	}

	.slug {
		font-weight: 600;
		cursor: pointer;
		margin-right: var(--space-1);
	}

	.slug:hover {
		text-decoration: underline;
		text-underline-offset: var(--sp-05);
	}

	.rail {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.count {
		color: var(--host-dim);
		font-variant-numeric: tabular-nums;
		margin-left: var(--space-1);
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
