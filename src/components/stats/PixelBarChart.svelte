<script lang="ts" module>
	export type PixelBarEmphasis = 'accent' | 'contrast';

	export interface PixelBarItem {
		label: string;
		value: number;
		display: string;
		low?: number;
		high?: number;
		emphasis?: PixelBarEmphasis;
	}

	export interface PixelBarChartProps {
		data: PixelBarItem[];
		unit: number;
		blockRows?: number;
		size?: 'screen' | 'story';
		label?: string;
	}
</script>

<script lang="ts">
	/**
	 * PixelBarChart
	 * Usage: `<PixelBarChart data={payouts} unit={1} size="story" label="Payout per 1,000 streams" />`
	 * Features: a lo-fi horizontal bar chart for terminal screens. Each row is name, bar,
	 * amount in three aligned columns. A bar is whole square blocks, one column per `unit`,
	 * rounded to the nearest block, so the exact figure lives in `display`. When sources
	 * disagree, give `low` and `high`: solid blocks run to the lowest estimate and faint
	 * blocks on to the highest, while `display` carries the middle figure. At most two rows
	 * carry emphasis: `accent` for the subject of the story, `contrast` for what it is
	 * compared with; the rest stay muted so the ranking reads as context. Set in the mono
	 * face at regular weight and in sentence case, as the agent console sets its replies.
	 */

	let { data, unit, blockRows = 2, size = 'screen', label }: PixelBarChartProps = $props();

	const rows = $derived(
		data.map((item) => {
			const solid = Math.max(1, Math.round((item.low ?? item.value) / unit));
			const total = Math.max(solid, Math.round((item.high ?? item.value) / unit));
			return { ...item, solid, faint: total - solid };
		})
	);
</script>

<ol class="pixel-bar-chart" data-size={size} aria-label={label}>
	{#each rows as row (row.label)}
		<li
			class="pixel-bar-row"
			data-emphasis={row.emphasis ?? 'none'}
			style:--pixel-bar-rows={blockRows}
		>
			<span class="pixel-bar-label">{row.label}</span>
			<span class="pixel-bar-track" aria-hidden="true">
				<span class="pixel-bar-blocks" style:--pixel-bar-columns={row.solid}></span>
				{#if row.faint > 0}
					<span class="pixel-bar-blocks is-range" style:--pixel-bar-columns={row.faint}></span>
				{/if}
			</span>
			<span class="pixel-bar-value">{row.display}</span>
		</li>
	{/each}
</ol>

<style>
	.pixel-bar-chart {
		--pixel-bar-block: var(--sp-3);
		--pixel-bar-gap: var(--sp-05);
		--pixel-bar-label-width: 10rem;
		--pixel-bar-value-width: 4.5rem;

		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
		font: var(--fw-regular) var(--fs-md) / var(--lh-snug) var(--font-monospace);
		font-synthesis: none;
	}

	/* An Instagram story is read at arm's length on a phone: larger type, chunkier
	   blocks and far more air between rows. */
	.pixel-bar-chart[data-size='story'] {
		--pixel-bar-block: var(--sp-5);
		--pixel-bar-label-width: 16rem;
		--pixel-bar-value-width: 7.5rem;

		gap: var(--space-7);
		font-size: var(--fs-2xl);
	}

	.pixel-bar-row {
		--pixel-bar-fill: var(--ink-300);
		--pixel-bar-rows: 2;

		display: grid;
		grid-template-columns: var(--pixel-bar-label-width) minmax(0, 1fr) var(--pixel-bar-value-width);
		column-gap: var(--space-5);
		align-items: center;
		color: var(--text-muted);
	}

	.pixel-bar-row[data-emphasis='accent'] {
		--pixel-bar-fill: var(--accent);

		color: var(--accent);
	}

	.pixel-bar-row[data-emphasis='contrast'] {
		--pixel-bar-fill: var(--text-primary);

		color: var(--text-primary);
	}

	.pixel-bar-track {
		display: flex;
		gap: var(--pixel-bar-gap);
		min-width: 0;
	}

	/* One background tile per block, so a bar is drawn as whole squares without a
	   node per block. */
	.pixel-bar-blocks {
		--pixel-bar-columns: 1;

		display: block;
		flex: none;
		width: calc(
			var(--pixel-bar-columns) * (var(--pixel-bar-block) + var(--pixel-bar-gap)) -
				var(--pixel-bar-gap)
		);
		height: calc(
			var(--pixel-bar-rows) * (var(--pixel-bar-block) + var(--pixel-bar-gap)) - var(--pixel-bar-gap)
		);
		background-image: linear-gradient(var(--pixel-bar-fill), var(--pixel-bar-fill));
		background-size: var(--pixel-bar-block) var(--pixel-bar-block);
		background-repeat: space;
	}

	/* The spread between sources: the same blocks, faded, so the eye reads the solid
	   run first and the uncertainty second. */
	.pixel-bar-blocks.is-range {
		opacity: var(--opacity-tertiary);
	}

	.pixel-bar-value {
		text-align: right;
	}
</style>
