<script lang="ts">
	import type { PageProps } from './$types';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Seo from '#lib/components/Seo.svelte';
	import Copy from '../Copy.svelte';
	import Manager, { commands } from '../Manager.svelte';
	import { resolve, type Pins } from './resolve';
	let { data }: PageProps = $props();
	const { t, href } = useLanguage();
	let manager = $state<keyof typeof commands>('npm');
	let pins: Pins = $derived({ ...data.pins });
	const plan = $derived(resolve(data.packages, pins));
	const command = $derived(
		commands[manager] + (manager === 'npm' ? ' --save-exact ' : ' --exact ') + plan.specs.join(' ')
	);
	const query = $derived(
		new URLSearchParams(
			data.packages.flatMap((p) => (pins[p.name] ? [[p.slug, pins[p.name]!]] : []))
		)
	);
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
		<button class="btn" onclick={() => (pins = { ...data.pins })}>{t('Reset selection')}</button>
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
							onchange={(e) => {
								pins = { ...pins, [pkg.name]: e.currentTarget.checked ? pkg.latest! : '' };
							}}
						/>
						<div>
							<a class="mono" href={href('/packages/' + pkg.slug)}>{pkg.name}</a>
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
							onchange={(e) => (pins = { ...pins, [pkg.name]: e.currentTarget.value })}
							disabled={!version}
						>
							{#each pkg.releases as release}<option value={release.version}>
									v{release.version}
								</option>{/each}
						</select>
					{:else}<span class="muted">{t('Preview')}</span>{/if}
				</div>
			{/each}
		</section>
		<div class="stack" aria-live="polite">
			<section class="panel stack pad">
				{#if data.missing.length}
					<h2 class="error">{t('No published version matches {0}', [data.missing.join(', ')])}</h2>
					<a href={href('/packages/compatibility?' + query.toString())}>
						{t('Continue with available versions')} →
					</a>
				{:else if plan.conflicts.length}
					<h2 class="error">{t('Version conflict')}</h2>
					{#each plan.conflicts as conflict}<p>
							{t('{0} requires {1} {2}', [conflict.owner, conflict.name, conflict.range])}
						</p>{/each}
					{#each [...plan.repairs] as [name, v]}<button
							class="btn btn-solid"
							onclick={() => (pins = { ...pins, [name]: v })}
						>
							{t('Use {0}', [name + '@' + v])}
						</button>{/each}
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
					{#each plan.checks as c}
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
	<section class="panel">
		<div class="line">
			<h2>{t('Compiler implementations')}</h2>
			<a href="/api/conformance/v1" download="schemd-v1.json">{t('Download reference cases')} ↓</a>
		</div>
		{#each data.runtimes as runtime}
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
</style>
