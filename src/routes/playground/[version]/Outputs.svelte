<script lang="ts">
	/** Two outputs side by side, each made from the last drawing that compiled. */
	import { onMount, type Snippet } from 'svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { convertJson } from '#lib/json-studio.ts';
	import { formattedSvg } from '#lib/export-svg.ts';
	import { exportSpice } from '#lib/spice/run.ts';
	import { spiceModule } from '#lib/spice/local.ts';
	import {
		lineOffset,
		linesByNet,
		netMarks,
		netStyle,
		type TracedNet
	} from '#lib/continuity/nets.ts';
	import type { WorkspaceQueryState } from '#lib/state-uri.ts';
	import type { SourceLanguage } from '#lib/source-tokens.ts';
	const { t } = useLanguage();

	type View = 'json' | 'svg' | 'fence' | 'nets' | 'spice' | 'checks';
	let {
		workspace,
		svg,
		fence,
		nets,
		followed,
		hovered = $bindable(''),
		onfollow,
		older,
		json,
		checks,
		lines = $bindable({})
	}: {
		workspace: WorkspaceQueryState;
		svg: string;
		fence: string;
		nets: readonly TracedNet[];
		followed: string;
		hovered?: string;
		onfollow: (key: string) => void;
		/** The source has moved on and does not compile, so these show the previous drawing. */
		older: boolean;
		json: boolean;
		checks: Snippet;
		lines?: Record<string, Map<string, number[]>>;
	} = $props();

	const VIEWS = $derived<{ id: View; label: string; language: SourceLanguage }[]>([
		...(json ? [{ id: 'json' as const, label: 'JSON', language: 'json' as const }] : []),
		{ id: 'svg', label: 'SVG source', language: 'plain' },
		{ id: 'fence', label: 'Markdown fence', language: 'schemd' },
		...(spiceModule
			? [{ id: 'spice' as const, label: 'SPICE netlist', language: 'spice' as const }]
			: []),
		{ id: 'nets', label: 'Nets', language: 'plain' },
		{ id: 'checks', label: 'Checks', language: 'plain' }
	]);
	const STORE = 'schemd:playground-outputs';
	let picked = $state<View[]>(['json', 'svg']);
	const slots = $derived(
		picked.map((id) => (VIEWS.some((view) => view.id === id) ? id : ('fence' as const)))
	);
	onMount(() => {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? 'null');
			if (Array.isArray(saved) && saved.length === 2) picked = saved.map(String) as View[];
		} catch {
			/* The defaults are useful on their own. */
		}
	});
	function pick(index: number, id: View) {
		/* Choosing what the other side shows swaps the two instead of showing it twice. */
		const before = picked[index]!;
		picked = picked.map((old, at) => (at === index ? id : old === id ? before : old));
		try {
			localStorage.setItem(STORE, JSON.stringify(picked));
		} catch {
			/* The choice still applies to this visit. */
		}
	}

	interface Made {
		readonly text: string;
		readonly error?: string;
		readonly nodes?: ReadonlyMap<string, string>;
	}
	let jsonText = $state.raw<Made>({ text: '' });
	let deck = $state.raw<Made>({ text: '' });
	const wantsJson = $derived(slots.includes('json'));
	const wantsSpice = $derived(slots.includes('spice'));
	$effect(() => {
		if (!wantsJson || !workspace.source) return;
		const control = new AbortController();
		void convertJson(workspace, control.signal).then(
			(result) => {
				if (!control.signal.aborted && 'document' in result)
					jsonText = { text: JSON.stringify(result.document, null, 2) };
			},
			(error: unknown) => {
				if (!control.signal.aborted)
					jsonText = { text: '', error: error instanceof Error ? error.message : String(error) };
			}
		);
		return () => control.abort();
	});
	$effect(() => {
		if (!wantsSpice || !spiceModule || !workspace.source) return;
		let live = true;
		const keys = new Map(nets.flatMap((net) => net.pins.map((pin) => [pin, net.key] as const)));
		exportSpice(workspace.source, spiceModule).then(
			(result) => {
				if (!live) return;
				const nodes = new Map(
					result.pinMap.split('\n').flatMap((row) => {
						const [node, pin] = row.split(' ');
						const key = keys.get(pin ?? '');
						return node && key ? [[node, key] as const] : [];
					})
				);
				deck = { text: result.text, nodes };
			},
			(error: unknown) => {
				if (live) deck = { text: '', error: error instanceof Error ? error.message : '' };
			}
		);
		return () => (live = false);
	});
	const svgText = $derived(slots.includes('svg') ? formattedSvg(svg) : '');
	const made = (view: View): Made =>
		view === 'json'
			? jsonText
			: view === 'spice'
				? deck
				: { text: view === 'svg' ? svgText : view === 'fence' ? fence : '' };
	const found = $derived(slots.map((view) => linesByNet(made(view).text, nets, made(view).nodes)));
	$effect(() => {
		lines = { output0: found[0]!, output1: found[1]! };
	});

	const netAt = (map: Map<string, number[]>, line: number | undefined) =>
		line === undefined ? '' : (nets.find((net) => map.get(net.key)?.includes(line))?.key ?? '');
</script>

<div class="slots">
	{#each slots as view, index (index)}
		{@const info = VIEWS.find((item) => item.id === view)!}
		{@const output = made(view)}
		<section
			class="slot"
			data-view={view}
			data-cable-side="below"
			data-cable-text={'output' + index}
		>
			<header>
				<select
					aria-label={index ? t('Second output') : t('First output')}
					value={view}
					onchange={(event) => pick(index, event.currentTarget.value as View)}
				>
					{#each VIEWS as item (item.id)}<option value={item.id}>{t(item.label)}</option>{/each}
				</select>
				{#if output.text}<Copy text={output.text} />{/if}
			</header>
			{#if older}<p class="older">
					{t('From the last drawing that compiled. Your newer source has an error.')}
				</p>{/if}
			{#if view === 'checks'}
				<div class="body prose-pane">{@render checks()}</div>
			{:else if view === 'nets'}
				<div class="body">
					<table>
						<thead>
							<tr>
								<th scope="col">{t('Net')}</th>
								<th scope="col">{t('Pins')}</th>
								<th scope="col">{t('Source lines')}</th>
							</tr>
						</thead>
						<tbody>
							{#each nets as net (net.key)}
								<tr class:on={net.key === followed || net.key === hovered}>
									<th scope="row">
										<button
											type="button"
											style={netStyle(net)}
											aria-pressed={net.key === followed}
											onclick={() => onfollow(net.key)}
										>
											{net.name}
										</button>
									</th>
									<td>{net.pins.join(', ')}</td>
									<td>{net.lines.join(', ')}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else if output.error}
				<div class="body prose-pane">
					<p>
						<strong>{t('{0} cannot hold this circuit.', [t(info.label)])}</strong>
						{output.error}
					</p>
					<p>{t('Your source and drawing are unchanged.')}</p>
				</div>
			{:else}
				<div class="body">
					<CodeEditor
						readonly
						compact
						language={info.language}
						value={output.text}
						reveal={lineOffset(output.text, found[index]!.get(followed)?.[0])}
						ariaLabel={info.label}
						lineNets={netMarks(found[index]!, nets, [followed, hovered])}
						ontrace={(line) => (hovered = netAt(found[index]!, line))}
						onpick={(line) => {
							const key = netAt(found[index]!, line);
							if (key) onfollow(key);
						}}
					/>
				</div>
				{#if view === 'svg' && workspace.mode !== 'full'}
					<p class="note">
						{t('This SVG output carries no pin names, so nets cannot be followed here.')}
					</p>
				{/if}
			{/if}
		</section>
	{/each}
</div>

<style>
	.slots {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--gutter);
		block-size: 100%;
		padding-inline-start: var(--gutter);
	}
	.slot {
		display: flex;
		flex-direction: column;
		min-block-size: 0;
		overflow: hidden;
		border-radius: 6px;
		background: var(--bg-panel);
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 4px 10px 4px 6px;
	}
	select {
		min-block-size: 32px;
		padding: 2px 6px;
		border: 0;
		border-radius: 4px;
		background: transparent;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
	}
	select:hover {
		background: var(--wash);
	}
	.older,
	.note {
		margin: 0;
		padding: 4px 12px;
		font-size: 0.8125rem;
	}
	.older {
		background: var(--warn-bg);
	}
	.note {
		color: var(--ink-mute);
	}
	.body {
		flex: 1;
		min-block-size: 0;
		overflow: auto;
		background: var(--bg);
	}
	.body :global(.editor) {
		block-size: 100%;
		min-block-size: 0;
		border: 0;
		border-radius: 0;
		background: var(--bg);
	}
	.body :global(.gutter) {
		border: 0;
		background: transparent;
	}
	.prose-pane {
		padding: 0.75rem 1rem;
		font-size: var(--text-sm);
	}
	table {
		inline-size: 100%;
		border-collapse: collapse;
		font-size: 0.8125rem;
	}
	th,
	td {
		padding: 0.4rem 0.75rem;
		text-align: start;
		vertical-align: top;
		border-block-end: 1px solid var(--line);
	}
	td {
		font-family: var(--font-mono);
		overflow-wrap: anywhere;
	}
	tr.on {
		background: var(--wash);
	}
	table button {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-block-size: 24px;
		font: 600 0.8125rem var(--font-mono);
	}
	table button::before {
		content: '';
		inline-size: 18px;
		block-size: 8px;
		border-radius: 1px;
		background: var(--net);
	}
	@media (max-width: 860px) {
		.slots {
			grid-template-columns: minmax(0, 1fr);
			padding: 0;
		}
		.slot {
			border-radius: 0;
		}
		.slot:nth-child(2) {
			display: none;
		}
		select {
			min-block-size: 44px;
		}
	}
</style>
