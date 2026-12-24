<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();

	interface IdeCommand {
		readonly id: string;
		readonly label: string;
		readonly detail: string;
		readonly shortcut?: string;
		readonly run: () => void | Promise<void>;
	}

	interface PaletteApi {
		readonly open: () => void;
	}

	let {
		commands,
		onready
	}: {
		commands: readonly IdeCommand[];
		onready?: (api: PaletteApi | undefined) => void;
	} = $props();

	let open = $state(false);
	let query = $state('');
	let active = $state(0);
	let input = $state<HTMLInputElement | undefined>();
	let closeButton = $state<HTMLButtonElement | undefined>();
	let restoreFocus: HTMLElement | undefined;

	const results = $derived.by(() => {
		const needle = query.trim().toLocaleLowerCase();
		if (needle === '') return commands;
		return commands
			.map((command) => {
				const label = command.label.toLocaleLowerCase();
				const detail = command.detail.toLocaleLowerCase();
				const labelIndex = label.indexOf(needle);
				const detailIndex = detail.indexOf(needle);
				const score =
					labelIndex >= 0 ? labelIndex : detailIndex >= 0 ? detailIndex + label.length : Infinity;
				return { command, score };
			})
			.filter(({ score }) => Number.isFinite(score))
			.sort((a, b) => a.score - b.score)
			.map(({ command }) => command);
	});

	$effect(() => {
		void results;
		active = 0;
	});

	$effect(() => {
		onready?.({ open: show });
		return () => onready?.(undefined);
	});

	$effect(() => {
		if (!open) return;
		restoreFocus =
			document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
		const overflow = document.documentElement.style.overflow;
		document.documentElement.style.overflow = 'hidden';
		queueMicrotask(() => input?.focus());
		return () => {
			document.documentElement.style.overflow = overflow;
			restoreFocus?.focus();
			restoreFocus = undefined;
		};
	});

	function show(): void {
		query = '';
		open = true;
	}

	function close(): void {
		open = false;
	}

	async function run(command: IdeCommand): Promise<void> {
		close();
		await command.run();
	}

	function onWindowKeydown(event: KeyboardEvent): void {
		if (
			event.key === 'F1' ||
			((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLocaleLowerCase() === 'p')
		) {
			event.preventDefault();
			if (open) close();
			else show();
		} else if (event.key === 'Escape' && open) {
			event.preventDefault();
			close();
		}
	}

	function onInputKeydown(event: KeyboardEvent): void {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (results.length === 0) return;
			const delta = event.key === 'ArrowDown' ? 1 : -1;
			active = (active + delta + results.length) % results.length;
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const command = results[active];
			if (command) void run(command);
		}
	}

	/* Options are reached through the input's aria-activedescendant, not Tab,
	 * so the ring is the input and the close button, both bound. */
	function trapFocus(event: KeyboardEvent): void {
		if (event.key !== 'Tab' || !input || !closeButton) return;
		if (event.shiftKey && document.activeElement === input) {
			event.preventDefault();
			closeButton.focus();
		} else if (!event.shiftKey && document.activeElement === closeButton) {
			event.preventDefault();
			input.focus();
		}
	}
</script>

<svelte:window onkeydown={onWindowKeydown} />

{#if open}
	<div
		class="palette-scrim"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) close();
		}}
	>
		<div
			class="palette"
			role="dialog"
			tabindex="-1"
			aria-modal="true"
			aria-labelledby="ide-command-title"
			onkeydown={trapFocus}
		>
			<header class="palette-head">
				<h2 id="ide-command-title" class="visually-hidden">{t('Playground commands')}</h2>
				<input
					class="field"
					bind:this={input}
					bind:value={query}
					onkeydown={onInputKeydown}
					type="text"
					role="combobox"
					aria-label={t('Filter playground commands')}
					aria-expanded="true"
					aria-controls="ide-command-results"
					aria-activedescendant={results[active] ? `ide-command-${results[active]!.id}` : undefined}
					placeholder={t('Type a command…')}
					autocomplete="off"
					spellcheck="false"
				/>
				<button
					class="btn"
					bind:this={closeButton}
					type="button"
					onclick={close}
					aria-label={t('Close playground commands')}
				>
					{t('Close')}
				</button>
			</header>

			<ul id="ide-command-results" role="listbox" aria-label={t('Playground commands')}>
				{#each results as command, index (command.id)}
					<li role="presentation">
						<button
							id={`ide-command-${command.id}`}
							type="button"
							class="palette-option"
							role="option"
							tabindex="-1"
							aria-selected={index === active}
							{@attach (node) => {
								if (index === active) node.scrollIntoView({ block: 'nearest' });
							}}
							onpointerenter={() => (active = index)}
							onclick={() => void run(command)}
						>
							<span class="entry-title">{t(command.label)}</span>
							<span class="entry-hint">{t(command.detail)}</span>
							{#if command.shortcut}<kbd>{t(command.shortcut)}</kbd>{/if}
						</button>
					</li>
				{:else}
					<li class="palette-empty" role="option" aria-selected="false">
						{t('No matching command.')}
					</li>
				{/each}
			</ul>
			<footer class="palette-foot">
				<span><kbd>↑</kbd><kbd>↓</kbd> {t('navigate')}</span>
				<span><kbd>{t('Enter')}</kbd> {t('run')}</span>
				<span><kbd>{t('Esc')}</kbd> {t('close')}</span>
			</footer>
		</div>
	</div>
{/if}
