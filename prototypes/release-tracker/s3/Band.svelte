<script lang="ts">
	/**
	 * Stage plates — the release as an instruction manual's three steps.
	 *
	 * Build, report, accept: the order a chartered release closes in (D-248).
	 * A finished step is ticked and dim, later steps are dim and numbered, and
	 * the current step is the only one at full strength. It carries a lamp and
	 * the detail for that stage: the count and what is happening while
	 * building, the phrase once building is done. Colour sits on the lamp and,
	 * when the step waits on Simon, on its words.
	 */
	import Lamp, { type LampState } from '../shared/Lamp.svelte';
	import {
		doneCount,
		nextStep,
		type BandState,
		type NextStepKind,
		type Stage
	} from '../shared/release.ts';

	interface Props {
		state: BandState;
	}

	let { state }: Props = $props();

	const STAGES: { stage: Stage; name: string }[] = [
		{ stage: 'build', name: 'Build' },
		{ stage: 'report', name: 'Report' },
		{ stage: 'accept', name: 'Accept' }
	];

	const step = $derived(nextStep(state));
	const currentIndex = $derived(STAGES.findIndex((entry) => entry.stage === step.stage));

	function lampFor(kind: NextStepKind): LampState {
		if (kind === 'blocked') return 'blocked';
		if (kind === 'running') return 'motion';
		if (kind === 'accept') return 'done';
		return 'off';
	}

	function detailFor(stage: Stage): string {
		if (stage === 'build') {
			const count = `${doneCount(state)}/${state.tasks.length}`;
			return `${count} · ${step.phrase}`;
		}
		return step.phrase;
	}
</script>

<div class="band">
	<span class="slug">{state.slug}</span>
	<ol class="plates">
		{#each STAGES as entry, index (entry.stage)}
			{#if index < currentIndex}
				<li class="plate" data-place="past">
					<span class="mark" aria-hidden="true">✓</span>
					<span class="name">{entry.name}</span>
				</li>
			{:else if index === currentIndex}
				<li class="plate" data-place="current" data-kind={step.kind}>
					<Lamp state={lampFor(step.kind)} label="{entry.name}: {step.phrase}" />
					<span class="name">{entry.name}</span>
					<span class="detail">{detailFor(entry.stage)}</span>
				</li>
			{:else}
				<li class="plate" data-place="later">
					<span class="mark">{index + 1}</span>
					<span class="name">{entry.name}</span>
				</li>
			{/if}
		{/each}
	</ol>
</div>

<style>
	.band {
		display: flex;
		align-items: center;
		gap: var(--space-4);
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

	.plates {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.plate {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.plate[data-place='past'],
	.plate[data-place='later'] {
		color: var(--host-dim);
	}

	.mark {
		display: inline-block;
		width: var(--space-3);
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	.plate[data-place='current'] .name {
		font-weight: 600;
	}

	.detail {
		color: var(--host-dim);
		font-variant-numeric: tabular-nums;
	}

	.plate[data-kind='blocked'] .detail {
		color: var(--band-blocked-text);
		font-weight: 600;
	}

	.plate[data-kind='accept'] .detail {
		color: var(--band-done-text);
		font-weight: 600;
	}
</style>
