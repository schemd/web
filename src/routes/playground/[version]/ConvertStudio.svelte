<script lang="ts">
	/**
	 * The source as SPICE, and circuits that arrive as SPICE or KiCad.
	 *
	 * SPICE goes both ways, so its tab shows the source and follows it until someone types. KiCad
	 * uses two files: a schematic comes in and a netlist goes out, so its tab waits for a schematic.
	 */
	import { onDestroy, type ComponentProps } from 'svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import CheckNote from '#lib/continuity/CheckNote.svelte';
	import type { PinCheck } from '#lib/continuity/check.ts';
	import type { RememberedNet } from '#lib/continuity/nets.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { sayRefusal } from '#lib/convert/refusal.ts';
	import type { StudioPatch } from '#lib/json-studio.ts';
	import { drawCircuit, importCircuit } from '#lib/packages/client.ts';
	import { MAX_WORKSPACE_STATE_CHARACTERS, type WorkspaceQueryState } from '#lib/state-uri.ts';
	import { fenceOf } from './fence.ts';
	const { t } = useLanguage();

	let {
		format,
		draft = $bindable(),
		title,
		seed,
		nets,
		text = $bindable(''),
		nodes = $bindable([]),
		lineNets,
		ontrace,
		onpick,
		onpreview,
		onfile,
		onexample,
		onnetlist,
		onjson,
		onback
	}: {
		format: 'spice' | 'kicad';
		/** Edited or opened text. Undefined shows `seed` as SPICE and follows it as it changes. */
		draft?: string;
		title: string;
		seed: WorkspaceQueryState;
		nets: readonly RememberedNet[];
		/** What the editor shows, draft or not. */
		text?: string;
		/** SPICE node to net key, while the text is the source's own netlist. */
		nodes?: readonly (readonly [string, string])[];
		lineNets?: ComponentProps<typeof CodeEditor>['lineNets'];
		ontrace?: (line: number | undefined) => void;
		onpick?: (line: number) => void;
		onpreview: (patch: StudioPatch | undefined) => void;
		onfile: () => void;
		onexample: () => void;
		onnetlist: () => void;
		onjson: () => void;
		onback: () => void;
	} = $props();

	const name = $derived(format === 'spice' ? 'SPICE' : 'KiCad');
	let view = $state('');
	let check = $state.raw<PinCheck>();
	let refused = $state('');
	let failed = $state('');
	let busy = $state(false);
	let imported = $state.raw<{ verified: boolean; warnings: readonly string[] }>();
	$effect(() => {
		text = draft ?? view;
	});
	onDestroy(() => (nodes = []));

	let turn = 0;
	$effect(() => {
		const [given, from, called, source] = [draft, format, title, seed];
		const mine = ++turn;
		imported = undefined;
		failed = refused = '';
		/* It was about the text before this one. */
		check = undefined;
		onpreview(undefined);
		if (given === undefined && from === 'kicad') {
			view = '';
			busy = false;
			return;
		}
		busy = true;
		const timer = setTimeout(
			async () => {
				try {
					if (given === undefined) {
						const { views } = await drawCircuit({
							circuit: { id: 'mine', from: 'schemd', title: source.title, text: source.source },
							fence: fenceOf(source),
							previous: nets,
							views: ['spice']
						});
						if (mine !== turn) return;
						view = views.spice?.text ?? '';
						refused = views.spice?.refused ?? '';
						check = views.spice?.check;
						nodes = views.spice?.nodes ?? [];
						return;
					}
					nodes = [];
					const made = await importCircuit(from, given, called);
					if (mine !== turn) return;
					imported = made;
					onpreview({
						source: made.source,
						title: called,
						autoBounds: true,
						width: 760,
						height: 440,
						labels: 'both',
						standard: 'ieee'
					});
				} catch (error) {
					if (mine === turn) failed = error instanceof Error ? error.message : String(error);
				} finally {
					if (mine === turn) busy = false;
				}
			},
			given === undefined ? 60 : 220
		);
		return () => {
			clearTimeout(timer);
			turn += 1;
		};
	});
</script>

<section class="studio" aria-label={t('{0} editor', [name])}>
	{#if format === 'kicad' && draft === undefined}
		<div class="empty">
			<h2>{t('KiCad uses two files, and only one goes each way')}</h2>
			<p>
				{t(
					'schemd-kicad reads a schematic (.kicad_sch) and writes a netlist (.net). It cannot write a schematic, so this tab is empty until you open one.'
				)}
			</p>
			<div class="actions">
				<button type="button" class="btn primary" onclick={onfile}>
					{t('Open a .kicad_sch file')}
				</button>
				<button type="button" class="btn" onclick={onexample}>{t('Try an example')}</button>
				<button type="button" class="btn" onclick={onnetlist}>
					{t('Show the KiCad netlist')}
				</button>
			</div>
		</div>
	{:else if refused && draft === undefined}
		<div class="empty">
			<h2>{t('{0} cannot hold this circuit', [name])}</h2>
			<p>{t('The exporter says: {0}', [sayRefusal(t, refused)])}</p>
			<p>{t('Your source and drawing are unchanged.')}</p>
			<div class="actions">
				<button type="button" class="btn primary" onclick={onback}>
					{t('Back to your source')}
				</button>
				<button type="button" class="btn" onclick={onjson}>{t('Show it as JSON')}</button>
			</div>
		</div>
	{:else}
		<CodeEditor
			language={format}
			compact
			ariaLabel={format === 'spice' ? 'SPICE source' : 'KiCad source'}
			bind:value={() => draft ?? view, (next) => (draft = next)}
			{lineNets}
			{ontrace}
			{onpick}
			maxLength={MAX_WORKSPACE_STATE_CHARACTERS}
			invalid={failed !== ''}
		/>
		<div class="state" aria-live="polite">
			{#if failed}
				<p class="failed">{failed}</p>
			{:else if busy && !text}
				<p>{t('Converting…')}</p>
			{:else if draft === undefined}
				<p>{t('Read from your source. Edit it to start a draft.')}</p>
				<CheckNote {check} />
			{:else if imported}
				<p>
					{imported.verified
						? t('Read, compiled again, and the same pins are connected.')
						: t('Read, but its connections were not checked.')}
				</p>
				{#each imported.warnings as warning, index (index)}<p class="warning">{warning}</p>{/each}
			{/if}
		</div>
	{/if}
</section>

<style>
	.studio {
		display: flex;
		flex-direction: column;
		min-inline-size: 0;
		font-size: var(--text-sm);
	}
	.studio > :global(.editor) {
		flex: 1 1 0;
		min-block-size: 0;
		border: 0;
	}
	.empty {
		flex: 1;
		padding: 18px;
		background: var(--bg);
	}
	h2 {
		margin: 0 0 8px;
		font-size: var(--text-md);
	}
	p {
		margin: 0 0 8px;
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-block-start: 14px;
	}
	.state {
		flex: none;
		max-block-size: 9rem;
		overflow: auto;
		padding: 8px 12px 4px;
		color: var(--ink-mute);
	}
	.state p {
		margin-block-end: 4px;
	}
	.failed {
		color: var(--danger);
	}
	.warning {
		color: var(--ink);
	}
</style>
