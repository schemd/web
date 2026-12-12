<script lang="ts">
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();
	let { data }: PageProps = $props();
	const active = $derived(data.active);
	const guide = $derived(data.guide);
	const commands = { npm: 'npm install', bun: 'bun add', pnpm: 'pnpm add', yarn: 'yarn add' };
	let manager = $state<keyof typeof commands>('npm');
	let copied = $state('');
	let timer: ReturnType<typeof setTimeout>;
	async function copy(value: string) {
		try {
			await navigator.clipboard.writeText(value);
			copied = value;
			clearTimeout(timer);
			timer = setTimeout(() => (copied = ''), 1800);
		} catch {
			window.prompt(t('Copy this text'), value);
		}
	}
	const paths = {
		compile: 'M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
		layout: 'M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4M6 16v-4h12v4',
		json: 'M9 3C3 3 9 12 3 12c6 0 0 9 6 9M15 3c6 0 0 9 6 9-6 0 0 9-6 9',
		circuitikz: 'M2 12h4l2-5 3 10 3-10 3 10 2-5h3',
		mcp: 'M4 11l7-7a3 3 0 014 4l-7 7m5-5 2-2a3 3 0 014 4l-6 6 3 3M5 15l2 2a3 3 0 004 0l5-5',
		other: 'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5M12 12v10'
	};
	const title = $derived(active?.name ?? t('Packages'));
	const intro = $derived(
		active
			? t(active.summary)
			: t(
					'Start with the compiler. Add automatic layout, structured data, TeX conversion or an MCP server as you need them.'
				)
	);
</script>

<Seo title={title + ' · schemd'} description={intro} />
{#snippet icon(item: PageProps['data']['entries'][number])}
	<span class={'glyph ' + item.capability}>
		<svg
			width="24"
			height="24"
			viewBox="0 0 24 24"
			aria-hidden="true"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d={paths[item.capability]} />
		</svg>
	</span>
{/snippet}

{#snippet copyButton(text: string)}
	<button
		class="copy"
		type="button"
		onclick={() => copy(text)}
		aria-label={copied === text
			? t('Copied')
			: t('Copy {0}', [text.length > 90 ? t('example') : text])}
		title={t('Copy')}
	>
		<svg
			width="17"
			height="17"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			aria-hidden="true"
		>
			{#if copied === text}<path d="m4 12 5 5L21 5" />{:else}<rect
					x="8"
					y="8"
					width="13"
					height="13"
					rx="2"
				/><path d="M5 16H3V3h13v2" />{/if}
		</svg>
	</button>
{/snippet}

{#snippet managers()}
	<div class="seg" role="group" aria-label={t('Package manager')}>
		{#each Object.keys(commands) as key}<button
				type="button"
				aria-pressed={manager === key}
				onclick={() => (manager = key as keyof typeof commands)}
			>
				{key}
			</button>{/each}
	</div>
{/snippet}

<article class="page catalog">
	{#if !active}
		<header class="hero">
			<div>
				<div class="eyebrow">@schemd</div>
				<h1>{title}</h1>
				<p>{intro}</p>
			</div>
			<nav class="network" aria-label={t('Package connections')}>
				<svg
					viewBox="0 0 520 180"
					preserveAspectRatio="none"
					aria-hidden="true"
					fill="none"
					stroke="currentColor"
					stroke-width="1.7"
				>
					<path
						d="M70 39h84q10 0 10 10v17q0 10 10 10h86M70 141h84q10 0 10-10v-17q0-10 10-10h86M450 39h-84q-10 0-10 10v17q0 10-10 10h-86M450 141h-84q-10 0-10-10v-17q0-10-10-10h-86"
					/>
					{#each [76, 104] as y}{#each [188, 332] as x}<circle
								cx={x}
								cy={y}
								r="3"
								fill="currentColor"
							/>{/each}{/each}
				</svg>
				{#each ['core', 'layout', 'json', 'circuitikz', 'mcp'] as slug}
					<a class={slug} href={href('/packages/' + slug)}>{slug}</a>
				{/each}
			</nav>
		</header>
		<div class="bar">
			<h2>{t('All packages')} <small>{data.entries.length}</small></h2>
			{@render managers()}
		</div>
		<ul>
			{#each data.entries as item (item.name)}
				<li>
					<a href={href('/packages/' + item.slug)} class="entry">
						{@render icon(item)}
						<span>
							<strong>{item.name}</strong>
							<small>{item.latest ? 'v' + item.latest : t('Preview')}</small><span class="desc">
								{t(item.summary)}
							</span>
						</span>
						<span class="arrow" aria-hidden="true">→</span>
					</a>
					{#if item.published}
						{@const cmd = commands[manager] + ' ' + item.name}
						<div class="install"><code>{cmd}</code>{@render copyButton(cmd)}</div>
					{:else}
						<a class="repo" href={item.repoUrl}>{t('View source')} ↗</a>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<nav class="rail" aria-label={t('Packages')}>
			<a href={href('/packages')}>← {t('All packages')}</a>
			{#each data.entries as item (item.name)}
				<a
					href={href('/packages/' + item.slug)}
					aria-current={item.name === active.name ? 'page' : undefined}
				>
					{item.slug}
				</a>
			{/each}
		</nav>
		<header class="detail">
			<div class="heading">
				{@render icon(active)}
				<h1>{active.name}</h1>
				<small>{active.latest ? 'v' + active.latest : t('Preview')}</small>
			</div>
			<p>{intro}</p>
			<div class="facts">
				<a href={active.repoUrl}>GitHub ↗</a>
				{#if active.published}<a href={active.npmUrl}>npm ↗</a>{/if}
				{#if active.peerCoreRange}<span>
						<a href={href('/packages/core')}>@schemd/core</a>
						{active.peerCoreRange}
					</span>{/if}
				{#if active.unpackedSize}<span>
						{t('{0} KiB unpacked', [(active.unpackedSize / 1024).toFixed(1)])}
					</span>{/if}
				{#if active.installedVersion && active.slug !== 'mcp'}<span>
						{t('On this site · v{0}', [active.installedVersion])}
					</span>{/if}
			</div>
		</header>
		{#if active.published}
			{@const cmd = commands[manager] + ' ' + active.name}
			<div class="setup">
				{@render managers()}
				<div class="install"><code>{cmd}</code>{@render copyButton(cmd)}</div>
			</div>
		{:else}
			<p class="notice">
				{t(
					'This package is in development. Explore the example below or build it from the repository.'
				)}
			</p>
		{/if}
		{#if guide}
			<section class="demo">
				<div class="code">
					<div class="bar">
						<strong>
							{active.slug === 'mcp' ? t('MCP client configuration') : guide.language}
						</strong>{@render copyButton(guide.code)}
					</div>
					<!-- eslint-disable svelte/no-at-html-tags -- reviewed examples rendered on the server -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard scrolling for wide examples.) -->
					<pre tabindex="0"><code
							>{#if guide.highlighted}{@html guide.highlighted}{:else}{guide.code}{/if}</code
						></pre>
					<!-- eslint-enable svelte/no-at-html-tags -->
				</div>
				{#if guide.drawing}
					<div class="canvas">
						<div class="bar">
							<strong>{t('Compiled drawing')}</strong><a href={href(guide.drawing.link)}>
								{t('Open in playground')} ↗
							</a>
						</div>
						<div class="drawing">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -- server compiler output for a fixed source -->
							{@html guide.drawing.html}
						</div>
					</div>
				{:else}
					<div class="instructions">
						<h2>{t('Connect your client')}</h2>
						<ol>
							<li>{t('Install Node.js 24 or newer.')}</li>
							<li>
								{t(
									'Merge the schemd entry into your client’s mcpServers configuration and restart the client.'
								)}
							</li>
							<li>{t('Check for schemd_compile in the tools list, then ask for a drawing.')}</li>
						</ol>
						<a href={href('/docs/' + data.latest + '/machine-interfaces')}>
							{t('Machine interfaces')} →
						</a>
					</div>
				{/if}
			</section>
			<section class="reference">
				<h2>{t('Quick reference')}</h2>
				<dl>
					{#each guide.topics as [name, detail]}<div>
							<dt>{name}</dt>
							<dd>{t(detail)}</dd>
						</div>{/each}
				</dl>
				{#if active.slug === 'core'}<a href={href('/docs/' + data.latest + '/overview')}>
						{t('Read the documentation')} →
					</a>{/if}
			</section>
		{:else}
			<a class="btn btn-solid" href={active.repoUrl}>{t('Read the package README')} ↗</a>
		{/if}
	{/if}
</article>

<style>
	.catalog {
		padding-block: clamp(1.5rem, 3vw, 3rem) 4rem;
		max-width: 1120px;
	}
	.hero,
	.demo {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		align-items: center;
		gap: 3rem;
	}
	.hero {
		margin-bottom: 2.25rem;
	}
	.eyebrow,
	code,
	small,
	dt,
	.network a {
		font-family: var(--font-mono);
	}
	.eyebrow {
		color: var(--accent);
		font-weight: 600;
		margin-bottom: 0.45rem;
	}
	h1 {
		font-size: clamp(2.3rem, 5vw, 4.3rem);
		letter-spacing: -0.05em;
		line-height: 1.05;
		overflow-wrap: anywhere;
	}
	h2 {
		font-size: 1.35rem;
		letter-spacing: -0.025em;
	}
	header p {
		margin: 0.85rem 0 0;
		font-size: 1.15rem;
		color: var(--ink-mute);
		max-width: 48ch;
	}
	.network {
		position: relative;
		isolation: isolate;
		background: var(--canvas-dots), var(--bg-inset);
		background-size: 16px 16px;
		border-radius: var(--radius-lg);
		height: clamp(165px, 16vw, 205px);
		border: 1px solid var(--line);
	}
	.network svg {
		width: 100%;
		height: 100%;
		position: absolute;
		color: var(--accent);
		z-index: -1;
	}
	.network a {
		position: absolute;
		display: grid;
		place-items: center;
		transform: translate(-50%, -50%);
		background: var(--bg);
		box-shadow: 0 3px 0 var(--line);
		border: 1px solid var(--line-strong);
		border-radius: 8px;
		font-size: clamp(0.72rem, 1.3vw, 0.9rem);
		font-weight: 600;
		padding: 0.45rem 0.75rem;
		color: var(--ink);
		left: 16%;
		top: 22%;
	}
	.network .core {
		top: 50%;
		left: 50%;
		padding: 0.9rem 1.25rem;
		background: var(--mark);
		color: var(--mark-ink);
		border-color: var(--accent);
		font-size: 1rem;
	}
	.network .json,
	.network .mcp {
		left: 84%;
	}
	.network .circuitikz,
	.network .mcp {
		top: 78%;
	}
	.network a:hover,
	.network a:focus-visible {
		background: var(--accent);
		color: var(--accent-ink);
		text-decoration: none;
	}
	.bar,
	.setup,
	.facts,
	.heading,
	.rail,
	.install,
	.entry,
	ul li {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.bar {
		justify-content: space-between;
		flex-wrap: wrap;
	}
	ul {
		list-style: none;
		margin: 1rem 0;
		padding: 0;
		border-top: 1px solid var(--line);
	}
	ul li {
		position: relative;
		padding: 1.2rem 0.5rem 1.2rem 0;
		border-bottom: 1px solid var(--line);
	}
	.entry {
		flex: 1;
		min-width: 0;
		color: var(--ink);
		padding-right: 2rem;
	}
	.entry:hover {
		text-decoration: none;
	}
	.entry:hover strong,
	.entry:hover .arrow {
		color: var(--accent);
	}
	.entry:after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.entry strong {
		font-size: 1.18rem;
		letter-spacing: -0.025em;
		overflow-wrap: anywhere;
	}
	small {
		display: inline-block;
		font-size: 0.78rem;
		font-weight: 500;
		letter-spacing: 0;
		vertical-align: middle;
		color: var(--ink-mute);
		background: var(--wash);
		border-radius: 5px;
		padding: 0.1rem 0.4rem;
	}
	.desc {
		display: block;
		font-size: 0.96rem;
		color: var(--ink-mute);
		margin-top: 0.18rem;
	}
	.arrow {
		position: absolute;
		right: 0.5rem;
		font-size: 1.5rem;
	}
	.glyph {
		flex: none;
		width: 48px;
		height: 48px;
		display: grid;
		place-items: center;
		border-radius: 12px;
		background: var(--wash);
		color: var(--accent);
	}
	.glyph.compile {
		background: #d9f7de;
		color: #076452;
	}
	.glyph.json {
		background: #ffecd0;
		color: #9b4b0a;
	}
	.glyph.layout {
		background: #dfeaff;
		color: #2850a0;
	}
	.glyph.circuitikz {
		background: #fce1eb;
		color: #a12c56;
	}
	.glyph.mcp {
		background: #ede5ff;
		color: #6742ae;
	}
	.install,
	.repo {
		position: relative;
		margin-right: 2.8rem;
		font-size: 0.85rem;
	}
	.install {
		background: var(--bg-inset);
		border: 1px solid var(--line);
		padding-left: 0.85rem;
		border-radius: 8px;
		gap: 0.55rem;
		justify-content: space-between;
	}
	.install code {
		overflow-wrap: anywhere;
	}
	.copy {
		display: grid;
		place-items: center;
		min-width: 38px;
		min-height: 38px;
		color: inherit;
		border-radius: 6px;
	}
	.copy:hover {
		background: color-mix(in srgb, currentColor 10%, transparent);
	}
	.rail {
		flex-wrap: wrap;
		gap: 0.28rem;
		font-size: 0.93rem;
	}
	.rail a {
		padding: 0.3rem 0.7rem;
		color: var(--ink-mute);
		border-radius: 6px;
	}
	.rail a:first-child {
		padding-left: 0;
		color: var(--accent);
	}
	.rail [aria-current] {
		background: var(--wash);
		color: var(--accent);
		font-weight: 650;
	}
	.detail {
		margin: 2rem 0 1.45rem;
	}
	.heading {
		flex-wrap: wrap;
		gap: 0.7rem;
	}
	.heading h1 {
		font-size: clamp(1.6rem, 4vw, 2.85rem);
	}
	.detail p {
		max-width: none;
	}
	.facts {
		margin-top: 1rem;
		color: var(--ink-mute);
		font-size: 0.9rem;
		flex-wrap: wrap;
		gap: 0.45rem 1.35rem;
	}
	.setup {
		flex-wrap: wrap;
		gap: 0.6rem;
	}
	.setup .install {
		font-size: 0.92rem;
		margin: 0;
	}
	.notice {
		border-left: 3px solid var(--accent);
		background: var(--wash);
		padding: 0.7rem 1rem;
	}
	.demo {
		align-items: stretch;
		gap: 0;
		margin-top: 1.6rem;
		border-radius: var(--radius-lg);
		overflow: hidden;
		border: 1px solid var(--line);
	}
	.demo .bar {
		min-height: 50px;
		font-size: 0.9rem;
		padding: 0.4rem 1rem;
		border-bottom: 1px solid color-mix(in srgb, currentColor 16%, transparent);
	}
	.code {
		background: #12282c;
		color: #eaf8f7;
		min-width: 0;
	}
	pre {
		margin: 0;
		padding: 1.2rem;
		overflow: auto;
		line-height: 1.6;
		font-size: 0.84rem;
		max-height: 380px;
		tab-size: 2;
	}
	pre :global(span) {
		color: color-mix(in srgb, var(--shiki-negative, currentColor) 64%, white);
	}
	.canvas {
		display: flex;
		flex-direction: column;
	}
	.drawing {
		display: grid;
		place-items: center;
		flex: 1;
		background: var(--canvas-dots), var(--bg-inset);
		background-size: 18px 18px;
		padding: 1.4rem;
		min-height: 210px;
	}
	.drawing :global(figure) {
		margin: 0;
		width: 100%;
	}
	.drawing :global(figcaption) {
		display: none;
	}
	.drawing :global(svg) {
		width: 100%;
		height: auto;
		max-height: 300px;
	}
	.instructions {
		padding: 1.5rem;
	}
	ol {
		padding-left: 1.25rem;
	}
	ol li {
		margin-bottom: 0.65rem;
	}
	.reference {
		margin-top: 2.25rem;
	}
	dl div {
		display: grid;
		grid-template-columns: 32% 1fr;
		gap: 1.5rem;
		padding-block: 1rem;
		border-top: 1px solid var(--line);
	}
	dt {
		font-weight: 600;
		overflow-wrap: anywhere;
		font-size: 0.94rem;
	}
	dd {
		margin: 0;
		color: var(--ink-mute);
	}
	@media (max-width: 900px) {
		.hero {
			gap: 1.5rem;
		}
		ul .install code {
			display: none;
		}
		ul .install {
			padding: 0;
		}
		.demo {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 700px) {
		.hero {
			grid-template-columns: minmax(0, 1fr);
			margin-bottom: 1.5rem;
		}
		.glyph {
			width: 36px;
			height: 36px;
		}
		.entry {
			align-items: flex-start;
			gap: 0.65rem;
		}
		.entry strong {
			font-size: 1rem;
		}
		.heading h1 {
			font-size: clamp(1.17rem, 5vw, 1.75rem);
		}
		.network a {
			padding-inline: 0.44rem;
		}
		.network .core {
			padding: 0.6rem 0.8rem;
		}
		.bar {
			gap: 0.65rem;
		}
		ul .install {
			margin: 0;
		}
		ul li {
			gap: 0.25rem;
		}
		.entry {
			padding-right: 0;
		}
		.arrow,
		.repo {
			display: none;
		}
		dl div {
			grid-template-columns: 1fr;
			gap: 0.4rem;
		}
	}
</style>
