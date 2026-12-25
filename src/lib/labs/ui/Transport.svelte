<script lang="ts">
	/** One cursor for the whole lab: the source, the drawing and the traces all follow it. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import { say } from '../bench.ts';
	import type { LabSession } from './session.svelte.ts';
	const { t } = useLanguage();
	let { session, online }: { session: LabSession; online: (line: number) => void } = $props();

	/** The visible stretch takes this long to play. */
	const SECONDS = 9;
	const steps = $derived(session.run.unit === 'step');
	const label = $derived(
		steps
			? session.moment
				? t('Gate {0} of {1}: {2}', [
						session.moment,
						session.run.at.length - 1,
						session.run.steps?.[session.moment] ?? ''
					])
				: t('Before the first gate')
			: say(session.now, 's', 4)
	);
	$effect(() => {
		if (!session.playing) return;
		let last = performance.now();
		let time = session.now >= session.to ? session.from : session.now;
		let frame = requestAnimationFrame(function move(now) {
			const span = session.to - session.from;
			time += ((now - last) / 1000 / (steps ? Math.max(3, span * 0.7) : SECONDS)) * span;
			last = now;
			if (time >= session.to) {
				session.seek(session.to);
				session.playing = false;
				return;
			}
			session.moment = session.momentAt(time);
			frame = requestAnimationFrame(move);
		});
		return () => cancelAnimationFrame(frame);
	});
	const eventLine = $derived(
		session.lab.parts.find((part) => part.id === session.event?.part)?.line
	);
	const share = $derived(((session.now - session.from) / (session.to - session.from || 1)) * 1000);
</script>

<div class="transport">
	<div class="keys" role="group" aria-label={t('Time')}>
		<button
			type="button"
			aria-label={steps ? t('Previous gate') : t('Previous event')}
			disabled={!session.live}
			onclick={() => session.step(-1)}
		>
			<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11 3 5 8l6 5zM3 3h1.6v10H3z" /></svg>
		</button>
		<button
			type="button"
			class="play"
			disabled={!session.live}
			onclick={() => (session.playing = !session.playing)}
		>
			{session.playing ? t('Pause') : t('Play')}
		</button>
		<button
			type="button"
			aria-label={steps ? t('Next gate') : t('Next event')}
			disabled={!session.live}
			onclick={() => session.step(1)}
		>
			<svg viewBox="0 0 16 16" aria-hidden="true">
				<path d="m5 3 6 5-6 5zM11.4 3H13v10h-1.6z" />
			</svg>
		</button>
	</div>
	<input
		type="range"
		min="0"
		max="1000"
		step={steps ? 1000 / Math.max(1, session.to - session.from) : 1}
		value={share}
		aria-label={t('Time cursor')}
		aria-valuetext={label}
		disabled={!session.live}
		oninput={(event) => {
			session.playing = false;
			session.seek(
				session.from + (Number(event.currentTarget.value) / 1000) * (session.to - session.from)
			);
		}}
	/>
	<output>{session.live ? label : ''}</output>
	{#if !steps}
		<div class="keys" role="group" aria-label={t('Stretch of time shown')}>
			<button type="button" aria-label={t('Show more time')} onclick={() => session.zoom(2)}>
				−
			</button>
			<button type="button" aria-label={t('Show less time')} onclick={() => session.zoom(0.5)}>
				+
			</button>
			<button
				type="button"
				onclick={() => {
					session.from = 0;
					session.to = session.end;
				}}
			>
				{t('All')}
			</button>
		</div>
		<p>
			{#if session.event && session.live}
				{#if eventLine}
					<button type="button" class="event" onclick={() => online(eventLine)}>
						{t(session.event.says, [session.event.part])}
					</button>
				{:else}{t(session.event.says, [session.event.part])}{/if}
			{/if}
		</p>
	{/if}
</div>

<style>
	.transport {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 5px 10px;
		min-block-size: 42px;
	}
	.keys {
		display: flex;
		flex: none;
	}
	button {
		min-block-size: 30px;
		min-inline-size: 30px;
		padding: 2px 8px;
		border-radius: 4px;
		font-size: 0.8125rem;
		color: var(--ink);
	}
	button:hover:not(:disabled) {
		background: var(--wash);
	}
	button:disabled {
		color: var(--ink-mute);
	}
	.play {
		min-inline-size: 4.6rem;
		background: var(--accent);
		color: var(--accent-ink);
		font-weight: 600;
	}
	.play:hover:not(:disabled) {
		background: var(--accent);
	}
	.play:disabled {
		background: var(--wash);
	}
	svg {
		inline-size: 14px;
		block-size: 14px;
		fill: currentColor;
		vertical-align: -2px;
	}
	input {
		flex: 1 2 5rem;
		min-inline-size: 4.5rem;
		/* The smallest target that WCAG 2.5.8 accepts. The track inside stays thin. */
		min-block-size: 24px;
		accent-color: var(--accent);
	}
	output {
		flex: none;
		min-inline-size: 4.4rem;
		font: 600 0.8125rem var(--font-mono);
		font-variant-numeric: tabular-nums;
	}
	p {
		flex: 0 1 auto;
		max-inline-size: 17rem;
		margin: 0;
		overflow: hidden;
		font-size: 0.8125rem;
		color: var(--ink-mute);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.event {
		max-inline-size: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		text-decoration: underline;
		text-decoration-color: var(--line-strong);
		text-underline-offset: 3px;
	}
	@media (max-width: 1240px) and (min-width: 861px) {
		p {
			display: none;
		}
	}
	@media (max-width: 860px) {
		.transport {
			flex-wrap: wrap;
		}
		button {
			min-block-size: 40px;
			min-inline-size: 40px;
		}
		p {
			flex: 1 1 100%;
		}
	}
</style>
