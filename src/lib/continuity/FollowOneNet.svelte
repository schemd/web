<script lang="ts">
	/** One recorded circuit in four forms, with a net followed through all of them. */
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Cables from './Cables.svelte';
	import NetStrip from './NetStrip.svelte';
	import { lineOffset, linesByNet, netMarks, netStyle, type TracedNet } from './nets.ts';
	import { paintNets } from './paint.ts';
	const { t } = useLanguage();

	export interface FollowDemo {
		readonly source: string;
		readonly svg: string;
		readonly wires: readonly { readonly line: number; readonly d: string }[];
		readonly nets: readonly TracedNet[];
		readonly deck: string;
		/** SPICE node name to net key. */
		readonly nodes: readonly (readonly [string, string])[];
		readonly json: string;
	}
	let { demo }: { demo: FollowDemo } = $props();

	let root = $state<HTMLElement>();
	let paper = $state<HTMLElement>();
	let picked = $state<string>();
	let hovered = $state('');
	const followed = $derived(
		picked ?? (demo.nets.find((net) => net.name === 'vout') ?? demo.nets[0])?.key ?? ''
	);
	const net = $derived(demo.nets.find((item) => item.key === followed));
	/* Pointing at the net you follow is one net, not two. */
	const active = $derived([...new Set([followed, hovered])].filter(Boolean));
	const lines = $derived({
		source: linesByNet(demo.source, demo.nets),
		deck: linesByNet(demo.deck, demo.nets, new Map(demo.nodes)),
		json: linesByNet(demo.json, demo.nets)
	});
	const netAt = (map: ReadonlyMap<string, readonly number[]>, line: number | undefined) =>
		line === undefined
			? ''
			: (demo.nets.find((item) => map.get(item.key)?.includes(line))?.key ?? '');
	$effect(() => {
		const svg = paper?.querySelector('svg');
		if (svg) return paintNets(svg, demo.nets, active, active, demo.wires);
	});
	function onDrawing(event: PointerEvent | MouseEvent, choose: boolean) {
		const line = Number(
			(event.target as Element).closest('[data-wire-source]')?.getAttribute('data-source-line')
		);
		const key = demo.nets.find((item) => item.lines.includes(line))?.key ?? '';
		hovered = key;
		if (choose && key) picked = key;
	}
</script>

{#snippet text(id: 'source' | 'deck' | 'json', value: string, label: string)}
	<CodeEditor
		readonly
		compact
		fit={id !== 'json'}
		language={id === 'source' ? 'schemd' : id === 'deck' ? 'spice' : 'json'}
		{value}
		ariaLabel={label}
		lineNets={netMarks(lines[id], demo.nets, active)}
		reveal={id === 'json' ? lineOffset(value, lines[id].get(followed)?.[0]) : undefined}
		ontrace={(line) => (hovered = netAt(lines[id], line))}
		onpick={(line) => {
			const key = netAt(lines[id], line);
			if (key) picked = key;
		}}
	/>
{/snippet}

<div class="follow" bind:this={root}>
	<section class="pane source" data-cable-side="left" data-cable-text="source">
		<h2>{t('What you write')}</h2>
		{@render text('source', demo.source, 'schemd source of a voltage divider')}
	</section>
	<div class="nets">
		<NetStrip nets={demo.nets} {followed} bind:hovered onfollow={(key) => (picked = key)} />
	</div>
	<section class="pane drawing" data-cable-side="drawing">
		<h2>{t('Drawing')}</h2>
		<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
		<div
			class="paper quiet-ink"
			bind:this={paper}
			onpointerover={(event) => onDrawing(event, false)}
			onpointerleave={() => (hovered = '')}
			onclick={(event) => onDrawing(event, true)}
		>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiled from the recorded example at build time -->
			{@html demo.svg}
		</div>
		<p style={net ? netStyle(net) : undefined}>
			{#if net}<i></i><strong>{net.name}</strong>
				{t('joins')}
				<code>{net.pins.join(', ')}</code>{:else}{t(
					'Choose a net or a wire to follow it through every pane.'
				)}{/if}
		</p>
	</section>
	<div class="outputs">
		<section class="pane" data-cable-side="below" data-cable-text="deck">
			<h2>{t('SPICE netlist')}</h2>
			{@render text('deck', demo.deck, 'SPICE netlist of the same divider')}
		</section>
		<section class="pane" data-cable-side="below" data-cable-text="json">
			<h2>JSON</h2>
			{@render text('json', demo.json, 'JSON of the same divider')}
		</section>
	</div>
	<Cables {root} nets={demo.nets} shown={active} {active} {lines} />
</div>

<style>
	.follow {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1.05fr) 176px minmax(0, 1fr);
		row-gap: 28px;
	}
	.pane {
		display: flex;
		flex-direction: column;
		min-inline-size: 0;
		overflow: hidden;
		border-radius: 6px;
		background: var(--bg-panel);
	}
	h2 {
		margin: 0;
		padding: 9px 14px;
		font-size: 0.875rem;
		font-weight: 650;
	}
	.pane :global(.editor) {
		flex: 1;
		min-block-size: 0;
		border: 0;
		border-radius: 0;
		background: var(--bg);
	}
	.pane :global(.gutter) {
		border: 0;
		background: transparent;
	}
	.nets {
		display: flex;
		align-items: center;
		justify-content: center;
		position: relative;
		z-index: 4;
	}
	.nets :global([data-strip]) {
		inline-size: 98px;
	}
	.paper {
		flex: 1;
		display: grid;
		place-items: center;
		min-block-size: 0;
		padding: 8px 20px;
		background: var(--bg);
	}
	.paper {
		--schematic-surface: transparent;
	}
	.paper :global(:is(figcaption, .schematic-grid)) {
		display: none;
	}
	.paper :global(.schematic-surface) {
		fill: transparent;
	}
	.paper :global(figure) {
		inline-size: 100%;
		margin: 0;
	}
	.paper :global(svg) {
		display: block;
		inline-size: 100%;
		max-block-size: 270px;
	}
	.paper :global([data-wire-source]) {
		cursor: pointer;
	}
	.drawing p {
		margin: 0;
		padding: 9px 14px;
		overflow: hidden;
		font-size: 0.875rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	i {
		display: inline-block;
		inline-size: 22px;
		block-size: 8px;
		margin-inline-end: 8px;
		border-radius: 1px;
		background: var(--net);
	}
	.outputs {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 34px;
		padding-inline-start: 34px;
	}
	.outputs .pane {
		block-size: 238px;
	}
	@media (max-width: 860px) {
		.follow {
			--cables: none;
			grid-template-columns: minmax(0, 1fr);
			row-gap: 12px;
		}
		.nets {
			order: -2;
		}
		.drawing {
			order: -1;
		}
		.nets :global([data-strip]) {
			flex-direction: row;
			inline-size: 100%;
		}
		.nets :global([data-strip] button) {
			flex: 1;
			min-block-size: 44px;
		}
		.drawing p {
			white-space: normal;
		}
		.outputs {
			grid-template-columns: minmax(0, 1fr);
			gap: 12px;
			padding: 0;
		}
	}
</style>
