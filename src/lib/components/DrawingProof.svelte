<script lang="ts">
	import { onMount } from 'svelte';
	import type { SchematicDrawing } from '@schemd/core';
	import { exportCspSvgInBrowser, type CompileRequest } from '#lib/compile-client.ts';
	import { downloadBlob } from '#lib/export-svg.ts';
	import { rasterize } from '#lib/playground-export.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { referenceImage } from '#lib/circuitikz-presets.ts';
	const { t } = useLanguage();
	let { request, tex, close }: { request: CompileRequest; tex?: string; close: () => void } =
		$props();
	let dialog: HTMLDialogElement;
	onMount(() => dialog.showModal());
	type Preset = NonNullable<SchematicDrawing['preset']>;
	const styles: Record<Preset, string> = {
		technical: t('Technical'),
		publication: t('Publication'),
		monochrome: t('Monochrome'),
		educational: t('Educational'),
		presentation: t('Presentation')
	};
	let preset = $state<Preset>('publication');
	let font = $state<SchematicDrawing['font']>('serif');
	let fontSize = $state(14);
	let strokeWidth = $state(1.4);
	let width = $state(1200);
	let height = $state(0);
	let svg = $state('');
	let url = $state('');
	let error = $state('');
	let zoom = $state(1);
	let file = $state<File>();
	let reference = $state('');
	let left = $state<HTMLDivElement>();
	let right: HTMLDivElement;
	function sync(a: HTMLElement, b: HTMLElement) {
		b.scrollLeft = a.scrollLeft;
		b.scrollTop = a.scrollTop;
	}
	function reset(next: Preset) {
		preset = next;
		font = next === 'publication' || next === 'monochrome' ? 'serif' : 'sans-serif';
		fontSize = next === 'presentation' ? 18 : 14;
		strokeWidth = next === 'presentation' ? 2.6 : next === 'publication' ? 1.4 : 1.8;
	}
	$effect(() => {
		const local = file ? URL.createObjectURL(file) : '';
		reference = local || (tex ? referenceImage(tex) : '');
		return () => {
			if (local) URL.revokeObjectURL(local);
		};
	});
	$effect(() => {
		const input = request;
		const drawing = { preset, font, fontSize, strokeWidth, width };
		let cancelled = false;
		let blob = '';
		error = '';
		svg = '';
		url = '';
		height = 0;
		if (!Number.isInteger(width) || width < 64 || width > 4096) {
			error = t('Choose a width from 64 to 4096 pixels.');
			return;
		}
		const timer = setTimeout(async () => {
			const result = await exportCspSvgInBrowser(input, { palette: 'light', drawing });
			if (cancelled) return;
			if (!result?.ok) {
				error = result?.message ?? t('CSP export requires the local compiler.');
				return;
			}
			const element = new DOMParser().parseFromString(result.svg, 'image/svg+xml').documentElement;
			height = Math.round(Number(element.getAttribute('height')));
			svg = result.svg;
			url = blob = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
		}, 65);
		return () => {
			cancelled = true;
			clearTimeout(timer);
			if (blob) URL.revokeObjectURL(blob);
		};
	});
	async function save(png: boolean) {
		try {
			const name = 'schemd-' + preset;
			const blob = png
				? await rasterize(svg, width, height, 1)
				: new Blob([svg], { type: 'image/svg+xml' });
			downloadBlob(blob, name + (png ? '.png' : '.svg'));
		} catch {
			error = t('PNG export failed safely. Download SVG instead.');
		}
	}
</script>

<dialog bind:this={dialog} onclose={close} aria-labelledby="proof-title">
	<header>
		<h2 id="proof-title">{t('Publication preview')}</h2>
		<button aria-label={t('Close')} onclick={() => dialog.close()}>✕</button>
	</header>
	<div class="proof">
		<aside>
			<label>
				{t('Drawing style')}<select
					value={preset}
					onchange={(e) => reset(e.currentTarget.value as Preset)}
				>
					{#each Object.entries(styles) as [id, name] (id)}<option value={id}>{name}</option>{/each}
				</select>
			</label>
			<label>
				{t('Typeface')}<select bind:value={font}>
					<option value="serif">Serif</option><option value="sans-serif">Sans serif</option><option
						value="monospace"
					>
						Monospace
					</option>
				</select>
			</label>
			<label>
				{t('Value size')}<span>{fontSize}</span><input
					type="range"
					min="10"
					max="22"
					bind:value={fontSize}
				/>
			</label>
			<label>
				{t('Stroke width')}<span>{strokeWidth}</span><input
					type="range"
					min="0.5"
					step="0.1"
					max="4"
					bind:value={strokeWidth}
				/>
			</label>
			<label>{t('Width (px)')}<input type="number" min="64" max="4096" bind:value={width} /></label>
			{#if tex}<label>
					{t('Local reference image')}<input
						type="file"
						accept="image/png,image/jpeg,image/webp,image/svg+xml"
						onchange={(e) => (file = e.currentTarget.files?.[0])}
					/>
				</label>{/if}
		</aside>
		<section>
			<div class="toolbar">
				<strong>{request.title}</strong>
				<button aria-label={t('Zoom out')} disabled={zoom === 1} onclick={() => (zoom -= 0.25)}>
					−
				</button>
				<button onclick={() => (zoom = 1)}>{Math.round(zoom * 100)}%</button>
				<button aria-label={t('Zoom in')} disabled={zoom === 3} onclick={() => (zoom += 0.25)}>
					+
				</button>
			</div>
			<div class="sheets" class:pair={!!reference}>
				{#if reference}
					<figure>
						<figcaption>{file?.name ?? 'CircuiTikZ · 1.8.7'}</figcaption>
						<div class="sheet" bind:this={left} onscroll={(e) => sync(e.currentTarget, right)}>
							<img
								src={reference}
								style:width={zoom * 100 + '%'}
								style:height={zoom * 100 + '%'}
								alt={t('CircuiTikZ reference')}
							/>
						</div>
					</figure>
				{/if}
				<figure>
					<figcaption>schemd · {styles[preset]}</figcaption>
					<div
						class="sheet"
						bind:this={right}
						onscroll={() => {
							if (left) sync(right, left);
						}}
					>
						{#if url}<img
								src={url}
								style:width={zoom * 100 + '%'}
								style:height={zoom * 100 + '%'}
								alt={request.title}
							/>{/if}
					</div>
				</figure>
			</div>
			<footer>
				<span role="status">{error || (svg ? width + ' × ' + height + ' px' : '…')}</span>
				<button disabled={!svg || height > 4096 || !height} onclick={() => save(true)}>PNG</button>
				<button class="primary" disabled={!svg} onclick={() => save(false)}>
					{t('Download SVG')}
				</button>
			</footer>
		</section>
	</div>
</dialog>

<style>
	dialog {
		position: fixed;
		margin: auto;
		width: min(95vw, 1240px);
		max-height: 94dvh;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--bg);
		color: var(--ink);
		box-shadow: 0 16px 80px #0003;
		overflow: auto;
	}
	dialog::backdrop {
		background: #12191dc4;
	}
	header,
	footer,
	.toolbar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.8rem 1rem;
	}
	h2,
	strong,
	footer span {
		flex: 1;
		min-width: 0;
		margin: 0;
	}
	h2 {
		font-size: 1.14rem;
		letter-spacing: -0.025em;
	}
	header {
		border-bottom: 1px solid var(--line);
	}
	.proof {
		display: grid;
		grid-template-columns: 225px minmax(0, 1fr);
	}
	aside {
		padding: 1.2rem;
		display: flex;
		flex-direction: column;
		gap: 1.2rem;
		border-right: 1px solid var(--line);
	}
	label {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.5rem;
		font-size: 0.8rem;
		font-weight: 550;
	}
	select,
	input {
		grid-column: 1/-1;
		min-width: 0;
		width: 100%;
		accent-color: var(--accent);
	}
	button,
	select,
	input:not([type='range']) {
		background: var(--bg);
		color: inherit;
		font: inherit;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		padding: 0.45rem 0.6rem;
	}
	button {
		cursor: pointer;
		font-size: 0.83rem;
	}
	button:hover {
		border-color: var(--accent);
	}
	button:disabled {
		opacity: 0.38;
		cursor: default;
	}
	.primary {
		background: var(--ink);
		color: var(--bg);
	}
	section {
		min-width: 0;
		background: var(--bg-inset);
		font-size: 0.84rem;
	}
	strong,
	figcaption {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.sheets {
		display: grid;
		gap: 0.8rem;
		padding: 0 1rem;
		height: clamp(340px, 57dvh, 685px);
		grid-auto-rows: minmax(0, 1fr);
	}
	.pair {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	figure {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-width: 0;
		border: 1px solid var(--line);
		margin: 0;
		background: var(--bg);
	}
	.sheet {
		overflow: auto;
		overscroll-behavior: contain;
		background: white;
	}
	figure:last-child .sheet {
		background: #faf8f4;
	}
	figcaption {
		padding: 0.6rem 0.85rem;
		border-bottom: 1px solid var(--line);
		font-size: 0.78rem;
	}
	img {
		display: block;
		max-width: none;
		max-height: none;
		object-fit: contain;
	}
	label span,
	footer span {
		font-variant-numeric: tabular-nums;
		color: var(--ink-mute);
	}
	@media (max-width: 800px) {
		.proof {
			display: flex;
			flex-direction: column-reverse;
		}
		aside {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.8rem;
		}
		label {
			min-width: 0;
		}
		.sheets {
			height: 40dvh;
		}
		.pair {
			grid-template-columns: minmax(0, 1fr);
			height: 54dvh;
		}
		footer {
			flex-wrap: wrap;
		}
		footer span {
			flex: auto;
		}
	}
</style>
