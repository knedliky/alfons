<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PixelBarChart from '../../components/stats/PixelBarChart.svelte';
	import TerminalScreen from '../../components/cards/TerminalScreen.svelte';

	/*
	 * Payout per 1,000 streams to the recording owner, December 2026 research.
	 * `value` is the median of three independent royalty-statement datasets; `low` and
	 * `high` are the lowest and highest of them:
	 *   - Duetti Music Economics Report (2024, independent artists, report.duetti.co)
	 *   - Dynamoi royalty data (Sep 2025 to Aug 2026, distributor statements, all tiers)
	 *   - Benn Jordan's own statements (2024, one artist owning 100% of his rights)
	 * Company disclosures on a different basis are left out: Qobuz's audited $18.73 and
	 * Apple's 2020 $10 both include publishing. The widely recycled $12.84 for Tidal and
	 * $4.02 for Amazon trace to one label's 2017-18 statements and are out of date.
	 */
	const payouts = [
		{ label: 'Qobuz', value: 14.86, low: 13.6, high: 16.11, display: '$14.86' },
		{ label: 'Amazon Music', value: 8.8, low: 8.08, high: 9.6, display: '$8.80' },
		{
			label: 'Tidal',
			value: 7.68,
			low: 6.8,
			high: 7.8,
			display: '$7.68',
			emphasis: 'accent' as const
		},
		{ label: 'Apple Music', value: 6.12, low: 6.1, high: 6.2, display: '$6.12' },
		{ label: 'Deezer', value: 4.8, low: 3.42, high: 7.0, display: '$4.80' },
		{ label: 'YouTube', value: 4.8, low: 2.7, high: 7.01, display: '$4.80' },
		{
			label: 'Spotify',
			value: 3.0,
			low: 2.9,
			high: 3.68,
			display: '$3.00',
			emphasis: 'contrast' as const
		},
		{ label: 'Pandora', value: 2.95, low: 2.7, high: 3.2, display: '$2.95' }
	];

	const subtitle =
		'per 1,000 streams: median of Duetti, Dynamoi and Benn Jordan royalty data, ' +
		'2024–26; faint blocks show the range';

	const { Story } = defineMeta({
		title: 'Stats/PixelBarChart',
		component: PixelBarChart,
		tags: ['autodocs'],
		parameters: {
			docs: {
				description: {
					component:
						'A lo-fi bar chart for terminal screens, first made for an Instagram story ' +
						'(December 2026). The rules it was refined to: name, bar and amount in three ' +
						'aligned columns; whole square blocks, rounded, with the exact figure in the ' +
						'amount column, and faint blocks for the spread when sources disagree; one accent row for the subject and one contrast row for the ' +
						'comparison, everything else muted; mono at regular weight in sentence case, ' +
						'never capitals; a title that states the takeaway and a lower-case subtitle ' +
						'that continues it with the unit and the source; nothing animated. Every ' +
						'figure is checked against several independent datasets on the same basis before it is drawn.'
				}
			}
		},
		argTypes: {
			size: { control: { type: 'select' }, options: ['screen', 'story'] },
			unit: { control: { type: 'number' } },
			blockRows: { control: { type: 'number' } }
		}
	});
</script>

<Story name="Default" asChild>
	<TerminalScreen title="Spotify pays artists 2.3× less than Tidal" {subtitle}>
		<PixelBarChart data={payouts} unit={1} label="Payout per 1,000 streams by platform" />
	</TerminalScreen>
</Story>

<!-- The full 1080 × 1920 story. The window spans 984 × 1400 and sits 260px from the top
     and the bottom, clear of Instagram's profile bar and reply field. The ground around
     it is the page ground, kept faint; in production a still frame of the website's
     contour ground and of the screen's weather were laid in as images. -->
<Story name="Instagram story" asChild parameters={{ layout: 'fullscreen' }}>
	<div class="story-frame">
		<TerminalScreen size="story" title="Spotify pays artists 2.3× less than Tidal" {subtitle}>
			<PixelBarChart
				data={payouts}
				unit={1}
				size="story"
				label="Payout per 1,000 streams by platform"
			/>
		</TerminalScreen>
	</div>
</Story>

<style>
	/* The Instagram story format itself: 1080 x 1920, with the window 260px from the
	   top and the bottom, clear of the profile bar and the reply field. These are the
	   platform's numbers, not the system's, so they stay literal. */
	.story-frame {
		display: flex;
		align-items: stretch;
		justify-content: center;
		width: 1080px;
		height: 1920px;
		padding: 260px var(--sp-12);
		box-sizing: border-box;
		background-color: var(--bench-bg);
		background-image: var(--bench-rake);
	}

	.story-frame > :global(*) {
		flex: 1;
	}
</style>
