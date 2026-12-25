<script lang="ts">
	/** Run the source many times, with one value changed each time, and plot one reading. */
	import { untrack } from 'svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { labelOf, quantity, say, setQuantity } from '../bench.ts';
	import { sayReading } from './words.ts';
	import Plot from './Plot.svelte';
	import type { LabSession } from './session.svelte.ts';
	const { t } = useLanguage();
	/** The controls whose value is in the source now, by their place in the lab's list. */
	let { session, knobs }: { session: LabSession; knobs: readonly number[] } = $props();
	const RUNS = 33;
	const { page } = untrack(() => session);
	let picked = $state(page.sweep?.knob ?? 0);
	const knob = $derived(knobs.includes(picked) ? picked : knobs[0]!);
	let reading = $state(page.sweep?.reading ?? 0);
	let points = $state.raw<readonly (readonly [number, number])[]>([]);
	let made = $state('');
	let busy = $state(false);

	const chosen = $derived(page.knobs[knob]!);
	const wanted = $derived(page.readings[reading]!);
	const place = (share: number) => {
		const { from, to, scale } = chosen;
		return scale === 'ratio' ? from * (to / from) ** share : from + (to - from) * share;
	};
	/** The curve belongs to one source. After an edit it is out of date. */
	const key = $derived(
		[knob, reading, setQuantity(session.source, chosen.part, chosen.unit, chosen.from)].join('|')
	);
	/* A sweep of a source that has changed is of no use, so it ends with the edit. */
	$effect(() => {
		void key;
		return () => {
			busy = false;
			session.runner.cancelSweep();
		};
	});
	async function sweep(): Promise<void> {
		busy = true;
		const own = key;
		const values = Array.from({ length: RUNS }, (_, i) => place(i / (RUNS - 1)));
		const answers = await session.runner.sweep(
			values.map((value) => setQuantity(session.source, chosen.part, chosen.unit, value)),
			wanted
		);
		if (!answers || own !== key) return;
		busy = false;
		points = values.flatMap((value, i) => {
			const answer = answers[i];
			return answer === undefined || !Number.isFinite(answer) ? [] : [[value, answer] as const];
		});
		made = own;
	}
	const now = $derived(quantity(labelOf(session.source, chosen.part) ?? '', chosen.unit));
</script>

<div class="sweep">
	<form
		onsubmit={(event) => {
			event.preventDefault();
			void sweep();
		}}
	>
		<label>
			{t('Change')}
			<select bind:value={() => knob, (next) => (picked = next)}>
				{#each knobs as index (index)}
					<option value={index}>{page.knobs[index]!.part} ({page.knobs[index]!.unit})</option>
				{/each}
			</select>
		</label>
		<label>
			{t('Read')}
			<select bind:value={reading}>
				{#each page.readings as item, index (index)}
					<option value={index}>{item.name}</option>
				{/each}
			</select>
		</label>
		<button class="btn" disabled={busy || !session.whole}>
			{busy ? t('Running') : t('Run {0} times', [RUNS])}
		</button>
		<p>{t('Each point is a complete run of this source with one number changed.')}</p>
	</form>
	{#if made === key && points.length > 1}
		<Plot
			{points}
			ratio={chosen.scale === 'ratio'}
			xs={(value) => say(value, chosen.unit)}
			ys={(value) => sayReading(value, wanted.unit)}
			mark={now !== undefined && now >= chosen.from && now <= chosen.to ? now : undefined}
			dots
			label={t('{0} against {1}', [wanted.name, chosen.part])}
		/>
	{:else}
		<p class="empty">
			{made === key && made
				? t('No run gave this reading. Choose another one.')
				: t('Run the sweep to draw the curve.')}
		</p>
	{/if}
</div>

<style>
	.sweep {
		display: grid;
		grid-template-columns: 205px minmax(0, 1fr);
		gap: 12px;
		block-size: 100%;
		padding: 8px 12px;
		overflow: auto;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	label {
		display: grid;
		gap: 2px;
		font-size: 0.8125rem;
	}
	select {
		min-block-size: 28px;
		padding: 2px 6px;
		border: 1px solid var(--line-strong);
		border-radius: 4px;
		background: var(--bg);
		color: var(--ink);
		font: inherit;
	}
	.btn {
		justify-content: center;
	}
	p {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}
	.empty {
		place-self: center;
	}
	@media (max-width: 860px) {
		.sweep {
			grid-template-columns: minmax(0, 1fr);
		}
		select {
			min-block-size: 40px;
		}
	}
</style>
