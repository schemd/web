<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Manual from '#lib/compilers/Manual.svelte';
	import Probe from '#lib/compilers/Probe.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { playgroundHref, decodeWorkspaceState } from '#lib/state-uri.ts';
	import { downloadBlob } from '#lib/export-svg.ts';
	import { compileInBrowser } from '#lib/compile-client.ts';
	import { spiceModule } from '#lib/spice/local.ts';
	import { latestPlaygroundDraft } from '#lib/playground-draft.ts';
	import type { Conversion, Settings } from '#lib/spice/convert.ts';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	const { href, t } = useLanguage();
	const entry = $derived(data.entry);
	const reverse = $derived(data.reverse);
	const initial = $derived(reverse ? entry.deck : entry.source);
	let input = $derived(initial);
	let strict = $state(true),
		models = $state(true),
		lt = $state(false);
	let editing = $state(false),
		picked = $state('');
	const settings = $derived({ strict, models, lt, reverse });
	const recorded = $derived(input === initial && strict && models && !lt);
	const sample = $derived<Conversion>({
		text: reverse ? entry.imported : entry.deck,
		pinMap: reverse ? '' : entry.pinMap,
		verified: reverse && entry.verified,
		warnings: []
	});
	let live = $state.raw<Conversion>(),
		actual = $state(''),
		error = $state(''),
		pending = $state(false);
	const result = $derived(recorded ? sample : live);
	const svg = $derived(recorded ? data.svg : actual);
	const generated = $derived(result?.text ?? '');
	const source = $derived(reverse ? generated : input);
	const play = $derived(
		playgroundHref(data.engine, { source, title: entry.title, bounds: 'auto', mode: 'full' }) +
			'&engine=rust'
	);
	const map = $derived.by(() => {
		const groups: Record<string, string[]> = Object.create(null);
		for (const row of result?.pinMap.split('\n') ?? []) {
			const [net, pin] = row.split(' ');
			if (net && pin) (groups[net] ??= []).push(pin);
		}
		return groups;
	});
	const pin = $derived(map[picked] ? picked : '');
	const outputLines = $derived.by(() => {
		const lines: number[] = [];
		// Only match device cards for pins on this node. A numeric value can
		// also look like a node number (especially ground).
		const devices = new Set(map[pin]?.map((p) => p.split('.')[0]?.toLowerCase()));
		if (pin)
			generated.split('\n').forEach((line, i) => {
				const [id, ...fields] = line.trim().split(/\s+/);
				if (!id || id.startsWith('*') || id.startsWith('.')) return;
				const low = id.toLowerCase();
				const matched =
					devices.has(low) ||
					[...devices].some((d) => low.endsWith('_' + d) || low.startsWith('l_' + d + '_'));
				const arity = /^[meg]/i.test(id) ? 4 : /^[qj]/i.test(id) ? 3 : 2;
				if (matched && fields.slice(0, arity).includes(pin)) lines.push(i);
			});
		return new Set(lines);
	});
	const revealOffset = $derived.by(() => {
		const first = outputLines.values().next().value;
		if (first === undefined) return undefined;
		let offset = 0;
		const rows = generated.split('\n');
		for (let i = 0; i < first && i < rows.length; i += 1) offset += rows[i]!.length + 1;
		return offset;
	});
	const text = $derived(editing ? input : generated),
		file = $derived(editing !== reverse ? 'circuit.schemd' : 'circuit.cir');
	const query = (id: string, rev = reverse) =>
		href('/packages/spice?example=' + encodeURIComponent(id) + (rev ? '&direction=import' : ''));
	const sections = $derived([
		{ title: 'Export a netlist', path: query(entry.id, false), active: !reverse },
		{ title: 'Import a deck', path: query(entry.id, true), active: reverse },
		{ title: 'Conversion rules', path: '#rules' },
		{ title: 'Rust API', path: '#api' },
		{ title: 'Command line', path: '#cli' }
	]);
	let mineNote = $state('');
	function useMyCircuit() {
		const draft = latestPlaygroundDraft();
		if (draft) {
			input = draft.source;
			editing = true;
			mineNote = 'This is a copy. Editing it here does not change your playground circuit.';
		} else mineNote = 'No circuit is saved in this browser yet. Draw one in the playground first.';
	}
	let worker: Worker | undefined;
	let nonce = 0;
	onMount(() => {
		if (spiceModule && location.hash.startsWith('#code=')) {
			const from = decodeWorkspaceState(location.hash.slice(6));
			if (from) {
				input = from;
				editing = true;
			}
		}
		return () => worker?.terminate();
	});
	$effect(() => {
		const current = ++nonce;
		const content = input,
			options = settings;
		live = undefined;
		actual = '';
		error = '';
		pending = false;
		if (recorded || !spiceModule) return;
		pending = true;
		const control = new AbortController();
		let timeout: ReturnType<typeof setTimeout>;
		function fail(message: string, terminate = true) {
			if (nonce !== current || control.signal.aborted) return;
			pending = false;
			error = message;
			clearTimeout(timeout);
			if (!terminate) return;
			worker?.terminate();
			worker = undefined;
		}
		const timer = setTimeout(() => {
			try {
				worker ??= new Worker(new URL('../../../lib/spice/adapter.worker.ts', import.meta.url), {
					type: 'module'
				});
				worker.onerror = () => fail('The local converter could not start.');
				timeout = setTimeout(() => fail('Conversion timed out. Try a smaller circuit.'), 5000);
				worker.onmessage = async ({
					data: reply
				}: MessageEvent<{ id: number; result?: Conversion; error?: string; fatal?: boolean }>) => {
					if (reply.id !== current || control.signal.aborted) return;
					clearTimeout(timeout);
					if (!reply.result) return fail(reply.error ?? 'No output.', !!reply.fatal);
					live = reply.result;
					try {
						const rendered = await compileInBrowser(
							{
								source: options.reverse ? reply.result.text : content,
								title: entry.title,
								width: 760,
								height: 440,
								autoBounds: true,
								mode: 'full'
							},
							control.signal
						);
						if (control.signal.aborted) return;
						pending = false;
						if (rendered?.ok) actual = rendered.svg;
						else error = 'Drawing unavailable. ' + (rendered?.message ?? '');
					} catch {
						fail('Drawing unavailable.', false);
					}
				};
				worker.postMessage({
					id: current,
					sha: spiceModule,
					source: content,
					settings: options satisfies Settings
				});
			} catch {
				fail('Unable to load the local adapter.');
			}
		}, 220);
		return () => {
			control.abort();
			clearTimeout(timer);
			clearTimeout(timeout);
		};
	});
	async function roundTrip() {
		const next = generated;
		if (!next) return;
		await goto(query(entry.id, !reverse), { reset: false });
		input = next;
		editing = true;
		picked = '';
	}
	function save() {
		downloadBlob(new Blob([text], { type: 'text/plain' }), file);
	}
</script>

<Seo
	title="SPICE netlists · schemd-spice"
	description="Trace nodes between a schemd circuit and a SPICE deck. Explore Rust conversion, structural import and topology checks."
/>
<Manual
	name="schemd-spice"
	version="0.1.0"
	title={reverse ? 'Import a SPICE deck' : 'Export a SPICE netlist'}
	{sections}
	intro={reverse
		? 'Rebuild the circuit from device cards. Check the wiring after automatic placement.'
		: 'Trace a node from the drawing to its device cards. Inspect the engineering values and download the netlist.'}
>
	{#snippet action()}<div class="install">
			<code>cargo add schemd-spice@=0.1.0</code><Copy text="cargo add schemd-spice@=0.1.0" />
		</div>{/snippet}
	{#snippet resources()}
		<a href="https://docs.rs/schemd-spice/0.1.0/schemd_spice/">API reference ↗</a>
		<a href="https://crates.io/crates/schemd-spice/0.1.0">crates.io ↗</a>
		<a href="https://github.com/schemd/core-rs/tree/spice-v0.1.0/crates/schemd-spice">Source ↗</a>
		<a href={href('/packages/core-rs?example=spice-' + entry.id)}>schemd-core</a>
		<a href={href('/packages/json?example=' + entry.id)}>JSON interchange</a>
	{/snippet}
	<div class="bar">
		<label>
			{t('Example')}<select
				value={entry.id}
				onchange={(e) => {
					picked = '';
					void goto(query(e.currentTarget.value));
				}}
			>
				{#each data.examples as item (item.id)}<option value={item.id}>{item.title}</option>{/each}
			</select>
		</label>
		{#if spiceModule && !reverse}
			<button type="button" class="btn" onclick={useMyCircuit}>{t('Use my circuit')}</button>
			{#if mineNote}<span role="status">{t(mineNote)}</span>{/if}
		{/if}
		{#if source && play.length < 16000}<a class="btn" href={href(play)}>
				{t('Open in playground')} ↗
			</a>{/if}
	</div>
	<div class="bench">
		<Probe
			{svg}
			caption={reverse ? 'Imported drawing' : entry.title}
			active={map[pin]}
			empty={pending ? 'Converting…' : 'Check the source'}
		>
			{#snippet foot()}
				{#if reverse}<span>
						{result?.verified
							? 'Connections checked against the deck'
							: pending
								? 'Checking connections…'
								: 'Connections not checked'}
					</span>
				{:else}<span>{t('Trace node')}</span>
					<div class="nets">
						{#each Object.keys(map) as key (key)}<button
								aria-pressed={pin === key}
								onclick={() => (picked = pin === key ? '' : key)}
							>
								{key === '0' ? '0 · ground' : key}
							</button>{/each}
					</div>{/if}
			{/snippet}
		</Probe>
		<section class="listing" aria-label="Conversion files">
			<div class="tabs">
				<button aria-pressed={editing} onclick={() => (editing = true)}>
					{reverse ? 'circuit.cir' : 'circuit.schemd'}
				</button>
				<button aria-pressed={!editing} onclick={() => (editing = false)}>
					{reverse ? 'circuit.schemd' : 'circuit.cir'}
				</button>
				{#if text}<Copy {text} />{/if}
			</div>
			<div class="pad">
				{#key file}
					{#if editing}
						<CodeEditor
							compact
							bind:value={input}
							readonly={!spiceModule}
							language={reverse ? 'spice' : 'schemd'}
							ariaLabel={'Input ' + file}
							maxLength={65536}
						/>
					{:else}
						<CodeEditor
							compact
							readonly
							value={generated}
							language={reverse ? 'schemd' : 'spice'}
							ariaLabel={'Output ' + file}
							mappedLines={outputLines}
							reveal={revealOffset}
						/>
					{/if}
				{/key}
			</div>
			<div class="base">
				<span>
					{spiceModule ? (pending ? 'Converting…' : 'Local · Rust') : t('Recorded example')}
				</span><button class="btn" disabled={!text} onclick={save}>Save {file} ↓</button>
			</div>
		</section>
	</div>
	{#if pin}<div class="path"><b>{pin}</b>{map[pin]?.join('   ↔   ')}</div>{/if}
	{#if spiceModule}
		<div class="options">
			<label><input type="checkbox" bind:checked={strict} /> Strict</label>
			{#if !reverse}
				<label><input type="checkbox" bind:checked={models} /> Include models</label>
				<label><input type="checkbox" bind:checked={lt} /> LTspice dialect</label>
			{/if}
			{#if generated && !recorded}<button class="btn" onclick={roundTrip}>
					{reverse ? 'Export this drawing' : 'Import this deck'} →
				</button>{/if}
			{#if !recorded}<button
					class="btn"
					onclick={() => {
						input = initial;
						strict = true;
						models = true;
						lt = false;
						picked = '';
					}}
				>
					Reset example
				</button>{/if}
		</div>
	{:else}<p class="notice">
			These files were generated with <code>schemd-spice 0.1.0</code>. Download either file or edit
			the drawing in the playground. Live in-browser conversion requires a local Wasm build.
		</p>{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#each result?.warnings ?? [] as warning, i (i + ':' + warning)}<p class="warning">
			{warning}
		</p>{/each}
	<section class="notes" id="rules">
		<div>
			<h2>{reverse ? 'What survives import' : 'Read the node names'}</h2>
			<p>
				{reverse
					? 'Device cards describe connections. Auto-layout chooses new positions, so the drawing may look different. Verification compares the imported connectivity with the deck.'
					: 'Each device starts with its ID, followed by its terminals and value. All ground symbols share node 0. Named nets keep their names where possible.'}
			</p>
			<p>
				{reverse
					? 'Continuations start with +. A semicolon begins an inline comment. Coupled inductors can become a transformer.'
					: 'The exporter converts display labels to SPICE units. For example, 4k7 becomes 4.7k. Use Meg for mega in a SPICE deck, where m means milli.'}
			</p>
		</div>
		<div>
			<h2>Check before simulation</h2>
			<p>
				Strict export rejects unsupported parts, missing values and floating pins. Review warnings
				in best-effort mode. Replace generic models with device-specific models and add the analysis
				commands your simulator needs.
			</p>
			<p>
				Structural import does not execute control statements. A topology check says nothing about
				the accuracy of a device model.
			</p>
		</div>
	</section>
	<section class="notes" id="api">
		<div>
			<h2>Rust API</h2>
			<p>
				{reverse
					? 'import_spice returns the generated DSL, a typed AST, warnings and a verification flag. Keep verify_topology enabled when checking a conversion.'
					: 'export_source compiles a string. Use export_document for a drawing you have already compiled. Both return the netlist, warnings and a map from core net indices to SPICE nodes.'}
			</p>
			<p>
				Install from crates.io with <code>cargo add schemd-spice</code> (zero external dependencies
				beyond <code>schemd-core</code>). Requires Rust 1.85 or later.
			</p>
		</div>
		<CodeEditor
			readonly
			compact
			fit
			language="rust"
			value={data.snippet}
			ariaLabel="Rust conversion example"
		/>
	</section>
	<section class="notes" id="cli">
		<div>
			<h2>Command line</h2>
			<p>
				Install the binary once with <code>cargo install schemd-spice --features cli</code>, then
				run it on the downloaded input file. Add <code>--help</code> after the subcommand to see available
				options.
			</p>
		</div>
		<CodeEditor
			readonly
			compact
			fit
			language="plain"
			value={data.command}
			ariaLabel="Cargo command"
		/>
	</section>
</Manual>

<style>
	.install {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
		background: var(--bg-inset);
		border-radius: 5px;
		padding: 0.65rem 0.85rem;
		color: var(--ink);
		font-size: var(--text-xs);
		max-width: 100%;
	}
	.install code {
		background: none;
		padding: 0;
		overflow-wrap: anywhere;
	}
	.listing {
		min-width: 0;
		display: grid;
		grid-template-rows: auto minmax(17rem, 1fr) auto;
		background: var(--bg-inset);
	}
	.tabs,
	.base,
	.nets,
	.options,
	.path {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		flex-wrap: wrap;
	}
	.tabs,
	.base,
	.path,
	.options {
		padding: 0.65rem 1rem;
		font-size: var(--text-xs);
	}
	.tabs {
		border-bottom: 1px solid var(--line);
		font-family: var(--font-mono);
		gap: 0.65rem;
	}
	.tabs button {
		padding: 0.5rem 0;
		color: var(--ink-mute);
	}
	.tabs button[aria-pressed='true'] {
		color: var(--accent);
		box-shadow: 0 2px var(--accent);
	}
	.pad {
		height: 100%;
		min-height: 0;
		position: relative;
	}
	.pad :global(.editor) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.base {
		justify-content: space-between;
		border-top: 1px solid var(--line);
		color: var(--ink-mute);
	}
	.options label {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.options {
		padding-inline: 0;
	}
	.nets {
		gap: 0.5rem;
	}
	.path {
		font-family: var(--font-mono);
		color: var(--ink);
		border-bottom: 1px solid var(--line);
	}
	.path b {
		color: var(--accent);
	}
	.notice,
	.warning,
	[role='alert'] {
		color: var(--ink-mute);
		font-size: var(--text-sm);
		margin: 1rem 0;
		overflow-wrap: anywhere;
	}
	.warning,
	[role='alert'] {
		color: var(--accent);
	}
</style>
