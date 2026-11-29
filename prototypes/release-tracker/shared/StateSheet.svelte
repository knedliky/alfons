<script lang="ts">
	/**
	 * StateSheet — one or more bands in every state, in the chosen colour mode.
	 *
	 * Each row is a state; each band in the row sits in its own HostFrame at the
	 * band's real width. With one band this is an approach's page; with all
	 * three it is the comparison, state by state.
	 */
	import type { Component } from 'svelte';
	import { ToggleGroup } from '@motivka/design';
	import HostFrame from './HostFrame.svelte';
	import { bandStates, type BandState, type ColourMode } from './release.ts';

	interface SheetBand {
		title: string;
		band: Component<{ state: BandState }>;
	}

	interface Props {
		title: string;
		standfirst: string;
		bands: SheetBand[];
	}

	let { title, standfirst, bands }: Props = $props();

	let mode = $state<ColourMode>('dark');
</script>

<main class="sheet">
	<header class="intro">
		<h1>{title}</h1>
		<p>{standfirst}</p>
		<ToggleGroup
			options={[
				{ value: 'dark', label: 'Dark' },
				{ value: 'light', label: 'Light' }
			]}
			selected={mode}
			onchange={(value) => (mode = value)}
		/>
	</header>

	{#each bandStates as state (state.key)}
		<section class="state">
			<h2>{state.label}</h2>
			{#each bands as entry (entry.title)}
				{@const Band = entry.band}
				<figure class="specimen">
					{#if bands.length > 1}
						<figcaption>{entry.title}</figcaption>
					{/if}
					<HostFrame {mode}>
						<Band {state} />
					</HostFrame>
				</figure>
			{/each}
		</section>
	{/each}
</main>

<style>
	.sheet {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		padding: var(--space-6) var(--space-5) var(--space-9);
	}

	.intro {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-3);
	}

	.intro h1 {
		margin: 0;
		font-size: var(--text-lead);
	}

	.intro p {
		margin: 0;
		color: var(--text-secondary);
		font-size: var(--text-caption);
	}

	.state {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.state h2,
	figcaption {
		margin: 0;
		font-family: var(--font-monospace);
		font-size: var(--text-micro);
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	figcaption {
		color: var(--text-secondary);
	}

	.specimen {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
</style>
