<script lang="ts">
	import type { Snippet } from 'svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { href, t } = useLanguage();
	let {
		name,
		version,
		kind = 'Rust crate',
		title,
		intro,
		sections,
		resources,
		action,
		children
	}: {
		name: string;
		version: string;
		kind?: string;
		title: string;
		intro: string;
		sections: { title: string; path: string; active?: boolean }[];
		resources?: Snippet;
		action?: Snippet;
		children: Snippet;
	} = $props();
</script>

<article class="page guide" lang="en">
	<aside>
		<a class="back" href={href('/packages')}>← {t('Packages')}</a>
		<div class="spine"><b>{name}</b><span>{kind} · {version}</span></div>
		<nav aria-label={name + ' guide'}>
			{#each sections as s, i (s.path)}
				<a href={s.path} aria-current={s.active ? 'page' : undefined}>
					<small>{String(i + 1).padStart(2, '0')}</small>{s.title}
				</a>
			{/each}
		</nav>
		<div class="resources">{@render resources?.()}</div>
	</aside>
	<div class="leaf">
		<header>
			<div>
				<h1>{title}</h1>
				<p>{intro}</p>
			</div>
			{@render action?.()}
		</header>
		{@render children()}
	</div>
</article>

<style>
	.guide {
		max-width: 1480px;
		margin-inline: auto;
		padding-block: clamp(1.25rem, 3vw, 3rem) 5rem;
		display: grid;
		grid-template-columns: clamp(11.5rem, 16vw, 14rem) minmax(0, 1fr);
		gap: clamp(1.5rem, 3vw, 3.2rem);
		align-items: start;
	}
	.leaf {
		min-width: 0;
	}
	aside {
		border-right: 1px solid var(--line);
		position: sticky;
		top: calc(var(--header-h) + 1.4rem);
		padding: 0 1.1rem 1rem 0;
		font-size: var(--text-sm);
	}
	.back {
		font-size: var(--text-xs);
		color: var(--ink-mute);
	}
	.spine {
		display: grid;
		gap: 0.35rem;
		margin: 1.6rem 0 1rem;
	}
	.spine b {
		white-space: nowrap;
		font: 600 1rem var(--font-mono);
		letter-spacing: -0.04em;
	}
	.spine span,
	small {
		color: var(--ink-mute);
		font: var(--text-xs) var(--font-mono);
	}
	nav a {
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		border-left: 2px solid transparent;
		padding: 0.62rem 0.45rem;
		line-height: 1.35;
	}
	nav a[aria-current] {
		border-color: var(--accent);
		background: var(--bg-inset);
		font-weight: 650;
	}
	nav a:hover,
	nav a[aria-current] small,
	.resources :global(a:hover) {
		color: var(--accent);
	}
	.resources {
		margin-top: 1.2rem;
		border-top: 1px solid var(--line);
		padding-top: 1.2rem;
		display: grid;
		gap: 0.8rem;
		color: var(--ink-mute);
		font-size: var(--text-xs);
	}
	header {
		display: flex;
		align-items: center;
		gap: 1.2rem;
		justify-content: space-between;
		margin-bottom: 1.55rem;
	}
	header h1 {
		font-size: clamp(2rem, 3.4vw, 3.6rem);
		line-height: 1.06;
		letter-spacing: -0.052em;
		font-weight: 680;
		overflow-wrap: anywhere;
	}
	header p {
		color: var(--ink-mute);
		line-height: 1.5;
		max-width: 63ch;
		margin: 0.6rem 0 0;
		font-size: 1rem;
	}
	.leaf :global(.bar) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		flex-wrap: wrap;
		padding: 0.6rem 0 0.7rem;
		border-top: 1px solid var(--line);
	}
	.leaf :global(.bar label) {
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.7rem;
		font: var(--text-xs) var(--font-mono);
		color: var(--ink-mute);
	}
	.leaf :global(select) {
		min-width: 0;
		max-width: min(50vw, 25rem);
		padding: 0.45rem 0.6rem;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--bg);
		color: var(--ink);
		font: 550 var(--text-sm) var(--font-sans);
	}
	.leaf :global(.bench) {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--line);
	}
	.leaf :global(.notes) {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1.25rem 2.5rem;
		margin-top: 2.2rem;
		border-top: 1px solid var(--line);
		padding-top: 1.5rem;
		scroll-margin-top: 6rem;
	}
	.leaf :global(.notes > *) {
		min-width: 0;
	}
	.leaf :global(.notes h2) {
		font-size: 1.35rem;
		letter-spacing: -0.03em;
	}
	.leaf :global(.notes p) {
		margin: 0.55rem 0;
		color: var(--ink-mute);
		line-height: 1.58;
		font-size: 0.94rem;
	}
	.leaf :global(.notes a) {
		color: var(--accent);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	@media (max-width: 1150px) {
		header {
			flex-wrap: wrap;
		}
		.guide {
			gap: 1.25rem;
		}
	}
	@media (max-width: 990px) {
		.guide {
			grid-template-columns: minmax(0, 1fr);
			padding-top: 0.9rem;
		}
		aside {
			position: static;
			border: none;
			padding: 0;
		}
		.spine {
			display: inline-flex;
			align-items: baseline;
			gap: 0.6rem;
			margin: 0 0 0.75rem 0.8rem;
		}
		.spine b {
			font-size: 0.87rem;
		}
		nav {
			display: flex;
			overflow: auto;
			white-space: nowrap;
			border-bottom: 1px solid var(--line);
		}
		nav a {
			border: 0;
			border-bottom: 2px solid transparent;
			padding: 0.7rem 0.65rem;
		}
		small {
			display: none;
		}
		.resources {
			display: flex;
			flex-wrap: wrap;
			margin-top: 0.6rem;
			padding: 0;
			border: 0;
		}
	}
	@media (max-width: 745px) {
		.leaf :global(.bench),
		.leaf :global(.notes) {
			grid-template-columns: minmax(0, 1fr);
		}
		header {
			margin-bottom: 1rem;
		}
		.spine {
			display: flex;
			margin: 0.55rem 0 0.45rem;
			flex-wrap: wrap;
			justify-content: space-between;
			gap: 0.25rem;
		}
		.spine span {
			font-size: 0.75rem;
		}
	}
</style>
