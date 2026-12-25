<script lang="ts">
	/** Every chosen net against time. Nets that share a lane also share its scale. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import { netStyle, type TracedNet } from '#lib/continuity/nets.ts';
	import { say } from '../bench.ts';
	import { valuesOf } from '../readings.ts';
	import type { LabSession } from './session.svelte.ts';
	const { t } = useLanguage();
	let { session }: { session: LabSession } = $props();

	const run = $derived(session.run);
	const digital = $derived(run.engine !== 'circuit');
	let full = $state(760);
	let room = $state(240);
	/** Room at the right for the scale of each lane. */
	const EDGE = 62;
	const width = $derived(Math.max(80, full - (digital ? 0 : EDGE)));

	interface Lane {
		readonly nets: readonly TracedNet[];
		readonly bus?: string;
		/** A current through a part, or a flag of a machine: a trace that belongs to no net. */
		readonly own?: { readonly name: string; readonly values: Float32Array; readonly unit: string };
	}
	const lanes = $derived.by((): Lane[] => {
		const chosen = session.page.lanes.flatMap((entry): Lane[] => {
			if (entry.startsWith('bus ')) {
				const name = entry.slice(4);
				return session.lab.buses.some((bus) => bus.name === name) ? [{ nets: [], bus: name }] : [];
			}
			const [kind, name = ''] = entry.split(' ');
			if (kind === 'current' || kind === 'flag') {
				const values = kind === 'flag' ? run.flags?.[name] : run.currents[name];
				return values
					? [{ nets: [], own: { name, values, unit: kind === 'flag' ? '' : 'A' } }]
					: [];
			}
			const nets = entry
				.split(' ')
				.flatMap((name) => session.nets.find((net) => net.name === name) ?? []);
			return nets.length ? [{ nets }] : [];
		});
		/* A source without chosen lanes shows its first nets. */
		if (!session.page.lanes.length)
			chosen.push(
				...session.nets
					.filter((net) => net.colour !== 0)
					.slice(0, 8)
					.map((net) => ({ nets: [net] }))
			);
		/* The followed net always has a lane, even when the lab did not choose one for it. */
		const followed = session.follow.net;
		if (followed && followed.colour !== 0 && !chosen.some((lane) => lane.nets.includes(followed)))
			chosen.unshift({ nets: [followed] });
		return chosen;
	});
	/**
	 * Few lanes grow into the free space, so that a small circuit has large traces. Nets that share
	 * a lane each keep a label that is large enough to press.
	 */
	const heights = $derived.by(() => {
		const least = lanes.map((lane) => Math.max(38, 25 * lane.nets.length));
		const spare = room - 20 - least.reduce((sum, height) => sum + height, 0);
		const more = Math.max(0, spare / Math.max(1, lanes.length));
		return least.map((height) => Math.round(Math.max(height, Math.min(104, height + more))));
	});
	const tops = $derived(
		heights.map((_, index) => heights.slice(0, index).reduce((sum, height) => sum + height, 0))
	);
	const deep = $derived((tops.at(-1) ?? 0) + (heights.at(-1) ?? 0));
	const x = (time: number) => ((time - session.from) / (session.to - session.from || 1)) * width;
	const reach = $derived([
		Math.max(0, session.momentAt(session.from) - 1),
		Math.min(run.at.length - 1, session.momentAt(session.to) + 1)
	] as const);

	function limits(columns: readonly (Float32Array | undefined)[]): readonly [number, number] {
		if (digital) return [0, 1];
		let [low, high] = [Infinity, -Infinity];
		for (const values of columns) {
			if (!values) continue;
			for (let i = 0; i < values.length; i += 1) {
				low = Math.min(low, values[i]!);
				high = Math.max(high, values[i]!);
			}
		}
		if (!(high > low)) return [low - 0.5, high + 0.5];
		return [low, high];
	}
	/** A line through every pixel column, from the lowest to the highest value in it. */
	function trace(
		values: Float32Array,
		[low, high]: readonly [number, number],
		height: number
	): string {
		const y = (value: number) => height - 6 - ((value - low) / (high - low)) * (height - 12);
		const [first, last] = reach;
		let d = '';
		if (digital) {
			for (let i = first; i <= last; i += 1) {
				const value = values[i]! === 2 ? 0.5 : values[i]!;
				d += (d ? 'H' : 'M') + x(run.at[i]!).toFixed(1) + (d ? 'V' : ' ') + y(value).toFixed(1);
			}
			return d;
		}
		if (last - first < width * 2) {
			for (let i = first; i <= last; i += 1)
				d += (d ? 'L' : 'M') + x(run.at[i]!).toFixed(1) + ' ' + y(values[i]!).toFixed(1);
			return d;
		}
		const each = (last - first) / width;
		for (let column = 0; column < width; column += 1) {
			let [least, most] = [Infinity, -Infinity];
			const stop = Math.min(last, first + (column + 1) * each);
			for (let i = Math.floor(first + column * each); i <= stop; i += 1) {
				least = Math.min(least, values[i]!);
				most = Math.max(most, values[i]!);
			}
			d += `${d ? 'L' : 'M'}${column} ${y(most).toFixed(1)}L${column} ${y(least).toFixed(1)}`;
		}
		return d;
	}
	/** Stretches over which a group of bits spells one number. */
	function words(name: string) {
		const nets = session.lab.buses.find((bus) => bus.name === name)!.nets;
		const columns = nets.flatMap((net) => valuesOf(run, net) ?? []);
		/* With a bit missing the others would spell another number. */
		if (columns.length < nets.length) return [];
		const found: { from: number; to: number; text: string }[] = [];
		const [first, last] = reach;
		for (let i = first; i <= last; i += 1) {
			let value = 0;
			for (const column of columns) {
				const raw = column[i]!;
				value =
					raw === 2 && run.engine !== 'circuit'
						? NaN
						: value * 2 + (run.engine === 'circuit' ? Number(raw > 2.5) : raw);
			}
			const text = Number.isNaN(value) ? '?' : String(value);
			const end = x(run.at[Math.min(i + 1, run.at.length - 1)]!);
			const before = found.at(-1);
			if (before?.text === text) before.to = end;
			else found.push({ from: x(run.at[i]!), to: end, text });
		}
		return found;
	}
	const letter = (value: number | undefined) =>
		value === undefined
			? '?'
			: value > 32 && value < 127 && value > 15
				? String.fromCharCode(value)
				: '';
	/** A time label needs about 80 px, so a phone shows fewer. */
	const marks = $derived(Math.min(5, Math.max(2, Math.floor(width / 80))));
	const ticks = $derived(
		Array.from(
			{ length: marks },
			(_, i) => session.from + ((i + 0.5) / marks) * (session.to - session.from)
		)
	);
	let grid = $state<HTMLElement>();
	function scrub(event: PointerEvent): void {
		if (event.button) return;
		session.playing = false;
		const place = (next: PointerEvent) => {
			const box = grid!.getBoundingClientRect();
			const share = Math.min(1, Math.max(0, (next.clientX - box.left) / width));
			session.seek(session.from + share * (session.to - session.from));
		};
		place(event);
		const end = () => {
			removeEventListener('pointermove', place);
			removeEventListener('pointerup', end);
		};
		addEventListener('pointermove', place);
		addEventListener('pointerup', end);
	}
</script>

<div class="traces" data-lanes bind:clientHeight={room}>
	<ul class="names">
		{#each lanes as lane, index (index)}
			<li style:block-size="{heights[index]}px">
				{#if lane.bus}
					{@const value = session.live ? session.bus(lane.bus) : undefined}
					<p class="bus">
						<b>{lane.bus}</b>
						<span>
							{value ?? ''}{lane.bus.length > 3 && letter(value) ? ' "' + letter(value) + '"' : ''}
						</span>
					</p>
				{/if}
				{#if lane.own}
					<p class="bus">
						<b>{lane.own.unit ? t('current in {0}', [lane.own.name]) : lane.own.name}</b>
						<span>
							{session.live ? say(lane.own.values[session.moment] ?? 0, lane.own.unit) : ''}
						</span>
					</p>
				{/if}
				{#each lane.nets as net (net.key)}
					<button
						type="button"
						style={netStyle(net)}
						class:on={session.follow.active.includes(net.key)}
						aria-pressed={session.follow.followed === net.key}
						data-lane={net.key}
						onclick={() => session.follow.toggle(net.key)}
						onpointerenter={() => (session.follow.hovered = net.key)}
						onpointerleave={() => (session.follow.hovered = '')}
					>
						<b>{net.name}</b><span>{session.say(net)}</span>
					</button>
				{/each}
			</li>
		{/each}
		{#if session.live}<li class="when">{t('At {0}', [say(session.now, 's')])}</li>{/if}
	</ul>
	<!-- The slider above moves the same cursor from a keyboard. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="grid" bind:this={grid} bind:clientWidth={full} onpointerdown={scrub}>
		{#if session.live && run.at.length > 1}
			<svg
				viewBox="0 0 {full} {deep + 18}"
				style:block-size="{deep + 18}px"
				role="img"
				aria-label={t('Traces of {0} over time', [
					lanes
						.map(
							(lane) => lane.bus ?? lane.own?.name ?? lane.nets.map((net) => net.name).join(', ')
						)
						.join(', ')
				])}
			>
				{#each ticks as tick (tick)}
					<path class="tick" d="M{x(tick)} 0V{deep}" />
					<text x={x(tick)} y={deep + 13}>{say(tick, 's')}</text>
				{/each}
				{#each lanes as lane, index (index)}
					{@const height = heights[index]!}
					<g transform="translate(0 {tops[index]})">
						<path class="floor" d="M0 {height}H{full}" />
						{#if lane.bus}
							{#each words(lane.bus) as word, wordIndex (wordIndex)}
								{#if word.to - word.from > 1}
									<rect x={word.from} y="10" width={word.to - word.from} height={height - 20} />
									{#if word.to - word.from > word.text.length * 8 + 4}
										<text
											class="word"
											x={(Math.max(0, word.from) + Math.min(width, word.to)) / 2}
											y={height / 2 + 4.5}
										>
											{word.text}
										</text>
									{/if}
								{/if}
							{/each}
						{:else}
							{@const range = limits(
								lane.own ? [lane.own.values] : lane.nets.map((net) => run.values[net.id])
							)}
							{#if lane.own}<path class="line own" d={trace(lane.own.values, range, height)} />{/if}
							{#each lane.nets as net (net.key)}
								{@const values = run.values[net.id]}
								{#if values}
									<path
										class="line"
										class:on={session.follow.active.includes(net.key)}
										style={netStyle(net)}
										d={trace(values, range, height)}
									/>
								{/if}
							{/each}
							{#if !digital}
								<text class="range" x={full - 6} y="14">
									{say(range[1], lane.own?.unit ?? 'V')}
								</text>
								<text class="range" x={full - 6} y={height - 6}>
									{say(range[0], lane.own?.unit ?? 'V')}
								</text>
							{/if}
						{/if}
					</g>
				{/each}
				<path class="cursor" d="M{x(session.now)} 0V{deep}" />
			</svg>
		{/if}
	</div>
</div>

<style>
	.traces {
		display: grid;
		grid-template-columns: 168px minmax(0, 1fr);
		block-size: 100%;
		min-block-size: 0;
		overflow: hidden auto;
	}
	.names {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-direction: column;
		justify-content: center;
		border-block-end: 1px solid var(--line);
	}
	.when {
		block-size: 18px;
		padding-inline-start: 12px;
		border: 0;
		color: var(--ink-mute);
		font: 0.6875rem/18px var(--font-mono);
	}
	button,
	.bus {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		margin: 0;
		padding: 0 10px 0 8px;
		border-inline-start: 4px solid var(--net);
		font: 0.75rem/15px var(--font-mono);
		font-variant-numeric: tabular-nums;
		text-align: start;
	}
	.bus {
		flex-wrap: wrap;
		border-color: var(--line-strong);
	}
	button {
		flex: 1;
		align-items: center;
		min-block-size: 24px;
	}
	button:hover,
	button.on {
		background: color-mix(in srgb, var(--net) 13%, transparent);
	}
	button span,
	.bus span {
		color: var(--ink);
		white-space: nowrap;
	}
	button b {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.grid {
		cursor: ew-resize;
		touch-action: pan-y;
	}
	svg {
		display: block;
		inline-size: 100%;
		max-inline-size: none;
	}
	path {
		fill: none;
	}
	.tick {
		stroke: var(--line);
	}
	.floor {
		stroke: var(--line);
	}
	.line {
		stroke: var(--net);
		stroke-width: 1.6;
		stroke-linejoin: round;
	}
	.line.own {
		stroke: var(--ink);
	}
	.line.on {
		stroke-width: 2.6;
	}
	rect {
		fill: var(--wash);
		stroke: var(--line-strong);
	}
	text {
		fill: var(--ink-mute);
		font: 0.6875rem var(--font-mono);
		text-anchor: middle;
	}
	.word {
		fill: var(--ink);
		font-size: 0.8125rem;
	}
	.range {
		text-anchor: end;
	}
	.cursor {
		stroke: var(--mark);
		stroke-width: 2;
	}
	@media (max-width: 620px) {
		.traces {
			grid-template-columns: 118px minmax(0, 1fr);
		}
	}
</style>
