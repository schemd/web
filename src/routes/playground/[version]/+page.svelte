<script lang="ts">
	import { partDeclaration } from '#lib/editor-operations.ts';
	let PartsLibrary = $state<typeof import('./PartsLibrary.svelte').default>();
	let partsError = $state(false);
	$effect(() => {
		if (leftOpen && !PartsLibrary)
			void import('./PartsLibrary.svelte')
				.then((m) => (PartsLibrary = m.default))
				.catch(() => (partsError = true));
	});
	import JsonStudio from '#lib/components/JsonStudio.svelte';
	import { downloadBlob, exportSvg, formattedSvg, exportSnippet } from '#lib/export-svg.ts';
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
	import CodeEditor, { type CodeEditorApi } from '#lib/components/CodeEditor.svelte';
	import PlotterBed from '#lib/components/PlotterBed.svelte';

	import type { ClassifiedSchematicDiagnostic } from '@schemd/core/diagnostics';
	import CircuitikzStudio from '#lib/components/CircuitikzStudio.svelte';
	import type DrawingWorkbench from './DrawingWorkbench.svelte';
	import IdeCommandPalette from './IdeCommandPalette.svelte';
	import { pulseSvgWires } from '#lib/plotter-layers.ts';
	import { exportCspSvgInBrowser, formatInBrowser, prefetchCompiler } from '#lib/compile-client.ts';
	import { COMPILE_LIMITS, isRecord, parseSourceMap } from '#lib/compile-contract.ts';
	import type { PlotterEvidence } from '#lib/plotter-evidence.ts';
	import {
		decodeWorkspaceState,
		studioUrl,
		shareableWorkspaceUrl,
		WORKSPACE_OUTPUT_MODES,
		WORKSPACE_LABEL_MODES,
		WORKSPACE_STANDARDS,
		WORKSPACE_QUERY_KEYS,
		workspaceLabelMode,
		workspaceOutputMode,
		workspaceStandard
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
	import EnginePicker from '#lib/compilers/EnginePicker.svelte';
	import { port, preferred, compileSelected, shareEngine } from '#lib/compilers/engines.ts';
	import type { Report } from '#lib/compilers/compare.ts';
	let engine = $state('typescript');
	let compare = $state('');
	let report = $state.raw<Report>();

	const selectedPort = $derived(port(engine));
	const engineName = $derived(
		selectedPort
			? selectedPort.language + ' ' + selectedPort.version
			: '@schemd/core ' + data.engineVersion
	);
	/* Fetch the compiler while the page is still painting, not on first keystroke. */
	if (browser) prefetchCompiler();
	const MODES = WORKSPACE_OUTPUT_MODES;
	const shared = params?.get('code') ?? null;
	const sharedTex = params?.get('tex') ?? null;
	const initialSharedTex = sharedTex !== null ? decodeWorkspaceState(sharedTex) : undefined;
	const initialSharedJson = params.has('json')
		? decodeWorkspaceState(params.get('json')!)
		: undefined;
	const fromShare =
		shared !== null || initialSharedTex !== undefined || initialSharedJson !== undefined;
	const initialStudioStrict = params?.get('strict') === '1';
	const initialStudioTitle = params?.get('t') ?? undefined;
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

	interface PaletteApi {
		open(): void;
	}
	let editorApi = $state<CodeEditorApi | undefined>();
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
		engine = preferred(params.get('engine'));
		const target = params.get('compare') ?? '';
		if (engine === 'typescript' && port(target)) compare = target;
		else if (engine !== 'typescript' && target === 'typescript') compare = target;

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
		if (!fromShare) {
			try {
				const draft = parsePlaygroundDraft(localStorage.getItem(key));
				if (draft) {
					const changed =
						draft.source !== source ||
						draft.width !== boundsWidth ||
						draft.height !== boundsHeight ||
						Boolean(draft.autoBounds) !== autoBounds ||
						(draft.labels ?? 'both') !== labels ||
						(draft.standard ?? 'ieee') !== standard ||
						draft.title !== title ||
						draft.mode !== mode;
					source = draft.source;
					boundsWidth = draft.width;
					boundsHeight = draft.height;
					autoBounds = Boolean(draft.autoBounds);
					labels = draft.labels ?? 'both';
					standard = draft.standard ?? 'ieee';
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
	 * Accept a pasted Markdown ```schemd fence: hoist its bounds, title, labels,
	 * and drafting standard in any attribute order so an example (or a docs
	 * snippet) opens exactly as authored. The match only fires on a *complete*
	 * fence, so ordinary typing is untouched.
	 */
	const FENCE_SHELL = /^```schemd([^\n]*)\r?\n([\s\S]*?)\n```\s*$/;
	const FENCE_ATTR = /\b(bounds|title|labels|standard)="([^"]*)"/g;
	let autoBounds = $state(
		params.get('w') === 'auto' || (shared !== null && !params.has('w') && !params.has('h'))
	);
	let labels = $state(workspaceLabelMode(params.get('l')));
	let standard = $state(workspaceStandard(params.get('s')));
	const workspace = $derived({
		source,
		width: boundsWidth,
		height: boundsHeight,
		autoBounds,
		labels,
		standard,
		title,
		mode
	});
	type EditorMode = 'schemd' | 'circuitikz' | 'json';
	const formats: EditorMode[] = ['schemd', 'json', 'circuitikz'];
	function initialEditorMode(): EditorMode {
		if (initialSharedJson !== undefined && data.capabilities.json.installed) return 'json';
		return initialSharedTex !== undefined && data.capabilities.circuitikz.installed
			? 'circuitikz'
			: 'schemd';
	}
	let editorMode = $state<EditorMode>(initialEditorMode());
	let jsonDraft = $state(initialSharedJson);
	let texDraft = $state({
		tex: initialSharedTex,
		title: initialStudioTitle,
		strict: initialStudioStrict,
		labels: workspaceLabelMode(params.get('l'))
	});
	let studioPreview = $state<Partial<typeof workspace> & { source: string }>();
	const studio = $derived(editorMode !== 'schemd');
	function changeMode(next: EditorMode) {
		if (next === editorMode) return;
		caretLine = -1;
		activeId = '';
		studioPreview = undefined;
		editorMode = next;
		workbenchOpen = false;
		view = 'render';
	}
	function adopt(patch: Partial<typeof workspace>) {
		applyEdit(patch);
		changeMode('schemd');
		queueMicrotask(() => editorApi?.focus());
	}
	const activeWorkspace = $derived(
		studio ? { ...workspace, source: '', autoBounds: true, ...studioPreview } : workspace
	);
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
		const match = FENCE_SHELL.exec(candidate.trim());
		if (!match) return false;
		const header = match[1] ?? '';
		const attrs: Record<string, string> = {};
		let consumed = header;
		for (const attr of header.matchAll(FENCE_ATTR)) {
			const key = attr[1]!;
			if (Object.hasOwn(attrs, key)) return false;
			attrs[key] = attr[2]!;
			consumed = consumed.replace(attr[0], '');
		}
		if (consumed.trim() !== '') return false;
		const boundsAttr = attrs.bounds;
		if (boundsAttr === undefined || boundsAttr === 'auto') {
			autoBounds = true;
		} else {
			const dims = /^(\d+)x(\d+)$/.exec(boundsAttr);
			if (!dims) return false;
			autoBounds = false;
			boundsWidth = Math.max(64, Math.min(4096, Number(dims[1])));
			boundsHeight = Math.max(64, Math.min(4096, Number(dims[2])));
		}
		const titleAttr = attrs.title;
		if (titleAttr !== undefined && titleAttr !== '') {
			title = titleAttr.slice(0, COMPILE_LIMITS.maxTitleCharacters);
		}
		labels = workspaceLabelMode(attrs.labels);
		standard = workspaceStandard(attrs.standard);
		source = match[2]!;
		return true;
	}
	$effect(() => {
		absorbFence(source);
	});
	let leftOpen = $state(true);
	$effect(() => {
		if (leftOpen && matchMedia('(max-width: 860px)').matches)
			document.getElementById('parts-panel')?.scrollIntoView({ block: 'nearest' });
	});
	let rightOpen = $state(true);

	interface CompileState {
		input?: string;
		analysis?: import('#lib/compile-contract.ts').DrawingAnalysis;
		failure?: import('#lib/compile-contract.ts').FailureAnalysis;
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

	let result = $state<CompileState>({ svg: '' });
	let undoEdit = $state<{ before: typeof workspace; after: string }>();
	function applyEdit(patch: Partial<typeof workspace>) {
		if ((patch.source?.length ?? 0) > COMPILE_LIMITS.maxSourceCharacters) {
			showNotice('File exceeds the playground limit.');
			return;
		}
		const before = workspace;
		if (patch.source !== undefined) source = patch.source;
		if (patch.width !== undefined) boundsWidth = patch.width;
		if (patch.height !== undefined) boundsHeight = patch.height;
		if (patch.autoBounds !== undefined) autoBounds = patch.autoBounds;
		if (patch.labels !== undefined) labels = patch.labels;
		if (patch.standard !== undefined) standard = patch.standard;
		if (patch.title !== undefined) title = patch.title;
		if (patch.mode !== undefined) mode = patch.mode;
		undoEdit = { before, after: JSON.stringify(workspace) };
		if (patch.source !== undefined && before.source !== patch.source) {
			const previous = before.source.split('\n'),
				next = patch.source.split('\n');
			const at = next.findIndex((line, i) => line !== previous[i]);
			const index = at < 0 ? next.length : at;
			showNotice(
				'Line ' +
					(index + 1) +
					' · ' +
					(previous[index] ?? '∅').slice(0, 70) +
					' → ' +
					(next[index] ?? '∅').slice(0, 70)
			);
		}
	}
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
		const payload = activeWorkspace;
		const primary = engine,
			other = primary === 'typescript' ? compare : '';
		report = undefined;
		const generation = ++compileGeneration;
		if (studio && !studioPreview) {
			result = { svg: '' };
			compiling = false;
			return;
		}
		const manual = compileNonce > handledCompileNonce;
		handledCompileNonce = compileNonce;
		const controller = new AbortController();
		compiling = true;
		const debounceMs = manual
			? 0
			: payload.source.length > 50_000
				? 220
				: payload.source.length > 10_000
					? 90
					: 24;
		const timer = setTimeout(async () => {
			try {
				const compiled = await compileSelected(payload, controller.signal, primary, other);
				if (controller.signal.aborted || generation !== compileGeneration) return;
				report = compiled.report;
				const local = compiled.result;
				if (!local && primary !== 'typescript') throw Error('Compiler unavailable');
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
						input: JSON.stringify(payload),
						analysis: local?.ok ? local.analysis : undefined,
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
					let analysis = local && !local.ok ? local.analysis : undefined;
					if (!analysis && Array.isArray(record.issues)) {
						const { boundsDiagnostic, sourceRepairs } = await import('#lib/playground-actions.ts');
						const issues = (record.issues as ClassifiedSchematicDiagnostic[]).map(boundsDiagnostic);
						const repairs = issues
							.slice(0, 8)
							.flatMap((issue) => sourceRepairs(payload.source, issue))
							.slice(0, 24);
						if (
							!payload.autoBounds &&
							issues.some((i) =>
								['component-out-of-bounds', 'wire-out-of-bounds'].includes(i.subcode)
							)
						) {
							const fit = await (
								await fetch('/api/compile', {
									method: 'POST',
									headers: { 'content-type': 'application/json' },
									body: JSON.stringify({ ...payload, autoBounds: true }),
									signal: controller.signal
								})
							).json();
							if (fit.ok)
								repairs.unshift({ label: 'Fit sheet automatically', patch: { autoBounds: true } });
						}
						analysis = { issues, repairs, ghost: undefined };
					}
					if (controller.signal.aborted || generation !== compileGeneration) return;
					result = { svg: '', input: JSON.stringify(payload), failure: analysis, error: failure };
					if (manual) {
						compileAnnouncement = `Compilation error${failure.line === undefined ? '' : ` on line ${failure.line}`}: ${failure.message}`;
					}
					if (manual && ui.audio) playError();
				}
			} catch {
				if (controller.signal.aborted || generation !== compileGeneration) return;
				result = {
					svg: '',
					input: JSON.stringify(payload),
					error: {
						message:
							primary === 'typescript'
								? 'Compile endpoint unreachable.'
								: 'Browser compiler unavailable.',
						line: undefined
					}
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
		if (!browser || !draftReady) return;
		const link = shareUrl;
		const timer = setTimeout(() => {
			// Keep unrelated URL fields while dropping stale workspace keys, even
			// when the draft has outgrown the shareable URL limit.
			const url = new URL(location.href);
			for (const key of WORKSPACE_QUERY_KEYS) url.searchParams.delete(key);
			if (link)
				for (const [key, value] of new URL(link).searchParams) url.searchParams.set(key, value);
			if (url.href !== location.href) replaceState(url, page.state);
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
		if (studio) return;
		const key = draftStorageKey;
		if (!browser || !draftReady || !key) {
			draftState = 'unavailable';
			return;
		}
		try {
			localStorage.setItem(key, serializePlaygroundDraft(workspace));
			if (fromShare) {
				savedSharedSnapshot = JSON.stringify(workspace);
			}
			draftState = 'saved';
		} catch {
			draftState = 'unavailable';
		}
	}

	$effect(() => {
		if (!browser || !draftReady || studio) return;
		/* Read the complete snapshot synchronously so every field is tracked. */
		const snapshot = workspace;
		if (fromShare) {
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
		autoBounds = false;
		labels = 'both';
		standard = 'ieee';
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
		hoveredPin = '';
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
	let dragStart: typeof workspace | undefined;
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

	let workbench = $state<DrawingWorkbench>();
	let Panel = $state<typeof DrawingWorkbench>();
	let workbenchOpen = $state(false),
		pendingImport = $state<string>();
	let firstDrawing = $state.raw<{
		settings: typeof workspace;
		analysis: NonNullable<CompileState['analysis']>;
		svg: string;
		evidence?: PlotterEvidence;
	}>();
	$effect(() => {
		if (!studio && !firstDrawing && current && result.analysis)
			firstDrawing = {
				settings: workspace,
				analysis: result.analysis,
				svg: result.svg,
				evidence: result.evidence
			};
	});
	function openInCircuitikzStudio(tex: string) {
		texDraft = { tex, title, strict: false, labels };
		changeMode('circuitikz');
	}
	$effect(() => {
		if (workbenchOpen && !Panel)
			void import('./DrawingWorkbench.svelte')
				.then((module) => {
					Panel = module.default;
				})
				.catch(() => {
					workbenchOpen = false;
					showNotice('Could not load the comparison editor.');
				});
	});
	$effect(() => {
		if (workbench && pendingImport !== undefined) {
			const text = pendingImport;
			pendingImport = undefined;
			workbench.importText(text);
		}
	});
	function importIntoWorkbench(text: string) {
		workbenchOpen = true;
		pendingImport = text;
	}

	let zoom = $state(1);
	let sheetOpen = $state(false);
	const tools = [
		{ id: 'move', name: 'Move component', icon: 'M4 3l6 18 3-7 7-3Z' },
		{
			id: 'wire',
			name: 'Connect pins',
			icon: 'M7 6h5v12h5M2 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M17 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0'
		},
		{
			id: 'probe',
			name: 'Probe net',
			icon: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M6 10h2l2-3 2 6 2-3'
		},
		{ id: 'resize', name: 'Resize sheet', icon: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5M4 20l16-16' }
	] as const;
	let canvasTool = $state<'move' | 'wire' | 'probe' | 'resize'>('move');
	let activeId = $state('');
	let activeNet = $state('');
	let originPin = $state('');
	let hoveredPin = $state('');
	let pointer = $state<{ x: number; y: number }>();
	let resizing = $state<'width' | 'height' | 'both'>();
	function resizeDimensions(point: { x: number; y: number }) {
		const clamp = (value: number) => Math.max(64, Math.min(4096, Math.round(value)));
		return {
			width: resizing === 'height' ? boundsWidth : clamp(point.x),
			height: resizing === 'width' ? boundsHeight : clamp(point.y)
		};
	}
	let fromPort = $state(''),
		toPort = $state('');
	let snap = $state<{ line: number; ref: string; relation: string; gap: number }>();
	let showFloating = $state(false);
	let collisions = $state(false),
		routingLayer = $state(false);
	let inspecting = $state(false);
	let gzipBytes = $state<number>();
	$effect(() => {
		const svg = result.svg;
		gzipBytes = undefined;
		if (!inspecting || !svg || typeof CompressionStream === 'undefined') return;
		let active = true;
		void new Response(new Blob([svg]).stream().pipeThrough(new CompressionStream('gzip')))
			.arrayBuffer()
			.then((buffer) => {
				if (active) gzipBytes = buffer.byteLength;
			})
			.catch(() => {});
		return () => {
			active = false;
		};
	});
	const current = $derived(
		!compiling && (!studio || !!studioPreview) && result.input === JSON.stringify(activeWorkspace)
	);
	const partKinds = $derived(
		new Map(result.analysis?.netlist.nodes.map((node) => [node.id, node.kind]))
	);
	const selected = $derived(result.analysis?.netlist.nodes.find((node) => node.id === activeId));
	const selectedSchema = $derived(data.reference.find((entry) => entry.kind === selected?.kind));
	async function patchOption(key: string, value: string) {
		if (!current || !activeId || !value) return;
		const before = workspace;
		try {
			const changed =
				(await formatInBrowser('patch', before, { op: 'set-option', id: activeId, key, value })) ??
				(await (
					await fetch('/api/format', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({
							source: before.source,
							title: before.title,
							labels: before.labels,
							standard: before.standard,
							...(before.autoBounds
								? { bounds: 'auto' }
								: { width: before.width, height: before.height }),
							action: 'patch',
							edits: [{ op: 'set-option', id: activeId, key, value }]
						})
					})
				).json());
			if (before !== workspace) return;
			if (changed.ok) applyEdit({ source: changed.source });
			else showNotice(changed.message);
		} catch {
			showNotice('Could not reach the format service.');
		}
	}
	function colorPart(color: string) {
		const line = result.sourceMap?.nodes.find((n) => n.id === activeId)?.line;
		if (!line || !current || !data.colors.includes(color as (typeof data.colors)[number])) return;
		const lines = source.split('\n');
		lines[line - 1] = lines[line - 1]!.replace(
			/("[^"]*")|#[a-zA-Z0-9-]+|(?:rgb|hsl)\([^)]*\)/g,
			(token, quoted) => (quoted ? token : '#' + color)
		);
		applyEdit({ source: lines.join('\n') });
	}
	function connect(from: string, to: string) {
		if (
			!current ||
			!from ||
			!to ||
			from === to ||
			![from, to].every((id) => result.analysis?.pins.some((p) => p.id === id))
		)
			return;
		applyEdit({ source: source.trimEnd() + '\n' + from + ' -> ' + to + ' #slate [ortho]\n' });
	}
	function nearestPin(point: { x: number; y: number }) {
		let best: NonNullable<typeof result.analysis>['pins'][number] | undefined;
		let radius = Math.max(12, 9 / (previewHost?.querySelector('svg')?.getScreenCTM()?.a || 1));
		for (const pin of result.analysis?.pins ?? []) {
			const d = Math.hypot(pin.x - point.x, pin.y - point.y);
			if (d < radius) {
				radius = d;
				best = pin;
			}
		}
		return best;
	}
	function selectNet(event: PointerEvent, point: { x: number; y: number }) {
		const pin = nearestPin(point);
		const id = nodeAt(event)?.getAttribute('data-node-id');
		const junction = result.analysis?.netlist.nodes.find(
			(n) => n.id === id && n.kind === 'junction'
		);
		const wire = (event.target as Element)
			?.closest('[data-wire-source]')
			?.getAttribute('data-source-line');
		activeNet =
			result.analysis?.netlist.nets.find((net) =>
				pin
					? net.terminals.some((t) => t.componentId + '.' + t.port === pin.id)
					: junction
						? net.terminals.some((t) => t.componentId === junction.id)
						: net.lines.includes(Number(wire))
			)?.id ?? '';
	}
	const net = $derived(result.analysis?.netlist.nets.find((n) => n.id === activeNet));
	const canvasSvg = $derived.by(() => {
		if (result.failure?.ghost) return result.failure.ghost;
		const analysis = result.analysis;
		if (!analysis || !result.svg) return result.svg;
		let overlay = '';
		if (canvasTool === 'wire' || canvasTool === 'probe') {
			const xml = (s: string) =>
				s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
			for (const pin of analysis.pins)
				overlay +=
					'<circle cx="' +
					pin.x +
					'" cy="' +
					pin.y +
					'" r="6" fill="var(--paper,white)" stroke="currentColor"><title>' +
					xml(pin.id) +
					'</title></circle>';
			const hover = analysis.pins.find((p) => p.id === hoveredPin);
			if (hover)
				overlay +=
					'<text x="' +
					(hover.x + 8) +
					'" y="' +
					(hover.y - 8) +
					'" stroke="none" fill="currentColor">' +
					xml(hover.id) +
					'</text>';
			const start = analysis.pins.find((p) => p.id === originPin);
			const end = hover ?? pointer;
			if (start && end)
				overlay +=
					'<path d="M ' +
					start.x +
					' ' +
					start.y +
					' H ' +
					end.x +
					' V ' +
					end.y +
					'" fill="none" stroke="currentColor" stroke-dasharray="4 3"/>';
		}
		if (canvasTool === 'resize' && !autoBounds && result.sheet) {
			const { width, height } = result.sheet;
			overlay +=
				'<path d="M ' +
				(width - 2) +
				' 0 V ' +
				(height - 2) +
				' H 0" stroke="currentColor" stroke-width="3" fill="none"/>';
			if (resizing && pointer) {
				const next = resizeDimensions(pointer);
				overlay +=
					'<rect width="' +
					next.width +
					'" height="' +
					next.height +
					'" fill="none" stroke="currentColor" stroke-dasharray="5 3"/>';
			}
		}
		if (canvasTool === 'probe' && net) {
			for (const wire of result.evidence?.wires ?? [])
				if (net.lines.includes(wire.line))
					overlay +=
						'<path d="' +
						wire.d +
						'" fill="none" stroke="var(--schematic-color-cyan)" stroke-width="5" opacity=".7"/>';
		}
		if (showFloating) {
			const connected = new Set(
				analysis.netlist.nets.flatMap((n) => n.terminals.map((p) => p.componentId + '.' + p.port))
			);
			for (const pin of analysis.pins)
				if (!connected.has(pin.id))
					overlay +=
						'<circle cx="' +
						pin.x +
						'" cy="' +
						pin.y +
						'" r="7" fill="none" stroke="var(--danger)" stroke-width="2"/>';
		}
		if (routingLayer && result.evidence) {
			const { parts, congestion, cell } = result.evidence;
			const peak = congestion.reduce((max, c) => Math.max(max, c.load), 1);
			for (const c of congestion)
				overlay +=
					'<rect x="' +
					c.x +
					'" y="' +
					c.y +
					'" width="' +
					cell +
					'" height="' +
					cell +
					'" fill="orange" opacity="' +
					(0.08 + (0.32 * c.load) / peak) +
					'"/>';
			for (const { keepOut: r } of parts)
				overlay +=
					'<rect x="' +
					r.x +
					'" y="' +
					r.y +
					'" width="' +
					r.width +
					'" height="' +
					r.height +
					'" fill="none" stroke="currentColor" stroke-dasharray="2 3"/>';
		}
		if (snap && drag) {
			const ref = result.evidence?.parts.find((p) => p.id === snap?.ref);
			if (ref)
				overlay +=
					'<path d="M ' +
					ref.x +
					' ' +
					ref.y +
					' L ' +
					drag.origin.x +
					' ' +
					drag.origin.y +
					'" stroke="currentColor" stroke-dasharray="3 3"/>';
		}
		if (collisions)
			for (const hit of analysis.labelOverlaps) {
				const r = hit.subject.rect;
				overlay +=
					'<rect x="' +
					r.minX +
					'" y="' +
					r.minY +
					'" width="' +
					(r.maxX - r.minX) +
					'" height="' +
					(r.maxY - r.minY) +
					'" fill="crimson" fill-opacity=".2" stroke="crimson"/>';
			}
		return result.svg.replace('</svg>', '<g pointer-events="none">' + overlay + '</g></svg>');
	});
	function startCanvasTool(event: PointerEvent) {
		const point = viewBoxPoint(event);
		if (!point || canvasTool === 'move') return false;
		if (canvasTool === 'wire') originPin = nearestPin(point)?.id ?? '';
		if (canvasTool === 'probe') selectNet(event, point);
		if (canvasTool === 'resize' && result.sheet && !autoBounds) {
			const right = Math.abs(point.x - boundsWidth) <= 20,
				bottom = Math.abs(point.y - boundsHeight) <= 20;
			resizing = right && bottom ? 'both' : right ? 'width' : bottom ? 'height' : undefined;
		}
		if (originPin || resizing) {
			previewHost?.setPointerCapture(event.pointerId);
			event.preventDefault();
		}
		return true;
	}
	function finishGesture(event: PointerEvent) {
		const point = viewBoxPoint(event);
		if (point && originPin) connect(originPin, nearestPin(point)?.id ?? '');
		if (point && resizing) applyEdit(resizeDimensions(point));
		if (event.shiftKey && snap && drag) {
			const lines = source.split('\n'),
				clause = snap.relation + ' ' + snap.ref + ' by ' + snap.gap;
			lines[snap.line - 1] = lines[snap.line - 1]!.replace(
				/\bat\s*\(\s*-?[\d.]+,\s*-?[\d.]+\s*\)(?=[^"]*(?:"[^"]*"[^"]*)*$)/,
				clause
			);
			applyEdit({ source: lines.join('\n') });
		}
		if (dragStart && dragStart.source !== source)
			undoEdit = { before: dragStart, after: JSON.stringify(workspace) };
		dragStart = undefined;
		cancelGesture();
	}
	function cancelGesture() {
		if (dragStart && drag) source = dragStart.source;
		dragStart = undefined;
		originPin = '';
		resizing = undefined;
		pointer = undefined;
		drag = undefined;
		snap = undefined;
	}
	function onImportPaste(event: ClipboardEvent) {
		if (studio) return;
		const text = event.clipboardData?.getData('text') ?? '';
		if (
			!(event.target as Element)?.closest('.editor-pane > .editor') ||
			!(/\\begin\s*\{circuitikz\}/.test(text) || /^\s*\{[\s\S]*"components"\s*:/.test(text))
		)
			return;
		event.preventDefault();
		importIntoWorkbench(text);
	}

	function dragImport(event: DragEvent) {
		if (studio) return;
		if (
			(event.target as Element)?.closest('.editor-pane > .editor') &&
			event.dataTransfer?.types.includes('Files')
		)
			event.preventDefault();
	}
	async function dropImport(event: DragEvent) {
		if (studio) return;
		const file = event.dataTransfer?.files[0];
		if (!file || !(event.target as Element)?.closest('.editor-pane > .editor')) return;
		event.preventDefault();
		if (file.size > 4 * COMPILE_LIMITS.maxSourceCharacters) {
			showNotice('File exceeds the playground limit.');
			return;
		}
		try {
			const text = await file.text();
			if (text.length <= COMPILE_LIMITS.maxSourceCharacters) importIntoWorkbench(text);
			else showNotice('File exceeds the playground limit.');
		} catch {
			showNotice('Could not read file.');
		}
	}

	function onPreviewPointerDown(event: PointerEvent): void {
		if (
			studio ||
			drag ||
			event.button !== 0 ||
			result.error ||
			result.input !== JSON.stringify(activeWorkspace)
		)
			return;
		if (startCanvasTool(event)) return;
		const group = nodeAt(event);
		const id = group?.getAttribute('data-node-id');
		const rawLine = group?.getAttribute('data-source-line');
		if (!group || id === null || id === undefined || !rawLine) return;
		const start = viewBoxPoint(event);
		if (!start) return;
		/* The declaration states the origin; the pointer is wherever inside the
		   body it happened to land. Tracking the offset between them stops the
		   part jumping under the cursor on the first pixel of movement. */
		activeId = id;
		const declared =
			result.analysis?.netlist.nodes.find((n) => n.id === id) ??
			result.placements?.find((placement) => placement.id === id)?.resolved;
		const origin = declared ?? { x: start.x, y: start.y };
		dragStart = workspace;
		drag = { line: Number(rawLine), id, origin, pointer: start };
		dragNote = undefined;
		previewHost?.setPointerCapture?.(event.pointerId);
		event.preventDefault();
	}

	function onPreviewPointerMove(event: PointerEvent): void {
		if (canvasTool === 'wire' || canvasTool === 'probe') {
			const p = viewBoxPoint(event);
			hoveredPin = p ? (nearestPin(p)?.id ?? '') : '';
		}
		if (originPin || resizing) {
			pointer = viewBoxPoint(event);
			return;
		}
		if (!drag) return;
		const point = viewBoxPoint(event);
		if (!point) return;
		const target = {
			x: drag.origin.x + (point.x - drag.pointer.x),
			y: drag.origin.y + (point.y - drag.pointer.y)
		};
		snap = undefined;
		if (event.shiftKey) {
			const others = result.evidence?.parts.filter((p) => p.id !== drag?.id) ?? [];
			const ref = others.sort(
				(a, b) =>
					Math.hypot(target.x - a.x, target.y - a.y) - Math.hypot(target.x - b.x, target.y - b.y)
			)[0];
			const part = result.evidence?.parts.find((p) => p.id === drag?.id);
			if (ref && part) {
				const dx = target.x - ref.x,
					dy = target.y - ref.y;
				const horiz = Math.abs(dx) > Math.abs(dy);
				const gap = Math.max(
					0,
					Math.round(
						(horiz
							? Math.abs(dx) - (part.keepOut.width + ref.keepOut.width) / 2
							: Math.abs(dy) - (part.keepOut.height + ref.keepOut.height) / 2) / 10
					) * 10
				);
				snap = {
					line: drag.line,
					ref: ref.id,
					relation: horiz ? (dx > 0 ? 'right-of' : 'left-of') : dy > 0 ? 'below' : 'above',
					gap
				};
			}
		}
		const drafted = result.placements?.find((p) => p.id === drag?.id);
		const movable =
			drafted && !result.evidence?.parts.find((p) => p.id === drag?.id)?.relations.length
				? freezeToAbsolute(source, [drafted])
				: source;
		const edit = moveDeclaration(movable, drag.line, target, drag.origin);
		if (edit.kind === 'unsupported') {
			dragNote = edit.reason;
			drag = undefined;
			return;
		}
		source = edit.text;
		dragNote = snap
			? snap.relation + ' ' + snap.ref + ' by ' + snap.gap
			: edit.kind === 'relative'
				? `${drag.id}: by ${edit.gap}`
				: `${drag.id}: (${edit.x}, ${edit.y})`;
		/* The origin follows the edit so the next move measures from where the
		   part now is, rather than compounding against a stale position. */
		drag = { ...drag, origin: { x: target.x, y: target.y }, pointer: point };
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
	const rawSvg = $derived(view === 'raw' ? formattedSvg(result.svg) : '');

	const sourceUrl = $derived.by(() => {
		if (!browser) return undefined;
		if (studio)
			return studioUrl(
				new URL(href('/playground/' + data.version), location.origin),
				editorMode === 'json' ? { json: jsonDraft } : texDraft,
				mode
			);
		return shareableWorkspaceUrl(
			new URL(href(`/playground/${data.version}`), location.origin),
			workspace
		)?.href;
	});

	const shareUrl = $derived(shareEngine(sourceUrl, engine, compare));
	type CopyAction = 'copy_share' | 'copy_source' | 'copy_fence' | 'copy_embed' | 'snippet';
	let copied = $state<CopyAction>();
	let copyTimer: ReturnType<typeof setTimeout>;
	async function copyText(text: string, action: CopyAction): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			showNotice('Clipboard access was denied.');
			return;
		}
		if (action === 'copy_source') showNotice('Source copied.');
		else if (action === 'snippet') showNotice('Export snippet copied.');
		else trackInteraction(action);
		copied = action;
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copied = undefined), 1600);
	}

	function copyShare() {
		if (shareUrl === undefined) {
			showNotice('Workspace is too large for a reliable URL. Download the source instead.');
			return;
		}
		return copyText(shareUrl, 'copy_share');
	}

	function copySource() {
		return copyText(
			editorMode === 'json'
				? (jsonDraft ?? '')
				: editorMode === 'circuitikz'
					? (texDraft.tex ?? '')
					: source,
			'copy_source'
		);
	}

	async function runFormat(action: 'canonical' | 'materialize'): Promise<void> {
		if (studio) return;
		try {
			const before = workspace;
			const local = await formatInBrowser(action, before);
			const payload =
				local ??
				((await (
					await fetch('/api/format', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({
							source: before.source,
							action,
							includeRelative: action === 'materialize',
							...(before.autoBounds
								? { bounds: 'auto' }
								: { width: before.width, height: before.height }),
							title: before.title,
							labels: before.labels,
							standard: before.standard
						})
					})
				).json()) as {
					ok: boolean;
					source?: string;
					changed?: boolean;
					message?: string;
				});
			if (before !== workspace) return;
			if (!payload.ok || typeof payload.source !== 'string') {
				showNotice(
					('message' in payload ? payload.message : undefined) ?? 'Could not format schematic.'
				);
				return;
			}
			if (payload.changed) applyEdit({ source: payload.source });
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
			(activeWorkspace.autoBounds
				? ' bounds="auto"'
				: ' bounds="' + activeWorkspace.width + 'x' + activeWorkspace.height + '"') +
			' title="' +
			(activeWorkspace.title.replace(/["\r\n]/g, '').trim() || 'Playground schematic') +
			'"' +
			(activeWorkspace.labels === 'both' ? '' : ' labels="' + activeWorkspace.labels + '"') +
			(activeWorkspace.standard === 'ieee' ? '' : ' standard="' + activeWorkspace.standard + '"') +
			'\n' +
			activeWorkspace.source +
			'\n```'
	);
	function copyFence() {
		return copyText(fenceMarkdown, 'copy_fence');
	}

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
	function insertKind(entry: PageProps['data']['reference'][number]): void {
		editorApi?.insertPart(
			partDeclaration(source, entry, boundsWidth, boundsHeight, result.evidence),
			applyEdit
		);
		if (ui.audio) playSuccess();
	}

	/* ---------- Standalone / downloadable artifact ---------- */

	/** Inline the viewer's resolved theme so an exported vector is self-contained. */
	const exportColors = $derived([...new Set([...data.colors, 'rose'])]);
	let customColors = $state<Record<string, string>>({});
	function themedSvg(): string | undefined {
		if (!browser || !current || result.svg === '') return undefined;
		return exportSvg(result.svg, exportColors, customColors);
	}

	function safeFilename(): string {
		const stem = activeWorkspace.title
			.toLocaleLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 64);
		return stem || 'schemd-schematic';
	}

	function downloadSource(): void {
		downloadBlob(
			new Blob([fenceMarkdown + '\n'], { type: 'text/markdown' }),
			`${safeFilename()}.schemd.md`
		);

		showNotice('Source downloaded.');
	}

	function downloadSvg(): void {
		const svg = themedSvg();
		if (!svg) return;
		downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${safeFilename()}.svg`);
		trackInteraction('download_svg');
	}

	async function downloadCspSvg(palette: 'light' | 'dark'): Promise<void> {
		if (!browser || !current || result.svg === '') return;
		const exported = await exportCspSvgInBrowser(activeWorkspace, { palette });
		if (!exported?.ok) {
			showNotice(
				exported && !exported.ok ? exported.message : 'CSP export requires the local compiler.'
			);
			return;
		}
		downloadBlob(
			new Blob([exported.svg], { type: 'image/svg+xml' }),
			`${safeFilename()}-csp-${palette}.svg`
		);
		trackInteraction('download_svg');

		showNotice(`CSP-safe standalone SVG (${palette}) downloaded.`);
	}

	async function downloadPng() {
		const svg = themedSvg();
		if (!svg || !result.sheet) return;
		const name = safeFilename();
		const { width, height } = result.sheet;
		try {
			const { rasterize } = await import('#lib/playground-export.ts');
			downloadBlob(await rasterize(svg, width, height), name + '.png');
			trackInteraction('download_png');
		} catch {
			showNotice('PNG export failed safely. Download SVG instead.');
		}
	}

	/** Shareable read-only embed URL for the current workspace. */
	const embedUrl = $derived.by(() => {
		if (!browser || (studio && !studioPreview)) return undefined;
		return shareableWorkspaceUrl(
			new URL(`/embed/${data.version}`, location.origin),
			activeWorkspace
		)?.href;
	});
	const viewerUrl = $derived(embedUrl?.replace('/embed/', '/viewer/'));
	async function copyExport(kind: 'picture' | 'typst' | 'latex' | 'viewer') {
		const snippet = exportSnippet(
			kind,
			safeFilename(),
			embedUrl,
			activeWorkspace.title,
			result.sheet ?? activeWorkspace
		);
		if (snippet) await copyText(snippet, 'snippet');
	}
	function copyEmbed() {
		if (embedUrl === undefined) {
			showNotice('Workspace is too large for a reliable embed URL. Download the source instead.');
			return;
		}
		const escaped = activeWorkspace.title.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
		return copyText(
			`<iframe src="${embedUrl}" title="${escaped}" width="${result.sheet?.width ?? boundsWidth}" height="${result.sheet?.height ?? boundsHeight}" loading="lazy" style="border:0;max-inline-size:100%"></iframe>`,
			'copy_embed'
		);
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
				run: () => insertKind(entry)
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
		if (data.capabilities.json.installed)
			commands.unshift({
				id: 'toggle-json',
				label: editorMode === 'json' ? 'Switch to schemd editor' : 'Open JSON editor',
				detail: '@schemd/json',
				run: () => changeMode(editorMode === 'json' ? 'schemd' : 'json')
			});
		if (data.capabilities.circuitikz.installed) {
			commands.unshift({
				id: 'toggle-circuitikz-studio',
				label: editorMode === 'circuitikz' ? 'Switch to schemd editor' : 'Open CircuiTikZ Studio',
				detail: 'Live LaTeX circuitikz conversion powered by @schemd/circuitikz',
				run: () => {
					changeMode(editorMode === 'circuitikz' ? 'schemd' : 'circuitikz');
				}
			});
		}
		if (result.error?.line !== undefined) {
			commands.unshift({
				id: 'diagnostic',
				label: `Go to error on line ${result.error.line}`,
				detail: result.error.message,
				shortcut: 'F8',
				run: () => editorApi?.focusLine(result.error!.line! - 1)
			});
		}
		if (!studio) return commands;
		return commands.filter(
			({ id }) =>
				[
					'toggle-json',
					'toggle-circuitikz-studio',
					'render',
					'raw',
					'fence',
					'toggle-preview',
					'toggle-reference',
					'toggle-geometry',
					'copy-share',
					'copy-source'
				].includes(id) ||
				(current &&
					!result.error &&
					['copy-fence', 'download-source', 'download-svg', 'download-png'].includes(id))
		);
	});

	function focusDiagnostic() {
		document
			.querySelector<HTMLButtonElement>('#compiler-diagnostic button:not(:disabled)')
			?.focus();
	}
	function onWindowKeydown(event: KeyboardEvent): void {
		if (studio) return;
		const target = event.target;
		if (
			event.key.toLowerCase() === 'r' &&
			!event.repeat &&
			!event.ctrlKey &&
			!event.altKey &&
			!event.metaKey &&
			target instanceof Element &&
			!target.closest('textarea,input,select,[contenteditable="true"]') &&
			selectedSchema?.options.some((o) => o.name === 'orientation') &&
			current &&
			selected
		) {
			const rotation = ['right', 'down', 'left', 'up'];
			const angle = result.analysis?.orientations[selected.id] ?? 'right';
			void patchOption('orientation', rotation[(rotation.indexOf(angle) + 1) % 4]!);
			event.preventDefault();
			return;
		}
		if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === 's') {
			event.preventDefault();
			saveDraftNow();
			showNotice('Recovery draft saved.');
		} else if ((event.ctrlKey || event.metaKey) && event.key === '.') {
			event.preventDefault();
			focusDiagnostic();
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

<svelte:window
	onkeydown={onWindowKeydown}
	onpastecapture={onImportPaste}
	ondragovercapture={dragImport}
	ondropcapture={dropImport}
/>

<Seo
	title={t('Playground · schemd v{0}', [data.version])}
	description={t(
		'Compile schemd source to SVG live: three output modes, a raw markup view, and shareable workspace links.'
	)}
	canonicalPath={`/playground/${data.latest}`}
	noindex
/>

<WorkspaceShell
	leftLabel={studio ? t('Reference') : t('Parts & sheet')}
	rightLabel={t('Preview')}
	leftInitial={240}
	leftMin={200}
	rightInitial={Math.min(760, browser ? window.innerWidth * 0.446 : 560)}
	bind:leftOpen
	bind:rightOpen
	{titleBlock}
>
	{#snippet left()}
		<aside id="parts-panel" class="ref" class:studio aria-label={t('Parts')}>
			{#if studio}
				<div class="format-guide">
					<strong>{editorMode === 'json' ? 'JSON' : 'CircuiTikZ'}</strong>
					<p>
						{t('Edit the source to update the drawing. Adopt it to place parts and connect pins.')}
					</p>
					{#if current && result.sourceMap?.nodes.length}
						<div class="studio-parts">
							{#each result.sourceMap.nodes as node (node.id)}
								<button
									type="button"
									aria-pressed={node.line === caretLine + 1}
									onclick={() => {
										view = 'render';
										rightOpen = true;
										caretLine = node.line - 1;
									}}
								>
									<code>{node.id}</code>
									{partKinds.get(node.id)}
								</button>
							{/each}
						</div>
					{/if}
					<a href={href('/packages/' + editorMode + '#pkg-api')}>{t('API reference')}</a>
					{#if editorMode === 'circuitikz'}<a href={href('/packages/circuitikz#pkg-subset')}>
							{t('Supported subset')}
						</a>{/if}
					<a href={href('/packages/pipeline?pkg=' + editorMode)}>{t('Try in pipeline')}</a>
				</div>
			{:else}
				<div class="ref-switch">
					<button type="button" aria-pressed={!sheetOpen} onclick={() => (sheetOpen = false)}>
						<svg
							width="16"
							height="16"
							viewBox="0 0 20 20"
							fill="none"
							stroke="currentColor"
							stroke-width="1.6"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<path d="M2.5 2.5h6v6h-6zM12 2.5h5.5v6H12zM2.5 12h6v5.5h-6zM12 12h5.5v5.5H12z" />
						</svg>
						{t('Parts')}
					</button>
					<button type="button" aria-pressed={sheetOpen} onclick={() => (sheetOpen = true)}>
						<svg
							width="16"
							height="16"
							viewBox="0 0 20 20"
							fill="none"
							stroke="currentColor"
							stroke-width="1.6"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<rect x="2" y="3.5" width="16" height="13" rx="1.5" /><path d="M5.5 4v12M6 12.5h12" />
						</svg>
						{t('Sheet')}
					</button>
				</div>
				<div class="parts-body" hidden={sheetOpen}>
					{#if PartsLibrary}<PartsLibrary {data} insert={insertKind} />{:else if partsError}<p
							role="alert"
						>
							{t('Could not load parts. Reopen to retry.')}
						</p>{/if}
				</div>
				<section class="sheet-settings" hidden={!sheetOpen} aria-label={t('Sheet')}>
					<label>
						{t('Title')}
						<input type="text" maxlength="512" bind:value={title} />
					</label>
					<button
						type="button"
						class="sheet-auto-btn"
						role="switch"
						aria-checked={autoBounds}
						onclick={() => applyEdit({ autoBounds: !autoBounds })}
					>
						{t('Auto sheet')}<span aria-hidden="true"></span>
					</button>
					{#if autoBounds && result.sheet}
						<p class="measured">
							{t('Measured')} <strong>{result.sheet.width} × {result.sheet.height}</strong>
						</p>
					{/if}
					<div class="dimensions" hidden={autoBounds}>
						<label>
							{t('Width')}<input
								type="number"
								min="64"
								max="4096"
								step="1"
								inputmode="numeric"
								bind:value={boundsWidth}
							/>
						</label>
						<label>
							{t('Height')}<input
								type="number"
								min="64"
								max="4096"
								step="1"
								inputmode="numeric"
								bind:value={boundsHeight}
							/>
						</label>
					</div>
					<label>
						{t('Standard')}<select bind:value={standard}>
							{#each WORKSPACE_STANDARDS as std}<option value={std}>
									{std.toUpperCase()}
								</option>{/each}
						</select>
					</label>
					<label>
						{t('Labels')}<select bind:value={labels}>
							{#each WORKSPACE_LABEL_MODES as label}<option value={label}>{t(label)}</option>{/each}
						</select>
					</label>
					<h2>{t('Colours')}</h2>
					<div class="colors">
						{#each data.colors as color (color)}
							<span>
								<i style:background={'var(--schematic-color-' + color + ')'}></i><code>
									#{color}
								</code>
							</span>
						{/each}
					</div>
					<p>
						{t('Any hex,')} <code>rgb()</code>
						{t('or')} <code>hsl()</code>
						{t('colour works too.')}
					</p>
				</section>
			{/if}
		</aside>
	{/snippet}

	{#snippet center()}
		<div class="editor-pane">
			<div class="editor-toolbar">
				<span class="engine-id">
					<div class="seg mode-seg" role="radiogroup" aria-label={t('Source mode')}>
						{#each formats as format}
							{#if format === 'schemd' || (format === 'json' ? data.capabilities.json.installed : data.capabilities.circuitikz.installed)}
								<button
									type="button"
									role="radio"
									aria-checked={editorMode === format}
									onclick={() => changeMode(format)}
								>
									{format === 'json' ? 'JSON' : format === 'circuitikz' ? 'CircuiTikZ' : 'schemd'}
								</button>
							{/if}
						{/each}
					</div>
					<span class="visually-hidden">
						{t('Source, compiled by release')}
						{engineName}
					</span>
					{#if !selectedPort && data.version !== data.engineVersion}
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
					<button
						type="button"
						class="mobile-parts"
						aria-expanded={leftOpen}
						aria-controls="parts-panel"
						onclick={() => (leftOpen = !leftOpen)}
					>
						{leftOpen ? t('Close') : t('Parts')}
					</button>
					<button
						type="button"
						class="command-trigger"
						onclick={() => paletteApi?.open()}
						aria-keyshortcuts="F1 Meta+Shift+P Control+Shift+P"
						title={t('Playground commands (F1 or Command/Control Shift P)')}
					>
						<span class="command-name">{t('Commands')}</span> <kbd>{t('F1')}</kbd>
						<span class="visually-hidden">{t(', opens the playground command palette')}</span>
					</button>
				</div>
			</div>
			<EnginePicker
				bind:engine
				bind:compare
				version={data.engineVersion}
				ready={current && !!result.svg && !compiling}
				workspace={activeWorkspace}
				colors={exportColors}
				{report}
			/>
			{#if editorMode === 'json'}
				<JsonStudio
					bind:draft={jsonDraft}
					canAdopt={current && !!result.svg && !result.error}
					seed={workspace}
					version={data.capabilities.json.installedVersion ?? ''}
					onpreview={(patch) => (studioPreview = patch)}
					onadopt={adopt}
				/>
			{:else if editorMode === 'circuitikz' && data.capabilities.circuitikz.installed}
				<CircuitikzStudio
					coreVersion={data.version}
					draft={texDraft}
					canAdopt={current && !!result.svg && !result.error}
					onDraft={(draft) => (texDraft = draft)}
					onPreview={(preview) => {
						studioPreview = preview
							? { ...preview, standard: 'ieee', autoBounds: true }
							: undefined;
					}}
					onAdopt={(patch) => {
						adopt({ ...patch, autoBounds: true, standard: 'ieee' });
						showNotice(t('Adopted CircuiTikZ conversion into schemd editor.'));
					}}
					onHighlightLine={(line) => {
						caretLine = line;
					}}
				/>
			{:else}
				<CodeEditor
					bind:value={source}
					onquickfix={focusDiagnostic}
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
			{/if}
			{#if !studio && undoEdit && undoEdit.after === JSON.stringify(workspace)}<button
					type="button"
					class="undo"
					onclick={() => {
						if (undoEdit) applyEdit(undoEdit.before);
						undoEdit = undefined;
					}}
				>
					{t('Undo workspace edit')}
				</button>{/if}
			{#if result.error}
				<section
					id="compiler-diagnostic"
					class="diagnostic-panel"
					aria-label={t('Compiler diagnostics')}
				>
					<span class="diagnostic-severity">{t('error')}</span>
					{#if result.failure?.issues.length}
						{#each result.failure.issues as issue}<p>
								{issue.line ? 'Line ' + issue.line + ' · ' : ''}{issue.message}
								{issue.hint ?? ''}
							</p>{/each}
					{:else}<p>{t(result.error.message)}</p>{/if}
					{#if !studio}{#each result.failure?.repairs ?? [] as repair}
							<button type="button" disabled={!current} onclick={() => applyEdit(repair.patch)}>
								{t(repair.label)}
							</button>
						{/each}
						{#if result.error.line !== undefined}
							<button type="button" onclick={() => editorApi?.focusLine(result.error!.line! - 1)}>
								{t('Go to line')}
								{t(result.error.line)} <kbd>{t('F8')}</kbd>
							</button>
						{/if}
					{/if}
				</section>
			{/if}
			{#if !studio}<details class="workbench" bind:open={workbenchOpen}>
					<summary class="workbench-summary">
						<span>{t('Compare and import')}</span>
						<span class="engine-caption">{engineName}</span>
					</summary>
					{#if Panel}<Panel
							{firstDrawing}
							bind:this={workbench}
							{workspace}
							analysis={current ? result.analysis : undefined}
							evidence={current ? result.evidence : undefined}
							failure={current ? result.failure : undefined}
							svg={current ? result.svg : ''}
							capabilities={data.capabilities}
							reference={data.reference}
							apply={applyEdit}
							notify={showNotice}
							engine={selectedPort ? engineName : data.engineVersion}
							fence={fenceMarkdown}
							onOpenJson={data.capabilities.json.installed
								? (next) => {
										jsonDraft = next || undefined;
										changeMode('json');
									}
								: undefined}
							onOpenStudio={data.capabilities.circuitikz.installed
								? openInCircuitikzStudio
								: undefined}
						/>{/if}
				</details>{/if}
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
			</div>

			{#if studio && !studioPreview}
				<div class="sheet-host">
					<p class="blank">{t('The drawing appears when the source is valid.')}</p>
				</div>
			{:else if view === 'render'}
				<div class="canvas-tools">
					{#if !studio}<div class="toolstrip" role="group" aria-label={t('Drawing controls')}>
							{#each tools as tool}
								<button
									title={t(tool.name)}
									aria-label={t(tool.name)}
									aria-pressed={canvasTool === tool.id}
									onclick={() => {
										canvasTool = tool.id;
										explodedPreview = false;
									}}
								>
									<svg
										width="18"
										height="18"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="1.8"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
									>
										<path d={tool.icon} />
									</svg>
								</button>
							{/each}
						</div>
						<label>
							<span class="visually-hidden">{t('Canvas tool')}</span>
							<select bind:value={canvasTool} onchange={() => (explodedPreview = false)}>
								<option value="move">{t('Move component')}</option><option value="wire">
									{t('Connect pins')}
								</option><option value="probe">{t('Probe net')}</option><option value="resize">
									{t('Resize sheet')}
								</option>
							</select>
						</label>
					{/if}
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
					{#if canvasTool === 'wire' && result.analysis}
						{#each ['from', 'to'] as end}<select
								aria-label={end}
								value={end === 'from' ? fromPort : toPort}
								onchange={(e) => {
									if (end === 'from') fromPort = e.currentTarget.value;
									else toPort = e.currentTarget.value;
								}}
							>
								<option value="">{end}</option>{#each result.analysis.pins as pin}<option>
										{pin.id}
									</option>{/each}
							</select>{/each}
						<button
							disabled={!current || !fromPort || !toPort || fromPort === toPort}
							onclick={() => connect(fromPort, toPort)}
						>
							{t('Connect')}
						</button>
					{:else if canvasTool === 'probe' && result.analysis}
						<select aria-label={t('Electrical net')} bind:value={activeNet}>
							<option value="">—</option>{#each result.analysis.netlist.nets as n}<option
									value={n.id}
								>
									{n.name ?? n.id}
								</option>{/each}
						</select>
						{#if net}<output>
								{net.terminals.map((p) => p.componentId + '.' + p.port).join(', ')}
							</output>{/if}
					{:else if canvasTool === 'resize'}<span>
							{autoBounds
								? t('Use fixed bounds to resize the sheet.')
								: t('Drag the right or bottom edge. Double-click for automatic bounds.')}
						</span>
					{:else if selected && selectedSchema}
						<code>{selected.id}</code>
						{#each selectedSchema.options.filter((o) => ['orientation', 'type', 'standard', 'core', 'dots', 'labels', 'label-pos'].includes(o.name) && o.values.length) as option}
							<select
								aria-label={option.name}
								value=""
								onchange={(e) => {
									void patchOption(option.name, e.currentTarget.value);
									e.currentTarget.value = '';
								}}
							>
								<option value="">{option.name}</option>{#each option.values as v}<option>
										{v}
									</option>{/each}
							</select>
						{/each}
						<select
							aria-label={t('Colour')}
							value=""
							onchange={(e) => {
								colorPart(e.currentTarget.value);
								e.currentTarget.value = '';
							}}
						>
							<option value="">{t('Colour')}</option>{#each data.colors as c}<option>
									{c}
								</option>{/each}
						</select>
					{/if}
				</div>
				{#if result.analysis}
					<details class="drawing-audit" bind:open={inspecting}>
						<summary>
							{t('Drawing inspection')} · {result.ms} ms · {result.metrics?.svgBytes} B
						</summary>
						<p>
							{t('Routing attempts')}
							{result.evidence?.attempts} · {t('Rerouted wires')}
							{result.evidence?.rippedUp.length} · {t('Wire bridges')}
							{result.evidence?.wires.reduce(
								(sum, wire) => sum + (wire.d.match(/ A /g)?.length ?? 0),
								0
							)}{#if gzipBytes !== undefined}
								· gzip {gzipBytes} B{/if}
						</p>
						<label>
							<input type="checkbox" bind:checked={routingLayer} />{t(
								'Show routing congestion and clearance'
							)}
						</label>
						<label>
							<input type="checkbox" bind:checked={showFloating} />{t('Highlight unconnected pins')}
						</label><label>
							<input type="checkbox" bind:checked={collisions} />{t('Show label collisions')} ({result
								.analysis.labelOverlaps.length})
						</label>
						{#each result.analysis.diagnostics as issue}<p>
								{t(issue.severity)} · {issue.message}
							</p>{/each}
					</details>
				{/if}

				<div class="sheet-host" class:exploded={explodedPreview && !result.error}>
					{#if result.error && !result.failure?.ghost}
						<p class="blank">{t('Fix the highlighted source to see the drawing.')}</p>
					{/if}
					{#if result.failure?.ghost}<div class="overflow-note">
							{t('Dashed outline shows the declared sheet.')}<button
								disabled={!current}
								onclick={() => applyEdit({ autoBounds: true })}
							>
								{t('Fit sheet')}
							</button>
						</div>{/if}
					{#if explodedPreview && !result.error}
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
									style:width={zoom * 100 + '%'}
									class:stale={result.error !== undefined}
									class:active-tool={canvasTool !== 'move'}
									role="region"
									aria-label={t('Compiled schematic preview')}
									class:is-dragging={drag !== undefined}
									onpointerover={onPreviewOver}
									onpointerleave={onPreviewLeave}
									onpointerdown={onPreviewPointerDown}
									onpointermove={onPreviewPointerMove}
									ondblclick={() => {
										if (canvasTool === 'resize' && !autoBounds) applyEdit({ autoBounds: true });
									}}
									onpointerup={finishGesture}
									onpointercancel={cancelGesture}
								>
									{@html canvasSvg}
								</div>
							{/key}
						</SheetFrame>
					{/if}
				</div>
				{#if !explodedPreview && result.sheet}
					<div class="canvas-foot">
						<span title={activeWorkspace.title}>{activeWorkspace.title}</span><code>
							{activeWorkspace.autoBounds ? 'Auto · ' : ''}{result.sheet.width} × {result.sheet
								.height}
						</code>
						<div class="zoom">
							<button
								aria-label={t('Zoom out')}
								disabled={zoom <= 0.5}
								onclick={() => (zoom -= 0.25)}
							>
								−
							</button><button onclick={() => (zoom = 1)}>{Math.round(zoom * 100)}%</button><button
								aria-label={t('Zoom in')}
								disabled={zoom >= 4}
								onclick={() => (zoom += 0.25)}
							>
								+
							</button>
						</div>
					</div>
				{/if}
				{#if !studio && (result.placements?.length ?? 0) > 0}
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
				<div class="raw-view">
					<CodeEditor readonly language="plain" value={rawSvg} ariaLabel="Scrollable raw SVG" />
				</div>
			{:else}
				<div class="fence-view">
					<div class="fence-bar">
						<span class="microlabel">{t('Paste this into any Markdown pipeline')}</span>
						<button type="button" class="fence-copy" onclick={copyFence}>
							{copied === 'copy_fence' ? t('Copied') : t('Copy fence')}
						</button>
					</div>

					<div class="fence-block">
						<CodeEditor readonly value={fenceMarkdown} ariaLabel="Scrollable Markdown fence" />
					</div>
				</div>
			{/if}
		</div>
	{/snippet}

	{#snippet statusExtra()}
		<span class="draft-status" data-state={draftState}>
			{studio
				? t('Preview only')
				: draftState === 'dirty'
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
		<button
			type="button"
			class="status-action export-btn"
			disabled={studio && (!current || !!result.error)}
			popovertarget="export-menu"
		>
			{t('Export')}
		</button>
		<div id="export-menu" class="export-menu" popover>
			<button type="button" disabled={studio} onclick={() => void runFormat('canonical')}>
				{t('Format source')}
			</button>
			<button type="button" disabled={studio} onclick={() => void runFormat('materialize')}>
				{t('Freeze coordinates')}
			</button>
			<button type="button" onclick={copySource}>
				{copied === 'copy_source' ? t('Source copied') : t('Copy source')}
			</button>
			<button type="button" onclick={copyFence}>
				{copied === 'copy_fence' ? t('Fence copied') : t('Copy fence')}
			</button>
			<details class="export-colors">
				<summary>{t('SVG and PNG colours')}</summary>
				{#each exportColors as color}
					{@const key = '--schematic-color-' + color}
					<label>
						<input
							type="color"
							value={customColors[key] ??
								(browser
									? getComputedStyle(document.documentElement).getPropertyValue(key).trim()
									: '#000000')}
							oninput={(e) => (customColors[key] = e.currentTarget.value)}
						/>{color}
					</label>
				{/each}
				<button onclick={() => (customColors = {})}>{t('Reset colours')}</button>
			</details>
			<button type="button" disabled={!current || !result.svg} onclick={downloadSvg}>
				{t('Download SVG')}
			</button>
			<button
				type="button"
				disabled={!current || !result.svg}
				onclick={() => void downloadCspSvg(ui.blueprint === 'negative' ? 'dark' : 'light')}
			>
				{t('Download CSP standalone SVG')}
			</button>
			<button type="button" disabled={!current || !result.svg} onclick={downloadPng}>
				{t('Download PNG')}
			</button>
			<button disabled={!embedUrl} onclick={() => copyExport('picture')}>
				{t('Copy GitHub picture')}
			</button>
			<button disabled={!viewerUrl} onclick={() => copyExport('viewer')}>
				{t('Copy interactive iframe')}
			</button>
			<button onclick={() => copyExport('typst')}>{t('Copy Typst include')}</button><button
				onclick={() => copyExport('latex')}
			>
				{t('Copy LaTeX include')}
			</button>
			{#if viewerUrl}<a href={viewerUrl} target="_blank" rel="noreferrer">
					{t('Print or save PDF')}
				</a>{/if}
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
				{copied === 'copy_embed' ? t('Embed code copied') : t('Copy embed code')}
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
			{copied === 'copy_share' ? t('Link copied') : t('Copy link')}
		</button>
	{/snippet}
</WorkspaceShell>

<IdeCommandPalette commands={ideCommands} onready={(api) => (paletteApi = api)} />
<p class="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
	{t(compileAnnouncement)}
</p>
<div class="workspace-notice" aria-live="polite" aria-atomic="true">{t(notice)}</div>

<style>
	.canvas-tools,
	.drawing-audit {
		padding: 0.4rem 0.75rem;
		font-size: 0.8rem;
	}
	.canvas-tools {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.canvas-tools select,
	.canvas-tools button {
		font: inherit;
	}

	.mobile-parts {
		display: none;
	}
	.ref {
		scroll-margin-top: calc(var(--header-h) + 12px);
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		grid-template-columns: minmax(0, 1fr);
		font-size: var(--text-sm);
		min-height: 0;
	}
	.ref.studio {
		display: block;
		overflow: auto;
	}
	.ref-switch {
		display: flex;
		border-bottom: 1px solid var(--line);
		padding-inline: 10px;
		gap: 8px;
	}
	.ref-switch button {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 54px;
		gap: 7px;
		color: var(--ink-mute);
		border-bottom: 3px solid transparent;
		padding-block-start: 3px;
		font-size: 0.87rem;
		font-weight: 600;
	}
	.ref-switch button[aria-pressed='true'],
	.ref-switch button:hover {
		color: var(--accent);
	}
	.ref-switch button[aria-pressed='true'] {
		border-bottom-color: currentColor;
	}
	.parts-body {
		min-height: 0;
	}
	.sheet-settings {
		overflow: auto;
		scrollbar-width: thin;
		padding: 15px 14px;
		overscroll-behavior: contain;
	}
	.sheet-settings label {
		display: grid;
		gap: 5px;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--ink-mute);
		margin-bottom: 14px;
		min-width: 0;
	}
	.sheet-settings input,
	.sheet-settings select {
		font-size: 0.875rem;
		font-weight: 400;
		display: block;
		min-width: 0;
		width: 100%;
		border: 1px solid var(--line-strong);
		color: var(--ink);
		padding: 7px 8px;
		border-radius: 6px;
		background: var(--bg);
		min-height: 36px;
	}
	.sheet-settings input:disabled {
		color: var(--ink-mute);
		background: var(--wash);
		border-color: var(--line);
	}
	.dimensions:not([hidden]) {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}
	.dimensions input {
		font-family: var(--font-mono);
	}
	.sheet-auto-btn,
	.measured {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
		font-size: 0.85rem;
		margin-bottom: 10px;
		gap: 6px;
	}
	.sheet-auto-btn {
		color: var(--ink);
		font-weight: 600;
		min-height: 32px;
	}
	.sheet-auto-btn span {
		flex: none;
		width: 34px;
		height: 20px;
		padding: 3px;
		background: var(--ink-mute);
		border-radius: 10px;
	}
	.sheet-auto-btn span:after {
		content: '';
		display: block;
		width: 14px;
		height: 14px;
		background: var(--bg);
		border-radius: 50%;
	}
	.sheet-auto-btn[aria-checked='true'] span {
		background: var(--accent);
	}
	.sheet-auto-btn[aria-checked='true'] span:after {
		margin-inline-start: auto;
		background: var(--accent-ink);
	}
	.sheet-settings h2 {
		padding-top: 14px;
		margin: 18px 0 10px;
		border-top: 1px solid var(--line);
		font-size: 0.9rem;
	}
	.colors {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(85px, 1fr));
		gap: 10px 4px;
	}
	.colors span {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 0.8rem;
	}
	.colors i {
		width: 14px;
		height: 14px;
		border-radius: 3px;
	}
	.measured {
		padding: 0.75rem;
		background: var(--wash);
		border: 1px solid var(--line);
		border-radius: 6px;
	}
	.sheet-settings p {
		font-size: 0.79rem;
		color: var(--ink-mute);
	}
	.measured strong {
		font-variant-numeric: tabular-nums;
		color: var(--accent);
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
		display: flex;
		flex-direction: column;
		min-block-size: 0;
		overflow: auto;
	}
	.editor-pane > :global(.editor) {
		flex: 1 0 12rem;
		block-size: auto;
	}
	.workbench {
		padding: 0.65rem 0.9rem;
		border-top: 1px solid var(--line);
		font-size: 0.85rem;
	}
	.workbench summary {
		cursor: pointer;
		font-weight: 600;
	}
	.workbench[open] {
		max-height: 45dvh;
		overflow: auto;
	}
	.preview-pane > .sheet-host {
		flex: 1 0 12rem;
	}
	.preview-pane > .raw-view {
		flex: 1;
	}
	.drawing-audit[open] {
		max-height: 30dvh;
		overflow: auto;
	}
	.diagnostic-panel {
		max-height: 30dvh;
		overflow: auto;
		flex: none;
	}

	.editor-toolbar {
		flex-shrink: 0;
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
		display: flex;
		flex-wrap: wrap;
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
			white-space: normal;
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
	/* Only a verified overflow preview is drawn while a draft is invalid. */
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
			padding: 0.65rem;
		}
	}

	.canvas-foot,
	.overflow-note {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: var(--text-xs);
	}
	.command-trigger,
	.undo,
	.diagnostic-panel button,
	.diagnostic-severity {
		border-radius: 6px;
	}
	.undo {
		padding: 6px;
		background: var(--wash);
		font-size: var(--text-sm);
	}
	.diagnostic-panel p {
		flex: 1 1 100%;
	}
	.diagnostic-panel button {
		font: 600 var(--text-xs) var(--font-sans);
		padding: 0.45rem;
		background: var(--bg);
	}
	.diagnostic-panel button:hover {
		background: var(--danger);
		color: var(--bg);
	}
	.preview-toolbar .seg button {
		font-size: 0.8rem;
		padding: 0.2rem 0.46rem;
	}
	.preview-toolbar .seg:nth-child(2) {
		order: -1;
	}
	.preview-toolbar .seg button[aria-checked='true'] {
		color: var(--accent);
		font-weight: 700;
	}
	.plotter-actions {
		margin-left: auto;
	}
	.layer-toggle {
		background: var(--bg);
		font-size: var(--text-xs);
	}
	.canvas-tools,
	.drawing-audit {
		background: var(--bg);
		flex: none;
	}
	.drawing-audit {
		border-bottom: 1px solid var(--line);
		color: var(--ink-mute);
	}
	.drawing-audit summary {
		cursor: pointer;
		font-weight: 600;
	}
	.drawing-audit label {
		display: block;
	}
	.toolstrip,
	.zoom {
		display: flex;
		gap: 2px;
		align-items: center;
	}
	.toolstrip button,
	.zoom button {
		display: grid;
		place-items: center;
		min-width: 32px;
		min-height: 32px;
		border-radius: 6px;
		color: var(--ink-mute);
	}
	.toolstrip button:hover,
	.zoom button:hover {
		background: var(--wash);
	}
	.toolstrip button[aria-pressed='true'],
	.overflow-note button,
	.export-btn {
		background: var(--accent);
		color: var(--accent-ink);
		border-color: var(--accent);
	}
	.zoom button:disabled {
		opacity: 0.5;
	}
	.canvas-tools select,
	.canvas-tools > button {
		background: var(--bg);
		color: var(--ink);
		border: 1px solid var(--line);
		padding: 5px 7px;
		border-radius: 6px;
		max-width: 100%;
	}
	.canvas-tools output {
		overflow-wrap: anywhere;
	}
	.sheet-host:not(.exploded) {
		display: flex;
		flex-direction: column;
		gap: 8px;
		background: var(--canvas-dots), var(--wash);
		padding: 16px;
	}
	.sheet-host :global(.sheet) {
		margin-block: auto;
		flex: none;
	}
	.preview-stage {
		background-color: var(--bg);
		padding: 0;
		border: 1px solid var(--line);
		box-shadow: var(--shadow-sheet);
		margin: auto;
		border-radius: 3px;
		touch-action: none;
	}
	.preview-stage :global(figcaption) {
		display: none;
	}
	.preview-stage :global(.schematic-surface) {
		fill: transparent;
	}
	.preview-stage.stale {
		opacity: 0.85;
		filter: none;
		border: none;
	}
	.preview-stage.active-tool,
	.preview-stage.active-tool :global([data-node-id]) {
		cursor: crosshair;
	}
	.overflow-note,
	.blank {
		padding: 0.55rem 0.75rem;
		background: var(--bg);
		color: var(--danger);
		font-weight: 600;
		justify-content: space-between;
		border-radius: 8px;
		font-size: 0.85rem;
	}
	.overflow-note button {
		padding: 5px 10px;
		border-radius: 6px;
		flex: none;
	}
	.canvas-foot {
		padding: 0.4rem 0.75rem;
		border-top: 1px solid var(--line);
	}
	.canvas-foot span {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-weight: 600;
	}
	.canvas-foot code {
		font-size: 0.75rem;
		color: var(--ink-mute);
		white-space: nowrap;
	}
	.zoom {
		margin-left: auto;
	}
	.zoom button:nth-child(2) {
		min-width: 46px;
	}
	.export-menu {
		max-height: 80dvh;
		overflow: auto;
	}
	.export-colors {
		font-size: var(--text-sm);
		padding: 0.45rem 0.75rem;
		font-weight: 500;
	}
	.export-colors summary {
		cursor: pointer;
	}
	.export-colors label {
		display: flex;
		gap: 0.65rem;
		align-items: center;
		margin-top: 0.4rem;
	}
	.export-colors input {
		padding: 0;
		width: 36px;
		cursor: pointer;
		border: 1px solid var(--line);
	}
	.export-menu a {
		font-size: var(--text-sm);
		padding: 0.45rem 0.75rem;
	}
	@media (max-width: 860px) {
		.ref {
			height: clamp(320px, 55dvh, 520px);
		}
		.editor-pane {
			height: clamp(370px, 52dvh, 540px);
		}
		.preview-pane {
			max-height: 90dvh;
		}
		.editor-pane:has(.workbench[open]) {
			height: 85dvh;
		}
		.preview-pane > .sheet-host {
			flex-basis: auto;
			min-height: 200px;
		}
		.engine-id .engine-note {
			font-size: 0.72rem;
		}
		.editor-toolbar {
			padding-inline: 7px;
			gap: 5px;
		}
		.editor-toolbar .mode-seg button {
			padding-inline: 7px;
		}
		.editor-toolbar .compile-summary {
			gap: 4px;
		}
		.mobile-parts {
			display: block;
			min-height: 34px;
			padding-inline: 6px;
			font-weight: 600;
			color: var(--accent);
			font-size: 0.82rem;
		}
		.editor-toolbar .command-name {
			position: absolute;
			clip-path: inset(100%);
		}
		.editor-toolbar .compile-summary {
			width: auto;
		}
		.draft-status {
			white-space: normal;
			flex: 1;
		}
	}
	.workbench-summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.engine-caption {
		font: 400 0.76rem var(--font-mono);
		color: var(--ink-mute);
	}
	.format-guide {
		display: grid;
		gap: 1rem;
		padding: 1rem;
		font-size: var(--text-sm);
	}
	.studio-parts {
		display: grid;
		gap: 0.2rem;
		padding-block: 0.6rem;
		border-block: 1px solid var(--line);
	}
	.studio-parts button {
		display: grid;
		grid-template-columns: minmax(5ch, auto) 1fr;
		gap: 0.6rem;
		text-align: left;
		background: none;
		border: 0;
		color: var(--ink-mute);
		border-radius: 4px;
		padding: 0.4rem;
		overflow-wrap: anywhere;
	}
	.studio-parts button:hover {
		background: var(--wash);
	}
	.studio-parts button[aria-pressed='true'] {
		background: var(--mark);
		color: var(--mark-ink);
	}
	.studio-parts code {
		min-width: 3ch;
		font-weight: 600;
	}
	.format-guide strong {
		font-size: 1.15rem;
	}
	.format-guide p {
		margin: 0;
		color: var(--ink-mute);
	}
	.mode-seg button {
		min-height: 2rem;
		font-weight: 600;
	}
	.mode-seg button[aria-checked='true'] {
		color: var(--accent-ink);
		background: var(--accent);
	}
	.editor-pane :global(.editor.compact) {
		line-height: 1.55;
	}

	@media (max-width: 860px) {
		.editor-pane:has(:global(.json-studio)),
		.editor-pane:has(:global(.ctkz-studio)) {
			height: auto;
			max-height: none;
		}
	}
</style>
