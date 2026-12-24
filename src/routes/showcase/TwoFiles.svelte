<script lang="ts">
	/** Both compilers' files as pictures: one square per byte, red where they differ. */
	import { untrack } from 'svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { compileTwice } from '#lib/packages/client.ts';
	import { ui } from '#lib/ui.svelte.ts';
	import type { PageData } from './$types';
	const { t } = useLanguage();
	let { files }: { files: PageData['files'] } = $props();

	const encoder = new TextEncoder();
	let typescript = $state(untrack(() => files.typescript));
	/* The recording has the hash of this text, so it is also what Rust wrote. */
	let rust = $state(untrack(() => (files.same ? files.typescript : '')));
	let live = $state(false);
	let busy = $state(false);
	let failed = $state('');
	let times = 0;

	const left = $derived(encoder.encode(typescript));
	const right = $derived(encoder.encode(rust));
	const different = $derived.by(() => {
		let count = Math.abs(left.length - right.length);
		for (let i = 0; i < Math.min(left.length, right.length); i += 1)
			if (left[i] !== right[i]) count += 1;
		return count;
	});

	const plot = (bytes: Uint8Array, other: Uint8Array) => (canvas: HTMLCanvasElement) => {
		void ui.blueprint;
		const width = 200;
		canvas.width = width;
		canvas.height = Math.ceil(Math.max(bytes.length, other.length) / width);
		const paper = canvas.getContext('2d');
		if (!paper) return;
		const style = getComputedStyle(document.documentElement);
		const ink = style.getPropertyValue('--ink').trim();
		const red = style.getPropertyValue('--danger').trim();
		bytes.forEach((byte, i) => {
			const bad = other[i] !== byte;
			paper.globalAlpha = bad ? 1 : Math.max(0, (byte - 30) / 100);
			paper.fillStyle = bad ? red : ink;
			paper.fillRect(i % width, Math.floor(i / width), 1, 1);
		});
	};

	async function again(): Promise<void> {
		busy = true;
		failed = '';
		times += 1;
		const text = files.source
			.replace(/22 nF/, `${22 + times} nF`)
			.replace(/10 k/, `${10 + times} k`);
		try {
			const made = await compileTwice({
				circuit: { id: 'files', from: 'schemd', title: files.fence.title, text },
				fence: files.fence
			});
			({ typescript, rust } = made);
			live = true;
		} catch (error) {
			failed = error instanceof Error ? error.message : String(error);
		}
		busy = false;
	}
</script>

<div class="files">
	<section class="pane">
		<div class="pane-bar"><h3>@schemd/core</h3></div>
		<canvas {@attach plot(left, right)}></canvas>
	</section>
	<section class="pane">
		<div class="pane-bar"><h3>schemd-core</h3></div>
		<canvas {@attach plot(right, left)}></canvas>
	</section>
</div>
<p class="verdict" role="status">
	{#if failed}{failed}
	{:else if different}{t('{0} bytes differ.', [different.toLocaleString('en')])}
	{:else}{t('{0} bytes each, and none differ.', [left.length.toLocaleString('en')])}{/if}
</p>
<p class="note">
	{live
		? t('Compiled just now, in this page, by both.')
		: t('Recorded from the WebAssembly build that this page runs.')}
</p>
<button type="button" class="btn" onclick={again} disabled={busy}>
	{t('Compile again with new values')}
</button>

<style>
	.files {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 18px;
	}
	.pane {
		block-size: 340px;
	}
	canvas {
		flex: 1;
		inline-size: 100%;
		min-block-size: 0;
		padding: 0 14px 14px;
		image-rendering: pixelated;
	}
	.verdict {
		margin: 16px 0 4px;
		font: 800 clamp(1.375rem, 2.4vw, 1.875rem) / 1.15 var(--font-cond);
	}
	.note {
		margin: 0 0 12px;
	}
	@media (max-width: 819px) {
		.files {
			gap: 8px;
		}
		.pane {
			block-size: 220px;
		}
	}
</style>
