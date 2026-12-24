<script lang="ts">
	/** The circuit's name, where to get another one, and what to do with this one. */
	import type { Snippet } from 'svelte';
	import { NOTATIONS, type Circuit } from '#lib/circuits.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	let {
		title,
		circuits,
		format,
		lines,
		saved,
		status,
		canUndo,
		canRedo,
		canArrange,
		onopen,
		onfile,
		onrename,
		onreset,
		onundo,
		onredo,
		onarrange,
		oncommands,
		actions
	}: {
		title: string;
		circuits: readonly Circuit[];
		format: string;
		lines: number;
		/** Where this circuit is kept, in a sentence. */
		saved: string;
		status: string;
		canUndo: boolean;
		canRedo: boolean;
		canArrange: boolean;
		onopen: (circuit: Circuit) => void;
		onfile: () => void;
		onrename: (title: string) => void;
		onreset: () => void;
		onundo: () => void;
		onredo: () => void;
		onarrange: () => void;
		oncommands: () => void;
		actions: Snippet;
	} = $props();
	let menu = $state<HTMLElement>();
	function choose(run: () => void) {
		menu?.hidePopover();
		run();
	}
</script>

<header class="title-row">
	<h1>
		<button type="button" class="chooser" popovertarget="circuit-menu">
			<span class="visually-hidden">{t('Playground')}: </span>
			<span class="name">{title}</span>
			<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
				<path d="m2 4.5 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" />
			</svg>
		</button>
	</h1>
	<div id="circuit-menu" class="menu" popover bind:this={menu}>
		<label>
			<span>{t('Title')}</span>
			<input
				class="field"
				value={title}
				maxlength="512"
				onchange={(event) => onrename(event.currentTarget.value.trim())}
			/>
		</label>
		<p id="circuit-examples">{t('Open an example')}</p>
		<ul aria-labelledby="circuit-examples">
			{#each circuits as circuit (circuit.id)}
				<li>
					<button type="button" onclick={() => choose(() => onopen(circuit))}>
						<strong>{t(circuit.title)}</strong>
						<span>{NOTATIONS[circuit.from]}</span>
					</button>
				</li>
			{/each}
		</ul>
		<div class="menu-foot">
			<button type="button" class="btn" onclick={() => choose(onfile)}>{t('Open a file')}</button>
			<button type="button" class="btn" onclick={() => choose(onreset)}>{t('Start again')}</button>
		</div>
	</div>
	<p class="draft-status" data-state={status}>
		{lines === 0
			? format + '.'
			: lines === 1
				? t('{0}, 1 line.', [format])
				: t('{0}, {1} lines.', [format, lines])}
		{saved}
	</p>
	<div class="actions">
		<button type="button" class="quiet" disabled={!canUndo} onclick={onundo}>{t('Undo')}</button>
		<button type="button" class="quiet" disabled={!canRedo} onclick={onredo}>{t('Redo')}</button>
		<button type="button" class="quiet" disabled={!canArrange} onclick={onarrange}>
			{t('Arrange')}
		</button>
		<button
			type="button"
			class="quiet command-trigger"
			onclick={oncommands}
			aria-keyshortcuts="F1 Meta+Shift+P Control+Shift+P"
			title={t('Playground commands (F1 or Command/Control Shift P)')}
		>
			{t('Commands')}
		</button>
		{@render actions()}
	</div>
</header>

<style>
	.title-row {
		display: flex;
		align-items: center;
		gap: 6px 18px;
		min-block-size: 54px;
		padding: 6px 20px 0;
	}
	h1 {
		min-inline-size: 0;
		margin: 0 0 0 -8px;
		font-size: 1.5rem;
		line-height: 1.2;
	}
	.chooser {
		display: flex;
		align-items: center;
		gap: 10px;
		max-inline-size: 100%;
		min-block-size: 36px;
		padding: 0 8px;
		border-radius: 4px;
		font: inherit;
		color: inherit;
		text-align: start;
	}
	.chooser:hover {
		background: var(--control);
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chooser svg {
		flex: none;
		color: var(--ink-mute);
	}
	.draft-status {
		flex: 0 1 auto;
		min-inline-size: 0;
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	.draft-status[data-state='unavailable'] {
		color: var(--danger);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-inline-start: auto;
		flex: none;
	}
	.quiet {
		min-block-size: 36px;
		padding: 4px 11px;
		border-radius: 4px;
		font-size: var(--text-base);
		font-weight: 600;
	}
	.quiet:hover:not(:disabled) {
		background: var(--control);
	}
	.quiet:disabled {
		opacity: 0.45;
	}
	.actions > :global(.btn) {
		margin-inline-start: 4px;
	}
	.menu {
		position: fixed;
		inset: calc(var(--header-h) + 50px) auto auto 12px;
		inline-size: min(360px, calc(100vw - 24px));
		max-block-size: calc(100dvh - var(--header-h) - 70px);
		margin: 0;
		padding: 14px;
		overflow: auto;
		border: 0;
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		box-shadow: var(--shadow-overlay);
		font-size: var(--text-sm);
	}
	.menu label {
		display: grid;
		gap: 4px;
	}
	.menu .field {
		inline-size: 100%;
	}
	.menu p {
		margin: 14px 0 4px;
		font-weight: 600;
	}
	.menu ul {
		margin: 0 -8px;
		padding: 0;
		list-style: none;
	}
	.menu li button {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		inline-size: 100%;
		min-block-size: 34px;
		padding: 5px 8px;
		border-radius: 4px;
		text-align: start;
	}
	.menu li button:hover {
		background: var(--wash);
	}
	.menu li span {
		flex: none;
		color: var(--ink-mute);
	}
	.menu li strong {
		font-weight: 600;
	}
	.menu-foot {
		display: flex;
		gap: 8px;
		margin-block-start: 12px;
	}
	@media (max-width: 1100px) {
		.title-row {
			flex-wrap: wrap;
		}
		.draft-status {
			flex: 1;
		}
		.actions {
			flex: 1 0 100%;
			margin: 0 0 0 -11px;
		}
		.actions > :global(.btn:first-of-type) {
			margin-inline-start: auto;
		}
	}
	@media (max-width: 860px) {
		.title-row {
			padding: 8px 14px 2px;
		}
		h1 {
			flex: 1 0 100%;
			font-size: 1.25rem;
		}
		.draft-status {
			flex: 1 0 100%;
			white-space: normal;
		}
		.actions {
			overflow-x: auto;
			scrollbar-width: none;
		}
		.quiet {
			min-block-size: 40px;
			padding-inline: 9px;
		}
		.command-trigger {
			display: none;
		}
	}
</style>
