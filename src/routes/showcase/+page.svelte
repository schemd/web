<script lang="ts">
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import CheckNote from '#lib/continuity/CheckNote.svelte';
	import Drawing from '#lib/continuity/Drawing.svelte';
	import { Follow } from '#lib/continuity/follow.svelte.ts';
	import Harness from '#lib/continuity/Harness.svelte';
	import NetText from '#lib/continuity/NetText.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Response from '#lib/packages/Response.svelte';
	import { playgroundHref } from '#lib/state-uri.ts';
	import Agent from './Agent.svelte';
	import Story from './Story.svelte';
	import TwoFiles from './TwoFiles.svelte';
	const { t } = useLanguage();

	let { data }: PageProps = $props();
	const paper = new Follow(() => data.paper.drawing.nets);
	const ladder = new Follow(() => data.ladder.drawing.nets);
	const board = new Follow(() => data.board.drawing.nets);
	const paperLines = $derived(new Map(data.paper.lines));
	const ladderLines = $derived(new Map(data.ladder.lines));
	const boardLines = $derived(new Map(data.board.lines));
	const open = (shown: { prepared: { source: string; title: string } }) =>
		playgroundHref(data.latest, {
			source: shown.prepared.source,
			title: shown.prepared.title,
			bounds: 'auto'
		});
</script>

<Seo
	title={t('Circuit conversion examples · schemd')}
	description={t(
		'Real circuits that arrived as CircuiTikZ, SPICE, KiCad or JSON and left as something else, converted in the page.'
	)}
	canonicalPath="/showcase"
/>

<header class="phead">
	<h1>{t('Circuits that arrived in one format and left in another')}</h1>
	<p class="lead">{t('Each one is a real conversion. Point at a wire to follow it across.')}</p>
</header>

<Story
	title="A figure from a paper, readable on the web"
	lead="The CircuiTikZ becomes an SVG with real text in it. Each resistor in the TeX carries the two nets it sits between."
	open={open(data.paper)}
>
	<Harness nets={data.paper.drawing.nets} follow={paper} lines={{ left: paperLines }}>
		{#snippet left()}
			<div class="pane-bar"><h3>CircuiTikZ</h3></div>
			<NetText
				value={data.paper.prepared.text}
				language="tex"
				label="CircuiTikZ source of the bridge"
				lines={paperLines}
				follow={paper}
			/>
		{/snippet}
		{#snippet right()}<Drawing {...data.paper.drawing} follow={paper} />{/snippet}
	</Harness>
</Story>

<Story
	title="A netlist that never had a drawing"
	lead="SPICE says what connects and nothing about where. The import gives the parts and the layout gives the places. The response is then solved from the same netlist."
	open={open(data.ladder)}
>
	<div class="pane wide"><Drawing {...data.ladder.drawing} follow={ladder} /></div>
	<Harness nets={data.ladder.drawing.nets} follow={ladder} lines={{ left: ladderLines }}>
		{#snippet left()}
			<div class="pane-bar"><h3>SPICE</h3></div>
			<NetText
				value={data.ladder.prepared.text}
				language="spice"
				label="SPICE netlist of the ladder"
				lines={ladderLines}
				follow={ladder}
			/>
		{/snippet}
		{#snippet right()}
			{#if data.ladder.measured.kind === 'ac'}
				<Response
					result={data.ladder.measured}
					nets={data.ladder.drawing.nets}
					nodes={new Map(data.ladder.nodes)}
					follow={ladder}
				/>
			{/if}
		{/snippet}
	</Harness>
</Story>

<Story
	title="A board and its documentation, from one sheet"
	lead="The KiCad sheet keeps its positions. The same drawing then writes the netlist for the PCB."
	open={open(data.board)}
>
	<Harness nets={data.board.drawing.nets} follow={board} lines={{ left: boardLines }}>
		{#snippet left()}
			<div class="pane-bar">
				<h3>{t('KiCad netlist')}</h3>
				<CheckNote check={data.board.check} />
			</div>
			<NetText
				value={data.board.netlist}
				language="kicad"
				label="KiCad netlist of the board"
				lines={boardLines}
				follow={board}
				reveal
			/>
		{/snippet}
		{#snippet right()}<Drawing {...data.board.drawing} follow={board} />{/snippet}
	</Harness>
</Story>

<Story
	title="An agent that corrects itself"
	lead="The same calls an AI client makes over MCP, answered by the real server. The refusals say which field to change. The client's two messages were written for this page."
>
	<Agent agent={data.agent} />
</Story>

<Story
	title="Two compilers, one file"
	lead="One is TypeScript, the other Rust. Each square is one byte of the SVG they wrote for the Sallen–Key filter. A byte that differs would be marked in red."
>
	<TwoFiles files={data.files} />
</Story>

<style>
	.wide {
		block-size: 230px;
		margin-block-end: 18px;
		--paper-max: none;
	}
</style>
