<script lang="ts">
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();
	let { data }: PageProps = $props();
	const groups = $derived([...new Set(data.tools.map((tool) => tool.group))]);
</script>

<Seo
	title={t('Circuit design tools · schemd')}
	description={t(
		'Inspect a circuit, compare compiler releases, read the grammar and find package versions that work together.'
	)}
	canonicalPath="/tools"
/>

<header class="phead">
	<h1>{t('Tools')}</h1>
	<p class="lead">
		{t('To inspect a circuit, read a reference or see what a release changed.')}
	</p>
</header>
{#each groups as group (group)}
	<section>
		<h2>{t(group)}</h2>
		<ul>
			{#each data.tools.filter((tool) => tool.group === group) as tool (tool.href)}
				<li>
					<a href={href(tool.href)}><b>{t(tool.title)}</b><span>{t(tool.what)}</span></a>
				</li>
			{/each}
		</ul>
	</section>
{/each}

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 260px) minmax(0, 1fr);
		gap: 8px 32px;
		margin-block-start: 40px;
	}
	ul {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	a {
		display: grid;
		grid-template-columns: minmax(0, 200px) minmax(0, 1fr);
		gap: 2px 24px;
		padding: 12px 16px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
		color: var(--ink);

		&:hover {
			background: var(--control-hover);
			text-decoration: none;
		}
	}
	b {
		font-weight: 600;
	}
	span {
		color: var(--ink-mute);
	}
	a:hover span {
		color: var(--ink);
	}
	@media (max-width: 819px) {
		section,
		a {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
