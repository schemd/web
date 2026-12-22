<script lang="ts">
	import { page } from '$app/state';
	import { useLanguage, unlocalized } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';

	export interface EcosystemNavPackage {
		readonly name: string;
		readonly slug: string;
		readonly latest: string | undefined;
		readonly installedVersion: string | undefined;
		readonly published: boolean;
		readonly capability: string;
		readonly summary: string;
	}

	let { packages }: { packages: readonly EcosystemNavPackage[] } = $props();
	const { t, href } = useLanguage();

	let open = $state(false);
	let trigger = $state<HTMLButtonElement>();
	let root = $state<HTMLElement | undefined>();

	const pathname = $derived(unlocalized(page.url.pathname));
	const activeSlug = $derived.by(() => {
		if (pathname === '/packages/core-rs' || pathname.startsWith('/docs/rust/')) return 'core-rs';
		if (pathname === '/packages/spice') return 'spice';
		if (pathname.startsWith('/packages')) {
			const param = page.params['pkg'] ?? page.url.searchParams.get('pkg');
			if (param && packages.some((pkg) => pkg.slug === param)) return param;
			return 'suite';
		}
		return 'core';
	});

	const publishedCount = $derived(
		packages.filter((pkg) => pkg.published && pkg.name.startsWith('@schemd/')).length
	);

	function close(): void {
		open = false;
	}

	function onWindowClick(event: Event): void {
		if (!open || !root) return;
		if (event.target instanceof Node && !root.contains(event.target)) close();
	}

	function onWindowKeydown(event: KeyboardEvent): void {
		if (open && event.key === 'Escape') {
			close();
			trigger?.focus();
		}
	}
</script>

<svelte:window onclick={onWindowClick} onfocusin={onWindowClick} onkeydown={onWindowKeydown} />

<div class="pkg-switcher" bind:this={root}>
	<button
		type="button"
		class="scope-trigger"
		aria-expanded={open}
		bind:this={trigger}
		aria-controls="ecosystem-scope-menu"
		aria-label={`${activeSlug} — ${t('Switch @schemd package')}`}
		onclick={() => (open = !open)}
	>
		<span class="scope-slash" aria-hidden="true">/</span>
		<span class="scope-name">{activeSlug}</span>
		<svg
			width="12"
			height="12"
			viewBox="0 0 12 12"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M3 4.5 6 7.5 9 4.5" />
		</svg>
	</button>

	{#if open}
		<div
			id="ecosystem-scope-menu"
			class="scope-sheet"
			role="region"
			aria-label={t('@schemd packages')}
		>
			<div class="scope-head">
				<strong>@schemd</strong>
				<span class="tabular">
					{t('{0} packages · {1} on npm', [packages.length, publishedCount])}
				</span>
			</div>
			<div class="scope-list">
				{#each packages as pkg (pkg.name)}
					<a
						class="scope-item"
						href={href(packageHref(pkg.slug))}
						aria-current={activeSlug === pkg.slug ? 'page' : undefined}
						onclick={close}
					>
						<span class="scope-item-top">
							<span class="scope-item-name">{pkg.name}</span>
							<span class="scope-badges">
								{#if pkg.installedVersion && pkg.slug !== 'mcp'}
									<span class="badge live">{t('Live')}</span>
								{/if}
								<span class="badge ver">
									{pkg.latest ? 'v' + pkg.latest : t('Preview')}
								</span>
							</span>
						</span>
						<span class="scope-item-desc">{t(pkg.summary)}</span>
					</a>
				{/each}
			</div>
			<div class="scope-foot">
				<a href={href('/packages')} onclick={close}>{t('All packages')}</a>
				<a href={href('/packages/pipeline')} onclick={close}>{t('Pipeline')}</a>
				<a href={href('/packages/compatibility')} onclick={close}>{t('Compatibility')}</a>
				<a href={href('/packages/releases')} onclick={close}>{t('Releases')}</a>
			</div>
		</div>
	{/if}
</div>

<style>
	.pkg-switcher {
		position: relative;
		flex-shrink: 0;
	}

	.scope-trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-block-size: 30px;
		padding: 0.15rem 0.5rem;
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink);
		font-family: var(--font-mono);
		font-size: 0.78rem;
		font-weight: 600;
		line-height: 1;
		white-space: nowrap;

		&:hover,
		&[aria-expanded='true'] {
			border-color: var(--accent);
			color: var(--accent);
		}
	}

	.scope-slash {
		color: var(--ink-faint);
	}

	.scope-sheet {
		position: absolute;
		inset-block-start: calc(100% + 8px);
		inset-inline-start: 0;
		z-index: 80;
		inline-size: min(360px, calc(100vw - 1.5rem));
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
		background: var(--bg);
		color: var(--ink);
		box-shadow: 0 20px 48px -12px rgb(0 0 0 / 0.45);
		overflow: hidden;
	}

	.scope-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.65rem 0.9rem;
		border-block-end: 1px solid var(--line);
		font-size: 0.78rem;
		color: var(--ink-mute);

		& strong {
			font-family: var(--font-mono);
			color: var(--accent);
			font-size: 0.85rem;
		}
	}

	.scope-list {
		display: grid;
		padding: 0.35rem;
		max-block-size: 60vh;
		overflow-y: auto;
	}

	.scope-item {
		display: grid;
		gap: 0.2rem;
		padding: 0.55rem 0.65rem;
		border-radius: 7px;
		color: var(--ink);
		text-decoration: none;

		&:hover {
			background: var(--wash);
			text-decoration: none;
		}

		&[aria-current='page'] {
			background: var(--mark);
			outline: 1px solid var(--accent);
		}
	}

	.scope-item-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.scope-item-name {
		font-family: var(--font-mono);
		font-size: 0.86rem;
		font-weight: 700;
	}

	.scope-badges {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		flex-shrink: 0;
	}

	.badge {
		font-family: var(--font-mono);
		font-size: 0.7rem;
		font-weight: 600;
		padding: 0.08rem 0.38rem;
		border-radius: 4px;
	}

	.badge.ver {
		background: var(--line);
		color: var(--ink);
	}

	.badge.live {
		color: var(--ok);
	}

	.scope-item-desc {
		font-size: 0.79rem;
		line-height: 1.38;
		color: var(--ink-mute);
	}

	.scope-foot {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 0.9rem;
		padding: 0.6rem 0.9rem;
		border-block-start: 1px solid var(--line);
		background: var(--bg-inset);
		font-size: 0.78rem;
		font-weight: 600;

		& a {
			color: var(--accent);

			&:hover {
				text-decoration: underline;
			}
		}
	}

	@media (max-width: 1020px) {
		.scope-sheet {
			position: fixed;
			inset-block-start: 52px;
			inset-inline: 0.75rem;
			inline-size: auto;
		}
	}
</style>
