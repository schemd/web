<script lang="ts">
	import type { PageProps } from './$types';
	import { compileInBrowser } from '#lib/compile-client.ts';
	import type { CompileOutcome } from '#lib/compile-contract.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	let { data }: PageProps = $props();
	let result = $state<CompileOutcome>(),
		zoom = $state(1),
		netId = $state('');
	let viewport = $state<HTMLElement>();
	let pan: { x: number; y: number; left: number; top: number } | undefined;
	$effect(() => {
		const request = data.workspace,
			control = new AbortController();
		result = undefined;
		void (async () => {
			try {
				const value =
					(await compileInBrowser(request, control.signal)) ??
					(await (
						await fetch('/api/compile', {
							method: 'POST',
							headers: { 'content-type': 'application/json' },
							body: JSON.stringify(request),
							signal: control.signal
						})
					).json());
				if (!control.signal.aborted) result = value;
			} catch {
				if (!control.signal.aborted)
					result = { ok: false, message: 'Could not compile drawing.', line: undefined };
			}
		})();
		return () => control.abort();
	});
	const net = $derived(
		result?.ok ? result.analysis?.netlist.nets.find((n) => n.id === netId) : undefined
	);
	const drawing = $derived.by(() => {
		if (!result?.ok) return '';
		const paths =
			result.evidence?.wires
				.filter((w) => net?.lines.includes(w.line))
				.map(
					(w) =>
						'<path d="' +
						w.d +
						'" stroke="var(--schematic-color-cyan)" stroke-width="5" opacity=".65" fill="none" pointer-events="none"/>'
				)
				.join('') ?? '';
		return result.svg.replace('</svg>', paths + '</svg>');
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex, follow" /><title>{data.workspace.title}</title>
</svelte:head>
<main>
	<nav aria-label={t('Drawing controls')}>
		<button
			class="btn"
			onclick={() => (zoom = Math.max(0.5, zoom - 0.25))}
			aria-label={t('Zoom out')}
		>
			−
		</button><button class="btn" onclick={() => (zoom = 1)}>
			{Math.round(zoom * 100)}%
		</button><button
			class="btn"
			onclick={() => (zoom = Math.min(4, zoom + 0.25))}
			aria-label={t('Zoom in')}
		>
			+
		</button>
		{#if result?.ok && result.analysis}<select
				class="field"
				bind:value={netId}
				aria-label={t('Net')}
			>
				<option value="">
					{t('Follow a net')}
				</option>{#each result.analysis.netlist.nets as n (n.id)}<option value={n.id}>
						{n.name ?? n.id}
					</option>{/each}
			</select>{/if}
		<button class="btn" onclick={() => window.print()} disabled={!result?.ok}>
			{t('Print drawing')}
		</button>
	</nav>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<section
		bind:this={viewport}
		class="viewport"
		onpointerdown={(e) => {
			if (!viewport || e.button !== 0) return;
			const wire = (e.target as Element).closest('[data-wire-source]');
			if (wire && result?.ok)
				netId =
					result.analysis?.netlist.edges.find(
						(edge) => edge.line === Number(wire.getAttribute('data-source-line'))
					)?.netId ?? '';
			pan = { x: e.clientX, y: e.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
			viewport.setPointerCapture(e.pointerId);
		}}
		onpointermove={(e) => {
			if (pan && viewport) {
				viewport.scrollLeft = pan.left + pan.x - e.clientX;
				viewport.scrollTop = pan.top + pan.y - e.clientY;
			}
		}}
		onpointerup={() => (pan = undefined)}
		onpointercancel={() => (pan = undefined)}
	>
		{#if result?.ok}<div class="sheet" style:width={zoom * 100 + '%'}>
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
				{@html drawing}
			</div>
		{:else}<p role="status">{result?.message ?? t('Compiling')}</p>{/if}
	</section>
	{#if net}<output>{net.terminals.map((p) => p.componentId + '.' + p.port).join(', ')}</output>{/if}
	<footer>
		{t('{0}, drawn by schemd {1}', [data.workspace.title, data.engine])}
	</footer>
</main>

<style>
	main {
		padding: 0.5rem;
	}
	nav {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.viewport {
		overflow: auto;
		max-height: 80dvh;
		touch-action: none;
		cursor: grab;
		background: var(--bg);
		border-radius: var(--radius-md);
		margin-top: 0.5rem;
	}
	.sheet :global(svg) {
		width: 100%;
		height: auto;
	}
	.sheet :global(figure) {
		margin: 0;
	}
	footer {
		margin-block-start: 8px;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	.sheet :global(figcaption) {
		display: none;
	}
	output {
		font: var(--text-sm) var(--font-mono);
		overflow-wrap: anywhere;
	}
	@media print {
		nav,
		output {
			display: none;
		}
		.viewport {
			overflow: visible;
			max-height: none;
		}
		.sheet {
			width: 100% !important;
		}
		main {
			break-inside: avoid;
		}
	}
</style>
