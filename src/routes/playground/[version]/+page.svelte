<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import type { SchematicSourceMap } from '@schemd/core';
	import { onMount } from 'svelte';
	import { freezeToAbsolute, moveDeclaration } from '#lib/placement-edit.ts';
	import { browser } from '$app/env';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import WorkspaceShell from '#lib/components/WorkspaceShell.svelte';
	import SheetFrame from '#lib/components/SheetFrame.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import PlotterBed from '#lib/components/PlotterBed.svelte';
	import IdeCommandPalette from './IdeCommandPalette.svelte';
	import { pulseSvgWires } from '#lib/plotter-layers.ts';
	import { compileInBrowser, prefetchCompiler } from '#lib/compile-client.ts';
	import { COMPILE_LIMITS } from '#lib/compile-contract.ts';
	import type { PlotterEvidence } from '#lib/plotter-evidence.ts';
	import { rasterExportScale } from '#lib/playground-export.ts';
	import {
		decodeWorkspaceState,
		shareableWorkspaceUrl,
		WORKSPACE_OUTPUT_MODES,
		workspaceOutputMode
	} from '#lib/state-uri.ts';
	import { playError, playSuccess } from '#lib/audio.ts';
	import { trackInteraction } from '#lib/telemetry.ts';
	import { ui } from '#lib/ui.svelte.ts';
	import {
		isPlaygroundWorkspaceId,
		parsePlaygroundDraft,
		playgroundDraftKey,
		PLAYGROUND_DRAFT_SESSION_KEY,
		serializePlaygroundDraft
	} from '#lib/playground-draft.ts';

	let { data }: PageProps = $props();

	/* ---------- Workspace state ---------- */
	const params = page.url.searchParams;
	/* Fetch the compiler while the page is still painting, not on first keystroke. */
	if (browser) prefetchCompiler();
	const MODES = WORKSPACE_OUTPUT_MODES;
	const shared = params?.get('code') ?? null;
	function initialSource(): string {
		return (shared !== null ? decodeWorkspaceState(shared) : undefined) ?? data.sample;
	}
	/** Read an integer bound from the URL, clamped to the compiler's legal range. */
	function initialBound(name: 'w' | 'h', fallback: number): number {
		/* A missing param is `null`; `Number(null)` is 0, which would clamp the
		 * default workspace to the 64×64 minimum — guard it before coercing. */
		const raw = params?.get(name);
		if (raw === null || raw === undefined || raw.trim() === '') return fallback;
		const value = Number(raw);
		if (!Number.isFinite(value)) return fallback;
		return Math.max(64, Math.min(4096, Math.round(value)));
	}
	let source = $state(initialSource());
	let mode = $state(workspaceOutputMode(params?.get('m')));
	let view = $state<'render' | 'raw' | 'fence'>('render');
	/* Bounds and title follow a shared/opened example so it renders as authored. */
	let boundsWidth = $state(initialBound('w', 760));
	let boundsHeight = $state(initialBound('h', 440));
	let title = $state(
		(params?.get('t') ?? 'Workspace schematic').slice(0, COMPILE_LIMITS.maxTitleCharacters)
	);
	let draftReady = $state(false);
	let draftState = $state<'loading' | 'recovered' | 'dirty' | 'saved' | 'shared' | 'unavailable'>(
		'loading'
	);
	let savedSharedSnapshot = $state<string | undefined>();
	let notice = $state('');
	let draftWorkspaceId = $state('');
	const draftStorageKey = $derived(
		draftWorkspaceId === '' ? undefined : playgroundDraftKey(data.version, draftWorkspaceId)
	);

	interface EditorApi {
		focus(): void;
		focusLine(line: number): void;
		openFind(withReplace?: boolean): void;
		toggleComment(): void;
		indent(): void;
		outdent(): void;
	}
	interface PaletteApi {
		open(): void;
	}
	let editorApi = $state<EditorApi | undefined>();
	let paletteApi = $state<PaletteApi | undefined>();

	function initializeDraftWorkspace(): string | undefined {
		try {
			const existing = sessionStorage.getItem(PLAYGROUND_DRAFT_SESSION_KEY);
			if (isPlaygroundWorkspaceId(existing)) return existing;
			const id =
				typeof crypto.randomUUID === 'function'
					? crypto.randomUUID()
					: `tab_${Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) =>
							part.toString(36)
						).join('_')}`;
			sessionStorage.setItem(PLAYGROUND_DRAFT_SESSION_KEY, id);
			return id;
		} catch {
			return undefined;
		}
	}

	onMount(() => {
		/* On a phone the panes stack, and the reference would push the editor
		   below the fold; it starts closed there, one tap away on its toggle. */
		if (matchMedia('(max-width: 860px)').matches) leftOpen = false;
		const workspaceId = initializeDraftWorkspace();
		if (!workspaceId) {
			draftState = shared === null ? 'unavailable' : 'shared';
			draftReady = true;
			return;
		}
		draftWorkspaceId = workspaceId;
		const key = playgroundDraftKey(data.version, workspaceId);
		if (!key) {
			draftState = 'unavailable';
			draftReady = true;
			return;
		}
		/* Shared URLs are explicit and always win over a local crash draft. */
		if (shared === null) {
			try {
				const draft = parsePlaygroundDraft(localStorage.getItem(key));
				if (draft) {
					const changed =
						draft.source !== source ||
						draft.width !== boundsWidth ||
						draft.height !== boundsHeight ||
						draft.title !== title ||
						draft.mode !== mode;
					source = draft.source;
					boundsWidth = draft.width;
					boundsHeight = draft.height;
					title = draft.title;
					mode = draft.mode;
					if (changed) {
						draftState = 'recovered';
						notice = 'Recovered the last local draft.';
					} else {
						draftState = 'saved';
					}
				} else {
					draftState = 'saved';
				}
			} catch {
				/* Storage can throw in locked-down/private browser contexts. */
				draftState = 'unavailable';
			}
		} else {
			/* Merely opening someone else's share link must not overwrite this
			 * browser's unrelated recovery draft. Shared work is persisted only
			 * after an explicit save command. */
			draftState = 'shared';
		}
		draftReady = true;
	});

	/**
	 * Accept a pasted Markdown ```schemd fence: hoist its bounds and title out of
	 * the source so an example (or a docs snippet) opens exactly as authored. The
	 * match only fires on a *complete* fence, so ordinary typing is untouched.
	 */
	const FENCE_PATTERN =
		/^```schemd(?:\s+bounds="(?:(\d+)x(\d+)|auto)")?(?:\s+title="([^"]*)")?\s*\n([\s\S]*?)\n```\s*$/;
	let autoBounds = $state(false);
	let geometryOverlay = $state(false);
	let explodedPreview = $state(false);
	let playgroundPlotter = $state<PlotterBed | undefined>();
	let cancelFlatPulse: (() => void) | undefined;

	/** Fire luminous signal pulses along every routed trace in the preview SVG. */
	function pulsePreview(): void {
		if (!browser) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		if (explodedPreview) {
			playgroundPlotter?.pulse();
			return;
		}
		const svgEl = previewHost?.querySelector('svg');
		if (!svgEl) return;
		cancelFlatPulse?.();
		cancelFlatPulse = pulseSvgWires(svgEl);
	}
	function absorbFence(candidate: string): boolean {
		const match = FENCE_PATTERN.exec(candidate.trim());
		if (!match) return false;
		if (match[1] === undefined) {
			autoBounds = true;
		} else {
			autoBounds = false;
			boundsWidth = Math.max(64, Math.min(4096, Number(match[1])));
			boundsHeight = Math.max(64, Math.min(4096, Number(match[2])));
		}
		if (match[3] !== undefined && match[3] !== '') {
			title = match[3].slice(0, COMPILE_LIMITS.maxTitleCharacters);
		}
		source = match[4]!;
		return true;
	}
	$effect(() => {
		absorbFence(source);
	});
	let leftOpen = $state(true);
	let rightOpen = $state(true);

	interface CompileState {
		svg: string;
		metrics?: {
			sourceCharacters: number;
			components: number;
			connections: number;
			svgBytes: number;
		};
		sheet?: {
			x: number;
			y: number;
			width: number;
			height: number;
		};
		sourceMap?: SchematicSourceMap;
		placements?: readonly { id: string; line: number; resolved: { x: number; y: number } }[];
		/* Only the in-tab worker reports it; the endpoint fallback does not. */
		evidence?: PlotterEvidence;
		ms?: number;
		error?: { message: string; line: number | undefined };
	}

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === 'object' && value !== null;
	}

	/** Defensively narrow the compiler-supplied source map from the JSON response. */
	function parseSourceMap(value: unknown): SchematicSourceMap | undefined {
		if (!isRecord(value)) return undefined;
		const rawNodes = Array.isArray(value['nodes']) ? value['nodes'] : [];
		const rawWires = Array.isArray(value['wires']) ? value['wires'] : [];
		return {
			nodes: rawNodes.flatMap((node) =>
				isRecord(node) && typeof node['id'] === 'string' && typeof node['line'] === 'number'
					? [{ id: node['id'], line: node['line'] }]
					: []
			),
			wires: rawWires.flatMap((wire) =>
				isRecord(wire) &&
				typeof wire['source'] === 'string' &&
				typeof wire['target'] === 'string' &&
				typeof wire['line'] === 'number'
					? [{ source: wire['source'], target: wire['target'], line: wire['line'] }]
					: []
			)
		};
	}

	let result = $state<CompileState>({ svg: '' });
	let compiling = $state(false);
	let caretLine = $state(0);
	let mappedLine = $state<number | undefined>();
	let previewHost = $state<HTMLElement | undefined>();
	let compileGeneration = 0;
	let compileNonce = $state(0);
	let handledCompileNonce = 0;
	let compileAnnouncement = $state('');

	function requestCompile(): void {
		compileNonce += 1;
	}

	/* ---------- Debounced compilation ----------
	 * The compiler runs in this tab whenever the browser can load it: the
	 * endpoint runs the very same installed engine, so a round trip per
	 * keystroke bought latency and server CPU and nothing else. The endpoint
	 * remains the fallback, and the debounce shortens to roughly one frame when
	 * compiling locally — a sub-millisecond compile needs no waiting.
	 */
	$effect(() => {
		if (browser && !draftReady) return;
		void compileNonce;
		const payload = {
			source,
			width: boundsWidth,
			height: boundsHeight,
			...(autoBounds ? { autoBounds: true } : {}),
			title,
			mode
		};
		const generation = ++compileGeneration;
		const manual = compileNonce > handledCompileNonce;
		handledCompileNonce = compileNonce;
		const controller = new AbortController();
		compiling = true;
		const debounceMs = manual ? 0 : source.length > 50_000 ? 220 : source.length > 10_000 ? 90 : 24;
		const timer = setTimeout(async () => {
			try {
				const local = await compileInBrowser(payload, controller.signal);
				if (generation !== compileGeneration) return;
				const body: unknown =
					local ??
					(await (
						await fetch('/api/compile', {
							method: 'POST',
							headers: { 'content-type': 'application/json' },
							body: JSON.stringify(payload),
							signal: controller.signal
						})
					).json());
				if (generation !== compileGeneration) return;
				const record = isRecord(body) ? body : {};
				if (record['ok'] === true) {
					const raw = isRecord(record['metrics']) ? record['metrics'] : {};
					/* Announce from the locals rather than re-reading the reactive
					 * `result`, whose optional fields do not stay narrowed. */
					const metrics = {
						sourceCharacters: Number(raw['sourceCharacters'] ?? 0),
						components: Number(raw['components'] ?? 0),
						connections: Number(raw['connections'] ?? 0),
						svgBytes: Number(raw['svgBytes'] ?? 0)
					};
					const rawSheet = isRecord(record['sheet']) ? record['sheet'] : undefined;
					const sheet =
						rawSheet &&
						typeof rawSheet['width'] === 'number' &&
						typeof rawSheet['height'] === 'number'
							? {
									x: Number(rawSheet['x'] ?? 0),
									y: Number(rawSheet['y'] ?? 0),
									width: rawSheet['width'],
									height: rawSheet['height']
								}
							: undefined;
					const rawPlacements = Array.isArray(record['placements']) ? record['placements'] : [];
					const placements = rawPlacements.flatMap((entry) =>
						isRecord(entry) &&
						typeof entry['id'] === 'string' &&
						typeof entry['line'] === 'number' &&
						isRecord(entry['resolved']) &&
						typeof entry['resolved']['x'] === 'number' &&
						typeof entry['resolved']['y'] === 'number'
							? [
									{
										id: entry['id'],
										line: entry['line'],
										resolved: { x: entry['resolved']['x'], y: entry['resolved']['y'] }
									}
								]
							: []
					);
					result = {
						svg: String(record['svg'] ?? ''),
						metrics,
						sheet,
						sourceMap: parseSourceMap(record['sourceMap']),
						placements,
						...(local?.ok && local.evidence ? { evidence: local.evidence } : {}),
						ms: Number(record['ms'] ?? 0)
					};
					if (isRecord(record['ports'])) {
						lastPorts = Object.fromEntries(
							Object.entries(record['ports']).map(([id, ports]) => [
								id,
								Array.isArray(ports) ? ports.filter((port) => typeof port === 'string') : []
							])
						);
					}
					if (manual) {
						compileAnnouncement = `Compilation complete. ${metrics.components} components and ${metrics.connections} connections.`;
					}
					if (manual && ui.audio) playSuccess();
				} else {
					const failure = {
						message: String(record['message'] ?? 'Compilation failed.'),
						line: typeof record['line'] === 'number' ? record['line'] : undefined
					};
					result = { ...result, error: failure };
					if (manual) {
						compileAnnouncement = `Compilation error${failure.line === undefined ? '' : ` on line ${failure.line}`}: ${failure.message}`;
					}
					if (manual && ui.audio) playError();
				}
			} catch {
				if (controller.signal.aborted || generation !== compileGeneration) return;
				result = {
					...result,
					error: { message: 'Compile endpoint unreachable.', line: undefined }
				};
			} finally {
				if (generation === compileGeneration) compiling = false;
			}
		}, debounceMs);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	/* ---------- Complete reproducible state in the URI ---------- */
	$effect(() => {
		if (!browser) return;
		/* Read state synchronously so Svelte can track every dependency. Values
		 * first read inside the timer callback are deliberately not tracked. */
		const workspace = {
			source,
			width: boundsWidth,
			height: boundsHeight,
			title,
			mode
		};
		const timer = setTimeout(() => {
			const url = new URL(location.href);
			const shareable = shareableWorkspaceUrl(url, workspace);
			if (shareable) {
				if (shareable.href === location.href) return;
				replaceState(shareable, page.state);
				return;
			}
			/* A local document may legitimately exceed practical URL limits.
			 * Remove stale workspace fields rather than leaving the address bar
			 * pointing at an older, different program. */
			for (const key of ['code', 'w', 'h', 't', 'm']) url.searchParams.delete(key);
			if (url.href === location.href) return;
			replaceState(url, page.state);
		}, 300);
		return () => clearTimeout(timer);
	});

	/* ---------- Crash-safe local draft ---------- */

	function showNotice(message: string): void {
		notice = message;
		const snapshot = message;
		setTimeout(() => {
			if (notice === snapshot) notice = '';
		}, 2200);
	}

	function saveDraftNow(): void {
		const key = draftStorageKey;
		if (!browser || !draftReady || !key) {
			draftState = 'unavailable';
			return;
		}
		try {
			localStorage.setItem(
				key,
				serializePlaygroundDraft({
					source,
					width: boundsWidth,
					height: boundsHeight,
					title,
					mode
				})
			);
			if (shared !== null) {
				savedSharedSnapshot = JSON.stringify({
					source,
					boundsWidth,
					boundsHeight,
					title,
					mode
				});
			}
			draftState = 'saved';
		} catch {
			draftState = 'unavailable';
		}
	}

	$effect(() => {
		if (!browser || !draftReady) return;
		/* Read the complete snapshot synchronously so every field is tracked. */
		const snapshot = { source, boundsWidth, boundsHeight, title, mode };
		if (shared !== null) {
			draftState = JSON.stringify(snapshot) === savedSharedSnapshot ? 'saved' : 'shared';
			return;
		}
		draftState = 'dirty';
		const timer = setTimeout(saveDraftNow, 450);
		return () => clearTimeout(timer);
	});

	function resetWorkspace(): void {
		const confirmed = (() => {
			try {
				return window.confirm('Discard this draft and restore the verified starter schematic?');
			} catch {
				return false;
			}
		})();
		if (!confirmed) return;
		const key = draftStorageKey;
		try {
			if (key) localStorage.removeItem(key);
		} catch {
			draftState = 'unavailable';
		}
		source = data.sample;
		boundsWidth = 760;
		boundsHeight = 440;
		title = 'Workspace schematic';
		mode = 'full';
		view = 'render';
		showNotice('Starter schematic restored.');
		queueMicrotask(() => editorApi?.focus());
	}

	/* ---------- Source ↔ vector mapping (driven by the compiler source map) ---------- */

	/**
	 * 0-based caret line → the node or wire declared there, resolved through the
	 * compiler's own source map rather than re-parsing the DSL in the browser.
	 */
	function lineTarget(
		line: number
	): { node?: string; wire?: { source: string; target: string } } | undefined {
		const map = result.sourceMap;
		if (!map) return undefined;
		const oneBased = line + 1;
		const node = map.nodes.find((entry) => entry.line === oneBased);
		if (node) return { node: node.id };
		const wire = map.wires.find((entry) => entry.line === oneBased);
		if (wire) return { wire: { source: wire.source, target: wire.target } };
		return undefined;
	}

	/**
	 * Element under the pointer → the 0-based source line that declared it, read
	 * straight from the `data-source-line` attribute the compiler emits in full
	 * mode. No regex, no drift as the grammar grows.
	 */
	function elementLine(element: Element): number | undefined {
		const raw = element.closest('[data-source-line]')?.getAttribute('data-source-line');
		if (raw === null || raw === undefined) return undefined;
		const oneBased = Number(raw);
		return Number.isInteger(oneBased) && oneBased >= 1 ? oneBased - 1 : undefined;
	}

	/** Caret line → highlight the matching vector via the full-mode classes. */
	$effect(() => {
		const host = previewHost;
		void result.svg;
		if (!host) return;
		for (const previous of host.querySelectorAll('.is-selected')) {
			previous.classList.remove('is-selected');
		}
		const target = lineTarget(caretLine);
		if (!target) return;
		if (target.node) {
			host
				.querySelector(`[data-node-id="${CSS.escape(target.node)}"]`)
				?.classList.add('is-selected');
		} else if (target.wire) {
			host
				.querySelector(
					`[data-wire-source="${CSS.escape(target.wire.source)}"][data-wire-target="${CSS.escape(target.wire.target)}"]`
				)
				?.classList.add('is-selected');
		}
	});

	function onPreviewOver(event: PointerEvent): void {
		if (!(event.target instanceof Element)) return;
		mappedLine = elementLine(event.target);
	}

	function onPreviewLeave(): void {
		mappedLine = undefined;
	}

	/* ---------- Drag a component, edit its declaration ---------- */

	/**
	 * The picture is an editing surface, not just an output.
	 *
	 * A drag never mutates the SVG — it rewrites the declaration and lets the
	 * compiler redraw. That keeps text the single source of truth, and it means a
	 * relatively-placed part has its `by` distance adjusted rather than being
	 * flattened into coordinates the moment someone nudges it.
	 */
	let drag = $state<
		| {
				line: number;
				id: string;
				origin: { x: number; y: number };
				pointer: { x: number; y: number };
		  }
		| undefined
	>();
	let dragNote = $state<string | undefined>();

	/** Pointer position in viewBox units, which is what a declaration states. */
	function viewBoxPoint(event: PointerEvent): { x: number; y: number } | undefined {
		const svg = previewHost?.querySelector('svg');
		if (!(svg instanceof SVGSVGElement)) return undefined;
		const matrix = svg.getScreenCTM();
		if (!matrix) return undefined;
		const point = svg.createSVGPoint();
		point.x = event.clientX;
		point.y = event.clientY;
		const mapped = point.matrixTransform(matrix.inverse());
		return { x: mapped.x, y: mapped.y };
	}

	/**
	 * Find the component under the pointer by box, not by paint.
	 *
	 * SVG hit-testing answers "which painted pixel is here", so `closest()` on the
	 * event target misses whenever someone grabs the middle of a resistor — the
	 * gap between two strokes of the zigzag is not part of any shape, and the
	 * event lands on the background instead. Testing the pointer against each
	 * node's rendered box is what a user means by "grab the resistor", and it does
	 * not depend on how a symbol happens to be drawn.
	 *
	 * The smallest containing box wins, so a part sitting inside a UML container
	 * is grabbed rather than the container around it.
	 */
	function nodeAt(event: PointerEvent): Element | undefined {
		if (!previewHost) return undefined;
		let best: { element: Element; area: number } | undefined;
		for (const candidate of previewHost.querySelectorAll('[data-node-id][data-source-line]')) {
			const box = candidate.getBoundingClientRect();
			if (
				event.clientX < box.left ||
				event.clientX > box.right ||
				event.clientY < box.top ||
				event.clientY > box.bottom
			) {
				continue;
			}
			const area = box.width * box.height;
			if (best === undefined || area < best.area) best = { element: candidate, area };
		}
		return best?.element;
	}

	function onPreviewPointerDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		const group = nodeAt(event);
		const id = group?.getAttribute('data-node-id');
		const rawLine = group?.getAttribute('data-source-line');
		if (!group || id === null || id === undefined || !rawLine) return;
		const start = viewBoxPoint(event);
		if (!start) return;
		/* The declaration states the origin; the pointer is wherever inside the
		   body it happened to land. Tracking the offset between them stops the
		   part jumping under the cursor on the first pixel of movement. */
		const declared = result.placements?.find((placement) => placement.id === id)?.resolved;
		const origin = declared ?? { x: start.x, y: start.y };
		drag = { line: Number(rawLine), id, origin, pointer: start };
		dragNote = undefined;
		previewHost?.setPointerCapture?.(event.pointerId);
		event.preventDefault();
	}

	function onPreviewPointerMove(event: PointerEvent): void {
		if (!drag) return;
		const point = viewBoxPoint(event);
		if (!point) return;
		const target = {
			x: drag.origin.x + (point.x - drag.pointer.x),
			y: drag.origin.y + (point.y - drag.pointer.y)
		};
		const edit = moveDeclaration(source, drag.line, target, drag.origin);
		if (edit.kind === 'unsupported') {
			dragNote = edit.reason;
			drag = undefined;
			return;
		}
		source = edit.text;
		dragNote =
			edit.kind === 'relative'
				? `${drag.id}: by ${edit.gap}`
				: `${drag.id}: (${edit.x}, ${edit.y})`;
		/* The origin follows the edit so the next move measures from where the
		   part now is, rather than compounding against a stale position. */
		drag = { ...drag, origin: { x: target.x, y: target.y }, pointer: point };
	}

	function onPreviewPointerUp(): void {
		drag = undefined;
	}

	/** Rewrite one drafted or relative declaration as its resolved coordinates. */
	function pinPlacement(placement: {
		readonly id: string;
		readonly line: number;
		readonly resolved: { readonly x: number; readonly y: number };
	}): void {
		source = freezeToAbsolute(source, [placement]);
		dragNote = `Pinned ${placement.id} at (${placement.resolved.x}, ${placement.resolved.y}).`;
	}

	/** Rewrite every relation or drafted part as the coordinates it resolved to. */
	function freezePlacements(): void {
		const placements = result.placements ?? [];
		if (placements.length === 0) {
			dragNote = 'This document already states every position as coordinates.';
			return;
		}
		source = freezeToAbsolute(source, placements);
		dragNote = `Pinned ${placements.length} ${placements.length === 1 ? 'placement' : 'placements'} to coordinates.`;
	}

	/* ---------- Raw SVG formatting ---------- */
	const rawSvg = $derived.by(() => {
		if (view !== 'raw' || result.svg === '') return '';
		let depth = 0;
		return result.svg
			.replace(/></g, '>\n<')
			.split('\n')
			.map((tag) => {
				if (/^<\//.test(tag)) depth = Math.max(0, depth - 1);
				const indented = '  '.repeat(depth) + tag;
				if (/^<[^/!?][^>]*[^/]>$/.test(tag) && !/^<(text|title|tspan)/.test(tag)) depth += 1;
				return indented;
			})
			.join('\n');
	});

	const shareUrl = $derived.by(() => {
		if (!browser) return undefined;
		return shareableWorkspaceUrl(new URL(href(`/playground/${data.version}`), location.origin), {
			source,
			width: boundsWidth,
			height: boundsHeight,
			title,
			mode
		})?.href;
	});

	let copied = $state(false);
	async function copyShare(): Promise<void> {
		if (shareUrl === undefined) {
			showNotice('Workspace is too large for a reliable URL. Download the source instead.');
			return;
		}
		try {
			await navigator.clipboard.writeText(shareUrl);
			trackInteraction('copy_share');
			copied = true;
			setTimeout(() => (copied = false), 1600);
		} catch {
			/* The fully selectable URL remains in browser history when clipboard access is denied. */
		}
	}

	let sourceCopied = $state(false);
	async function copySource(): Promise<void> {
		try {
			await navigator.clipboard.writeText(source);
			sourceCopied = true;
			showNotice('Source copied.');
			setTimeout(() => (sourceCopied = false), 1600);
		} catch {
			showNotice('Clipboard access was denied.');
		}
	}

	async function runFormat(action: 'canonical' | 'materialize'): Promise<void> {
		try {
			const res = await fetch('/api/format', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					source,
					action,
					includeRelative: action === 'materialize',
					...(autoBounds ? { bounds: 'auto' } : { width: boundsWidth, height: boundsHeight }),
					title
				})
			});
			const payload = (await res.json()) as {
				ok: boolean;
				source?: string;
				changed?: boolean;
				message?: string;
			};
			if (!payload.ok || typeof payload.source !== 'string') {
				showNotice(payload.message ?? 'Could not format schematic.');
				return;
			}
			source = payload.source;
			showNotice(
				payload.changed
					? action === 'canonical'
						? 'Source formatted.'
						: 'Coordinates materialized.'
					: 'No formatting changes.'
			);
		} catch {
			showNotice('Could not reach the format service.');
		}
	}

	/* ---------- Fenced-markdown form (for pasting into a Markdown pipeline) ---------- */
	/* Fence titles cannot escape quotes, so strip them exactly like the compile endpoint. */
	const fenceMarkdown = $derived(
		'```schemd' +
			(autoBounds ? '' : ' bounds="' + boundsWidth + 'x' + boundsHeight + '"') +
			' title="' +
			(title.replace(/["\r\n]/g, '').trim() || 'Playground schematic') +
			'"\n' +
			source +
			'\n```'
	);
	let fenceCopied = $state(false);
	async function copyFence(): Promise<void> {
		try {
			await navigator.clipboard.writeText(fenceMarkdown);
			trackInteraction('copy_fence');
			fenceCopied = true;
			setTimeout(() => (fenceCopied = false), 1600);
		} catch {
			/* The fence stays visible and selectable. */
		}
	}

	/* ---------- Parts: the compiler's schema, searchable ---------- */
	let partQuery = $state('');
	let selectedKind = $state<string | undefined>();
	const selectedPart = $derived(data.reference.find((entry) => entry.kind === selectedKind));
	const partGroups = $derived.by(() => {
		const needle = partQuery.trim().toLowerCase();
		return data.families
			.map((group) => ({
				...group,
				kinds: data.reference.filter(
					(entry) => entry.family === group.family && (needle === '' || entry.kind.includes(needle))
				)
			}))
			.filter((group) => group.kinds.length > 0);
	});
	/* Option names and enum values per kind, for the editor's completion. */
	const completionOptions = $derived(
		Object.fromEntries(
			data.reference.map((entry) => [
				entry.kind,
				entry.options.map((option) => ({ name: option.name, values: option.values }))
			])
		)
	);
	/* Ports come from the last drawing that compiled, so they survive a typo. */
	let lastPorts = $state<Readonly<Record<string, readonly string[]>>>({});

	/** Insert a part's template on a new line, with a designator no other part uses. */
	function insertKind(kind: string): void {
		const entry = data.reference.find((candidate) => candidate.kind === kind);
		if (entry === undefined) return;
		const prefix = /^[a-z-]+:([A-Z]+)\d/.exec(entry.template)?.[1] ?? 'U';
		let number = 1;
		while (new RegExp(`\\b${prefix}${number}\\b`).test(source)) number += 1;
		const next = (result.metrics?.components ?? 0) + 1;
		const x = Math.max(entry.inset.x, 90 + (next % 5) * 130);
		const y = Math.max(entry.inset.y, 90 + (Math.floor(next / 5) % 4) * 110);
		const declaration = entry.template
			.replace(/^([a-z-]+):[A-Z]+\d+/, `$1:${prefix}${number}`)
			.replace('at (X, Y)', `at (${x}, ${y})`);
		source = `${source.replace(/\s*$/, '')}\n${declaration}\n`;
		if (ui.audio) playSuccess();
	}

	/* ---------- Standalone / downloadable artifact ---------- */

	/** Inline the viewer's resolved theme so an exported vector is self-contained. */
	function themedSvg(): string | undefined {
		if (!browser || result.svg === '') return undefined;
		const start = result.svg.indexOf('<svg');
		const end = result.svg.indexOf('</svg>');
		if (start < 0 || end < 0) return undefined;
		const svg = result.svg.slice(start, end + '</svg>'.length);
		const root = getComputedStyle(document.documentElement);
		const value = (name: string): string => root.getPropertyValue(name).trim();
		const colors = ['amber', 'blue', 'cyan', 'purple', 'slate', 'emerald'];
		const tokenRules = colors
			.map(
				(color) =>
					`.schematic-token--${color}{--schematic-vector:${value(`--schematic-color-${color}`)}}`
			)
			.join('');
		const rootRule =
			`.schematic-svg{background:${value('--schematic-surface') || '#fff'};` +
			`--schematic-vector-fallback:${value('--schematic-vector-fallback') || '#333'};` +
			`--schematic-grid:${value('--schematic-grid') || '#ccc'};color:${value('--ink') || '#222'}}`;
		/* The compiler already declares xmlns; adding a second copy is an XML parse error. */
		const namespaced = svg.includes('xmlns=')
			? svg
			: svg.replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg"`);
		return namespaced.replace(
			/(<svg[^>]*>)/,
			`$1<style>
	.template-link { display: block; padding: var(--space-3); border-block-end: 1px solid var(--line); }${rootRule}${tokenRules}</style>`
		);
	}

	function triggerDownload(href: string, filename: string): void {
		const anchor = document.createElement('a');
		anchor.href = href;
		anchor.download = filename;
		document.body.append(anchor);
		anchor.click();
		anchor.remove();
	}

	function safeFilename(): string {
		const stem = title
			.toLocaleLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 64);
		return stem || 'schemd-schematic';
	}

	function downloadSource(): void {
		const url = URL.createObjectURL(new Blob([fenceMarkdown + '\n'], { type: 'text/markdown' }));
		triggerDownload(url, `${safeFilename()}.schemd.md`);
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		showNotice('Source downloaded.');
	}

	function downloadSvg(): void {
		const svg = themedSvg();
		if (!svg) return;
		const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
		triggerDownload(url, `${safeFilename()}.svg`);
		trackInteraction('download_svg');
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	function downloadPng(): void {
		const svg = themedSvg();
		if (!svg) return;
		const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
		const image = new Image();
		let sourceUrlLive = true;
		const releaseSource = (): void => {
			if (!sourceUrlLive) return;
			sourceUrlLive = false;
			URL.revokeObjectURL(url);
		};
		setTimeout(releaseSource, 30_000);
		image.onload = () => {
			try {
				const scale = rasterExportScale(boundsWidth, boundsHeight);
				if (scale === 0) throw new Error('Invalid raster dimensions.');
				const canvas = document.createElement('canvas');
				canvas.width = Math.round(boundsWidth * scale);
				canvas.height = Math.round(boundsHeight * scale);
				const context = canvas.getContext('2d');
				if (!context) throw new Error('Canvas unavailable.');
				context.scale(scale, scale);
				context.drawImage(image, 0, 0, boundsWidth, boundsHeight);
				releaseSource();
				canvas.toBlob((blob) => {
					if (!blob) {
						showNotice('PNG export is unavailable in this browser.');
						return;
					}
					const pngUrl = URL.createObjectURL(blob);
					triggerDownload(pngUrl, `${safeFilename()}.png`);
					trackInteraction('download_png');
					setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
				}, 'image/png');
			} catch {
				releaseSource();
				showNotice('PNG export failed safely. Download SVG instead.');
			}
		};
		image.onerror = () => {
			releaseSource();
			showNotice('PNG export could not decode the generated SVG.');
		};
		image.decoding = 'async';
		image.src = url;
	}

	/** Shareable read-only embed URL for the current workspace. */
	const embedUrl = $derived.by(() => {
		if (!browser) return undefined;
		return shareableWorkspaceUrl(new URL(`/embed/${data.version}`, location.origin), {
			source,
			width: boundsWidth,
			height: boundsHeight,
			title,
			mode
		})?.href;
	});
	let embedCopied = $state(false);
	async function copyEmbed(): Promise<void> {
		if (embedUrl === undefined) {
			showNotice('Workspace is too large for a reliable embed URL. Download the source instead.');
			return;
		}
		try {
			/* A ready iframe, sized to the drawing, is what a blog or wiki can paste. */
			const escaped = title.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
			await navigator.clipboard.writeText(
				`<iframe src="${embedUrl}" title="${escaped}" width="${boundsWidth}" height="${boundsHeight}" loading="lazy" style="border:0;max-inline-size:100%"></iframe>`
			);
			trackInteraction('copy_embed');
			embedCopied = true;
			setTimeout(() => (embedCopied = false), 1600);
		} catch {
			/* Clipboard policies vary in embedded browsers; do not break the workspace. */
		}
	}

	const ideCommands = $derived.by(() => {
		const commands = [
			{
				id: 'focus-source',
				label: 'Focus source editor',
				detail: 'Return the caret to Schemd source',
				run: () => editorApi?.focus()
			},
			{
				id: 'find',
				label: 'Find',
				detail: 'Literal search in source',
				shortcut: '⌘F',
				run: () => editorApi?.openFind(false)
			},
			{
				id: 'replace',
				label: 'Find and replace',
				detail: 'Replace one or every literal match',
				shortcut: '⌘H',
				run: () => editorApi?.openFind(true)
			},
			{
				id: 'toggle-comment',
				label: 'Toggle line comment',
				detail: 'Comment or uncomment the selection',
				shortcut: '⌘/',
				run: () => editorApi?.toggleComment()
			},
			{
				id: 'compile',
				label: 'Compile now',
				detail: 'Bypass the edit debounce',
				shortcut: '⌘↵',
				run: requestCompile
			},
			{
				id: 'render',
				label: 'Show rendered preview',
				detail: 'Switch the output pane to SVG',
				run: () => {
					view = 'render';
				}
			},
			{
				id: 'raw',
				label: 'Show raw SVG',
				detail: 'Inspect compiler markup',
				run: () => {
					view = 'raw';
				}
			},
			{
				id: 'fence',
				label: 'Show Markdown fence',
				detail: 'Inspect the portable fenced source',
				run: () => {
					view = 'fence';
				}
			},
			{
				id: 'format-source',
				label: 'Format source',
				detail: 'Rewrite declarations in canonical DSL order',
				run: () => void runFormat('canonical')
			},
			{
				id: 'materialize-coords',
				label: 'Freeze coordinates',
				detail: 'Replace drafted and relative positions with at (x, y)',
				run: () => void runFormat('materialize')
			},
			{
				id: 'copy-source',
				label: 'Copy source',
				detail: 'Copy plain Schemd source',
				run: copySource
			},
			{
				id: 'copy-fence',
				label: 'Copy Markdown fence',
				detail: 'Copy bounds, title, and source',
				run: copyFence
			},
			{
				id: 'copy-share',
				label: 'Copy share link',
				detail:
					shareUrl === undefined
						? 'Document is too large for a reliable URL'
						: 'Encode this workspace in a URL',
				run: copyShare
			},
			{
				id: 'download-source',
				label: 'Download source',
				detail: 'Save a self-describing .schemd.md file',
				run: downloadSource
			},
			{
				id: 'download-svg',
				label: 'Download SVG',
				detail: 'Save a standalone themed vector',
				run: downloadSvg
			},
			{
				id: 'download-png',
				label: 'Download PNG',
				detail: 'Rasterize a 2× preview locally',
				run: downloadPng
			},
			{
				id: 'toggle-reference',
				label: `${leftOpen ? 'Hide' : 'Show'} reference`,
				detail: 'Toggle the component vocabulary pane',
				run: () => {
					leftOpen = !leftOpen;
				}
			},
			{
				id: 'toggle-auto-bounds',
				label: autoBounds ? 'Use fixed sheet bounds' : 'Use auto sheet bounds',
				detail: 'Measure sheet from the drawing (bounds="auto")',
				run: () => {
					autoBounds = !autoBounds;
				}
			},
			{
				id: 'toggle-geometry',
				label: `${geometryOverlay ? 'Hide' : 'Show'} geometry grid`,
				detail: 'Overlay the drafting grid on the preview sheet',
				run: () => {
					geometryOverlay = !geometryOverlay;
				}
			},
			{
				id: 'freeze-placements',
				label: 'Pin all drafted and relative placements',
				detail: 'Rewrite every drafted or relative part as at (x, y)',
				run: freezePlacements
			},
			...data.reference.map((entry) => ({
				id: `insert-${entry.kind}`,
				label: `Insert ${entry.kind}`,
				detail: `${entry.family} · ${entry.pins.join(', ') || 'no pins'}`,
				run: () => insertKind(entry.kind)
			})),
			{
				id: 'toggle-preview',
				label: `${rightOpen ? 'Hide' : 'Show'} preview`,
				detail: 'Toggle the compiler output pane',
				run: () => {
					rightOpen = !rightOpen;
				}
			},
			{
				id: 'save',
				label: 'Save recovery draft',
				detail: 'Persist this workspace in this browser',
				shortcut: '⌘S',
				run: () => {
					saveDraftNow();
					showNotice('Recovery draft saved.');
				}
			},
			{
				id: 'reset',
				label: 'Restore starter schematic',
				detail: 'Discard the local draft after confirmation',
				run: resetWorkspace
			}
		];
		if (result.error?.line !== undefined) {
			commands.unshift({
				id: 'diagnostic',
				label: `Go to error on line ${result.error.line}`,
				detail: result.error.message,
				shortcut: 'F8',
				run: () => editorApi?.focusLine(result.error!.line! - 1)
			});
		}
		return commands;
	});

	function onWindowKeydown(event: KeyboardEvent): void {
		if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === 's') {
			event.preventDefault();
			saveDraftNow();
			showNotice('Recovery draft saved.');
		} else if (event.key === 'F8' && result.error?.line !== undefined) {
			event.preventDefault();
			editorApi?.focusLine(result.error.line - 1);
		}
	}

	/* The foot of the workspace is the drawing's title block. */
	const titleBlock = $derived([
		{
			label: 'State',
			value: result.error
				? `Error${result.error.line ? ` on line ${result.error.line}` : ''}`
				: compiling
					? 'Compiling'
					: result.metrics
						? 'Compiled'
						: 'Ready',
			tone: result.error ? ('danger' as const) : result.metrics ? ('ok' as const) : undefined
		},
		{ label: 'Parts', value: String(result.metrics?.components ?? '—') },
		{ label: 'Wires', value: String(result.metrics?.connections ?? '—') },
		{
			label: 'Output',
			value: result.metrics ? `${(result.metrics.svgBytes / 1024).toFixed(1)} KB` : '—'
		},
		{
			label: 'Compile',
			value: result.ms === undefined ? '—' : `${result.ms} ms`
		}
	]);

	/*
	 * The drawing traces its copper on when its shape changes — a part or a
	 * wire added or removed — not on every keystroke, which would flicker.
	 */
	const traceKey = $derived(
		result.metrics ? `${result.metrics.components}:${result.metrics.connections}` : ''
	);
</script>

<svelte:window onkeydown={onWindowKeydown} />

<Seo
	title={t('Playground · schemd v{0}', [data.version])}
	description={t(
		'Compile schemd source to SVG live: three output modes, a raw markup view, and shareable workspace links.'
	)}
	canonicalPath={`/playground/${data.latest}`}
	noindex
/>

<WorkspaceShell
	leftLabel={t('Reference')}
	rightLabel={t('Preview')}
	leftInitial={230}
	rightInitial={Math.min(560, browser ? window.innerWidth * 0.45 : 560)}
	bind:leftOpen
	bind:rightOpen
	{titleBlock}
>
	{#snippet left()}
		<aside class="ref" aria-label={t('Parts')}>
			<a class="template-link" href={href('/templates')}>{t('Browse templates')}</a>
			<div class="ref-search">
				<label for="part-search">{t('Parts')}</label>
				<input
					id="part-search"
					type="search"
					placeholder={t('Search {0} kinds', [data.reference.length])}
					bind:value={partQuery}
					oninput={() => (selectedKind = undefined)}
				/>
			</div>

			{#if selectedPart}
				<section class="part" aria-labelledby="part-title">
					<button type="button" class="part-back" onclick={() => (selectedKind = undefined)}>
						{t('All parts')}
					</button>
					<h2 id="part-title"><code>{selectedPart.kind}</code></h2>
					<div class="part-actions">
						<button
							type="button"
							class="btn btn-solid"
							onclick={() => insertKind(selectedPart.kind)}
						>
							{t('Insert')}
						</button>
						<a href={href(`/components/${selectedPart.kind}`)}>{t('Datasheet')}</a>
					</div>
					<p class="part-heading">{t('Pins')}</p>
					{#if selectedPart.pins.length > 0}
						<p class="pins">
							{#each selectedPart.pins as pin (pin)}<code>{pin}</code>
							{/each}
						</p>
					{:else}
						<p class="part-note">{t('No pins; this part is drawn but not wired.')}</p>
					{/if}
					{#if selectedPart.options.length > 0}
						<p class="part-heading">{t('Options')}</p>
						<dl class="options">
							{#each selectedPart.options as option (option.name)}
								<div>
									<dt><code>{option.name}</code></dt>
									<dd>
										{t(option.accepts)}{#if option.values.length > 1}:{/if}
										{#if option.values.length > 0}
											<span class="values">
												{#each option.values as value, index (value)}<code>{value}</code>{index <
													option.values.length - 1
														? t(', ')
														: t('')}{/each}
											</span>
										{/if}
										{#if option.defaultValue !== undefined}
											<span class="default">{t('Default')} <code>{option.defaultValue}</code></span>
										{/if}
										{#each option.defaultsByType as extra (extra)}
											<span class="default">{t(extra)}</span>
										{/each}
									</dd>
								</div>
							{/each}
						</dl>
					{/if}
				</section>
			{:else}
				{#each partGroups as group (group.family)}
					<section class="part-group" aria-label={t(group.label)}>
						<h2>{t(group.label)}</h2>
						<ul>
							{#each group.kinds as entry (entry.kind)}
								<li>
									<button type="button" onclick={() => (selectedKind = entry.kind)}>
										<code>{entry.kind}</code>
									</button>
								</li>
							{/each}
						</ul>
					</section>
				{:else}
					<p class="part-note">{t('No kind matches “')}{t(partQuery)}”.</p>
				{/each}
			{/if}

			<section class="sheet-settings" aria-label={t('Sheet')}>
				<div class="sheet-head-row">
					<h2>{t('Sheet')}</h2>
					<button
						type="button"
						class="sheet-auto-btn"
						aria-pressed={autoBounds}
						onclick={() => (autoBounds = !autoBounds)}
					>
						{t('Auto sheet')}
					</button>
				</div>
				<div class="fence-controls">
					<label>
						<span>{t('Width')}</span>
						<input
							type="number"
							min="64"
							max="4096"
							step="10"
							inputmode="numeric"
							disabled={autoBounds}
							bind:value={boundsWidth}
						/>
					</label>
					<label>
						<span>{t('Height')}</span>
						<input
							type="number"
							min="64"
							max="4096"
							step="10"
							inputmode="numeric"
							disabled={autoBounds}
							bind:value={boundsHeight}
						/>
					</label>
					{#if autoBounds && result.sheet}
						<p class="part-note sheet-measured tabular">
							{t('Measured')}: {t(result.sheet.width)}×{t(result.sheet.height)}
						</p>
					{/if}
					<label class="fence-title">
						<span>{t('Title')}</span>
						<input type="text" maxlength="512" bind:value={title} />
					</label>
				</div>
				<h2>{t('Colours')}</h2>
				<p class="colors">
					{#each data.colors as color (color)}
						<span class="color-chip">
							<span class="swatch" style={`background: var(--schematic-color-${color})`}
							></span><code>#{color}</code>
						</span>
					{/each}
				</p>
				<p class="part-note">
					{t('Any hex,')} <code>rgb()</code>
					{t('or')} <code>hsl()</code>
					{t('colour works too.')}
				</p>
			</section>
		</aside>
	{/snippet}

	{#snippet center()}
		<div class="editor-pane">
			<div class="editor-toolbar">
				<span class="engine-id">
					<span class="microlabel">{t('Source, compiled by release')} {t(data.engineVersion)}</span>
					{#if data.version !== data.engineVersion}
						<span
							class="engine-note"
							title={t(
								'This playground compiles with the installed @schemd/core (v{0}). Historical releases are documented, not re-executed — so the preview below is v{1} output.',
								[data.engineVersion, data.engineVersion]
							)}
						>
							{t('Docs for')}
							{t(data.version)}
						</span>
					{/if}
				</span>
				<div class="compile-summary">
					<span class="microlabel">
						{result.error
							? t('Error{0}', [result.error.line ? ` on line ${result.error.line}` : ''])
							: compiling
								? t('Compiling')
								: result.metrics
									? t('Compiled')
									: t('Ready')}
					</span>
					<button
						type="button"
						class="command-trigger"
						onclick={() => paletteApi?.open()}
						aria-keyshortcuts="F1 Meta+Shift+P Control+Shift+P"
						title={t('Playground commands (F1 or Command/Control Shift P)')}
					>
						{t('Commands')} <kbd>{t('F1')}</kbd>
						<span class="visually-hidden">{t(', opens the playground command palette')}</span>
					</button>
				</div>
			</div>
			<CodeEditor
				bind:value={source}
				onready={(api) => (editorApi = api)}
				vocabulary={{
					kinds: data.kindGroups.flatMap((group) => group.kinds),
					colors: data.colors,
					orientations: data.orientations,
					options: completionOptions,
					ports: lastPorts
				}}
				{mappedLine}
				errorLine={result.error?.line !== undefined ? result.error.line - 1 : undefined}
				oncaretline={(line) => (caretLine = line)}
				oncompile={requestCompile}
				maxLength={COMPILE_LIMITS.maxSourceCharacters}
			/>
			{#if result.error}
				<section
					id="compiler-diagnostic"
					class="diagnostic-panel"
					aria-label={t('Compiler diagnostics')}
				>
					<span class="diagnostic-severity">{t('error')}</span>
					<p>{t(result.error.message)}</p>
					{#if result.error.line !== undefined}
						<button type="button" onclick={() => editorApi?.focusLine(result.error!.line! - 1)}>
							{t('Go to line')}
							{t(result.error.line)} <kbd>{t('F8')}</kbd>
						</button>
					{/if}
				</section>
			{/if}
		</div>
	{/snippet}

	{#snippet right()}
		<div class="preview-pane">
			<div class="preview-toolbar">
				<div class="seg" role="radiogroup" aria-label={t('Compiler mode')}>
					{#each MODES as candidate (candidate)}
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
				<div class="seg" role="radiogroup" aria-label={t('Preview channel')}>
					<button
						type="button"
						role="radio"
						aria-checked={view === 'render'}
						onclick={() => (view = 'render')}
					>
						{t('Drawing')}
					</button>
					<button
						type="button"
						role="radio"
						aria-checked={view === 'raw'}
						onclick={() => (view = 'raw')}
					>
						{t('SVG source')}
					</button>
					<button
						type="button"
						role="radio"
						aria-checked={view === 'fence'}
						onclick={() => (view = 'fence')}
					>
						{t('Fence')}
					</button>
				</div>
				{#if view === 'render'}
					<div class="plotter-actions" role="group" aria-label={t('Plotter controls')}>
						<button
							type="button"
							class="layer-toggle"
							aria-pressed={geometryOverlay}
							onclick={() => (geometryOverlay = !geometryOverlay)}
						>
							{t('Geometry')}
						</button>
						<button
							type="button"
							class="layer-toggle"
							aria-pressed={explodedPreview}
							onclick={() => (explodedPreview = !explodedPreview)}
						>
							{t('Explode')}
						</button>
						<button type="button" class="layer-toggle" onclick={pulsePreview}>
							{t('Pulse')}
						</button>
					</div>
				{/if}
			</div>

			{#if view === 'render'}
				<div class="sheet-host">
					{#if explodedPreview}
						<PlotterBed
							bind:this={playgroundPlotter}
							bind:exploded={explodedPreview}
							grid={geometryOverlay}
							svg={result.svg}
							sheetWidth={result.sheet?.width ?? boundsWidth}
							sheetHeight={result.sheet?.height ?? boundsHeight}
							evidence={result.evidence}
							ms={result.ms}
						/>
					{:else}
						<SheetFrame label={t('Drawing sheet')}>
							{#key traceKey}
								<div
									bind:this={previewHost}
									class="schemd-frame preview-stage trace-on"
									class:preview-geometry={geometryOverlay}
									class:stale={result.error !== undefined}
									role="region"
									aria-label={t('Compiled schematic preview')}
									class:is-dragging={drag !== undefined}
									onpointerover={onPreviewOver}
									onpointerleave={onPreviewLeave}
									onpointerdown={onPreviewPointerDown}
									onpointermove={onPreviewPointerMove}
									onpointerup={onPreviewPointerUp}
									onpointercancel={onPreviewPointerUp}
								>
									{@html result.svg}
								</div>
							{/key}
						</SheetFrame>
					{/if}
				</div>
				{#if (result.placements?.length ?? 0) > 0}
					<div class="pin-bar" aria-label={t('Drafted and relative placements')}>
						<span class="microlabel">
							{t('{0} derived positions', [result.placements!.length])}
						</span>
						<div class="pin-chips">
							{#each result.placements! as placement (placement.id + ':' + placement.line)}
								<button
									type="button"
									class="pin-chip tabular"
									onclick={() => pinPlacement(placement)}
									title={t('Pin {0} to coordinates', [placement.id])}
								>
									<code>{placement.id}</code> ({placement.resolved.x}, {placement.resolved.y})
								</button>
							{/each}
							<button type="button" class="pin-all" onclick={freezePlacements}>
								{t('Pin all')}
							</button>
						</div>
					</div>
				{/if}
				{#if dragNote}
					<p class="drag-note" aria-live="polite">{t(dragNote)}</p>
				{/if}
			{:else if view === 'raw'}
				<!-- Keyboard focus exposes overflowing source to Safari users. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<pre
					class="codeblock raw-view"
					tabindex="0"
					role="region"
					aria-label={t('Scrollable raw SVG')}><code>{rawSvg}</code></pre>
			{:else}
				<div class="fence-view">
					<div class="fence-bar">
						<span class="microlabel">{t('Paste this into any Markdown pipeline')}</span>
						<button type="button" class="fence-copy" onclick={copyFence}>
							{fenceCopied ? t('Copied') : t('Copy fence')}
						</button>
					</div>
					<!-- Keyboard focus exposes overflowing source to Safari users. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre
						class="codeblock fence-block"
						tabindex="0"
						role="region"
						aria-label={t('Scrollable Markdown fence')}><code>{fenceMarkdown}</code></pre>
				</div>
			{/if}
		</div>
	{/snippet}

	{#snippet statusExtra()}
		<span class="draft-status" data-state={draftState}>
			{draftState === 'dirty'
				? t('Unsaved changes')
				: draftState === 'unavailable'
					? t('Local saving unavailable')
					: draftState === 'shared'
						? t('Shared document; save it yourself')
						: draftState === 'recovered'
							? t('Recovered draft')
							: t('Saved in this browser')}
		</span>
		<!-- Exports open as a small sheet above the strip; the native popover
		     gives Escape, outside-click dismissal and focus return for free. -->
		<button type="button" class="status-action" popovertarget="export-menu">
			{t('Export')}
		</button>
		<div id="export-menu" class="export-menu" popover>
			<button type="button" onclick={() => void runFormat('canonical')}>
				{t('Format source')}
			</button>
			<button type="button" onclick={() => void runFormat('materialize')}>
				{t('Freeze coordinates')}
			</button>
			<button type="button" onclick={copySource}>
				{sourceCopied ? t('Source copied') : t('Copy source')}
			</button>
			<button type="button" onclick={copyFence}>
				{fenceCopied ? t('Fence copied') : t('Copy fence')}
			</button>
			<button type="button" onclick={downloadSvg}>{t('Download SVG')}</button>
			<button type="button" onclick={downloadPng}>{t('Download PNG')}</button>
			<button type="button" onclick={downloadSource}>{t('Download source')}</button>
			<button
				type="button"
				onclick={copyEmbed}
				aria-live="polite"
				disabled={embedUrl === undefined}
				title={embedUrl === undefined
					? t('This document is too large for a reliable embed address')
					: t('Copies an iframe you can paste into a page')}
			>
				{embedCopied ? t('Embed code copied') : t('Copy embed code')}
			</button>
		</div>
		<button
			type="button"
			class="status-action"
			onclick={copyShare}
			aria-live="polite"
			disabled={shareUrl === undefined}
			title={shareUrl === undefined
				? t('This document is too large for a reliable share link')
				: t('Copies a link that opens this document')}
		>
			{copied ? t('Link copied') : t('Copy link')}
		</button>
	{/snippet}
</WorkspaceShell>

<IdeCommandPalette commands={ideCommands} onready={(api) => (paletteApi = api)} />
<p class="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
	{t(compileAnnouncement)}
</p>
<div class="workspace-notice" aria-live="polite" aria-atomic="true">{t(notice)}</div>

<style>
	.template-link {
		display: block;
		padding: var(--space-3);
		border-block-end: 1px solid var(--line);
	}
	/* ---------- Parts panel ---------- */
	.ref {
		display: grid;
		gap: var(--space-4);
		align-content: start;
		padding: var(--space-4);
		font-size: var(--text-sm);
		overflow-y: auto;
		block-size: 100%;

		& h2 {
			font-size: var(--text-sm);
			margin-block: 0 var(--space-1);
		}
	}

	.ref-search {
		display: grid;
		gap: var(--space-1);

		& label {
			font-weight: 700;
			font-size: var(--text-base);
		}

		& input {
			padding: var(--space-1) var(--space-2);
			border: 1px solid var(--line-strong);
			border-radius: var(--radius-sm);
			background: var(--bg);
			color: var(--ink);
		}
	}

	.part-group ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);

		/* 24 px tall at least, the WCAG 2.2 minimum target size. */
		& button {
			min-block-size: 24px;
			color: var(--ink);

			&:hover code {
				text-decoration: underline;
				text-underline-offset: 0.2em;
			}
		}

		& code {
			font-size: 0.8125rem;
		}
	}

	.part {
		display: grid;
		gap: var(--space-2);

		& h2 {
			font-size: var(--text-lg);

			& code {
				font-family: var(--font-sans);
				font-size: inherit;
			}
		}
	}

	.part-back {
		justify-self: start;
		font-weight: 600;
		color: var(--accent);
	}

	.part-actions {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}

	.part-heading {
		margin: var(--space-2) 0 0;
		font-weight: 700;
		border-block-end: 1px solid var(--line);
		padding-block-end: 2px;
	}

	.pins {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);

		& code {
			font-size: 0.8125rem;
		}
	}

	.options {
		margin: 0;

		& div {
			padding-block: var(--space-2);
			border-block-end: 1px solid var(--line);
		}

		& dt code {
			font-weight: 700;
			font-size: 0.8125rem;
		}

		& dd {
			margin: var(--space-1) 0 0;
			color: var(--ink-mute);
		}

		& .values,
		& .default {
			display: block;
			color: var(--ink);
		}

		& .values code,
		& .default code {
			font-size: 0.8125rem;
		}
	}

	.part-note {
		margin: 0;
		color: var(--ink-mute);
	}

	.sheet-settings {
		display: grid;
		gap: var(--space-2);
		padding-block-start: var(--space-3);
		border-block-start: 1px solid var(--line);
	}

	.fence-controls {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);

		& label {
			display: grid;
			gap: 2px;
			color: var(--ink-mute);
		}

		& input {
			inline-size: 100%;
			padding: var(--space-1) var(--space-2);
			border: 1px solid var(--line-strong);
			border-radius: var(--radius-sm);
			background: var(--bg);
			color: var(--ink);
			font-variant-numeric: tabular-nums;
		}

		& .fence-title {
			grid-column: 1 / -1;
		}
	}

	.colors {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
	}

	.color-chip {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);

		& code {
			font-size: 0.8125rem;
		}
	}

	.swatch {
		inline-size: 10px;
		block-size: 10px;
	}

	.fence-view {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-block-size: 0;
	}

	.fence-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border-block-end: 1px solid var(--line);
		background: var(--bg-raised);
	}

	.fence-copy {
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);
		color: var(--accent);

		&:hover {
			color: var(--ink);
		}

		&:disabled {
			color: var(--ink-faint);
			cursor: not-allowed;
			opacity: 0.55;
		}
	}

	.fence-block {
		border: none;
		overflow: auto;
		white-space: pre;
		font-size: var(--text-xs);
	}

	.editor-pane,
	.preview-pane {
		display: grid;
		min-block-size: 0;
	}

	.editor-pane {
		grid-template-rows: auto minmax(0, 1fr) auto;
	}

	.preview-pane {
		grid-template-rows: auto minmax(0, 1fr);
	}

	.editor-toolbar,
	.preview-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border-block-end: 1px solid var(--line);
		background: var(--bg-raised);
		min-block-size: 42px;
		flex-wrap: wrap;
	}

	.engine-id {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		flex-wrap: wrap;
	}

	.compile-summary {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
		min-inline-size: 0;
		flex-wrap: wrap;
	}

	.command-trigger {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: 0.2rem 0.45rem;
		color: var(--ink-mute);
		border: 1px solid var(--line);
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);

		&:hover {
			color: var(--accent);
			border-color: var(--line-strong);
		}
	}

	/* Truth-in-labelling: the preview is always the installed engine's output,
	   even when the visitor navigates to a historical version in the header. */
	.engine-note {
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);
		color: var(--accent);
		border: 1px solid var(--line-strong);
		padding: 0.05em 0.5em;
		border-radius: 999px;
		cursor: help;
	}

	.diagnostic-panel {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		background: color-mix(in srgb, var(--danger) 9%, var(--bg-raised));
		border-block-start: 1px solid color-mix(in srgb, var(--danger) 55%, var(--line));
		font-family: var(--font-mono);
		font-size: var(--text-xs);

		& p {
			min-inline-size: 0;
			margin: 0;
			overflow-wrap: anywhere;
		}

		& button {
			padding: 0.2rem 0.45rem;
			color: var(--danger);
			border: 1px solid color-mix(in srgb, var(--danger) 50%, var(--line));
			white-space: nowrap;
		}
	}

	.diagnostic-severity {
		padding: 0.05rem 0.4rem;
		color: var(--accent-ink);
		background: var(--danger);
		font-size: var(--text-2xs);
		font-weight: 700;
	}

	.preview-stage :global([data-node-id]) {
		cursor: grab;
	}
	.preview-stage.is-dragging,
	.preview-stage.is-dragging :global([data-node-id]) {
		cursor: grabbing;
	}
	.drag-note {
		margin: var(--space-2) 0 0;
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);
		color: var(--ink-faint);
	}
	/* The drawing sits on a ruled sheet with zone rulers; its own surface and
	   grid give way to the sheet's. While the source has an error the last
	   drawing that compiled stays on the sheet, dimmed. */
	.sheet-host {
		min-block-size: 0;
		overflow: auto;
		padding: var(--space-3);
	}

	.preview-stage {
		--schematic-surface: transparent;
		border: none;
		background: none;
		box-shadow: none;
		overflow: auto;
		padding: var(--space-4);
		transition:
			opacity var(--dur-med) var(--ease-precise),
			filter var(--dur-med) var(--ease-precise);

		& :global(.schematic-grid) {
			display: none;
		}

		&.stale {
			opacity: 0.35;
			filter: grayscale(1);
		}
	}

	.raw-view {
		border: none;
		border-radius: 0;
		overflow: auto;
		font-size: var(--text-2xs);
	}

	.status-action {
		padding: 0.2rem 0.6rem;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--bg);
		font-family: var(--font-sans);
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--ink);

		&:hover {
			border-color: var(--ink);
		}

		&:disabled {
			opacity: 0.5;
			cursor: not-allowed;
		}
	}

	/* An overlay sheet, level 3: it rises from the status strip. */
	.export-menu {
		inset: auto var(--space-4) calc(var(--statusbar-h) + var(--space-6)) auto;
		margin: 0;
		min-inline-size: 13rem;
		padding: var(--space-2);
		border: 1px solid var(--edge);
		border-radius: var(--radius-lg);
		background: var(--bg);
		color: var(--ink);
		box-shadow: var(--shadow-overlay);

		&:popover-open {
			display: grid;
			animation: sheet-in var(--dur-kinetic) var(--ease-sheet);
		}

		& button {
			padding: 0.45rem 0.75rem;
			border-radius: var(--radius-sm);
			text-align: start;
			font-size: var(--text-sm);
			font-weight: 500;

			&:hover:not(:disabled) {
				background: var(--wash);
			}

			&:disabled {
				color: var(--ink-faint);
				cursor: not-allowed;
			}
		}
	}

	.draft-status {
		color: var(--ink-faint);
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);

		&[data-state='dirty'] {
			color: var(--amber, var(--accent));
		}

		&[data-state='unavailable'] {
			color: var(--danger);
		}
	}

	.sheet-head-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.sheet-auto-btn,
	.layer-toggle {
		padding: 0.2rem 0.55rem;
		border: 1px solid var(--line);
		border-radius: 6px;
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--ink-mute);
		background: var(--wash);

		&[aria-pressed='true'] {
			background: var(--mark);
			color: var(--mark-ink);
			border-color: var(--mark);
		}
	}

	.sheet-measured {
		grid-column: 1 / -1;
		margin: 0;
	}

	.plotter-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}

	.preview-geometry {
		background-image:
			linear-gradient(
				to right,
				color-mix(in srgb, var(--line) 42%, transparent) 1px,
				transparent 1px
			),
			linear-gradient(
				to bottom,
				color-mix(in srgb, var(--line) 42%, transparent) 1px,
				transparent 1px
			),
			linear-gradient(
				to right,
				color-mix(in srgb, var(--line) 72%, transparent) 1px,
				transparent 1px
			),
			linear-gradient(
				to bottom,
				color-mix(in srgb, var(--line) 72%, transparent) 1px,
				transparent 1px
			);
		background-size:
			20px 20px,
			20px 20px,
			100px 100px,
			100px 100px;
	}

	.pin-bar {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-top: 1px solid var(--line);
		background: var(--wash);
	}

	.pin-chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}

	.pin-chip,
	.pin-all {
		padding: 0.15rem 0.5rem;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		font-size: 0.75rem;

		&:hover {
			border-color: var(--accent);
		}
	}

	.pin-all {
		font-weight: 600;
		color: var(--accent);
	}

	.workspace-notice {
		position: fixed;
		inset-inline-start: 50%;
		inset-block-end: calc(var(--statusbar-h) + var(--space-3));
		z-index: 80;
		max-inline-size: min(32rem, calc(100vw - 2rem));
		padding: var(--space-2) var(--space-3);
		transform: translateX(-50%);
		color: var(--ink);
		background: var(--bg-raised);
		border: 1px solid var(--line-strong);
		box-shadow: 0 8px 24px rgb(0 0 0 / 20%);
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-xs);

		&:empty {
			display: none;
		}
	}

	@media (max-width: 620px) {
		.editor-toolbar,
		.preview-toolbar {
			align-items: stretch;
		}

		.compile-summary {
			justify-content: space-between;
			inline-size: 100%;
		}

		.diagnostic-panel {
			grid-template-columns: auto minmax(0, 1fr);

			& button {
				grid-column: 1 / -1;
				justify-self: start;
			}
		}
	}
</style>
