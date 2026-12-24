<script lang="ts">
	import { page } from '$app/state';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import Seo from '#lib/components/Seo.svelte';
	import Command from '../../packages/Command.svelte';
	import type { PageProps } from './$types';
	const { t, href, locale } = useLanguage();
	let { data }: PageProps = $props();
	const guide = $derived(data.guide);
</script>

{#if guide}
	<Seo
		title={t(guide.title) + ' · schemd'}
		description={guide.intro}
		canonicalPath={'/guides/' + guide.slug}
		type="article"
		jsonLd={JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'TechArticle',
			headline: t(guide.title),
			description: t(guide.intro),
			url: page.url.origin + href('/guides/' + guide.slug),
			inLanguage: locale(),
			about: {
				'@type': 'SoftwareSourceCode',
				name: guide.name,
				url: page.url.origin + href(packageHref(guide.pkg))
			}
		})}
	/>
	<article>
		<header class="phead">
			<a href={href('/guides')}>{t('Circuit guides')}</a> /
			<a href={href(packageHref(guide.pkg))}>{guide.name}</a>
			<h1>{t(guide.title)}</h1>
			<p class="lead">{t(guide.intro)}</p>
		</header>
		<div class="work">
			<figure>
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiled on the server from a bundled circuit -->
				{@html guide.svg}
				<figcaption>
					{t(guide.caption)}
					<a class="btn primary" href={href(guide.playground)}>{t('Open in the playground')}</a>
				</figcaption>
			</figure>
			<section>
				<h2>{t('Save these files')}</h2>
				{#each guide.files as file (file.name)}
					<h3>{file.name}</h3>
					<Command text={file.text} language={file.language} label={file.name} />
				{/each}
				<h2>{t('Install and run')}</h2>
				<Command text={guide.command} />
				<p>{t(guide.check)}</p>
				{#if guide.extra}
					{@const name = guide.extra.language === 'shell' ? t('Run in CI') : guide.extra.name}
					<h3>{name}</h3>
					<Command text={guide.extra.text} language={guide.extra.language} label={name} />
				{/if}
				<p>
					<a href={href(guide.docs)}>{t('Documentation')}</a> ·
					<a href={href(packageHref(guide.pkg))}>{t('Package reference')}</a>
				</p>
			</section>
		</div>
	</article>
{:else}
	<Seo
		title="Circuit diagram guides · schemd"
		description="Choose a task to get a working circuit, the code that renders it and an editable example."
		canonicalPath="/guides"
	/>
	<header class="phead">
		<h1>{t('Circuit guides')}</h1>
		<p class="lead">
			{t(
				'Choose a task to get a working circuit, the code that renders it and an editable example.'
			)}
		</p>
	</header>
	<ul>
		{#each data.guides ?? [] as link (link.slug)}
			<li><a href={href('/guides/' + link.slug)}>{t(link.title)}</a><code>{link.name}</code></li>
		{/each}
	</ul>
{/if}

<style>
	article {
		max-inline-size: 1200px;
		margin-inline: auto;
	}
	.work {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
		gap: clamp(20px, 4vw, 56px);
		align-items: start;
	}
	figure {
		margin: 0;
		position: sticky;
		top: 6rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		padding: 1rem;
	}
	figure :global(svg) {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-height: 52vh;
	}
	figcaption,
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
		border-top: 1px solid var(--line);
		padding-block: 1rem;
	}
	figcaption {
		margin-top: 1rem;
		padding-bottom: 0;
	}
	section {
		min-width: 0;
	}
	h2 {
		margin: 1.5rem 0 0.75rem;
	}
	h2:first-child {
		margin-top: 0;
	}
	h3 {
		font: var(--text-sm)/1.6 var(--font-mono);
		margin: 1rem 0 0.5rem;
	}
	p {
		max-inline-size: 68ch;
		line-height: 1.6;
	}
	ul {
		max-inline-size: 54rem;
		padding: 0;
	}
	@media (max-width: 850px) {
		.work {
			grid-template-columns: minmax(0, 1fr);
		}
		figure {
			position: static;
		}
	}
</style>
