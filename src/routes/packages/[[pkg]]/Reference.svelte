<script lang="ts">
	/** Everything that is looked up instead of tried: API, rules, messages, commands, clients. */
	import { afterNavigate } from '$app/navigation';
	import type { PageData } from './$types';
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { PackageEntry } from '#lib/packages/catalog.ts';
	import Command from '../Command.svelte';
	const { t, href } = useLanguage();
	let {
		entry,
		reference,
		docLine
	}: { entry: PackageEntry; reference: PageData['reference']; docLine: string } = $props();

	const CLIENTS = [
		['standard', 'Most clients', 'mcpServers'],
		['claude', 'Claude Desktop', 'claude_desktop_config.json'],
		['cursor', 'Cursor', '.cursor/mcp.json'],
		['vscode', 'VS Code', '.vscode/mcp.json']
	] as const;
	let client = $state<(typeof CLIENTS)[number][0]>('standard');
	const server = { command: 'npx', args: ['-y', '@schemd/mcp'] };
	const config = $derived(
		JSON.stringify(
			client === 'vscode'
				? { servers: { schemd: { type: 'stdio', ...server } } }
				: { mcpServers: { schemd: server } },
			null,
			2
		)
	);
	let query = $state('');
	const matches = (row: readonly string[]) =>
		!query.trim() || row.some((cell) => cell.toLowerCase().includes(query.trim().toLowerCase()));

	const further = $derived(
		{
			core: [
				[`/docs/${docLine}/component-reference`, 'Component API'],
				['/grammar', 'Machine grammar']
			],
			mcp: [[`/docs/${docLine}/machine-interfaces`, 'Machine interfaces']]
		}[entry.slug] ?? []
	);

	/** A link followed in the app opens the section it leads to, as the browser does on a new page. */
	function reveal() {
		const target = document.getElementById(location.hash.slice(1));
		const fold = target?.closest('details');
		if (!fold || fold.open) return;
		fold.open = true;
		target!.scrollIntoView();
	}
	afterNavigate(reveal);
</script>

<svelte:window onhashchange={reveal} />

{#if entry.slug === 'mcp'}
	<h2>{t('Connect a client')}</h2>
	<p>
		{t("Add this to the client's MCP configuration and restart it. It needs Node.js 24 or newer.")}
	</p>
	<div class="seg" role="group" aria-label={t('MCP client')}>
		{#each CLIENTS as [id, label] (id)}
			<button type="button" aria-pressed={client === id} onclick={() => (client = id)}>
				{t(label)}
			</button>
		{/each}
	</div>
	<p class="note"><code>{CLIENTS.find(([id]) => id === client)![2]}</code></p>
	<Command text={config} language="json" label={t('MCP client configuration')} />
{/if}

{#if entry.notes}
	<h2>{t('What becomes what')}</h2>
	<ul>
		{#each entry.notes as note (note)}<li>{t(note)}</li>{/each}
	</ul>
{/if}

{#if entry.commands}
	<h2>{t('Command line')}</h2>
	<div class="stack">
		{#each entry.commands as command (command)}<Command text={command} />{/each}
	</div>
{/if}

{#if reference}
	{#each reference.capabilityGroups ?? [] as group (group.id)}
		{#if group.id !== 'tools'}
			<details id={'mcp-' + group.id}>
				<summary>{t(group.label)}</summary>
				<dl class="facts">
					{#each group.items as [name, detail] (name)}
						<dt><code>{name}</code></dt>
						<dd>{t(detail)}</dd>
					{/each}
				</dl>
			</details>
		{/if}
	{/each}
	{#if reference.apiDocs.length}
		<details>
			<summary>{t('API reference')}</summary>
			<!-- The browser opens a fold for an address that points inside it, also without scripts. -->
			<div id="pkg-api">
				{#each reference.apiDocs as doc (doc.id)}
					<section id={'api-' + doc.id}>
						<h3><code>{doc.name}</code></h3>
						<p class="note">{doc.importFrom}</p>
						<Command text={doc.signature} language={doc.language ?? 'ts'} label={doc.name} />
						<p>{t(doc.summary)}</p>
						{#if doc.fields?.length}
							<dl class="facts">
								{#each doc.fields as field (field.name)}
									<dt><code>{field.name}</code></dt>
									<dd>
										<code>{field.type}</code>{#if field.defaultValue}, {t('default')}
											<code>{field.defaultValue}</code>{/if}<br />{t(field.description)}
									</dd>
								{/each}
							</dl>
						{/if}
						{#if doc.example}
							<Command
								text={doc.example}
								language={doc.exampleLanguage ?? doc.language ?? 'ts'}
								label={t('Example')}
							/>
						{/if}
					</section>
				{/each}
			</div>
		</details>
	{/if}
	{#if reference.subsetSections?.length}
		<details id="pkg-subset">
			<summary>{t('What it understands')}</summary>
			<input
				class="field"
				type="search"
				aria-label={t('Filter these tables')}
				placeholder={t('Filter these tables')}
				bind:value={query}
			/>
			{#each reference.subsetSections as section (section.id)}
				{@const rows = section.rows.filter(matches)}
				{#if rows.length}
					<h3>{t(section.label)}</h3>
					<p>{t(section.intro)}</p>
					<div class="scroll">
						<table>
							<thead>
								<tr>
									{#each section.columns as column (column)}<th scope="col">{t(column)}</th>{/each}
								</tr>
							</thead>
							<tbody>
								{#each rows as row (row[0])}
									<tr>
										{#each row as cell, i (i)}
											<td>
												{#if i}{t(cell)}{:else}<code>{cell}</code>{/if}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			{/each}
		</details>
	{/if}
	{#if reference.diagnosticDocs?.length}
		<details id="pkg-diagnostics">
			<summary>{t('Messages it can return')}</summary>
			<dl class="facts">
				{#each reference.diagnosticDocs as message (message.code)}
					<dt><code>{message.code}</code></dt>
					<dd>{t(message.summary)} {t(message.remedy)}</dd>
				{/each}
			</dl>
		</details>
	{/if}
	{#if reference.subpaths}
		<details id="pkg-subpaths">
			<summary>{t('Opt-in subpaths')}</summary>
			<dl class="facts">
				{#each reference.subpaths as [name, detail] (name)}
					<dt><code>{name}</code></dt>
					<dd>{t(detail)}</dd>
				{/each}
			</dl>
		</details>
	{/if}
{/if}
{#if further.length}
	<p class="further">
		{#each further as [path, label] (path)}<a href={href(path!)}>{t(label!)}</a>{/each}
	</p>
{/if}

<style>
	h2 {
		margin: 36px 0 10px;
	}
	h3 {
		margin: 22px 0 4px;
	}
	h3 code,
	.note code {
		padding: 0;
		background: none;
	}
	ul {
		padding-inline-start: 1.1em;
	}
	.stack {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 4px;
	}
	details {
		margin-block-start: 2px;
		padding: 0 14px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
	}
	details:first-of-type {
		margin-block-start: 36px;
	}
	details[open] {
		padding-block-end: 16px;
	}
	:is(details, section) {
		scroll-margin-block-start: calc(var(--header-h) + 12px);
	}
	/* The name of the section stays in view above its contents. */
	#pkg-api {
		scroll-margin-block-start: calc(var(--header-h) + 60px);
	}
	summary {
		padding-block: 11px;
		font-weight: 600;
		cursor: pointer;
	}
	.facts {
		grid-template-columns: minmax(0, 1fr);
		gap: 2px;
		margin-block: 4px;
	}
	.facts dd {
		margin-block-end: 10px;
	}
	.note {
		margin: 0 0 6px;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		inline-size: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	:is(td, th) {
		padding: 6px 10px 6px 0;
		text-align: start;
		vertical-align: top;
	}
	input {
		inline-size: 100%;
	}
	.further {
		display: flex;
		gap: 18px;
		margin-block-start: 20px;
		font-weight: 600;
	}
</style>
