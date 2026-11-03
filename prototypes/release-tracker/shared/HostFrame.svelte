<script lang="ts">
	/**
	 * HostFrame — a stand-in for Claude Desktop around the band.
	 *
	 * The app, not the mod, draws the card the band sits in, the prompt below
	 * it, the typeface and the neutral text colours. This frame imitates them so
	 * the band can be judged where it will live. Its --host-* values are the
	 * only literal colours in the round: they describe the app, measured from
	 * Simon's screenshot of 2026-11-03, and are not part of the design.
	 *
	 * The band's signal roles (--band-*) are set here too, from Alfons tokens
	 * only, once per colour mode. Alfons is dark-only, so the light forms are
	 * the same hues mixed toward --foundry-black for legible text on a pale
	 * card (see BRIEF.md, "Where the two languages pulled apart").
	 */
	import type { Snippet } from 'svelte';
	import type { ColourMode } from './release.ts';

	interface Props {
		mode: ColourMode;
		children: Snippet;
	}

	let { mode, children }: Props = $props();
</script>

<div class="host" data-mode={mode}>
	<div class="band-card">
		{@render children()}
	</div>
	<div class="prompt" aria-hidden="true">Reply…</div>
</div>

<style>
	.host {
		/* The band's real width: the card in Simon's screenshot. */
		--host-band-width: 840px;
		--host-font: -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif;
		--host-font-size: 14px;
		--host-line-height: 20px;
		--host-card-radius: 12px;

		width: var(--host-band-width);
		padding: var(--space-3);
		border-radius: var(--host-card-radius);
		background: var(--host-page);
		font-family: var(--host-font);
		font-size: var(--host-font-size);
		line-height: var(--host-line-height);
		color: var(--host-text);
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		box-sizing: border-box;
	}

	.host[data-mode='dark'] {
		--host-page: #1f1e1d;
		--host-card: #2b2a28;
		--host-field: #30302e;
		--host-field-edge: rgba(255, 255, 255, 0.08);
		--host-text: #e8e6df;
		--host-dim: #9b9890;

		--band-done: var(--toolbox-olive);
		--band-motion: var(--brass-amber);
		--band-blocked: var(--girder-red);
		--band-done-text: color-mix(in oklab, var(--toolbox-olive), var(--ink-900) 30%);
		--band-motion-text: var(--brass-amber);
		--band-blocked-text: color-mix(in oklab, var(--girder-red), var(--ink-900) 20%);
	}

	.host[data-mode='light'] {
		--host-page: #faf9f5;
		--host-card: #f0eee6;
		--host-field: #ffffff;
		--host-field-edge: rgba(0, 0, 0, 0.1);
		--host-text: #2a2925;
		--host-dim: #75736c;

		--band-done: var(--toolbox-olive);
		--band-motion: var(--brass-amber);
		--band-blocked: var(--girder-red);
		--band-done-text: color-mix(in oklab, var(--toolbox-olive), var(--foundry-black) 25%);
		--band-motion-text: color-mix(in oklab, var(--brass-amber), var(--foundry-black) 40%);
		--band-blocked-text: color-mix(in oklab, var(--girder-red), var(--foundry-black) 15%);
	}

	.band-card {
		padding: var(--space-3) var(--space-4);
		border-radius: var(--host-card-radius);
		background: var(--host-card);
	}

	.prompt {
		padding: var(--space-3) var(--space-4);
		border-radius: var(--host-card-radius);
		background: var(--host-field);
		box-shadow: inset 0 0 0 1px var(--host-field-edge);
		color: var(--host-dim);
	}
</style>
