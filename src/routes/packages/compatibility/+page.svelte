<script lang="ts">
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import type { PageProps } from './$types';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import Seo from '#lib/components/Seo.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import Manager, { commands } from '../Manager.svelte';
	import { resolve, type Pins } from './resolve';
	let { data }: PageProps = $props();
	const { t, href } = useLanguage();
	let manager = $state<keyof typeof commands>('npm');
	let pins: Pins = $derived({ ...data.pins });
	let dismissedMissing = $derived(data.missing.length === 0);
	let importText = $state('');
	let importError = $state('');
	const plan = $derived(resolve(data.packages, pins));
	const command = $derived(
		commands[manager] +
			(manager === 'npm' || manager === 'pnpm' ? ' --save-exact ' : ' --exact ') +
			plan.specs.join(' ')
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
	const companions = $derived(data.packages.filter((p) => p.slug !== 'core' && p.latest));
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
			for (const pkg of data.packages) {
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
	title={t('Compatibility') + ' · schemd'}
	description={t('Check peer requirements and pin the versions you need.')}
/>
<article class="page suite">
	<header class="head">
		<div>
			<h1>{t('Compatibility')}</h1>
			<p>{t('Check peer requirements and pin the versions you need.')}</p>
		</div>
		<button
			class="btn"
			onclick={() => {
				dismissedMissing = true;
				pins = { ...data.pins };
			}}
		>
			{t('Reset selection')}
		</button>
	</header>
	<div class="split">
		<section class="panel">
			<div class="line">
				<h2>{t('Packages')}</h2>
				<a href={href('/packages/compatibility?' + query.toString())}>{t('Link to selection')} ↗</a>
			</div>
			{#each data.packages as pkg (pkg.name)}
				{@const version = plan.selected.get(pkg.name)}
				{@const required =
					pkg.slug === 'core' || plan.checks.some((c) => !c.optional && c.name === pkg.name)}
				<div class="line" class:highlight={!!version}>
					<div class="row">
						<input
							type="checkbox"
							aria-label={pkg.name}
							disabled={!pkg.latest || required}
							checked={!!version}
							onchange={(e) => updatePin(pkg.name, e.currentTarget.checked ? pkg.latest! : '')}
						/>
						<div>
							<a class="mono" href={href(packageHref(pkg.slug))}>{pkg.name}</a>
							{#if required && pkg.slug !== 'core'}<div class="muted">
									{t('Required by {0}', [
										plan.checks
											.filter((c) => !c.optional && c.name === pkg.name)
											.map((c) => c.owner)
											.join(', ')
									])}
								</div>{/if}
						</div>
					</div>
					{#if pkg.latest}<select
							aria-label={t('{0} version', [pkg.name])}
							value={version ?? pkg.latest}
							onchange={(e) => updatePin(pkg.name, e.currentTarget.value)}
							disabled={!version}
						>
							{#each pkg.releases as release (release.version)}<option value={release.version}>
									v{release.version}
								</option>{/each}
						</select>
					{:else}<span class="muted">{t('Preview')}</span>{/if}
				</div>
			{/each}
			<details class="import-box">
				<summary>{t('Import from package.json')}</summary>
				<div class="stack">
					<CodeEditor
						language="json"
						compact
						ariaLabel="Paste package.json dependencies"
						placeholder={'{"dependencies": {"@schemd/core": "1.8.1"}}'}
						bind:value={importText}
					/>
					<div class="row">
						<button type="button" class="btn" onclick={importPackageJson}>
							{t('Apply pins')}
						</button>
						{#if importError}<span class="error">{importError}</span>{/if}
					</div>
				</div>
			</details>
		</section>
		<div class="stack" aria-live="polite">
			<section class="panel stack pad">
				{#if data.missing.length && !dismissedMissing}
					<h2 class="error">{t('No published version matches {0}', [data.missing.join(', ')])}</h2>
					<a href={href('/packages/compatibility?' + query.toString())}>
						{t('Continue with available versions')} →
					</a>
				{:else if plan.conflicts.length}
					<h2 class="error">{t('Version conflict')}</h2>
					{#each plan.conflicts as conflict (`${conflict.owner}->${conflict.name}`)}<p>
							{t('{0} requires {1} {2}', [conflict.owner, conflict.name, conflict.range])}
						</p>{/each}
					<div class="row">
						{#each [...plan.repairs] as [name, v] (name)}<button
								class="btn btn-solid"
								onclick={() => updatePin(name, v)}
							>
								{t('Use {0}', [name + '@' + v])}
							</button>{/each}
					</div>
				{:else}
					<h2>✓ {plan.checks.length ? t('Peer requirements met') : t('No peer requirements')}</h2>
					<Manager bind:manager />
					<div class="terminal"><code>{command}</code><Copy text={command} /></div>
				{/if}
				<p class="muted">
					{t('Checks published @schemd peer ranges. Run your tests before upgrading.')}
				</p>
			</section>
			{#if plan.checks.length}<section class="panel checks">
					{#each plan.checks as c (`${c.owner}->${c.name}`)}
						<div class="line">
							<span class="mono">{c.owner.split('/')[1]} → {c.name.split('/')[1]}</span><code
								class:error={plan.conflicts.includes(c)}
							>
								{c.range}
								{c.optional ? t('Optional') : ''}
							</code>
						</div>
					{/each}
				</section>{/if}
		</div>
	</div>
	{#if companions.length && coreMinorVersions.length}
		<section class="panel">
			<details class="matrix-box">
				<summary class="line">
					<span>{t('Compatibility matrix')}</span>
					<span class="muted mono">
						@schemd/core {coreMinorVersions.at(-1)?.[0]}–{coreMinorVersions[0]?.[0]}
					</span>
				</summary>
				<div class="matrix-wrap">
					<table class="matrix">
						<thead>
							<tr>
								<th>{t('Package')}</th>
								{#each coreMinorVersions as [minor, full] (minor)}
									<th class="mono" title={'v' + full}>{minor}</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each companions as comp (comp.name)}
								{@const latestRel = comp.releases.find((r) => r.version === comp.latest)}
								{@const corePeer = latestRel?.peers.find((p) => p.name === '@schemd/core')}
								<tr>
									<td class="mono">
										<a href={href('/packages/' + comp.slug)}>{comp.slug}</a>
										<span class="muted">v{comp.latest}</span>
									</td>
									{#each coreMinorVersions as [minor, full] (minor)}
										{@const ok = !corePeer || corePeer.accepts.includes(full)}
										<td class="mono" class:ok>{ok ? '✓' : '—'}</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</details>
		</section>
	{/if}
	<section class="panel">
		<div class="line">
			<div>
				<h2>{t('Compiler implementations')}</h2>
				<div class="muted mono">
					{t('{0} reference cases · core v{1} · sha256:{2}', [
						data.conformance.count,
						data.conformance.core,
						data.conformance.digest
					])}
				</div>
			</div>
			<a href="/api/conformance/v1" download="schemd-v1.json">{t('Download reference cases')} ↓</a>
		</div>
		{#each data.runtimes as runtime (runtime.language + (runtime.name ?? ''))}
			<div class="line">
				<strong>{runtime.language}</strong>
				{#if runtime.version}
					<span class="mono">{runtime.name} · v{runtime.version}</span>
					{#if runtime.language === 'TypeScript'}<a href={href('/conformance')}>
							{t('Reference compiler')} ↗
						</a>
					{:else}<span>
							{runtime.matches
								? t('Reported match with core {0}', [runtime.core])
								: t('Reference match unconfirmed')}
						</span>
						{#if runtime.language === 'Rust' && runtime.name}<a href={href('/packages/core-rs')}>
								Rust by example →
							</a>{/if}{#each runtime.links ?? [] as [label, url] (label)}<a href={url}>
								{label} ↗
							</a>{/each}
						{#if runtime.command}<div class="terminal">
								<code>{runtime.command}</code><Copy text={runtime.command} />
							</div>{/if}{/if}
				{:else}<span class="muted">{t('No registered release')}</span>{/if}
			</div>
		{/each}
	</section>
</article>

<style>
	.suite > section {
		margin-top: 1.3rem;
	}
	.checks .line {
		padding: 0.64rem 1.25rem;
	}
	.suite p {
		margin: 0;
	}
	.checks .line:has(.error) {
		color: var(--danger);
	}
	.import-box {
		border-top: var(--rule);
		padding: 0.9rem 1.25rem;
	}
	.import-box summary,
	.matrix-box summary {
		cursor: pointer;
		font-weight: 600;
		color: var(--accent);
	}
	.import-box {
		--editor-min: 7rem;
	}
	.matrix-box summary {
		list-style: none;
	}
	.matrix-wrap {
		overflow: auto;
		border-top: var(--rule);
	}
	.matrix {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.85rem;
	}
	.matrix th,
	.matrix td {
		padding: 0.6rem 0.9rem;
		border-bottom: var(--rule);
		text-align: center;
	}
	.matrix th:first-child,
	.matrix td:first-child {
		text-align: left;
		white-space: nowrap;
	}
	.matrix tr:last-child td {
		border-bottom: 0;
	}
	.matrix td.ok {
		color: var(--accent);
		font-weight: 700;
	}
</style>
