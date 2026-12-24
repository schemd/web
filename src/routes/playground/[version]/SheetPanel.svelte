<script lang="ts">
	/** The sheet the drawing sits on, and how the compiler writes it. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { CompileRequest, CompileSuccess } from '#lib/compile-contract.ts';
	import { WORKSPACE_LABEL_MODES, WORKSPACE_STANDARDS } from '#lib/state-uri.ts';
	const { t } = useLanguage();
	type Placement = Pick<CompileSuccess['placements'][number], 'id' | 'line' | 'resolved'>;
	let {
		title = $bindable(),
		width = $bindable(),
		height = $bindable(),
		standard = $bindable(),
		labels = $bindable(),
		mode = $bindable(),
		grid = $bindable(),
		modes,
		autoBounds,
		sheet,
		colors,
		placements,
		onauto,
		onpin,
		onpinall
	}: {
		title: string;
		width: number;
		height: number;
		standard: NonNullable<CompileRequest['standard']>;
		labels: NonNullable<CompileRequest['labels']>;
		mode: CompileRequest['mode'];
		/** Draw a drafting grid behind the preview. It is never exported. */
		grid: boolean;
		modes: readonly CompileRequest['mode'][];
		autoBounds: boolean;
		sheet: CompileSuccess['sheet'] | undefined;
		colors: readonly string[];
		placements: readonly Placement[];
		onauto: () => void;
		onpin: (placement: Placement) => void;
		onpinall: () => void;
	} = $props();
</script>

<section class="sheet-settings" aria-label={t('Sheet')}>
	<label>
		{t('Title')}
		<input type="text" maxlength="512" bind:value={title} />
	</label>
	<button type="button" class="auto" role="switch" aria-checked={autoBounds} onclick={onauto}>
		{t('Auto sheet')}<span aria-hidden="true"></span>
	</button>
	{#if autoBounds && sheet}
		<p class="measured">
			{t('Measured')} <strong>{sheet.width} × {sheet.height}</strong>
		</p>
	{/if}
	<div class="pair" hidden={autoBounds}>
		<label>
			{t('Width')}<input
				type="number"
				min="64"
				max="4096"
				step="1"
				inputmode="numeric"
				bind:value={width}
			/>
		</label>
		<label>
			{t('Height')}<input
				type="number"
				min="64"
				max="4096"
				step="1"
				inputmode="numeric"
				bind:value={height}
			/>
		</label>
	</div>
	<div class="pair">
		<label>
			{t('Standard')}<select bind:value={standard}>
				{#each WORKSPACE_STANDARDS as std (std)}<option value={std}>
						{std.toUpperCase()}
					</option>{/each}
			</select>
		</label>
		<label>
			{t('Labels')}<select bind:value={labels}>
				{#each WORKSPACE_LABEL_MODES as label (label)}<option value={label}>
						{t(label)}
					</option>{/each}
			</select>
		</label>
	</div>
	<fieldset>
		<legend>{t('SVG output')}</legend>
		<div class="seg" role="radiogroup" aria-label={t('Compiler mode')}>
			{#each modes as candidate (candidate)}
				<button
					type="button"
					role="radio"
					aria-checked={mode === candidate}
					onclick={() => (mode = candidate)}
				>
					{t(candidate)}
				</button>
			{/each}
		</div>
	</fieldset>
	<label class="tick">
		<input type="checkbox" bind:checked={grid} />
		{t('Show a grid behind the drawing')}
	</label>
	{#if placements.length}
		<div class="placements" role="group" aria-label={t('Drafted and relative placements')}>
			<h2>{t('{0} derived positions', [placements.length])}</h2>
			<div class="chips">
				{#each placements as placement (placement.id + ':' + placement.line)}
					<button
						type="button"
						class="pin-chip"
						onclick={() => onpin(placement)}
						title={t('Pin {0} to coordinates', [placement.id])}
					>
						<code>{placement.id}</code> ({placement.resolved.x}, {placement.resolved.y})
					</button>
				{/each}
				<button type="button" class="pin-all" onclick={onpinall}>{t('Pin all')}</button>
			</div>
		</div>
	{/if}
	<h2>{t('Colours')}</h2>
	<div class="colors">
		{#each colors as color (color)}
			<span>
				<i style:background={'var(--schematic-color-' + color + ')'}></i><code>#{color}</code>
			</span>
		{/each}
	</div>
	<p>
		{t('Any hex,')} <code>rgb()</code>
		{t('or')} <code>hsl()</code>
		{t('colour works too.')}
	</p>
</section>

<style>
	.sheet-settings {
		display: grid;
		gap: 12px;
		padding: 4px 14px 14px;
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
	}
	label,
	legend {
		display: grid;
		gap: 5px;
		min-inline-size: 0;
		font-size: 0.8125rem;
		font-weight: 600;
		color: var(--ink-mute);
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-block-end: 5px;
	}
	.seg button {
		min-block-size: 30px;
		padding: 0.2rem 0.5rem;
		font-size: 0.8125rem;
	}
	.seg button[aria-checked='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.tick {
		display: flex;
		align-items: center;
		gap: 8px;
		font-weight: 400;
		color: var(--ink);
	}
	input:not([type='checkbox']),
	select {
		inline-size: 100%;
		min-inline-size: 0;
		min-block-size: 36px;
		padding: 6px 8px;
		border: 0;
		border-radius: 4px;
		background: var(--control);
		color: var(--ink);
		font-size: 0.875rem;
		font-weight: 400;
	}
	.pair:not([hidden]) {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}
	.auto,
	.measured {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		min-block-size: 32px;
		margin: 0;
		font-size: 0.875rem;
	}
	.auto {
		font-weight: 600;
	}
	.auto span {
		flex: none;
		inline-size: 34px;
		block-size: 20px;
		padding: 3px;
		border-radius: 10px;
		background: var(--ink-mute);
	}
	.auto span::after {
		content: '';
		display: block;
		inline-size: 14px;
		block-size: 14px;
		border-radius: 50%;
		background: var(--bg);
	}
	.auto[aria-checked='true'] span {
		background: var(--accent);
	}
	.auto[aria-checked='true'] span::after {
		margin-inline-start: auto;
		background: var(--accent-ink);
	}
	.measured strong {
		font-variant-numeric: tabular-nums;
	}
	h2 {
		margin: 4px 0 8px;
		font-size: 0.875rem;
	}
	p {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}
	.colors {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
		gap: 8px 4px;
	}
	.colors span {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 0.8125rem;
	}
	.colors i {
		inline-size: 14px;
		block-size: 14px;
		border-radius: 3px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
	.chips button {
		min-block-size: 28px;
		padding: 2px 8px;
		border-radius: 4px;
		background: var(--wash);
		font-size: 0.8125rem;
	}
	.chips button:hover {
		background: var(--line);
	}
	.pin-all {
		font-weight: 600;
	}
</style>
