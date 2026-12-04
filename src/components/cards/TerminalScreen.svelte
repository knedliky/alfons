<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export interface TerminalScreenProps {
		title?: string;
		subtitle?: string;
		texture?: string;
		size?: 'screen' | 'story';
		label?: string;
		children: Snippet;
	}
</script>

<script lang="ts">
	/**
	 * TerminalScreen
	 * Usage: `<TerminalScreen title="Spotify pays artists 2.3× less than Tidal" subtitle="per 1,000 streams, from …" size="story"><PixelBarChart … /></TerminalScreen>`
	 * Features: the agent console's chassis and sunken screen, stripped to the frame, for
	 * showing content as if on the terminal: a chart, a quote, a figure. No lamp, name,
	 * cursor or composer, and nothing moves, so a still export is the same as the page.
	 * The title is a sentence in the mono face; the subtitle continues it, so it starts
	 * in lower case and carries the unit and the source. `texture` lays a still frame of
	 * the screen's weather or the page ground behind the content, as an image URL.
	 */

	let {
		title,
		subtitle,
		texture,
		size = 'screen',
		label,
		children
	}: TerminalScreenProps = $props();
</script>

<section class="terminal-screen" data-size={size} aria-label={label ?? title}>
	<div class="terminal-glass" style:background-image={texture ? `url('${texture}')` : undefined}>
		{#if title}
			<div class="terminal-heading">
				<h2 class="terminal-title">{title}</h2>
				{#if subtitle}
					<p class="terminal-subtitle">{subtitle}</p>
				{/if}
			</div>
		{/if}
		{@render children()}
	</div>
</section>

<style>
	/* The chassis: one plain plate around the glass, as AgentConsole draws it. */
	.terminal-screen {
		padding: calc(var(--sp-2) + var(--sp-05));
		background-color: var(--surface-card);
		border: 1px solid var(--steel-200);
		border-radius: var(--radius-3);
		box-shadow: var(--shadow-3);
		font: var(--fw-regular) var(--fs-md) / var(--lh-snug) var(--font-monospace);
		font-synthesis: none;
		color: var(--text-primary);
	}

	.terminal-glass {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: var(--space-7);
		padding: var(--space-6);
		background-color: var(--surface-sunken);
		background-size: cover;
		background-position: center;
		border-radius: var(--radius-2);
	}

	.terminal-heading {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	/* Headings elsewhere take the display serif, and the website's site.css forces it on
	   every heading with !important; on the glass everything is mono, so this wins back. */
	.terminal-title {
		margin: 0;
		font: var(--fw-regular) var(--fs-xl) / 1.25 var(--font-monospace);
		font-family: var(--font-monospace) !important;
		color: var(--text-primary);
	}

	.terminal-subtitle {
		margin: 0;
		color: var(--text-secondary);
	}

	/* An Instagram story: the window is the whole subject, so it is large and airy. */
	.terminal-screen[data-size='story'] {
		display: flex;
		flex-direction: column;
		padding: var(--space-5);
		font-size: var(--fs-2xl);
	}

	/* The host sets the window's height (the story frame does); the glass fills it. */
	.terminal-screen[data-size='story'] .terminal-glass {
		flex: 1;
		gap: var(--space-10);
		padding: var(--space-9) var(--sp-12);
	}

	.terminal-screen[data-size='story'] .terminal-title {
		font-size: var(--fs-3xl);
	}

	.terminal-screen[data-size='story'] .terminal-heading {
		gap: var(--space-4);
	}
</style>
