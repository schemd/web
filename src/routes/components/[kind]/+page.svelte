<script lang="ts">
	/** One part: set its options and the compiler draws it again, with its pins named. */
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import Command from '../../packages/Command.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { drawPart } from '#lib/packages/client.ts';
	import type { Part } from '#lib/specimen.ts';
	import { playgroundHref } from '#lib/state-uri.ts';
	const { t, href } = useLanguage();

	let { data }: PageProps = $props();
	const sheet = $derived(data.sheet);

	/* Choices belong to the part they were made on. */
	let tried = $state.raw<{
		kind: string;
		options: Record<string, string>;
		part?: Part;
		message?: string;
	}>();
	const own = $derived(tried?.kind === sheet.kind ? tried : undefined);
	const options = $derived(own?.options ?? {});
	const part = $derived(own?.part ?? { ...sheet.specimen, pins: sheet.pins });

	let turn = 0;
	let waiting: ReturnType<typeof setTimeout> | undefined;
	function choose(next: Record<string, string>, wait = 0): void {
		const { kind } = sheet;
		const mine = ++turn;
		tried = { kind, part: own?.part, options: next };
		clearTimeout(waiting);
		waiting = setTimeout(async () => {
			const written = Object.fromEntries(Object.entries(next).filter(([, value]) => value));
			try {
				const drawn = await drawPart({ kind, options: written, idPrefix: 'part-' + kind });
				if (mine === turn) tried = { kind, options: next, part: drawn };
			} catch (error) {
				if (mine === turn)
					tried = {
						...tried!,
						message: error instanceof Error ? error.message : String(error)
					};
			}
		}, wait);
	}
	/** What the drawing starts with for an option this part cannot do without. */
	const given = (name: string) =>
		new RegExp(`\\b${name}=(?:"([^"]*)"|(\\S+?)(?=[\\s\\]]))`)
			.exec(sheet.specimen.source)
			?.slice(1)
			.find(Boolean) ?? '';
	const variant = $derived(sheet.variants?.option);
	/* The part's own drawing is the first; a list of one variant would repeat it. */
	const variants = $derived(
		(sheet.variants?.specimens.length ?? 0) > 1 ? sheet.variants!.specimens : []
	);
</script>

<Seo
	title={t('{0}: schemd component datasheet', [sheet.kind])}
	description={t(
		'The schemd {0} ({1}): {2} options with their ranges and defaults, {3} pins, and every variant drawn by the compiler.',
		[sheet.kind, t(sheet.familyLabel.toLowerCase()), sheet.options.length, sheet.pins.length]
	)}
	canonicalPath={`/components/${sheet.kind}`}
/>

<article>
	<header class="phead">
		<h1>{sheet.kind}</h1>
		<p class="lead">
			{t('{0}. {1} pins and {2} options, as @schemd/core {3} states them.', [
				t(sheet.familyLabel),
				part.pins.length,
				sheet.options.length,
				data.latest
			])}
		</p>
	</header>
	<div class="bench">
		<div class="figure ink-only">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
			{@html part.svg}
		</div>
		<div class="pane">
			<div class="pane-bar">
				<h2>{t('Options')}</h2>
				{#if own}
					<button type="button" class="btn" onclick={() => ((tried = undefined), turn++)}>
						{t('Reset')}
					</button>
				{/if}
			</div>
			<form onsubmit={(event) => event.preventDefault()}>
				{#each sheet.options as option (sheet.kind + option.name)}
					{@const id = 'option-' + option.name}
					<label for={id}><code>{option.name}</code></label>
					{#if option.values.length > 1}
						<select
							{id}
							class="field"
							aria-describedby={id + '-note'}
							value={options[option.name] ?? ''}
							onchange={(event) => choose({ ...options, [option.name]: event.currentTarget.value })}
						>
							<option value="">
								{option.defaultValue ? t('{0} (default)', [option.defaultValue]) : t('Not written')}
							</option>
							{#each option.values as value (value)}<option>{value}</option>{/each}
						</select>
					{:else}
						<input
							{id}
							class="field"
							aria-describedby={id + '-note'}
							placeholder={option.defaultValue ?? given(option.name)}
							value={options[option.name] ?? ''}
							oninput={(event) =>
								choose({ ...options, [option.name]: event.currentTarget.value.trim() }, 200)}
						/>
					{/if}
					<small id={id + '-note'}>
						{t(option.accepts)}{#if option.values.length === 1}: {option.values[0]}{/if}
						{#each [...option.valuesByType, ...option.defaultsByType] as extra (extra)}
							<span>{t(extra)}</span>
						{/each}
					</small>
				{/each}
			</form>
			<h2 class="pins">{t('Pins')}</h2>
			{#if part.pins.length}
				<table>
					<thead>
						<tr><th scope="col">{t('Pin')}</th><th scope="col">{t('Side')}</th></tr>
					</thead>
					<tbody>
						{#each part.pins as pin (pin.name)}
							<tr><td><code>{pin.name}</code></td><td>{t(pin.side)}</td></tr>
						{/each}
					</tbody>
				</table>
				<p class="pane-foot">
					{t(
						'A wire names a pin as ID.pin. Turning the part moves its pins, and their names stay the same.'
					)}
				</p>
			{:else}
				<p class="pane-foot">{t('This kind has no pins; it is drawn but not wired.')}</p>
			{/if}
			{#if sheet.requiresOneOf.length}
				<p class="pane-foot">{t('Needs one of: {0}.', [sheet.requiresOneOf.join(', ')])}</p>
			{/if}
			{#if sheet.conflicts.length}
				<p class="pane-foot">
					{t('Cannot be used together: {0}.', [
						sheet.conflicts.map((pair) => pair.join(' + ')).join('; ')
					])}
				</p>
			{/if}
		</div>
		<div class="line">
			<Command text={part.source} language="schemd" label={t('This part in schemd')} />
			<p role="status" class="problem">{own?.message ?? ''}</p>
			<a
				class="btn primary"
				href={href(
					playgroundHref(data.latest, { source: part.source, bounds: 'auto', title: sheet.kind })
				)}
			>
				{t('Open in the playground')}
			</a>
		</div>
	</div>

	{#if variants.length}
		<section aria-labelledby="variants">
			<h2 id="variants">{t('Every {0}', [variant!])}</h2>
			<ul class="variants ink-only">
				{#each variants as item (item.value)}
					<li>
						<button
							type="button"
							aria-pressed={options[variant!] === item.value}
							onclick={() => {
								choose({ ...options, [variant!]: item.value });
								document.querySelector('.bench')?.scrollIntoView({ block: 'nearest' });
							}}
						>
							<span aria-hidden="true">
								<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
								{@html item.svg}
							</span>
							{item.value}
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if data.uses.length}
		<section aria-labelledby="uses">
			<h2 id="uses">{t('Used in the documentation')}</h2>
			<ul class="uses">
				{#each data.uses as use (use.href)}
					<li><a href={href(use.href)}>{t(use.title)}</a></li>
				{/each}
			</ul>
		</section>
	{/if}

	<nav class="pager" aria-label={t('Adjacent components')}>
		{#if data.previous}
			<a class="btn" rel="prev" href={href(`/components/${data.previous}`)}>{data.previous}</a>
		{:else}<span></span>{/if}
		<a class="btn" href={href('/components')}>{t('All parts')}</a>
		{#if data.next}
			<a class="btn" rel="next" href={href(`/components/${data.next}`)}>{data.next}</a>
		{:else}<span></span>{/if}
	</nav>
</article>

<style>
	.bench {
		display: grid;
		grid-template: 'figure options' minmax(0, 1fr) 'line options' auto / minmax(0, 1.15fr) minmax(
				0,
				1fr
			);
		gap: 14px;
	}
	.figure {
		grid-area: figure;
		position: relative;
		display: grid;
		place-items: center;
		min-block-size: 300px;
		margin: 0;
		padding: 16px;
		border: 0;
		border-radius: var(--radius-md);
		background: var(--bg);
		overflow: hidden;

		& :global(figure) {
			display: grid;
			place-items: center;
			inline-size: 100%;
			margin: 0;
		}
		& :global(svg) {
			block-size: auto;
			max-inline-size: 100%;
			max-block-size: 380px;
		}
	}
	:is(.figure, .variants) :global(.pin-label) {
		fill: var(--ink-mute);
		font-family: var(--font-mono);
	}
	.pane {
		grid-area: options;
	}
	form {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr) minmax(0, 1.1fr);
		align-items: center;
		gap: 6px 14px;
		padding: 0 14px 14px;

		& code {
			padding: 0;
			background: none;
		}
		& .field {
			inline-size: 100%;
			min-inline-size: 0;
			min-block-size: 34px;
		}
	}
	small {
		color: var(--ink-mute);
		line-height: 1.35;
	}
	small span {
		display: block;
	}
	.line {
		grid-area: line;
		min-inline-size: 0;
	}
	.problem {
		margin: 8px 0;
		color: var(--danger);
	}
	section {
		margin-block-start: 44px;
	}
	.pins {
		margin: 10px 14px 4px;
		font-size: 1rem;
	}
	table {
		margin: 0 14px 6px;
		border-collapse: collapse;

		& code {
			padding: 0;
			background: none;
		}
	}
	:is(td, th) {
		padding: 4px 40px 4px 0;
		border-block-end: 1px solid var(--line);
		text-align: start;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.variants {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 6px;
		margin-block-start: 14px;
	}
	.variants button {
		display: grid;
		justify-items: center;
		align-content: space-between;
		gap: 8px;
		inline-size: 100%;
		block-size: 100%;
		padding: 12px 8px;
		border-radius: var(--radius-md);
		font-size: var(--text-sm);

		&:hover {
			background: var(--bg);
		}
		&[aria-pressed='true'] {
			background: var(--bg);
			box-shadow: inset 0 0 0 2px var(--accent);
			font-weight: 600;
		}
		& :global(svg) {
			display: block;
			max-inline-size: 100%;
			max-block-size: 90px;
		}
		& :global(figure) {
			margin: 0;
			padding: 0;
		}
	}
	.uses {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 22px;
		margin-block-start: 10px;

		& a {
			text-decoration: underline;
		}
	}
	@media (max-width: 960px) {
		.bench {
			grid-template: 'figure' 'line' 'options' / minmax(0, 1fr);
		}
	}
	@media (max-width: 560px) {
		.figure {
			min-block-size: 200px;
		}
		form {
			grid-template-columns: max-content minmax(0, 1fr);

			& small {
				grid-column: 2;
				margin-block-end: 6px;
			}
		}
		.variants {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
