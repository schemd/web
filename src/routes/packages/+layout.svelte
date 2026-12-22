<script lang="ts">
	import type { LayoutProps } from './$types';
	import { page } from '$app/state';
	import { useLanguage, unlocalized } from '#lib/i18n/index.ts';
	import './suite.css';
	let { children }: LayoutProps = $props();
	const { href, t } = useLanguage();
	const tabs = [
		['', 'Directory', 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
		['/pipeline', 'Pipeline', 'M2 4h7v7H2zM15 13h7v7h-7zM9 7h6q3 0 3 3v3'],
		['/compatibility', 'Compatibility', 'M2 6h12m4 0h4M2 18h5m4 0h11M14 3h4v6h-4zM7 15h4v6H7z'],
		['/releases', 'Releases', 'M3 3v7h7M3 10a9 9 0 1 1 2 8M12 7v6l4 2']
	] as const;
	const active = $derived(
		tabs.find(([path]) => unlocalized(page.url.pathname) === '/packages' + path)?.[0] ?? ''
	);
	const context = $derived(page.params.pkg ?? page.url.searchParams.get('pkg'));
	function target(path: string) {
		const link = '/packages' + path;
		if (!context || !/^[a-z0-9][a-z0-9._-]*$/.test(context)) return link;
		if (!path)
			return active && context !== 'core' ? '/packages/' + encodeURIComponent(context) : link;
		if (path === '/pipeline' && !['core', 'layout', 'json', 'circuitikz'].includes(context))
			return link;
		return link + '?pkg=' + encodeURIComponent(context);
	}
</script>

{#if !['/packages/core-rs', '/packages/spice'].includes(unlocalized(page.url.pathname))}<nav
		class="page"
		aria-label={t('Package tools')}
	>
		{#each tabs as [path, label, d]}
			<a href={href(target(path))} aria-current={path === active ? 'page' : undefined}>
				<svg
					width="17"
					height="17"
					viewBox="0 0 24 24"
					stroke="currentColor"
					stroke-width="1.7"
					fill="none"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path {d} />
				</svg>{t(label)}
			</a>
		{/each}
	</nav>{/if}
{@render children()}

<style>
	nav.page {
		display: flex;
		max-width: 1320px;
		gap: clamp(1rem, 3.5vw, 3rem);
		border-bottom: 1px solid var(--line);
		overflow: auto;
	}
	nav a {
		display: flex;
		gap: 0.45rem;
		align-items: center;
		padding: 1.1rem 0;
		font-size: 0.88rem;
		font-weight: 600;
		color: var(--ink-mute);
		border-bottom: 3px solid transparent;
	}
	nav a:hover,
	nav a[aria-current] {
		color: var(--accent);
		border-color: currentColor;
	}
	@media (max-width: 600px) {
		nav.page {
			gap: 0.6rem;
			justify-content: space-between;
		}
		nav a {
			font-size: 0.77rem;
			flex-direction: column;
			padding: 0.8rem 0;
		}
	}
</style>
