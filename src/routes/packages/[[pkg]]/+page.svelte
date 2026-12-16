<script lang="ts">
	import JsonStudio from '#lib/components/JsonStudio.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import type { PageProps } from './$types';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import Manager, { commands } from '../Manager.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import CircuitikzStudio from '#lib/components/CircuitikzStudio.svelte';

	import { compileInBrowser } from '#lib/compile-client.ts';
	import {
		playgroundHref,
		playgroundJsonHref,
		MAX_WORKSPACE_URL_CHARACTERS
	} from '#lib/state-uri.ts';
	import type { StudioPatch } from '#lib/json-studio.ts';
	const { t, href } = useLanguage();
	let { data }: PageProps = $props();
	const active = $derived(data.active);
	const guide = $derived(data.guide);

	let manager = $state<keyof typeof commands>('npm');
	let hoveredSlug = $state<string | undefined>();

	/* ---------- Interactive Stack Composer (directory view) ---------- */
	const RECIPES = $derived([
		{ id: 'core', label: 'Compiler only', slugs: ['core'] },
		{ id: 'layout', label: 'Auto-layout', slugs: ['core', 'layout'] },
		{ id: 'json', label: 'JSON', slugs: ['core', 'json'] },
		{ id: 'circuitikz', label: 'CircuiTikZ LaTeX', slugs: ['core', 'circuitikz'] },
		{ id: 'mcp', label: 'AI Agent (MCP)', slugs: ['mcp'] },
		{
			id: 'all',
			label: 'Full suite',
			slugs: data.entries.filter((entry) => entry.published).map((entry) => entry.slug)
		}
	] as const);

	let selectedSlugs = $state<string[]>(['core']);

	const publishedEntries = $derived(data.entries.filter((entry) => entry.published));

	function dependencies(slugs: readonly string[]) {
		const bySlug = new Map(publishedEntries.map((entry) => [entry.slug, entry]));
		const byName = new Map(publishedEntries.map((entry) => [entry.name, entry]));
		const picked = new SvelteSet<string>(['core']);
		const requiredBy = new SvelteMap<string, string[]>();
		const queue: string[] = [];

		for (const slug of slugs) {
			if (bySlug.has(slug)) {
				picked.add(slug);
				queue.push(slug);
			}
		}
		if (!queue.includes('core') && bySlug.has('core')) queue.unshift('core');

		for (let i = 0; i < queue.length; i += 1) {
			const slug = queue[i]!;
			const pkg = bySlug.get(slug);
			if (!pkg) continue;
			for (const peer of pkg.peers) {
				if (peer.optional) continue;
				const dep = byName.get(peer.name);
				if (!dep) continue;
				const owners = requiredBy.get(dep.slug) ?? [];
				if (!owners.includes(pkg.slug)) owners.push(pkg.slug);
				requiredBy.set(dep.slug, owners);
				if (!picked.has(dep.slug)) {
					picked.add(dep.slug);
					queue.push(dep.slug);
				}
			}
		}

		return { picked, requiredBy };
	}
	const resolvedStack = $derived.by(() => {
		const { picked, requiredBy } = dependencies(selectedSlugs);
		const ordered = publishedEntries.filter((entry) => picked.has(entry.slug));
		const totalBytes = ordered.reduce((sum, entry) => sum + (entry.unpackedSize ?? 0), 0);
		const specs = ordered.map((entry) => entry.name);
		const compatParams = new URLSearchParams(
			ordered.flatMap((entry) => (entry.latest ? [[entry.slug, entry.latest]] : []))
		);
		const pipelineTarget = picked.has('circuitikz')
			? 'circuitikz'
			: picked.has('json')
				? 'json'
				: picked.has('layout')
					? 'layout'
					: 'core';
		return {
			picked,
			requiredBy,
			ordered,
			totalBytes,
			command: commands[manager] + ' ' + specs.join(' '),
			compatHref: '/packages/compatibility?' + compatParams.toString(),
			pipelineHref: '/packages/pipeline?pkg=' + pipelineTarget
		};
	});

	function applyRecipe(slugs: readonly string[]): void {
		selectedSlugs = [...slugs];
	}

	function toggleStackSlug(slug: string): void {
		if (slug === 'core') return;
		if (resolvedStack.requiredBy.has(slug)) return;
		if (selectedSlugs.includes(slug)) {
			selectedSlugs = selectedSlugs.filter((item) => item !== slug);
		} else {
			selectedSlugs = [...selectedSlugs, slug];
		}
	}

	function matchesRecipe(slugs: readonly string[]): boolean {
		const { picked: target } = dependencies(slugs);
		return (
			target.size === resolvedStack.picked.size &&
			[...target].every((slug) => resolvedStack.picked.has(slug))
		);
	}

	/* ---------- Interactive Topology Highlights ---------- */
	const hovered = $derived(data.entries.find((item) => item.slug === hoveredSlug));
	function isRelated(slug: string) {
		const entry = data.entries.find((item) => item.slug === slug);
		return (
			slug === hoveredSlug ||
			!!entry?.peers.some((p) => p.name === hovered?.name) ||
			!!hovered?.peers.some((p) => p.name === entry?.name)
		);
	}
	/* ---------- Package Datasheet Interactive State ---------- */
	let variantState = $state<{ readonly slug: string; readonly id: string }>({
		slug: '',
		id: 'default'
	});
	const activeVariantId = $derived(
		active && variantState.slug === active.slug ? variantState.id : 'default'
	);
	const currentVariant = $derived(
		guide?.variants?.find((v) => v.id === activeVariantId) ?? guide?.variants?.[0]
	);

	let mcpTabState = $state<string>('tools');
	const activeMcpGroup = $derived(
		guide?.capabilityGroups?.find((g) => g.id === mcpTabState) ?? guide?.capabilityGroups?.[0]
	);

	let subsetTab = $state<string>('components');
	let subsetQuery = $state('');
	const activeSubset = $derived(
		guide?.subsetSections?.find((s) => s.id === subsetTab) ?? guide?.subsetSections?.[0]
	);
	const filteredSubsetRows = $derived.by(() => {
		if (!activeSubset) return [];
		const q = subsetQuery.trim().toLowerCase();
		if (!q) return activeSubset.rows;
		return activeSubset.rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q)));
	});

	let sandboxPresetRequest = $state<{ readonly id: string; readonly nonce: number } | undefined>();
	let sandboxNonce = 0;
	function loadInSandbox(presetId: string): void {
		sandboxPresetRequest = { id: presetId, nonce: ++sandboxNonce };
		document.getElementById('pkg-sandbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	let mcpClient = $state<'standard' | 'claude' | 'cursor' | 'vscode'>('standard');
	const mcpClients = [
		['standard', 'Standard', 'mcpServers'],
		['claude', 'Claude Desktop', 'claude_desktop_config.json'],
		['cursor', 'Cursor', '.cursor/mcp.json'],
		['vscode', 'VS Code', '.vscode/mcp.json']
	] as const;
	const mcpCode = $derived(
		JSON.stringify(
			mcpClient === 'vscode'
				? { servers: { schemd: { type: 'stdio', command: 'npx', args: ['-y', '@schemd/mcp'] } } }
				: { mcpServers: { schemd: { command: 'npx', args: ['-y', '@schemd/mcp'] } } },
			null,
			2
		)
	);
	const mcpPath = $derived(mcpClients.find(([k]) => k === mcpClient)?.[2] ?? 'mcpServers');

	const shownCode = $derived(active?.slug === 'mcp' ? mcpCode : (currentVariant?.code ?? ''));
	const shownHighlighted = $derived(currentVariant?.highlighted);
	let jsonText = $derived(currentVariant?.code ?? '');
	const preset = $derived(jsonText === currentVariant?.code ? currentVariant : undefined);
	let jsonPreview = $derived<StudioPatch | undefined>(preset?.patch);
	let jsonSvg = $derived(preset?.drawing?.html ?? '');
	let jsonError = $state('');
	const jsonLink = $derived(playgroundJsonHref(data.latest, jsonText));
	const jsonOutput = $derived(
		jsonPreview
			? playgroundHref(data.latest, {
					...jsonPreview,
					bounds: jsonPreview.autoBounds
						? 'auto'
						: { width: jsonPreview.width, height: jsonPreview.height }
				})
			: undefined
	);
	$effect(() => {
		if (preset?.patch) {
			jsonError = '';
			return;
		}
		const input = jsonPreview;
		jsonSvg = '';
		jsonError = '';
		if (active?.slug !== 'json' || !input) return;
		const control = new AbortController();
		void compileInBrowser({ ...input, mode: 'full' }, control.signal)
			.then((result) => {
				if (control.signal.aborted) return;
				if (result?.ok) jsonSvg = result.svg;
				else jsonError = result?.message ?? t('Conversion failed');
			})
			.catch(() => {
				if (!control.signal.aborted) jsonError = t('Conversion failed');
			});
		return () => control.abort();
	});
	const shownDrawing = $derived(currentVariant?.drawing);

	const lanes = $derived(
		[
			{
				id: 'inputs',
				label: t('Inputs'),
				items: data.entries.filter((e) => ['circuitikz', 'json', 'other'].includes(e.capability))
			},
			{
				id: 'engine',
				label: t('Engine'),
				items: data.entries.filter((e) => ['compile', 'layout'].includes(e.capability))
			},
			{
				id: 'agents',
				label: t('Agents'),
				items: data.entries.filter((e) => e.capability === 'mcp')
			}
		].filter((l) => l.items.length > 0)
	);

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

{#snippet listing(
	text: string,
	html: string | undefined,
	label: string,
	language: 'js' | 'ts' | 'plain' | 'json' = 'ts'
)}
	{#snippet tokens()}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- escaped, server-generated tokens from static examples -->
		{@html html ?? ''}
	{/snippet}
	<CodeEditor
		compact
		fit
		readonly
		{language}
		ariaLabel={label}
		value={text}
		paint={html ? tokens : undefined}
	/>
{/snippet}
<article class="page catalog">
	{#if !active}
		<header class="hero">
			<div>
				<h1>{title}</h1>
				<p>{intro}</p>
				<div class="hero-actions">
					<a class="btn btn-solid" href={href('/packages/pipeline')}>{t('Try live pipeline')}</a>
					<a class="btn" href={href('/packages/compatibility')}>{t('Compatibility matrix')}</a>
				</div>
			</div>
			<nav
				class="network"
				aria-label={t('Package connections')}
				onpointerleave={() => (hoveredSlug = undefined)}
			>
				<div class="network-lanes">
					{#each lanes as lane, laneIdx (lane.id)}
						<div class="lane">
							<span class="lane-label">{lane.label}</span>
							<div class="lane-nodes">
								{#each lane.items as item (item.slug)}
									<a
										class={item.slug}
										class:lit={isRelated(item.slug)}
										class:dim={!!hoveredSlug && !isRelated(item.slug)}
										href={href(packageHref(item.slug))}
										onpointerenter={() => (hoveredSlug = item.slug)}
										onfocus={() => (hoveredSlug = item.slug)}
										onblur={() => (hoveredSlug = undefined)}
									>
										<span>{item.slug}</span>
										<em class="node-ver">{item.latest ? 'v' + item.latest : t('dev')}</em>
									</a>
								{/each}
							</div>
						</div>
						{#if laneIdx < lanes.length - 1}
							<svg
								class="bus-arrow"
								class:active={!!hoveredSlug}
								width="24"
								height="32"
								viewBox="0 0 24 32"
								fill="none"
								stroke="currentColor"
								stroke-width="1.8"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								{#if laneIdx === 0}
									<path d="M2 16h18m-5-5 5 5-5 5" />
								{:else}
									<path d="M22 16H4m5-5-5 5 5 5" stroke-dasharray="3 3" />
								{/if}
							</svg>
						{/if}
					{/each}
				</div>
				<p class="network-note">
					{hovered
						? t(hovered.summary)
						: t('Hover or focus any package to trace how it wires into @schemd/core.')}
				</p>
			</nav>
		</header>

		<section class="composer" aria-label={t('Compose a package stack')}>
			<div class="composer-head">
				<div>
					<h2>{t('Compose your stack')}</h2>
					<p class="composer-sub">
						{t(
							'Pick a workflow or toggle packages. Required peer dependencies are added automatically.'
						)}
					</p>
				</div>
				<Manager bind:manager />
			</div>
			<div class="recipe-row" role="group" aria-label={t('Workflow recipes')}>
				{#each RECIPES as recipe (recipe.id)}
					<button
						type="button"
						class="recipe-btn"
						aria-pressed={matchesRecipe(recipe.slugs)}
						onclick={() => applyRecipe(recipe.slugs)}
					>
						{t(recipe.label)}
					</button>
				{/each}
			</div>
			<div class="stack-pills" role="group" aria-label={t('Toggle published packages')}>
				{#each publishedEntries as entry (entry.slug)}
					{@const checked = resolvedStack.picked.has(entry.slug)}
					{@const locked = entry.slug === 'core' || resolvedStack.requiredBy.has(entry.slug)}
					<button
						type="button"
						class="stack-pill"
						class:checked
						class:locked
						aria-pressed={checked}
						disabled={locked}
						title={locked && entry.slug !== 'core'
							? t('Required by {0}', [resolvedStack.requiredBy.get(entry.slug)!.join(', ')])
							: entry.name}
						onclick={() => toggleStackSlug(entry.slug)}
					>
						<span class="pill-mark" aria-hidden="true">{checked ? '✓' : '+'}</span>
						<span class="pill-name">{entry.slug}</span>
						{#if entry.latest}<span class="pill-ver">v{entry.latest}</span>{/if}
					</button>
				{/each}
			</div>
			<div class="composer-out">
				<div class="stack-cmd">
					<code>{resolvedStack.command}</code>
					<Copy text={resolvedStack.command} />
				</div>
				<div class="composer-meta">
					<span class="tabular">
						{t('{0} packages · {1} KiB unpacked', [
							resolvedStack.ordered.length,
							(resolvedStack.totalBytes / 1024).toFixed(1)
						])}
					</span>
					<div class="composer-links">
						<a href={href(resolvedStack.pipelineHref)}>{t('Try in pipeline')}</a>
						<a href={href(resolvedStack.compatHref)}>{t('Pin exact versions')}</a>
					</div>
				</div>
			</div>
		</section>

		<div class="bar directory-head">
			<h2>{t('All packages')} <small>{data.entries.length}</small></h2>
			<span class="dir-hint">
				{t('{0} published on npm · auto-synced from registry', [publishedEntries.length])}
			</span>
		</div>
		<ul>
			{#each data.entries as item (item.name)}
				<li>
					<a href={href(packageHref(item.slug))} class="entry">
						{@render icon(item)}
						<span>
							<span class="entry-title-row">
								<strong>{item.name}</strong>
								<small>{item.latest ? 'v' + item.latest : t('Preview')}</small>
								{#if item.installedVersion && item.slug !== 'mcp'}
									<span class="live-chip">{t('Live on site')}</span>
								{/if}
							</span>
							<span class="desc">{t(item.summary)}</span>
							<span class="meta-line">
								{#if item.peerCoreRange}
									<span>core {item.peerCoreRange}</span>
								{/if}
								{#if item.unpackedSize}
									<span>{(item.unpackedSize / 1024).toFixed(1)} KiB</span>
								{/if}
								{#if item.releaseCount}
									<span>{t('{0} releases', [item.releaseCount])}</span>
								{/if}
							</span>
						</span>
						<span class="arrow" aria-hidden="true">→</span>
					</a>
					{#if item.published}
						{@const cmd = commands[manager] + ' ' + item.name}
						<div class="install"><code>{cmd}</code><Copy text={cmd} /></div>
					{:else}
						<a class="repo" href={item.repoUrl}>{t('View source')} ↗</a>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<div class="package-intro">
			<header class="detail pkg-masthead">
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
							<a href={href('/')}>@schemd/core</a>
							{active.peerCoreRange}
						</span>{/if}
					{#if active.unpackedSize}<span>
							{t('{0} KiB unpacked', [(active.unpackedSize / 1024).toFixed(1)])}
						</span>{/if}
					{#if active.installedVersion && active.installedVersion !== active.latest && active.slug !== 'mcp'}<span>
							{t('On this site · v{0}', [active.installedVersion])}
						</span>{/if}
				</div>
			</header>
			{#if active.published}
				{@const cmd = commands[manager] + ' ' + active.name}
				<div class="setup">
					<Manager bind:manager />
					<div class="install"><code>{cmd}</code><Copy text={cmd} /></div>
				</div>
			{:else}
				<p class="notice">
					{t(
						'This package is in development. Explore the example below or build it from the repository.'
					)}
				</p>
			{/if}
		</div>
		<div class="tools-ribbon">
			{#if guide?.apiDocs?.length}
				<a class="jump-link" href="#pkg-api">{t('API reference')}</a>
			{/if}
			{#if guide?.subsetSections?.length}
				<a class="jump-link" href="#pkg-subset">{t('Supported subset')}</a>
			{/if}
			{#if guide?.diagnosticDocs?.length}
				<a class="jump-link" href="#pkg-diagnostics">{t('Diagnostics')}</a>
			{/if}
		</div>
		{#if guide}
			{#if active.slug === 'circuitikz' && guide.circuitikzPreview}
				<div id="pkg-sandbox">
					<CircuitikzStudio
						features={guide.circuitikzFeatures}
						initial={guide.circuitikzPreview}
						coreVersion={data.latest}
						activePresetRequest={sandboxPresetRequest}
					/>
				</div>
			{:else if active.slug === 'json' && currentVariant}
				<section id="pkg-sandbox" class="json-demo">
					<div class="bar">
						<div class="variants" role="group" aria-label={t('Example variant')}>
							{#each guide.variants ?? [] as variant (variant.id)}
								<button
									type="button"
									class="btn"
									aria-pressed={activeVariantId === variant.id}
									onclick={() => {
										variantState = { slug: 'json', id: variant.id };
										jsonText = variant.code;
									}}
								>
									{t(variant.label)}
								</button>
							{/each}
							<Copy text={jsonText} />
						</div>
						{#if jsonLink.length < MAX_WORKSPACE_URL_CHARACTERS}<a
								class="btn btn-solid"
								href={href(jsonLink)}
							>
								{t('Edit JSON in playground')}
							</a>{/if}
					</div>
					<div class="demo">
						<JsonStudio
							bind:draft={jsonText}
							initial={preset?.patch}
							onpreview={(patch) => (jsonPreview = patch)}
						/>
						<div class="canvas">
							<div class="bar">
								<strong>{t('Compiled drawing')}</strong>
								{#if jsonOutput && jsonSvg && jsonOutput.length < MAX_WORKSPACE_URL_CHARACTERS}
									<a href={href(jsonOutput)}>{t('Open in playground')}</a>
								{/if}
							</div>
							<div class="drawing">
								{#if jsonSvg}
									<!-- eslint-disable-next-line svelte/no-at-html-tags -- verified compiler output from the isolated browser worker -->
									{@html jsonSvg}
								{:else}<p>{jsonError || t('The drawing appears when the source is valid.')}</p>{/if}
							</div>
						</div>
					</div>
					{#if jsonPreview}<details>
							<summary>{t('Generated schemd')}</summary>
							<CodeEditor
								value={jsonPreview.source}
								ariaLabel="Generated schemd"
								readonly
								compact
								fit
							/>
						</details>{/if}
				</section>
			{:else}
				<section class="demo" id="pkg-sandbox">
					<div class="code">
						<div class="bar">
							<strong>
								{active.slug === 'mcp'
									? t('MCP client configuration') + ' · ' + mcpPath
									: guide.language}
							</strong>
							<div class="row">
								{#if active.slug === 'mcp'}
									<div class="seg" role="group" aria-label={t('MCP client')}>
										{#each mcpClients as [key, label] (key)}
											<button
												type="button"
												aria-pressed={mcpClient === key}
												onclick={() => (mcpClient = key)}
											>
												{label}
											</button>
										{/each}
									</div>
								{:else if guide.variants.length > 1}
									<div class="seg" role="group" aria-label={t('Example variant')}>
										{#each guide.variants as variant (variant.id)}
											<button
												type="button"
												aria-pressed={activeVariantId === variant.id}
												onclick={() => (variantState = { slug: active.slug, id: variant.id })}
											>
												{t(variant.label)}
											</button>
										{/each}
									</div>
								{/if}
								<Copy text={shownCode} />
							</div>
						</div>
						{@render listing(
							shownCode,
							shownHighlighted,
							guide.language ?? 'Example',
							active.slug === 'mcp' ? 'json' : 'js'
						)}
					</div>
					{#if shownDrawing}
						<div class="canvas">
							<div class="bar">
								<strong>{t('Compiled drawing')}</strong><a href={href(shownDrawing.link)}>
									{t('Open in playground')} ↗
								</a>
							</div>
							<div class="drawing">
								<!-- eslint-disable-next-line svelte/no-at-html-tags -- server compiler output for a fixed source -->
								{@html shownDrawing.html}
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
							<a href={href('/docs/' + (data.docLines[0] ?? data.latest) + '/machine-interfaces')}>
								{t('Machine interfaces')} →
							</a>
						</div>
					{/if}
				</section>
			{/if}

			{#if guide.capabilityGroups}
				<section class="reference capabilities" id="pkg-capabilities">
					<div class="bar">
						<h2>{t('Server capabilities')}</h2>
						<div class="cap-tabs" role="tablist" aria-label={t('MCP capabilities')}>
							{#each guide.capabilityGroups as group (group.id)}
								<button
									type="button"
									role="tab"
									aria-selected={activeMcpGroup?.id === group.id}
									onclick={() => (mcpTabState = group.id)}
								>
									{t(group.label)}
								</button>
							{/each}
						</div>
					</div>
					{#if activeMcpGroup}
						<dl>
							{#each activeMcpGroup.items as [name, detail] (name)}
								<div>
									<dt>{name}</dt>
									<dd>{t(detail)}</dd>
								</div>
							{/each}
						</dl>
					{/if}
				</section>
			{/if}

			{#if guide.apiDocs?.length}
				<section class="reference api-section" id="pkg-api" aria-label={t('API reference')}>
					<div class="bar section-head">
						<h2>{t('API reference')}</h2>
						<span class="dir-hint">{active.name} · {t('{0} exports', [guide.apiDocs.length])}</span>
					</div>
					<div class="api-cards">
						{#each guide.apiDocs as doc (doc.id)}
							<article class="api-card" id={'api-' + doc.id}>
								<header class="api-card-head">
									<div class="api-title-group">
										<span class={'api-kind ' + doc.kind}>{doc.kind}</span>
										<h3><code>{doc.name}</code></h3>
										<span class="api-from">{doc.importFrom}</span>
									</div>
									<div class="api-card-actions">
										{#if doc.presetId && active.slug === 'circuitikz'}
											<button
												type="button"
												class="try-btn"
												onclick={() => loadInSandbox(doc.presetId!)}
											>
												{t('Try in sandbox')} ↑
											</button>
										{/if}
										<Copy text={doc.example} />
									</div>
								</header>
								<p class="api-summary">{t(doc.summary)}</p>
								{@render listing(
									doc.signature,
									doc.signatureHtml,
									doc.name + ' signature',
									active.slug === 'mcp' ? 'plain' : 'ts'
								)}

								{#if doc.fields?.length}
									<div class="table-scroll">
										<table class="spec-table">
											<thead>
												<tr>
													<th>{t('Field')}</th>
													<th>{t('Type')}</th>
													<th>{t('Default')}</th>
													<th>{t('Description')}</th>
												</tr>
											</thead>
											<tbody>
												{#each doc.fields as field (field.name)}
													<tr>
														<td><code>{field.name}</code></td>
														<td><code>{field.type}</code></td>
														<td>
															{#if field.defaultValue}<code>{field.defaultValue}</code>{:else}—{/if}
														</td>
														<td>{t(field.description)}</td>
													</tr>
												{/each}
											</tbody>
										</table>
									</div>
								{/if}
								<div class="api-example">
									<div class="api-example-bar">
										<span>{t('Example')}</span>
									</div>
									{@render listing(
										doc.example,
										doc.exampleHtml,
										doc.name + ' example',
										active.slug === 'mcp' ? 'json' : 'ts'
									)}
								</div>
							</article>
						{/each}
					</div>
				</section>
			{/if}

			{#if guide.subsetSections?.length}
				<section
					class="reference subset-section"
					id="pkg-subset"
					aria-label={t('Supported subset')}
				>
					<div class="bar section-head">
						<h2>{t('Supported subset')}</h2>
						<div class="cap-tabs" role="tablist" aria-label={t('Supported subset sections')}>
							{#each guide.subsetSections as section (section.id)}
								<button
									type="button"
									role="tab"
									aria-selected={activeSubset?.id === section.id}
									onclick={() => {
										subsetTab = section.id;
										subsetQuery = '';
									}}
								>
									{t(section.label)}
								</button>
							{/each}
						</div>
					</div>
					{#if activeSubset}
						<div class="subset-bar">
							<p class="subset-intro">{t(activeSubset.intro)}</p>
							<input
								type="search"
								class="subset-filter"
								aria-label={t('Filter subset table')}
								placeholder={t('Filter aliases or rules…')}
								bind:value={subsetQuery}
							/>
						</div>
						<div class="table-scroll">
							<table class="spec-table">
								<thead>
									<tr>
										{#each activeSubset.columns as col (col)}
											<th>{t(col)}</th>
										{/each}
									</tr>
								</thead>
								<tbody>
									{#each filteredSubsetRows as row, idx (idx)}
										<tr>
											{#each row as cell, cIdx (cIdx)}
												<td>
													{#if cIdx === 0}<code>{cell}</code>{:else}{cell}{/if}
												</td>
											{/each}
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
				</section>
			{/if}

			{#if guide.diagnosticDocs?.length}
				<section class="reference diag-section" id="pkg-diagnostics" aria-label={t('Diagnostics')}>
					<div class="bar section-head">
						<h2>{t('Diagnostics')}</h2>
						<span class="dir-hint">
							{t('Sorted by (line, column) · zero partial output on errors')}
						</span>
					</div>
					<div class="diag-grid">
						{#each guide.diagnosticDocs as diag (diag.code)}
							<div class="diag-card">
								<div class="diag-card-head">
									<code>{diag.code}</code>
									<span class="diag-sev">{diag.severity}</span>
								</div>
								<p class="diag-card-summary">{t(diag.summary)}</p>
								<p class="diag-card-remedy">{t(diag.remedy)}</p>
							</div>
						{/each}
					</div>
				</section>
			{/if}

			{#if !guide.apiDocs?.length}
				<section class="reference">
					<h2>{t('Quick reference')}</h2>
					<dl>
						{#each guide.topics as [name, detail] (name)}
							<div>
								<dt>{name}</dt>
								<dd>{t(detail)}</dd>
							</div>
						{/each}
					</dl>
				</section>
			{/if}

			{#if guide.subpaths}
				<section class="reference">
					<h2>{t('Opt-in subpaths')}</h2>
					<dl>
						{#each guide.subpaths as [name, detail] (name)}
							<div>
								<dt>{name}</dt>
								<dd>{t(detail)}</dd>
							</div>
						{/each}
					</dl>
				</section>
			{/if}
		{:else}
			<section class="fallback-card">
				<h2>{t('Package details')}</h2>
				<p>{t('Discovered automatically from the @schemd registry.')}</p>
				<div class="facts">
					{#if active.latest}<span>v{active.latest}</span>{/if}
					{#if active.peerCoreRange}<span>@schemd/core {active.peerCoreRange}</span>{/if}
					{#if active.unpackedSize}<span>
							{t('{0} KiB unpacked', [(active.unpackedSize / 1024).toFixed(1)])}
						</span>{/if}
				</div>
				<a class="btn btn-solid" href={active.repoUrl}>{t('Read the package README')} ↗</a>
			</section>
		{/if}
	{/if}
</article>

<style>
	.catalog {
		padding-block: clamp(1rem, 2.3vw, 2rem) 4rem;
		max-width: 1120px;
	}
	.hero,
	.demo {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr);
		align-items: center;
		gap: 2.5rem;
	}
	.hero {
		margin-bottom: 2rem;
	}
	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		margin-top: 1.25rem;
	}
	code,
	small,
	dt,
	.network a,
	.node-ver,
	.meta-line,
	.pill-ver {
		font-family: var(--font-mono);
	}

	h1 {
		font-size: clamp(2.3rem, 5vw, 4.1rem);
		letter-spacing: -0.05em;
		line-height: 1.05;
		overflow-wrap: anywhere;
	}
	h2 {
		font-size: 1.3rem;
		letter-spacing: -0.025em;
	}
	header p {
		margin: 0.85rem 0 0;
		font-size: 1.1rem;
		color: var(--ink-mute);
		max-width: 48ch;
	}

	/* ---------- Wired Architecture Topology ---------- */
	.network {
		display: grid;
		gap: 0.85rem;
		padding: 1.15rem;
		background: var(--canvas-dots), var(--bg-inset);
		background-size: 16px 16px;
		border-radius: var(--radius-lg);
		border: 1px solid var(--line-strong);
	}
	.network-lanes {
		display: flex;
		align-items: center;
		gap: 0.45rem;
	}
	.lane {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-width: 0;
	}
	.lane-label {
		font: 600 0.72rem var(--font-mono);
		text-transform: none;
		letter-spacing: 0.06em;
		color: var(--ink-mute);
	}
	.lane-nodes {
		display: flex;
		flex-direction: column;
		gap: 0.48rem;
	}
	.bus-arrow {
		flex: none;
		color: var(--line-strong);
		transition: color var(--dur-fast) var(--ease-precise);
	}
	.bus-arrow.active {
		color: var(--accent);
	}
	.network a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.35rem;
		background: var(--bg);
		box-shadow: 0 2px 0 var(--line);
		border: 1px solid var(--line-strong);
		border-radius: 7px;
		font-size: 0.82rem;
		font-weight: 600;
		padding: 0.48rem 0.6rem;
		color: var(--ink);
		transition:
			opacity var(--dur-fast) var(--ease-precise),
			border-color var(--dur-fast) var(--ease-precise),
			background var(--dur-fast) var(--ease-precise);
	}
	.node-ver {
		font-style: normal;
		font-size: 0.68rem;
		font-weight: 500;
		color: var(--ink-mute);
	}
	.network .core {
		padding: 0.62rem 0.72rem;
		background: var(--mark);
		color: var(--mark-ink);
		border-color: var(--accent);
		font-size: 0.9rem;
	}
	.network .core .node-ver {
		color: var(--mark-ink);
	}
	.network a.lit {
		border-color: var(--accent);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 26%, transparent);
	}
	.network a.dim {
		opacity: 0.48;
	}
	.network a:hover,
	.network a:focus-visible {
		background: var(--accent);
		color: var(--accent-ink);
		text-decoration: none;
		opacity: 1;
	}
	.network a:hover .node-ver,
	.network a:focus-visible .node-ver {
		color: var(--accent-ink);
	}
	.network-note {
		margin: 0;
		padding-top: 0.65rem;
		border-top: 1px solid var(--line);
		font-size: 0.82rem;
		line-height: 1.4;
		color: var(--ink-mute);
	}

	/* ---------- Composable Stack Builder ---------- */
	.composer {
		display: grid;
		gap: 1rem;
		padding: 1.25rem 1.35rem;
		margin-bottom: 2.2rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-lg);
		background: var(--bg-inset);
	}
	.composer-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.85rem;
	}
	.composer-sub {
		margin: 0.2rem 0 0;
		font-size: 0.9rem;
		color: var(--ink-mute);
	}
	.recipe-row,
	.stack-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}
	.recipe-btn {
		padding: 0.35rem 0.72rem;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		font-size: 0.84rem;
		font-weight: 600;
		cursor: pointer;

		&:hover {
			border-color: var(--accent);
			color: var(--accent);
		}

		&[aria-pressed='true'] {
			background: var(--mark);
			color: var(--mark-ink);
			border-color: var(--accent);
		}
	}
	.stack-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.34rem 0.65rem;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink-mute);
		font-size: 0.82rem;
		font-weight: 600;
		cursor: pointer;

		&.checked {
			border-color: var(--accent);
			color: var(--ink);
			background: color-mix(in srgb, var(--accent) 9%, var(--bg));
		}

		&.locked {
			cursor: default;
		}
	}
	.pill-mark {
		color: var(--accent);
		font-weight: 800;
	}
	.pill-ver {
		font-size: 0.72rem;
		color: var(--ink-mute);
	}
	.composer-out {
		display: grid;
		gap: 0.65rem;
	}
	.stack-cmd {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.65rem 0.9rem;
		border-radius: 8px;
		background: #102e2a;
		color: #d9f9bb;
		overflow-x: auto;
	}
	.stack-cmd code {
		color: inherit;
		font-size: 0.88rem;
		overflow-wrap: anywhere;
	}
	.composer-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.5rem 1.25rem;
		font-size: 0.84rem;
		color: var(--ink-mute);
	}
	.composer-links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.25rem;
		font-weight: 600;

		& a {
			color: var(--accent);
		}
	}

	.directory-head {
		margin-bottom: 0.25rem;
	}
	.dir-hint {
		font-size: 0.84rem;
		color: var(--ink-mute);
	}

	/* ---------- Directory List & Badges ---------- */
	.tools-ribbon {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem 1.35rem;
		margin-top: 1rem;
		font-size: 0.9rem;
		font-weight: 600;
	}
	.tools-ribbon a {
		color: var(--accent);
	}
	.fallback-card {
		margin-top: 1.5rem;
		padding: 1.4rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--bg-inset);
		display: grid;
		gap: 0.85rem;
		justify-items: start;
	}
	.fallback-card p {
		margin: 0;
		color: var(--ink-mute);
	}
	.bar,
	.setup,
	.facts,
	.heading,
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
	.entry-title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.45rem;
	}
	.live-chip {
		display: inline-block;
		font-family: var(--font-mono);
		font-size: 0.72rem;
		font-weight: 700;
		padding: 0.1rem 0.42rem;
		border-radius: 4px;
		background: var(--mark);
		color: var(--mark-ink);
	}
	.meta-line {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 0.9rem;
		margin-top: 0.32rem;
		font-size: 0.76rem;
		color: var(--ink-faint);
	}
	ul {
		list-style: none;
		margin: 0.75rem 0 1rem;
		padding: 0;
		border-top: 1px solid var(--line);
	}
	ul li {
		position: relative;
		padding: 1.15rem 0.5rem 1.15rem 0;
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
		font-size: 1.15rem;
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
		font-size: 0.95rem;
		color: var(--ink-mute);
		margin-top: 0.2rem;
	}
	.arrow {
		position: absolute;
		right: 0.5rem;
		font-size: 1.45rem;
	}
	.glyph {
		flex: none;
		width: 46px;
		height: 46px;
		display: grid;
		place-items: center;
		border-radius: 10px;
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
	:global([data-blueprint='negative']) .glyph.compile {
		background: #13392e;
		color: #6ee7b7;
	}
	:global([data-blueprint='negative']) .glyph.json {
		background: #3d2812;
		color: #fbbf24;
	}
	:global([data-blueprint='negative']) .glyph.layout {
		background: #182c4d;
		color: #93c5fd;
	}
	:global([data-blueprint='negative']) .glyph.circuitikz {
		background: #42192a;
		color: #fda4af;
	}
	:global([data-blueprint='negative']) .glyph.mcp {
		background: #2c1e4a;
		color: #d8b4fe;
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
	.package-intro {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 1.5rem;
		margin-bottom: 1.3rem;
	}
	.package-intro .setup {
		display: grid;
		justify-items: end;
		gap: 0.55rem;
	}
	.package-intro .install {
		background: #122e30;
		color: #eefdf5;
		border: none;
		font-size: 0.84rem;
		min-height: 2.65rem;
		max-width: 100%;
	}
	.package-intro .install :global(button) {
		color: inherit;
	}
	@media (max-width: 910px) {
		.package-intro {
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
		}
		.package-intro .setup {
			justify-items: start;
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.json-demo {
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
		overflow: hidden;
		margin-top: 1rem;
	}
	.json-demo > .bar,
	.json-demo summary {
		padding: 0.65rem 1rem;
		background: var(--wash);
		border-bottom: 1px solid var(--line);
		font-size: var(--text-sm);
	}
	.json-demo .btn {
		font-size: 0.86rem;
		min-height: 2.1rem;
		padding: 0.33rem 0.77rem;
	}
	.variants {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
		align-items: center;
	}
	.variants [aria-pressed='true'] {
		background: var(--mark);
		color: var(--mark-ink);
	}
	.json-demo .demo {
		border: 0;
		margin: 0;
		border-radius: 0;
	}
	.json-demo :global(.json-studio) {
		min-height: 24rem;
		border-inline-end: 1px solid var(--line);
	}
	.json-demo summary {
		cursor: pointer;
		font-weight: 600;
	}
	.json-demo .drawing p {
		max-width: 33ch;
		color: var(--ink-mute);
	}
	.json-demo .canvas {
		min-width: 0;
	}
	.detail {
		margin: 0;
	}
	.heading {
		flex-wrap: wrap;
		gap: 0.7rem;
	}
	.heading h1 {
		font-size: clamp(1.6rem, 4vw, 2.85rem);
	}
	.detail p {
		max-width: 60ch;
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
		font-size: 0.88rem;
		padding: 0.45rem 1rem;
		border-bottom: 1px solid color-mix(in srgb, currentColor 16%, transparent);
	}
	.demo .row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.code {
		background: var(--wash);
		color: var(--ink);
		min-width: 0;
	}
	.code .seg {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.code .seg button {
		padding: 0.22rem 0.52rem;
		border-radius: 5px;
		border: 1px solid rgb(234 248 247 / 0.25);
		background: transparent;
		color: var(--ink-mute);
		font-size: 0.76rem;
		font-weight: 600;
		cursor: pointer;

		&[aria-pressed='true'] {
			background: #c1f279;
			color: #102b2d;
			border-color: #c1f279;
		}
	}
	.code :global(.editor) {
		border: none;
		border-radius: 0;
		--editor-max: 25rem;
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
	.cap-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.cap-tabs button {
		padding: 0.3rem 0.68rem;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		font-size: 0.82rem;
		font-weight: 600;
		cursor: pointer;

		&[aria-selected='true'] {
			background: var(--mark);
			color: var(--mark-ink);
			border-color: var(--accent);
		}
	}
	dl div {
		display: grid;
		grid-template-columns: 32% 1fr;
		gap: 1.5rem;
		padding-block: 0.9rem;
		border-top: 1px solid var(--line);
	}
	dt {
		font-weight: 600;
		overflow-wrap: anywhere;
		font-size: 0.92rem;
	}
	dd {
		margin: 0;
		color: var(--ink-mute);
	}
	@media (max-width: 900px) {
		.hero {
			gap: 1.5rem;
			grid-template-columns: minmax(0, 1fr);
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
			margin-bottom: 1.5rem;
		}
		.network-lanes {
			flex-direction: column;
			align-items: stretch;
		}
		.bus-arrow {
			display: none;
		}
		.composer {
			padding: 1rem;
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

	/* ---------- Redesigned Package Datasheet Sections ---------- */
	.jump-link {
		color: var(--ink-mute) !important;
		font-weight: 500;
	}
	.jump-link:hover {
		color: var(--accent) !important;
	}
	.section-head {
		margin-bottom: 1rem;
	}
	.api-cards {
		display: grid;
		gap: 1.25rem;
	}
	.api-card {
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-lg);
		background: var(--bg);
		padding: 1.15rem 1.25rem;
		display: grid;
		gap: 0.8rem;
	}
	.api-card-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
	}
	.api-title-group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.api-title-group h3 {
		margin: 0;
		font-size: 1.05rem;
	}
	.api-kind {
		font-family: var(--font-mono);
		font-size: 0.68rem;
		font-weight: 700;
		text-transform: none;
		letter-spacing: normal;
		padding: 0.14rem 0.45rem;
		border-radius: 4px;
		background: var(--mark);
		color: var(--mark-ink);
	}
	.api-from {
		font-family: var(--font-mono);
		font-size: 0.76rem;
		color: var(--ink-mute);
	}
	.api-card-actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.try-btn {
		border: 1px solid var(--line-strong);
		border-radius: 5px;
		background: var(--bg-inset);
		color: var(--accent);
		font-size: 0.78rem;
		font-weight: 600;
		padding: 0.28rem 0.6rem;
		cursor: pointer;
	}
	.try-btn:hover {
		border-color: var(--accent);
		background: var(--bg);
	}
	.api-summary {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.55;
		color: var(--ink-mute);
	}
	.api-example {
		display: grid;
		gap: 0.35rem;
	}
	.api-example-bar {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		text-transform: none;
		letter-spacing: normal;
		color: var(--ink-mute);
	}
	.table-scroll {
		overflow-x: auto;
		border: 1px solid var(--line);
		border-radius: 6px;
	}
	.spec-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.84rem;
		text-align: left;
	}
	.spec-table th,
	.spec-table td {
		padding: 0.58rem 0.75rem;
		border-bottom: 1px solid var(--line);
		vertical-align: top;
	}
	.spec-table thead th {
		background: var(--bg-inset);
		font-family: var(--font-mono);
		font-size: 0.72rem;
		text-transform: none;
		letter-spacing: 0.04em;
		color: var(--ink-mute);
	}
	.spec-table tbody tr:last-child td {
		border-bottom: 0;
	}
	.spec-table td code {
		font-size: 0.78rem;
		overflow-wrap: anywhere;
	}
	.subset-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin-bottom: 0.85rem;
	}
	.subset-intro {
		margin: 0;
		font-size: 0.9rem;
		color: var(--ink-mute);
		max-width: 62ch;
	}
	.subset-filter {
		padding: 0.38rem 0.7rem;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		font-size: 0.84rem;
		min-width: 210px;
	}
	.diag-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.85rem;
	}
	.diag-card {
		border: 1px solid var(--line-strong);
		border-radius: 8px;
		background: var(--bg-inset);
		padding: 0.9rem 1rem;
		display: grid;
		gap: 0.45rem;
	}
	.diag-card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.diag-card-head code {
		font-weight: 700;
		font-size: 0.92rem;
		color: var(--ink);
	}
	.diag-sev {
		font-family: var(--font-mono);
		font-size: 0.7rem;
		padding: 0.1rem 0.4rem;
		border-radius: 4px;
		border: 1px solid var(--line-strong);
		background: var(--bg);
		color: var(--ink-mute);
	}
	.diag-card-summary,
	.diag-card-remedy {
		margin: 0;
		font-size: 0.84rem;
		line-height: 1.48;
	}
	.diag-card-remedy {
		color: var(--ink-mute);
	}
	@media (max-width: 720px) {
		.diag-grid {
			grid-template-columns: 1fr;
		}
		.subset-filter {
			width: 100%;
			min-width: 0;
		}
	}
</style>
