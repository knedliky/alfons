<script lang="ts" module>
	export type LampState = 'off' | 'done' | 'motion' | 'blocked';
</script>

<script lang="ts">
	/**
	 * Lamp — the website's indicator lamp (AgentStatusLed) at band size.
	 *
	 * The same parts: a chrome collar seated by --shadow-cap, a glass globe
	 * with --gloss over it, unlit as --led-off, lit with the lens highlight and
	 * --shadow-rail-lamp glowing in the globe's own `color`. Only work in motion
	 * pulses; a done or blocked lamp is steady, because a lamp that pulsed
	 * would be claiming the work is alive.
	 *
	 * The lamp never carries meaning alone: each band that uses it says the
	 * same thing in text beside it.
	 */
	interface Props {
		state: LampState;
		label: string;
	}

	let { state, label }: Props = $props();
</script>

<span class="lamp" data-state={state} role="img" aria-label={label}></span>

<style>
	.lamp {
		position: relative;
		flex: none;
		display: inline-block;
		/* The website lamp's default size: smaller, the glass reads as grey. */
		width: var(--sp-4);
		height: var(--sp-4);
		background-image: var(--cap-chrome);
		border-radius: var(--radius-round);
		box-shadow: var(--shadow-cap);
	}

	.lamp::after {
		content: '';
		position: absolute;
		inset: var(--sp-05);
		background: var(--gloss), var(--led-off);
		border-radius: var(--radius-round);
		box-shadow: var(--shadow-lamp-lens);
	}

	.lamp[data-state='done'] {
		color: var(--band-done);
	}

	.lamp[data-state='motion'] {
		color: var(--band-motion);
	}

	.lamp[data-state='blocked'] {
		color: var(--band-blocked);
	}

	/* --shadow-rail-lamp glows in currentColor, set per state above. */
	.lamp:not([data-state='off'])::after {
		background:
			var(--gloss),
			radial-gradient(
				circle at 38% 30%,
				color-mix(in oklab, currentColor, var(--ink-900) 50%),
				currentColor 72%
			);
		box-shadow: var(--shadow-lamp-lens-lit), var(--shadow-rail-lamp);
	}

	.lamp[data-state='motion']::after {
		animation: lamp-pulse 1.1s var(--ease-machined) infinite;
	}

	@keyframes lamp-pulse {
		50% {
			filter: brightness(0.5);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.lamp[data-state='motion']::after {
			animation: none;
		}
	}
</style>
