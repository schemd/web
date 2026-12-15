<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();
	let {
		packages,
		active = 'core'
	}: { packages: readonly { slug: string; latest?: string }[]; active?: string } = $props();
</script>

<nav class="selector-tabs" aria-label={t('Package release histories')}>
	{#each packages as pkg}
		<a
			href={href('/packages/releases?pkg=' + pkg.slug)}
			aria-current={active === pkg.slug ? 'true' : undefined}
		>
			@schemd/{pkg.slug} <small>{pkg.latest ? 'v' + pkg.latest : t('Preview')}</small>
		</a>
	{/each}
</nav>

<style>
	nav {
		gap: 6px;
	}
	a {
		font: 600 0.79rem var(--font-mono);
		border: 1px solid var(--line);
		overflow-wrap: anywhere;
	}
	a[aria-current] {
		color: var(--mark-ink);
		background: var(--mark);
		border-color: transparent;
	}
	small {
		font-weight: 400;
		font-size: 0.74rem;
	}
	@media (max-width: 680px) {
		a small {
			display: none;
		}
		nav a {
			font-size: 0.75rem;
			padding: 8px;
		}
	}
</style>
