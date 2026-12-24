<script lang="ts">
	/** A source or an output with each net's lines marked in its colour. */
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import type { SourceLanguage } from '#lib/source-tokens.ts';
	import type { Follow } from './follow.svelte.ts';
	import { lineOffset } from './nets.ts';

	let {
		value = $bindable(''),
		language,
		label,
		lines,
		follow,
		editable = false,
		fit = false,
		errorLine,
		reveal = false,
		onedit
	}: {
		value?: string;
		language: SourceLanguage;
		label: string;
		lines: ReadonlyMap<string, readonly number[]>;
		follow: Follow;
		editable?: boolean;
		fit?: boolean;
		/** One-based. */
		errorLine?: number;
		/** Scroll to the followed net when it changes. */
		reveal?: boolean;
		onedit?: () => void;
	} = $props();
</script>

<CodeEditor
	bind:value
	readonly={!editable}
	compact
	{fit}
	{language}
	{onedit}
	ariaLabel={label}
	errorLine={errorLine === undefined ? undefined : errorLine - 1}
	lineNets={follow.marks(lines)}
	reveal={reveal ? lineOffset(value, lines.get(follow.followed)?.[0]) : undefined}
	ontrace={(line) => (follow.hovered = follow.onLine(lines, line))}
	onpick={editable ? undefined : (line) => follow.toggle(follow.onLine(lines, line))}
/>
