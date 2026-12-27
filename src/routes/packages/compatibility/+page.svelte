<script lang="ts">
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import type { PageProps } from './$types';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import Seo from '#lib/components/Seo.svelte';
	import Command from '../Command.svelte';
	import { MANAGERS } from '../install.ts';
	import { picked } from '../manager.svelte.ts';
	import { resolve, type Pins } from './resolve';
	let { data }: PageProps = $props();
	const { t, href } = useLanguage();
	let pins: Pins = $derived({ ...data.pins });
	let dismissedMissing = $derived(data.missing.length === 0);
	let importText = $state('');
	let importError = $state('');
	const plan = $derived(resolve(data.packages, pins));
	const registries = $derived(
		(['npm', 'crates.io'] as const).map((registry) => ({
			registry,
			packages: data.packages.filter((p) => p.registry === registry)
		}))
	);
	const chosen = $derived(
		registries.map(({ packages }) =>
			packages.flatMap((p) => {
				const version = plan.selected.get(p.name);
				return version ? [p.name + (p.registry === 'npm' ? '@' : '@=') + version] : [];
			})
		)
	);
	const command = $derived(
		MANAGERS[picked.manager] +
			(picked.manager === 'npm' || picked.manager === 'pnpm' ? ' --save-exact ' : ' --exact ') +
			chosen[0]!.join(' ')
	);
	const query = $derived(
		new URLSearchParams(
			data.packages.flatMap((p) => (pins[p.name] ? [[p.slug, pins[p.name]!]] : []))
		)
	);
	const coreMinorVersions = $derived.by(() => {
		const core = data.packages.find((p) => p.slug === 'core');
		if (!core) return [];
		const out: [string, string][] = [];
		for (const r of core.releases) {
			const minor = r.version.split('.').slice(0, 2).join('.');
			if (!out.some(([m]) => m === minor)) out.push([minor, r.version]);
			if (out.length === 6) break;
		}
		return out;
	});
	const companions = $derived(
		data.packages.filter((p) => p.registry === 'npm' && p.slug !== 'core' && p.latest)
	);
	function updatePin(name: string, value: string) {
		dismissedMissing = true;
		pins = { ...pins, [name]: value };
	}
	function importPackageJson() {
		importError = '';
		try {
			const parsed = JSON.parse(importText) as Record<string, unknown>;
			const deps: Record<string, unknown> = {
				...(typeof parsed.dependencies === 'object' && parsed.dependencies
					? (parsed.dependencies as Record<string, unknown>)
					: {}),
				...(typeof parsed.devDependencies === 'object' && parsed.devDependencies
					? (parsed.devDependencies as Record<string, unknown>)
					: {}),
				...(!parsed.dependencies && !parsed.devDependencies ? parsed : {})
			};
			const next: Pins = {};
			let matched = 0;
			for (const pkg of data.packages.filter((p) => p.registry === 'npm')) {
				const raw = deps[pkg.name];
				if (typeof raw !== 'string') continue;
				const clean = raw.replace(/^[\^~>=<\s]+/, '');
				const hit = pkg.releases.find((r) => r.version === clean)?.version ?? pkg.latest;
				if (hit) {
					next[pkg.name] = hit;
					matched += 1;
				}
			}
			if (matched === 0) {
				importError = t('No @schemd packages found in pasted JSON.');
				return;
			}
			const core = data.packages.find((p) => p.slug === 'core');
			if (core?.latest && !next[core.name]) next[core.name] = core.latest;
			dismissedMissing = true;
			pins = next;
		} catch {
			importError = t('Paste valid JSON from package.json.');
		}
	}
</script>

<Seo
	title={t('Compatibility · schemd')}
	description={t(
		'Pick the versions you have. Missing peers are added, and conflicts come with a version that fixes them.'
	)}
/>
<header class="phead">
	<h1>{t('Compatibility')}</h1>
	<p class="lead">
		{t(
			'Pick the versions you have. Missing peers are added, and conflicts come with a version that fixes them.'
		)}
	</p>
</header>

<div class="scroll">
	<table class="rows">
		<thead>
			<tr>
				<th scope="col">{t('Package')}</th>
				<th scope="col">{t('Version')}</th>
				<th scope="col">{t('Needs')}</th>
			</tr>
		</thead>
		{#each registries as { registry, packages } (registry)}<tbody>
				<tr class="registry"><th scope="rowgroup" colspan="3">{registry}</th></tr>
				{#each packages as pkg (pkg.name)}
					{@const version = plan.selected.get(pkg.name)}
					{@const required =
						(pkg.slug === 'core' && chosen[0]!.length > 0) ||
						plan.checks.some((c) => !c.optional && c.name === pkg.name)}
					<tr>
						<th scope="row"><a href={href(packageHref(pkg.slug))}>{pkg.name}</a></th>
						<td>
							{#if pkg.latest}
								<select
									class="field"
									aria-label={t('{0} version', [pkg.name])}
									value={version ?? ''}
									onchange={(event) => updatePin(pkg.name, event.currentTarget.value)}
								>
									{#if !required}<option value="">{t('Not used')}</option>{/if}
									{#each pkg.releases as release (release.version)}
										<option>{release.version}</option>
									{/each}
								</select>
							{:else}{t('Not published')}{/if}
						</td>
						<td>
							{#each plan.checks.filter((c) => c.owner === pkg.name) as need (need.name)}
								<span class="need" class:bad={plan.conflicts.includes(need)}>
									{need.name}
									{need.range}{need.automatic
										? ', ' + t('added by Cargo')
										: need.optional
											? ', ' + t('optional')
											: ''}
								</span>
							{/each}
						</td>
					</tr>
				{/each}
			</tbody>{/each}
	</table>
</div>

<div class="verdict" aria-live="polite">
	{#if data.missing.length && !dismissedMissing}
		<p class="bad">{t('No published version matches {0}', [data.missing.join(', ')])}</p>
		<a class="btn" href={href('/packages/compatibility?' + query.toString())}>
			{t('Continue with available versions')}
		</a>
	{:else if plan.conflicts.length}
		{#each plan.conflicts as conflict (`${conflict.owner} ${conflict.name}`)}
			<p class="bad">
				{t('{0} requires {1} {2}', [conflict.owner, conflict.name, conflict.range])}
			</p>
		{/each}
		<div class="fixes">
			{#each [...plan.repairs] as [name, version] (name)}
				<button type="button" class="btn primary" onclick={() => updatePin(name, version)}>
					{t('Use {0}', [name + '@' + version])}
				</button>
			{/each}
		</div>
	{:else if !chosen[0]!.length && !chosen[1]!.length}
		<p class="note">{t('Select at least one package or crate.')}</p>
	{:else}
		<p class="good">{t('These versions work together.')}</p>
		{#if chosen[0]!.length}<Command bind:manager={picked.manager} text={command} />{/if}
		{#if chosen[1]!.length}<Command text={'cargo add ' + chosen[1]!.join(' ')} />{/if}
	{/if}
	<p class="note">
		{t(
			'This reads the version ranges each package published. Run your own tests before upgrading.'
		)}
	</p>
	<div class="fixes">
		<a class="btn" href={href('/packages/compatibility?' + query.toString())}>
			{t('Link to selection')}
		</a>
		<button
			type="button"
			class="btn"
			onclick={() => {
				dismissedMissing = true;
				pins = { ...data.pins };
			}}
		>
			{t('Reset selection')}
		</button>
	</div>
</div>

<details class="fold">
	<summary>{t('Import from package.json')}</summary>
	<div class="import">
		<CodeEditor
			language="json"
			compact
			ariaLabel="Paste package.json dependencies"
			placeholder={'{"dependencies": {"@schemd/core": "1.8.1"}}'}
			bind:value={importText}
		/>
		<button type="button" class="btn" onclick={importPackageJson}>{t('Use these versions')}</button>
		{#if importError}<p class="bad" role="alert">{importError}</p>{/if}
	</div>
</details>
{#if companions.length && coreMinorVersions.length}
	<details class="fold">
		<summary>{t('Which @schemd/core each package accepts')}</summary>
		<div class="scroll">
			<table class="matrix">
				<thead>
					<tr>
						<th scope="col">{t('Package')}</th>
						{#each coreMinorVersions as [minor, full] (minor)}
							<th scope="col" title={full}>{minor}</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each companions as comp (comp.name)}
						{@const corePeer = comp.releases
							.find((r) => r.version === comp.latest)
							?.peers.find((p) => p.name === '@schemd/core')}
						<tr>
							<th scope="row">{comp.name} {comp.latest}</th>
							{#each coreMinorVersions as [minor, full] (minor)}
								<td>{!corePeer || corePeer.accepts.includes(full) ? t('Yes') : t('No')}</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</details>
{/if}

<h2>{t('Compilers')}</h2>
<p>
	{t('Each compiler is compared with @schemd/core {0} on {1} drawings from the documentation.', [
		data.conformance.core,
		data.conformance.count
	])}
	<a href={href('/conformance')}>{t('See the drawings')}</a>
	<a href="/api/conformance/v1" download="schemd-v1.json">{t('Download them')}</a>
</p>
<div class="scroll">
	<table class="rows">
		<thead>
			<tr>
				<th scope="col">{t('Language')}</th>
				<th scope="col">{t('Package')}</th>
				<th scope="col">{t('Version')}</th>
				<th scope="col">{t('Matches')}</th>
				<th scope="col">{t('Links')}</th>
			</tr>
		</thead>
		<tbody>
			{#each data.runtimes as runtime (runtime.language + (runtime.name ?? ''))}
				<tr>
					<th scope="row">{runtime.language}</th>
					<td>{runtime.name ?? t('No registered release')}</td>
					<td>{runtime.version ?? ''}</td>
					<td>
						{#if runtime.language === 'TypeScript'}{t('The reference')}
						{:else if runtime.matches}{t('@schemd/core {0}', [runtime.core])}
						{:else if runtime.core && runtime.core !== data.runtimes[0]?.version}
							{t('Follows @schemd/core {0}', [runtime.core])}
						{:else if runtime.version}{t('Not confirmed')}{/if}
					</td>
					<td class="links">
						{#each runtime.links ?? [] as [label, url] (label)}<a href={url}>{label}</a>{/each}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
{#each data.runtimes.filter((runtime) => runtime.command) as runtime (runtime.command)}
	<Command text={runtime.command!} />
{/each}

<style>
	.registry th {
		padding-block: 14px 4px !important;
		background: none !important;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	.verdict :global(.command + .command) {
		margin-block-start: 8px;
	}
	.need {
		display: block;
	}
	.bad {
		font-weight: 600;
		color: var(--danger);
	}
	.good {
		font-weight: 600;
		color: var(--ok);
	}
	.verdict {
		margin-block: 18px 28px;
	}
	.verdict p {
		margin: 0 0 8px;
	}
	.fixes {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.verdict .note {
		margin-block: 10px;
	}
	.import {
		display: grid;
		gap: 8px;
		justify-items: start;
		--editor-min: 7rem;
	}
	.import :global(.editor) {
		inline-size: 100%;
	}
	.matrix {
		inline-size: 100%;
		border-collapse: collapse;
	}
	.matrix :is(th, td) {
		padding: 6px 12px 6px 0;
		text-align: start;
	}
	.links a {
		margin-inline-end: 12px;
	}
</style>
