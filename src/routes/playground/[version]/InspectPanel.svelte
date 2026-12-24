<script lang="ts">
	/** One part of the drawing: what it says, what it is connected to, and its options. */
	import type { SchematicSourceEdit } from '@schemd/core/format';
	import type { SchematicNetlist } from '@schemd/core';
	import { netStyle, type TracedNet } from '#lib/continuity/nets.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	interface Option {
		readonly name: string;
		readonly values: readonly string[];
	}
	let {
		nodes,
		selected = $bindable(),
		declaration,
		line,
		options,
		colors,
		nets,
		followed,
		disabled,
		onfollow,
		onedit,
		oncolor,
		onrotate
	}: {
		nodes: SchematicNetlist['nodes'];
		/** Id of the selected part, or an empty string. */
		selected: string;
		/** The source line that declares it. */
		declaration: string;
		line: number | undefined;
		options: readonly Option[];
		colors: readonly string[];
		nets: readonly TracedNet[];
		followed: string;
		disabled: boolean;
		onfollow: (key: string) => void;
		onedit: (edit: SchematicSourceEdit) => void;
		oncolor: (color: string) => void;
		onrotate: () => void;
	} = $props();

	const MAIN = ['type', 'orientation', 'style', 'variant'];
	const part = $derived(nodes.find((node) => node.id === selected));
	const pins = $derived(
		nets.flatMap((net) =>
			net.pins
				.filter((pin) => pin.startsWith(selected + '.'))
				.map((pin) => ({ net, pin: pin.slice(selected.length + 1) }))
		)
	);
	const written = (name: string) =>
		new RegExp(`[\\[\\s]${name}=(?:"([^"]*)"|([^\\]\\s]+))`)
			.exec(declaration)
			?.slice(1)
			.find(Boolean) ?? '';
	const label = $derived(/^[^"#[]*"([^"]*)"/.exec(declaration)?.[1] ?? '');
	const color = $derived(/#([a-z]+)(?=[^"]*$)/.exec(declaration)?.[1] ?? '');
	const set = (key: string, value: string) =>
		onedit({ op: 'set-option', id: selected, key, ...(value ? { value } : {}) });
</script>

{#snippet field(option: Option)}
	<label>
		<span>{option.name}</span>
		{#if option.values.length}
			<select
				class="field"
				value={written(option.name)}
				{disabled}
				onchange={(event) => set(option.name, event.currentTarget.value)}
			>
				<option value="">{t('Default')}</option>
				{#each option.values as value (value)}<option>{value}</option>{/each}
			</select>
		{:else}
			<input
				class="field"
				value={written(option.name)}
				{disabled}
				onchange={(event) => set(option.name, event.currentTarget.value.trim())}
			/>
		{/if}
	</label>
{/snippet}

<div class="inspect">
	<label>
		<span>{t('Part')}</span>
		<select class="field" bind:value={selected}>
			<option value="">{t('Choose a part')}</option>
			{#each nodes as node (node.id)}<option value={node.id}>{node.id} ({node.kind})</option>{/each}
		</select>
	</label>
	{#if !part}
		<p>{t('Click a part in the drawing, or choose one here.')}</p>
	{:else}
		{#key selected}
			<p>
				<a href={href('/components/' + part.kind)}>{part.kind}</a>{#if line},
					{t('declared on line {0}', [line])}{/if}
			</p>
			<label>
				<span>{t('Label')}</span>
				<input
					class="field"
					value={label}
					{disabled}
					onchange={(event) =>
						onedit({
							op: 'set-label',
							id: selected,
							...(event.currentTarget.value.trim()
								? { label: event.currentTarget.value.trim() }
								: {})
						})}
				/>
			</label>
			{#each options.filter((option) => MAIN.includes(option.name)) as option (option.name)}
				{@render field(option)}
			{/each}
			<label>
				<span>{t('Colour')}</span>
				<select
					class="field"
					value={color}
					{disabled}
					onchange={(event) => oncolor(event.currentTarget.value)}
				>
					{#if !colors.includes(color)}<option value={color}>{color}</option>{/if}
					{#each colors as item (item)}<option value={item}>{item}</option>{/each}
				</select>
			</label>
			{#if options.some((option) => !MAIN.includes(option.name))}
				<details>
					<summary>{t('More options')}</summary>
					{#each options.filter((option) => !MAIN.includes(option.name)) as option (option.name)}
						{@render field(option)}
					{/each}
				</details>
			{/if}
			<h2>{t('Pins')}</h2>
			<ul>
				{#each pins as { net, pin } (pin)}
					<li>
						<code>{pin}</code>
						<button
							type="button"
							style={netStyle(net)}
							aria-pressed={net.key === followed}
							onclick={() => onfollow(net.key)}
						>
							{net.name}
						</button>
					</li>
				{:else}
					<li>{t('No wires reach this part.')}</li>
				{/each}
			</ul>
			<div class="actions">
				{#if options.some((option) => option.name === 'orientation')}
					<button type="button" class="btn" {disabled} onclick={onrotate}>{t('Rotate')}</button>
				{/if}
				<button
					type="button"
					class="btn"
					{disabled}
					onclick={() => {
						onedit({ op: 'remove-component', id: selected, removeConnections: true });
						selected = '';
					}}
				>
					{t('Remove')}
				</button>
			</div>
		{/key}
	{/if}
</div>

<style>
	.inspect {
		display: grid;
		align-content: start;
		gap: 10px;
		padding: 4px 14px 14px;
		overflow: auto;
		scrollbar-width: thin;
	}
	label {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr);
		align-items: center;
		gap: 8px;
	}
	label span {
		overflow-wrap: anywhere;
		color: var(--ink-mute);
	}
	.field {
		inline-size: 100%;
		min-inline-size: 0;
	}
	p {
		margin: 0;
		color: var(--ink-mute);
	}
	details > label {
		margin-block-start: 8px;
	}
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	h2 {
		margin: 4px 0 0;
		font-size: var(--text-base);
	}
	ul {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	li code {
		min-inline-size: 86px;
	}
	li button {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-block-size: 28px;
		padding: 2px 8px;
		border-radius: 4px;
		font: 600 var(--text-sm) var(--font-mono);
	}
	li button::before {
		content: '';
		inline-size: 10px;
		block-size: 10px;
		border-radius: 50%;
		background: var(--net);
	}
	li button:hover {
		background: var(--control);
	}
	li button[aria-pressed='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.actions {
		display: flex;
		gap: 8px;
	}
</style>
