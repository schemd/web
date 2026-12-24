<script lang="ts">
	/** The whole state of the register after the gate under the cursor. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import { netStyle } from '#lib/continuity/nets.ts';
	import type { LabSession } from './session.svelte.ts';
	const { t } = useLanguage();
	let { session, onshot }: { session: LabSession; onshot: () => void } = $props();

	const quantum = $derived(session.run.quantum);
	const terms = $derived.by(() => {
		const state = quantum?.states[Math.min(session.moment, (quantum?.states.length ?? 1) - 1)];
		if (!state || !quantum) return [];
		const n = quantum.qubits.length;
		const all = Array.from({ length: 1 << n }, (_, i) => {
			const [re, im] = [state[2 * i]!, state[2 * i + 1]!];
			return {
				bits: i.toString(2).padStart(n, '0'),
				chance: re * re + im * im,
				phase: Math.atan2(im, re)
			};
		});
		/* A register of five qubits has 32 terms, most of them empty. */
		return n > 3 ? all.filter((term) => term.chance > 5e-4) : all;
	});
	const spheres = $derived(
		quantum?.bloch[Math.min(session.moment, quantum.bloch.length - 1)]?.map(([x, y, z], i) => ({
			name: quantum.qubits[i]!,
			net: session.nets.find((net) => net.name === quantum.qubits[i]),
			x,
			y,
			z,
			length: Math.hypot(x, y, z)
		})) ?? []
	);
	const degrees = (angle: number) => Math.round((angle * 180) / Math.PI) || 0;
	const percent = (value: number) => Number((value * 100).toFixed(1)) + ' %';
</script>

<div class="state">
	<section>
		<h3>{t('Amplitudes')}</h3>
		<ul class="terms">
			{#each terms as term (term.bits)}
				<li>
					<code>|{term.bits}⟩</code>
					<span class="bar"><i style:inline-size={term.chance * 100 + '%'}></i></span>
					<svg viewBox="-10 -10 20 20" aria-hidden="true" class:none={term.chance < 5e-4}>
						<circle r="8.5" />
						<path d="M0 0L{8.5 * Math.cos(term.phase)} {-8.5 * Math.sin(term.phase)}" />
					</svg>
					<span class="figures">
						{percent(term.chance)}{term.chance > 5e-4 ? ', ' + degrees(term.phase) + '°' : ''}
					</span>
				</li>
			{/each}
		</ul>
	</section>
	<section>
		<h3>{t('Each qubit on its own')}</h3>
		<ul class="spheres">
			{#each spheres as qubit (qubit.name)}
				<li style={qubit.net ? netStyle(qubit.net) : ''}>
					<svg viewBox="-32 -32 64 64" aria-hidden="true">
						<circle r="26" />
						<ellipse rx="26" ry="8" />
						<path
							class="arrow"
							d="M0 0L{(26 * qubit.x - 11 * qubit.y).toFixed(1)} {(
								-26 * qubit.z +
								7 * qubit.y
							).toFixed(1)}"
						/>
						<circle
							class="tip"
							cx={26 * qubit.x - 11 * qubit.y}
							cy={-26 * qubit.z + 7 * qubit.y}
							r="4"
						/>
					</svg>
					<b>{qubit.name}</b>
					<span>
						{qubit.length < 0.02 ? t('no direction') : t('length {0}', [qubit.length.toFixed(2)])}
					</span>
				</li>
			{/each}
		</ul>
	</section>
	<section>
		<h3>{t('Measured results')}</h3>
		{#if quantum?.results.length}
			<p>{quantum.measured.join(', ')}</p>
			<ul class="terms results">
				{#each quantum.results.filter((item) => item.probability > 5e-4) as item (item.bits)}
					<li class:shot={item.bits === quantum.shot}>
						<code>{item.bits}</code>
						<span class="bar"><i style:inline-size={item.probability * 100 + '%'}></i></span>
						<span class="figures">{percent(item.probability)}</span>
					</li>
				{/each}
			</ul>
			<button type="button" class="btn" onclick={onshot}>{t('Take another shot')}</button>
		{:else}
			<p>{t('This circuit measures nothing yet.')}</p>
		{/if}
	</section>
</div>

<style>
	.state {
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(0, max-content) minmax(0, 1fr);
		gap: 24px;
		block-size: 100%;
		padding: 10px 14px;
		overflow: auto;
	}
	h3 {
		margin: 0 0 6px;
		font-size: 0.8125rem;
	}
	p {
		margin: 0 0 6px;
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.terms li {
		display: grid;
		grid-template-columns: auto minmax(2rem, 1fr) 18px 5.6rem;
		align-items: center;
		gap: 8px;
		min-block-size: 23px;
		font: 0.75rem var(--font-mono);
	}
	.results li {
		grid-template-columns: auto minmax(2rem, 1fr) 4rem;
		padding-inline: 4px;
	}
	.results li.shot {
		box-shadow: inset 3px 0 var(--mark);
		background: color-mix(in srgb, var(--mark) 12%, transparent);
	}
	.bar {
		block-size: 9px;
		background: var(--wash);
	}
	i {
		display: block;
		block-size: 100%;
		background: var(--accent);
	}
	.figures {
		text-align: end;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	svg {
		inline-size: 18px;
		block-size: 18px;
	}
	svg.none {
		opacity: 0;
	}
	circle,
	ellipse,
	path {
		fill: none;
		stroke: var(--line-strong);
	}
	.terms path {
		stroke: var(--ink);
		stroke-width: 2;
	}
	.spheres {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 0;
		max-inline-size: 390px;
	}
	.spheres li {
		display: grid;
		justify-items: center;
		inline-size: 77px;
		font-size: 0.75rem;
	}
	.spheres svg {
		inline-size: 66px;
		block-size: 66px;
	}
	.arrow {
		stroke: var(--net);
		stroke-width: 3;
	}
	.tip {
		fill: var(--net);
		stroke: none;
	}
	.spheres b {
		font-family: var(--font-mono);
	}
	.spheres span {
		color: var(--ink-mute);
		white-space: nowrap;
	}
	.btn {
		margin-block-start: 8px;
	}
	@media (max-width: 860px) {
		.state {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
