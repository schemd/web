<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	/**
	 * Universal command palette (Cmd+K / Ctrl+K).
	 *
	 * A fully keyboard-driven overlay: type to filter the platform search
	 * index, navigate with arrow keys, activate with Enter, dismiss with
	 * Escape. Focus is trapped inside the dialog while it is open.
	 */
	import { goto } from '$app/navigation';
	import { ui } from '#lib/ui.svelte.ts';

	export interface PaletteEntry {
		readonly title: string;
		readonly hint: string;
		readonly href: string;
	}

	let { entries }: { entries: readonly PaletteEntry[] } = $props();

	let query = $state('');
	let rawActiveIndex = $state<{ readonly query: string; readonly index: number }>({
		query: '',
		index: 0
	});
	let input = $state<HTMLInputElement | undefined>();
	let closeButton = $state<HTMLButtonElement | undefined>();
	let restoreFocus: HTMLElement | undefined;

	const results = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		if (needle === '') return entries.slice(0, 12);
		return entries
			.map((entry) => {
				const haystack = `${entry.title} ${entry.hint}`.toLowerCase();
				const index = haystack.indexOf(needle);
				return { entry, score: index < 0 ? Number.POSITIVE_INFINITY : index };
			})
			.filter((scored) => Number.isFinite(scored.score))
			.sort((a, b) => a.score - b.score)
			.slice(0, 12)
			.map((scored) => scored.entry);
	});

	const activeIndex = $derived(
		rawActiveIndex.query === query && rawActiveIndex.index < results.length
			? rawActiveIndex.index
			: 0
	);

	function setActiveIndex(index: number): void {
		rawActiveIndex = { query, index };
	}

	$effect(() => {
		if (ui.paletteOpen) {
			restoreFocus =
				document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
			query = '';
			const previousOverflow = document.documentElement.style.overflow;
			document.documentElement.style.overflow = 'hidden';
			queueMicrotask(() => input?.focus());
			return () => {
				document.documentElement.style.overflow = previousOverflow;
			};
		} else if (restoreFocus) {
			restoreFocus.focus();
			restoreFocus = undefined;
		}
	});

	/* The options are not tab stops (the input owns them through
	 * aria-activedescendant), so the dialog's ring is the input and the close
	 * button, both bound. */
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

	function onWindowKeydown(event: KeyboardEvent): void {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			ui.paletteOpen = !ui.paletteOpen;
		} else if (event.key === 'Escape' && ui.paletteOpen) {
			ui.paletteOpen = false;
		}
	}

	function onInputKeydown(event: KeyboardEvent): void {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			setActiveIndex(Math.min(activeIndex + 1, Math.max(0, results.length - 1)));
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			setActiveIndex(Math.max(0, activeIndex - 1));
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const target = results[activeIndex];
			if (target) activate(target);
		}
	}

	function activate(entry: PaletteEntry): void {
		ui.paletteOpen = false;
		void goto(href(entry.href));
	}
</script>

<svelte:window onkeydown={onWindowKeydown} />

{#if ui.paletteOpen}
	<div
		class="palette-scrim"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) ui.paletteOpen = false;
		}}
	>
		<div
			class="palette"
			role="dialog"
			tabindex="-1"
			aria-modal="true"
			aria-labelledby="palette-title"
			onkeydown={trapFocus}
		>
			<div class="palette-head">
				<h2 id="palette-title" class="visually-hidden">{t('Command palette')}</h2>
				<input
					class="field"
					bind:this={input}
					bind:value={query}
					onkeydown={onInputKeydown}
					type="text"
					placeholder={t('Search documentation, playground, simulations…')}
					role="combobox"
					aria-label={t('Search commands and documentation')}
					aria-expanded="true"
					aria-controls="palette-results"
					aria-activedescendant={results.length > 0 ? `palette-option-${activeIndex}` : undefined}
					autocomplete="off"
					spellcheck="false"
				/>
				<button
					bind:this={closeButton}
					type="button"
					class="btn"
					onclick={() => (ui.paletteOpen = false)}
					aria-label={t('Close command palette')}
				>
					{t('Close')}
				</button>
			</div>
			<ul id="palette-results" role="listbox" aria-label={t('Search results')}>
				{#each results as entry, index (entry.href)}
					<li role="presentation">
						<button
							id={`palette-option-${index}`}
							type="button"
							class="palette-option"
							role="option"
							aria-selected={index === activeIndex}
							tabindex="-1"
							{@attach (node) => {
								if (index === activeIndex) node.scrollIntoView({ block: 'nearest' });
							}}
							onclick={() => activate(entry)}
							onpointerenter={() => setActiveIndex(index)}
						>
							<span class="entry-title">{t(entry.title)}</span>
							<span class="entry-hint">{t(entry.hint)}</span>
						</button>
					</li>
				{:else}
					<li class="palette-empty" role="option" aria-selected="false">
						{t('No matches. Try "ports".')}
					</li>
				{/each}
			</ul>
			<footer class="palette-foot">
				<span><kbd>↑</kbd> <kbd>↓</kbd> {t('navigate')}</span>
				<span><kbd>{t('Enter')}</kbd> {t('open')}</span>
				<span><kbd>{t('Esc')}</kbd> {t('dismiss')}</span>
			</footer>
		</div>
	</div>
{/if}
