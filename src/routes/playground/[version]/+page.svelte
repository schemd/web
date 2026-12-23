<script lang="ts">
	import { partDeclaration } from '#lib/editor-operations.ts';
	let PartsLibrary = $state<typeof import('./PartsLibrary.svelte').default>();
	let partsError = $state(false);
	$effect(() => {
		if (panelShown && !sheetOpen && !PartsLibrary)
			void import('./PartsLibrary.svelte')
				.then((m) => (PartsLibrary = m.default))
				.catch(() => (partsError = true));
	});
	import JsonStudio from '#lib/components/JsonStudio.svelte';
	import { downloadBlob, exportSvg, exportSnippet } from '#lib/export-svg.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import type { SchematicSourceMap } from '@schemd/core';
	import { onMount, untrack } from 'svelte';
	import { freezeToAbsolute, moveDeclaration } from '#lib/placement-edit.ts';
	import { browser } from '$app/env';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import Board, { type PhonePane } from '#lib/continuity/Board.svelte';
	import Cables from '#lib/continuity/Cables.svelte';
	import NetStrip from '#lib/continuity/NetStrip.svelte';
	import { CABLE_MODES, cabledNets, type CableMode } from '#lib/continuity/cables.ts';
	import {
		firstNet,
		followNet,
		linesByNet,
		netMarks,
		netStyle,
		traceNets,
		type FollowOutcome,
		type RememberedNet,
		type TracedNet
	} from '#lib/continuity/nets.ts';
	import { paintNets } from '#lib/continuity/paint.ts';
	import type { ReviewRow } from '#lib/continuity/review.ts';
	import {
		draftIsStale,
		parsePlaygroundView,
		playgroundViewKey,
		serializePlaygroundView,
		type EditorMode
	} from '#lib/playground-view.ts';
	import type Outputs from './Outputs.svelte';
	import type DraftBar from './DraftBar.svelte';
	import type SheetPanelView from './SheetPanel.svelte';
	import SheetFrame from '#lib/components/SheetFrame.svelte';
	import CodeEditor, { type CodeEditorApi } from '#lib/components/CodeEditor.svelte';
	import PlotterBed from '#lib/components/PlotterBed.svelte';

	import type { ClassifiedSchematicDiagnostic } from '@schemd/core/diagnostics';
	import CircuitikzStudio from '#lib/components/CircuitikzStudio.svelte';
	import type DrawingWorkbench from './DrawingWorkbench.svelte';
	import type IdeCommandPalette from './IdeCommandPalette.svelte';
	import { pulseSvgWires } from '#lib/plotter-layers.ts';
	import {
		compileInBrowser,
		exportCspSvgInBrowser,
		formatInBrowser,
		prefetchCompiler
	} from '#lib/compile-client.ts';
	import { COMPILE_LIMITS, isRecord, parseSourceMap } from '#lib/compile-contract.ts';
	import type { PlotterEvidence } from '#lib/plotter-evidence.ts';
	import {
		decodeWorkspaceState,
		studioUrl,
		shareableWorkspaceUrl,
		WORKSPACE_OUTPUT_MODES,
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
	/** Opened from a link and not edited yet. The first edit makes it this tab's own document. */
	let fromShare = $state(
		shared !== null || initialSharedTex !== undefined || initialSharedJson !== undefined
	);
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
	let Palette = $state<typeof IdeCommandPalette>();
	/** The palette loads the first time it is asked for, then opens itself. */
	let paletteWanted = false;
	async function openPalette(): Promise<void> {
		if (paletteApi) return paletteApi.open();
		paletteWanted = true;
		try {
			Palette ??= (await import('./IdeCommandPalette.svelte')).default;
		} catch {
			paletteWanted = false;
			showNotice('Could not load the commands. Try again.');
		}
	}
	function paletteReady(api: PaletteApi | undefined): void {
		paletteApi = api;
		if (!api || !paletteWanted) return;
		paletteWanted = false;
		api.open();
	}

	function newWorkspaceId(): string {
		return typeof crypto.randomUUID === 'function'
			? crypto.randomUUID()
			: `tab_${Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) =>
					part.toString(36)
				).join('_')}`;
	}
	function initializeDraftWorkspace(): string | undefined {
		try {
			/* "Open as copy" leaves the copy in a slot of its own and names it here. */
			const copy = params.get('copy');
			const existing = isPlaygroundWorkspaceId(copy)
				? copy
				: sessionStorage.getItem(PLAYGROUND_DRAFT_SESSION_KEY);
			const id = isPlaygroundWorkspaceId(existing) ? existing : newWorkspaceId();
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

		const workspaceId = initializeDraftWorkspace();
		if (!workspaceId) {
			draftState = fromShare ? 'shared' : 'unavailable';
			opened = snapshot;
			draftReady = true;
			return;
		}
		draftWorkspaceId = workspaceId;
		const key = playgroundDraftKey(data.version, workspaceId);
		if (!key) {
			draftState = 'unavailable';
			opened = snapshot;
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
				const saved = parsePlaygroundView(localStorage.getItem(playgroundViewKey(key)));
				if (saved) {
					jsonDraft = data.capabilities.json.installed ? saved.json : undefined;
					if (saved.tex) texDraft = { tex: undefined, title: undefined, ...saved.tex };
					if (saved.editor !== 'json' || data.capabilities.json.installed)
						if (saved.editor !== 'circuitikz' || data.capabilities.circuitikz.installed)
							editorMode = saved.editor;
					bases = saved.bases;
					sourceNets = saved.nets;
					followed = saved.followed;
					chosen = saved.followed !== '';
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
			/* A shared draft is reviewed against the document it arrived beside. */
			if (jsonDraft !== undefined) bases = { json: JSON.stringify(workspace) };
			if (texDraft.tex !== undefined) bases = { circuitikz: JSON.stringify(workspace) };
		}
		opened = snapshot;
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
	/**
	 * Looking at another format is not editing in it. JSON shows the source and
	 * follows it until someone types there; CircuiTikZ cannot be written from
	 * schemd, so it is always a document of its own.
	 */
	const studio = $derived(
		editorMode === 'circuitikz' || (editorMode === 'json' && jsonDraft !== undefined)
	);
	let bases = $state<Partial<Record<'json' | 'circuitikz', string>>>({});
	const draftKind = $derived(editorMode === 'circuitikz' ? 'circuitikz' : 'json');
	const stale = $derived(studio && draftIsStale(bases[draftKind], workspace));
	$effect(() => {
		if (!draftReady || !studio) return;
		const kind = draftKind;
		untrack(() => {
			if (bases[kind] === undefined) bases = { ...bases, [kind]: JSON.stringify(workspace) };
		});
	});
	function changeMode(next: EditorMode) {
		if (next === editorMode) return;
		caretLine = -1;
		activeId = '';
		studioPreview = undefined;
		editorMode = next;
		workbenchOpen = false;
	}
	function endDraft() {
		bases = { ...bases, [draftKind]: undefined };
		if (editorMode === 'json') jsonDraft = undefined;
		studioPreview = undefined;
		changeMode('schemd');
		queueMicrotask(() => editorApi?.focus());
	}
	function applyDraft() {
		if (!studioPreview || stale || !current || result.error) return;
		applyEdit(studioPreview);
		endDraft();
		showNotice('Draft applied. Undo restores your source.');
	}
	/** Put the draft in a slot of its own and open that, leaving this tab as it is. */
	function openCopy() {
		if (!studioPreview || !current) return;
		const id = newWorkspaceId();
		const key = playgroundDraftKey(data.version, id);
		try {
			if (!key) return;
			localStorage.setItem(key, serializePlaygroundDraft({ ...workspace, ...studioPreview }));
			window.open(href('/playground/' + data.version) + '?copy=' + id, '_blank', 'noopener');
		} catch {
			showNotice('This browser cannot save a copy. Copy the source instead.');
		}
	}
	const activeWorkspace = $derived(
		studio ? { ...workspace, source: '', autoBounds: true, ...studioPreview } : workspace
	);
	/** Everything a reader can change, for telling an opened link from an edited one. */
	const snapshot = $derived(JSON.stringify([workspace, jsonDraft, texDraft]));
	let opened = $state('');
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
	let panelOpen = $state(false);
	let partQuery = $state('');
	let partFamily = $state('');
	let phonePane = $state<PhonePane>('drawing');
	/** One pane at a time below this width; parts and sheet then sit under Inspect. */
	let narrow = $state(false);
	$effect(() => {
		const query = matchMedia('(max-width: 860px)');
		const read = () => (narrow = query.matches);
		read();
		query.addEventListener('change', read);
		return () => query.removeEventListener('change', read);
	});
	const panelShown = $derived(panelOpen || (narrow && phonePane === 'inspect'));
	let SheetPanel = $state<typeof SheetPanelView>();
	$effect(() => {
		if (panelShown && sheetOpen && !SheetPanel)
			void import('./SheetPanel.svelte').then((module) => (SheetPanel = module.default));
	});
	let outputsOpen = $state(false);
	let maximized = $state(false);
	function togglePanel(sheet: boolean) {
		panelOpen = !(panelOpen && sheetOpen === sheet);
		sheetOpen = sheet;
	}

	interface CompileState {
		/** Drawn from a draft rather than from the source. */
		draft?: boolean;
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
					': ' +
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
		const draft = studio;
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
						draft,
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
					result = {
						svg: '',
						draft,
						input: JSON.stringify(payload),
						failure: analysis,
						error: failure
					};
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

	/* ---------- The address bar ----------
	 * Sharing is explicit: Copy link makes the address, and the drawing is never
	 * written into this one. An opened link stays as it arrived so a reload shows
	 * the same document, until the first edit makes the document this tab's own.
	 */
	$effect(() => {
		if (!browser || !draftReady) return;
		const settings = { engine: engine === 'typescript' ? '' : engine, compare };
		const own = !fromShare;
		const timer = setTimeout(() => {
			const url = new URL(location.href);
			if (own) {
				for (const key of WORKSPACE_QUERY_KEYS) url.searchParams.delete(key);
				url.searchParams.delete('copy');
			}
			for (const [key, value] of Object.entries(settings))
				if (value) url.searchParams.set(key, value);
				else url.searchParams.delete(key);
			if (url.href !== location.href) replaceState(url, page.state);
		}, 100);
		return () => clearTimeout(timer);
	});
	$effect(() => {
		if (!draftReady || !fromShare || snapshot === opened) return;
		/* A fresh slot, so an unrelated draft from before the link is untouched. */
		try {
			const id = newWorkspaceId();
			sessionStorage.setItem(PLAYGROUND_DRAFT_SESSION_KEY, id);
			draftWorkspaceId = id;
		} catch {
			draftState = 'unavailable';
		}
		fromShare = false;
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
			localStorage.setItem(key, serializePlaygroundDraft(workspace));
			localStorage.setItem(
				playgroundViewKey(key),
				serializePlaygroundView({
					editor: editorMode,
					json: jsonDraft,
					tex: texDraft,
					bases,
					followed: chosen ? followed : '',
					nets: sourceNets
				})
			);
			draftState = 'saved';
		} catch {
			draftState = 'unavailable';
		}
	}

	$effect(() => {
		if (!browser || !draftReady || fromShare) return;
		/* Read the complete snapshot synchronously so every field is tracked. */
		void [snapshot, editorMode, bases, followed, chosen, sourceNets, draftStorageKey];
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
		followed = '';
		chosen = false;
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
		const target = studio && activeId ? { node: activeId } : lineTarget(caretLine);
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
		hoveredNet = mappedLine === undefined ? '' : netAtLine(mappedLine + 1);
	}

	function onPreviewLeave(): void {
		hoveredPin = '';
		hoveredNet = '';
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
	const inspecting = $derived(outputsOpen || phonePane === 'outputs');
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
	/* ---------- Following one net ---------- */
	let cableMode = $state<CableMode>('focus');
	const MODE_LABELS: Record<CableMode, string> = {
		focus: 'Focus',
		continuity: 'Continuity',
		clean: 'Clean'
	};
	const MODE_HINTS: Record<CableMode, string> = {
		focus: 'A path for the net you follow',
		continuity: 'A path for every net',
		clean: 'No paths, and the colours you wrote'
	};
	let board = $state<HTMLElement>();
	/** Nets of the source itself. A draft is matched against these but never replaces them. */
	let sourceNets = $state.raw<readonly RememberedNet[]>([]);
	let nets = $state.raw<readonly TracedNet[]>([]);
	let followed = $state('');
	let hoveredNet = $state('');
	/** False while the page picked the net, so a new drawing may pick another. */
	let chosen = $state(false);
	let lost = $state.raw<Exclude<FollowOutcome, { state: 'kept' }>>();
	$effect(() => {
		const { analysis, draft } = result;
		if (analysis) untrack(() => retrace(analysis.netlist, Boolean(draft)));
	});
	function retrace(netlist: Parameters<typeof traceNets>[0], draft: boolean) {
		const before = sourceNets;
		const next = traceNets(netlist, before);
		nets = next;
		if (!draft) sourceNets = next;
		const outcome = followed ? followNet(followed, before, next) : undefined;
		if (!chosen) {
			lost = undefined;
			if (outcome?.state !== 'kept') followed = firstNet(next)?.key ?? '';
		} else if (outcome) lost = outcome.state === 'kept' ? undefined : outcome;
		else if (next.some((item) => item.key === followed)) lost = undefined;
	}
	function follow(key: string) {
		followed = key;
		chosen = true;
		lost = undefined;
	}
	function showNetInSource() {
		const line = net && sourceLines.get(net.key)?.[0];
		if (line === undefined) return;
		if (editorMode === 'schemd') editorApi?.focusLine(line);
		phonePane = 'source';
	}
	/* 100% shows the whole sheet, however the panes are sized. */
	let hostWidth = $state(0);
	let hostHeight = $state(0);
	const fitWidth = $derived.by(() => {
		const sheet = result.sheet;
		if (!sheet || !hostWidth || !hostHeight) return 0;
		return Math.max(
			160,
			Math.min(hostWidth - 28, ((hostHeight - 30) * sheet.width) / sheet.height)
		);
	});
	const net = $derived(lost ? undefined : nets.find((item) => item.key === followed));
	const netAtLine = (line: number) => nets.find((item) => item.lines.includes(line))?.key ?? '';

	let jsonText = $state('');
	const sourceLines = $derived(
		editorMode === 'circuitikz'
			? new Map<string, number[]>()
			: linesByNet(editorMode === 'json' ? jsonText : source, nets)
	);
	const sourceMarks = $derived(netMarks(sourceLines, nets, [followed, hoveredNet]));
	const netInSource = (line: number | undefined) =>
		line === undefined
			? ''
			: (nets.find((item) => sourceLines.get(item.key)?.includes(line))?.key ?? '');
	function followLine(line: number) {
		const key = netInSource(line);
		if (key) follow(key);
	}
	let outputLines = $state.raw<Record<string, Map<string, number[]>>>({});
	const cableLines = $derived({ source: sourceLines, ...outputLines });
	const shownNets = $derived(
		cabledNets(
			cableMode,
			nets.map((item) => item.key),
			net?.key ?? '',
			hoveredNet
		)
	);
	const activeNets = $derived([net?.key, hoveredNet].filter((key): key is string => Boolean(key)));

	$effect(() => {
		const svg = previewHost?.querySelector('svg');
		void canvasSvg;
		if (!svg || !result.evidence || result.error) return;
		return paintNets(svg, nets, shownNets, activeNets, result.evidence.wires);
	});

	function selectNet(event: PointerEvent, point: { x: number; y: number }) {
		const pin = nearestPin(point);
		const id = nodeAt(event)?.getAttribute('data-node-id');
		const junction = result.analysis?.netlist.nodes.find(
			(n) => n.id === id && n.kind === 'junction'
		);
		const wire = Number(
			(event.target as Element)?.closest('[data-wire-source]')?.getAttribute('data-source-line')
		);
		const key = nets.find((item) =>
			pin
				? item.pins.includes(pin.id)
				: junction
					? item.pins.some((name) => name.startsWith(junction.id + '.'))
					: item.lines.includes(wire)
		)?.key;
		if (key) follow(key);
	}

	/* ---------- What a draft would change ---------- */
	let ReviewBar = $state<typeof DraftBar>();
	let OutputPanes = $state<typeof Outputs>();
	$effect(() => {
		if (studio && !ReviewBar)
			void import('./DraftBar.svelte').then((module) => (ReviewBar = module.default));
	});
	$effect(() => {
		if ((outputsOpen || phonePane === 'outputs') && !OutputPanes)
			void import('./Outputs.svelte').then((module) => (OutputPanes = module.default));
	});
	/** The source's own drawing, kept so a draft can be compared with it. */
	let sourceSide = $state.raw<{
		input: string;
		analysis: NonNullable<CompileState['analysis']>;
	}>();
	$effect(() => {
		if (!result.draft && result.analysis && result.input)
			sourceSide = { input: result.input, analysis: result.analysis };
	});
	let review = $state.raw<readonly ReviewRow[]>();
	$effect(() => {
		review = undefined;
		if (!studio || !current || !result.analysis) return;
		const after = { settings: activeWorkspace, analysis: result.analysis };
		const settings = workspace;
		const input = JSON.stringify(settings);
		const known = sourceSide?.input === input ? sourceSide.analysis : undefined;
		let live = true;
		void (async () => {
			const compiled = known ? undefined : await compileInBrowser(settings);
			const analysis = known ?? (compiled?.ok ? compiled.analysis : undefined);
			if (!live || !analysis) return;
			const { reviewDocuments } = await import('#lib/continuity/review.ts');
			if (live) review = reviewDocuments({ settings, analysis }, after);
		})();
		return () => (live = false);
	});

	/** The last drawing that compiled, so outputs outlive a typing mistake. */
	let good = $state.raw<{ workspace: typeof workspace; svg: string }>();
	$effect(() => {
		if (current && result.svg && !result.error)
			good = { workspace: activeWorkspace, svg: result.svg };
	});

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
			!(event.target as Element)?.closest('.pane.source > .editor') ||
			!(/\\begin\s*\{circuitikz\}/.test(text) || /^\s*\{[\s\S]*"components"\s*:/.test(text))
		)
			return;
		event.preventDefault();
		importIntoWorkbench(text);
	}

	function dragImport(event: DragEvent) {
		if (studio) return;
		if (
			(event.target as Element)?.closest('.pane.source > .editor') &&
			event.dataTransfer?.types.includes('Files')
		)
			event.preventDefault();
	}
	async function dropImport(event: DragEvent) {
		if (studio) return;
		const file = event.dataTransfer?.files[0];
		if (!file || !(event.target as Element)?.closest('.pane.source > .editor')) return;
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
			drag ||
			event.button !== 0 ||
			result.error ||
			result.input !== JSON.stringify(activeWorkspace)
		)
			return;
		if (!studio && startCanvasTool(event)) return;
		const group = nodeAt(event);
		const id = group?.getAttribute('data-node-id');
		const rawLine = group?.getAttribute('data-source-line');
		const start = viewBoxPoint(event);
		if (!start) return;
		if (!group || !id || !rawLine) {
			activeId = '';
			selectNet(event, start);
			return;
		}
		if (studio) {
			/* A draft is edited as text. The drawing only points at its parts. */
			activeId = id;
			return;
		}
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
				? jsonText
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
	const fenceFor = (state: typeof workspace) =>
		'```schemd' +
		(state.autoBounds ? ' bounds="auto"' : ' bounds="' + state.width + 'x' + state.height + '"') +
		' title="' +
		(state.title.replace(/["\r\n]/g, '').trim() || 'Playground schematic') +
		'"' +
		(state.labels === 'both' ? '' : ' labels="' + state.labels + '"') +
		(state.standard === 'ieee' ? '' : ' standard="' + state.standard + '"') +
		'\n' +
		state.source +
		'\n```';
	const fenceMarkdown = $derived(fenceFor(activeWorkspace));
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
				label: 'Show only the drawing',
				detail: 'Hide the source and the outputs',
				run: () => {
					maximized = true;
					phonePane = 'drawing';
				}
			},
			{
				id: 'outputs',
				label: outputsOpen ? 'Hide outputs' : 'Show outputs',
				detail: 'JSON, SVG source, Markdown fence, nets and checks',
				run: () => {
					maximized = false;
					outputsOpen = !outputsOpen;
					phonePane = 'outputs';
				}
			},
			...CABLE_MODES.map((id) => ({
				id: 'mode-' + id,
				label: 'Net paths: ' + MODE_LABELS[id],
				detail: MODE_HINTS[id],
				run: () => {
					cableMode = id;
				}
			})),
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
				label: panelOpen ? 'Hide parts' : 'Show parts',
				detail: 'Search every part and its pins',
				run: () => {
					togglePanel(false);
					phonePane = 'inspect';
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
				detail: `${entry.family}: ${entry.pins.join(', ') || 'no pins'}`,
				run: () => insertKind(entry)
			})),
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
					'outputs',
					'mode-focus',
					'mode-continuity',
					'mode-clean',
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
		/* Once loaded, the palette answers its own shortcut. */
		if (
			!paletteApi &&
			(event.key === 'F1' ||
				((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'p'))
		) {
			event.preventDefault();
			void openPalette();
			return;
		}
		if (event.key === 'Escape' && !event.defaultPrevented) {
			if (panelOpen && document.activeElement?.closest('#parts-panel')) {
				panelOpen = false;
				document.getElementById(sheetOpen ? 'sheet-toggle' : 'parts-toggle')?.focus();
			} else if (maximized) maximized = false;
		}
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

<h1 class="visually-hidden">{t('Playground')}</h1>
<Board bind:root={board} bind:pane={phonePane} bind:outputsOpen mode={cableMode} {maximized}>
	{#snippet sourcePane()}
		<div class="editor-toolbar">
			<div class="seg mode-seg" role="radiogroup" aria-label={t('Source mode')}>
				{#each formats as format (format)}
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
			<button
				type="button"
				class="command-trigger"
				onclick={() => void openPalette()}
				aria-keyshortcuts="F1 Meta+Shift+P Control+Shift+P"
				title={t('Playground commands (F1 or Command/Control Shift P)')}
			>
				<span class="command-name">{t('Commands')}</span> <kbd>{t('F1')}</kbd>
				<span class="visually-hidden">{t(', opens the playground command palette')}</span>
			</button>
		</div>
		{#if studio && ReviewBar}
			<ReviewBar
				rows={review}
				{stale}
				ready={current && !!studioPreview && !!result.svg && !result.error}
				onapply={applyDraft}
				oncancel={endDraft}
				oncopy={openCopy}
				onreview={() => (bases = { ...bases, [draftKind]: JSON.stringify(workspace) })}
			/>
		{/if}
		{#if editorMode === 'json'}
			<JsonStudio
				bind:draft={jsonDraft}
				bind:text={jsonText}
				seed={workspace}
				version={data.capabilities.json.installedVersion ?? ''}
				onpreview={(patch) => (studioPreview = patch)}
				lineNets={sourceMarks}
				ontrace={(line) => (hoveredNet = netInSource(line))}
				onpick={followLine}
			/>
		{:else if editorMode === 'circuitikz' && data.capabilities.circuitikz.installed}
			<CircuitikzStudio
				embedded
				coreVersion={data.version}
				draft={texDraft}
				onDraft={(draft) => (texDraft = draft)}
				onPreview={(preview) => {
					studioPreview = preview ? { ...preview, standard: 'ieee', autoBounds: true } : undefined;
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
				lineNets={sourceMarks}
				ontrace={(line) => (hoveredNet = netInSource(line))}
				onpick={followLine}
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
							{issue.line ? t('Line {0}', [issue.line]) + ': ' : ''}{issue.message}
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
		<div class="source-foot">
			<EnginePicker
				bind:engine
				bind:compare
				version={data.engineVersion}
				ready={current && !!result.svg && !compiling}
				workspace={activeWorkspace}
				colors={exportColors}
				{report}
			/>
			{#if !studio}<details class="workbench" bind:open={workbenchOpen}>
					<summary class="workbench-summary">{t('Compare and import')}</summary>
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
				</details>{:else}<p class="source-links">
					<a href={href('/packages/' + editorMode + '#pkg-api')}>{t('API reference')}</a>
					{#if editorMode === 'circuitikz'}<a href={href('/packages/circuitikz#pkg-subset')}>
							{t('Supported subset')}
						</a>{/if}
					<a href={href('/packages/pipeline?pkg=' + editorMode)}>{t('Try in pipeline')}</a>
				</p>{/if}
		</div>
	{/snippet}

	{#snippet strip()}
		{#if nets.length}
			<NetStrip {nets} followed={net?.key ?? ''} bind:hovered={hoveredNet} onfollow={follow} />
		{/if}
	{/snippet}

	{#snippet drawing()}
		<div class="drawing-toolbar">
			<div class="tool-group panel-toggles">
				{#if editorMode === 'schemd'}
					<button
						type="button"
						id="parts-toggle"
						aria-expanded={panelShown && !sheetOpen}
						aria-controls="parts-panel"
						onclick={() => togglePanel(false)}
					>
						{t('Parts')}
					</button>
				{/if}
				{#if !studio}
					<button
						type="button"
						id="sheet-toggle"
						aria-expanded={panelShown && sheetOpen}
						aria-controls="parts-panel"
						onclick={() => togglePanel(true)}
					>
						{t('Sheet')}
					</button>
				{/if}
			</div>
			{#if !studio}
				<div class="tool-group toolstrip" role="group" aria-label={t('Drawing controls')}>
					{#each tools as tool (tool.id)}
						<button
							type="button"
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
			{/if}
			<div class="seg cable-modes" role="radiogroup" aria-label={t('Net paths')}>
				{#each CABLE_MODES as id (id)}
					<button
						type="button"
						role="radio"
						aria-checked={cableMode === id}
						title={t(MODE_HINTS[id])}
						onclick={() => (cableMode = id)}
					>
						{t(MODE_LABELS[id])}
					</button>
				{/each}
			</div>
			<button
				type="button"
				class="maximize"
				aria-pressed={maximized}
				onclick={() => (maximized = !maximized)}
			>
				{maximized ? t('Restore') : t('Maximize')}
			</button>
		</div>

		<div
			class="sheet-host"
			class:exploded={explodedPreview && !result.error}
			bind:clientWidth={hostWidth}
			bind:clientHeight={hostHeight}
		>
			{#if studio && !studioPreview}
				<p class="blank">{t('The drawing appears when the source is valid.')}</p>
			{:else}
				{#if result.error && !result.failure?.ghost}
					<p class="blank">{t('Fix the highlighted source to see the drawing.')}</p>
				{/if}
				{#if result.failure?.ghost}<div class="overflow-note">
						{t('Dashed outline shows the declared sheet.')}<button
							type="button"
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
								class:quiet-ink={cableMode !== 'clean'}
								class:preview-geometry={geometryOverlay}
								style:width={fitWidth ? fitWidth * zoom + 'px' : zoom * 100 + '%'}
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
								<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiled @schemd/core SVG output -->
								{@html canvasSvg}
							</div>
						{/key}
					</SheetFrame>
				{/if}
			{/if}
		</div>
		{#if dragNote}
			<p class="drag-note" aria-live="polite">{t(dragNote)}</p>
		{/if}

		<div class="drawing-foot">
			<div
				class="net-bar"
				class:wide={lost !== undefined || (!studio && (canvasTool !== 'move' || !!selected))}
				style={net ? netStyle(net) : undefined}
			>
				{#if canvasTool === 'wire' && !studio && result.analysis}
					{#each ['from', 'to'] as end (end)}<select
							aria-label={end}
							value={end === 'from' ? fromPort : toPort}
							onchange={(e) => {
								if (end === 'from') fromPort = e.currentTarget.value;
								else toPort = e.currentTarget.value;
							}}
						>
							<option value="">{end}</option>{#each result.analysis.pins as pin (pin.id)}<option>
									{pin.id}
								</option>{/each}
						</select>{/each}
					<button
						type="button"
						disabled={!current || !fromPort || !toPort || fromPort === toPort}
						onclick={() => connect(fromPort, toPort)}
					>
						{t('Connect')}
					</button>
				{:else if canvasTool === 'resize' && !studio}<span>
						{autoBounds
							? t('Use fixed bounds to resize the sheet.')
							: t('Drag the right or bottom edge. Double-click for automatic bounds.')}
					</span>
				{:else if canvasTool === 'move' && !studio && selected && selectedSchema}
					<code>{selected.id}</code>
					{#each selectedSchema.options.filter((o) => ['orientation', 'type', 'standard', 'core', 'dots', 'labels', 'label-pos'].includes(o.name) && o.values.length) as option (option.name)}
						<select
							aria-label={option.name}
							value=""
							onchange={(e) => {
								void patchOption(option.name, e.currentTarget.value);
								e.currentTarget.value = '';
							}}
						>
							<option value="">{option.name}</option>{#each option.values as v (v)}<option>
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
						<option value="">{t('Colour')}</option>{#each data.colors as c (c)}<option>
								{c}
							</option>{/each}
					</select>
				{:else if lost}
					<p role="status">
						{lost.state === 'gone'
							? t('The net you followed is no longer in the drawing.')
							: lost.state === 'split'
								? t('The net you followed is now separate nets. Choose one:')
								: t('The net you followed joined another. Follow the joined net:')}
					</p>
					{#if lost.state !== 'gone'}
						{#each lost.choices as choice (choice.key)}
							<button type="button" style={netStyle(choice)} onclick={() => follow(choice.key)}>
								<i class="swatch"></i>{choice.name}
							</button>
						{/each}
					{/if}
					<button type="button" onclick={() => follow('')}>{t('Stop following')}</button>
				{:else}
					{#if canvasTool === 'probe' && !studio}
						<select
							aria-label={t('Electrical net')}
							value={net?.key ?? ''}
							onchange={(event) => follow(event.currentTarget.value)}
						>
							<option value="">—</option>
							{#each nets as item (item.key)}<option value={item.key}>{item.name}</option>{/each}
						</select>
					{/if}
					{#if net}
						<i class="swatch"></i><strong>{net.name}</strong>
						<output title={net.pins.join(', ')}>{net.pins.join(', ')}</output>
						{#if sourceLines.has(net.key)}
							<button type="button" onclick={showNetInSource}>{t('Show in source')}</button>
						{/if}
					{:else}
						<span>{t('Choose a net or a wire to follow it through every pane.')}</span>
					{/if}
				{/if}
			</div>
			<div class="canvas-foot">
				<div class="plotter-actions" role="group" aria-label={t('Plotter controls')}>
					<button
						type="button"
						aria-pressed={geometryOverlay}
						onclick={() => (geometryOverlay = !geometryOverlay)}
					>
						{t('Geometry')}
					</button>
					<button
						type="button"
						aria-pressed={explodedPreview}
						onclick={() => (explodedPreview = !explodedPreview)}
					>
						{t('Explode')}
					</button>
					<button type="button" onclick={pulsePreview}>{t('Pulse')}</button>
				</div>
				{#if !explodedPreview}
					<div class="zoom">
						<button
							type="button"
							aria-label={t('Zoom out')}
							disabled={zoom <= 0.5}
							onclick={() => (zoom -= 0.25)}
						>
							−
						</button><button type="button" onclick={() => (zoom = 1)}>
							{Math.round(zoom * 100)}%
						</button><button
							type="button"
							aria-label={t('Zoom in')}
							disabled={zoom >= 4}
							onclick={() => (zoom += 0.25)}
						>
							+
						</button>
					</div>
				{/if}
			</div>
		</div>
	{/snippet}

	{#snippet panel()}
		{#if panelShown && !studio}
			<aside id="parts-panel" class="panel" aria-label={sheetOpen ? t('Sheet') : t('Parts')}>
				<header>
					{#if narrow}
						<div class="seg" role="group" aria-label={t('Parts and sheet')}>
							<button type="button" aria-pressed={!sheetOpen} onclick={() => (sheetOpen = false)}>
								{t('Parts')}
							</button>
							<button type="button" aria-pressed={sheetOpen} onclick={() => (sheetOpen = true)}>
								{t('Sheet')}
							</button>
						</div>
					{:else}
						<strong>{sheetOpen ? t('Sheet') : t('Parts')}</strong>
						<button type="button" onclick={() => togglePanel(sheetOpen)}>{t('Close')}</button>
					{/if}
				</header>
				{#if sheetOpen && SheetPanel}
					<SheetPanel
						bind:title
						bind:width={boundsWidth}
						bind:height={boundsHeight}
						bind:standard
						bind:labels
						bind:mode
						modes={MODES}
						{autoBounds}
						sheet={result.sheet}
						colors={data.colors}
						placements={result.placements ?? []}
						onauto={() => applyEdit({ autoBounds: !autoBounds })}
						onpin={pinPlacement}
						onpinall={freezePlacements}
					/>
				{:else if !sheetOpen && PartsLibrary}
					<PartsLibrary
						{data}
						insert={insertKind}
						bind:query={partQuery}
						bind:family={partFamily}
					/>
				{:else if partsError}<p role="alert">
						{t('Could not load parts. Reopen to retry.')}
					</p>{/if}
			</aside>
		{/if}
	{/snippet}

	{#snippet outputs()}
		{#if OutputPanes && good && (outputsOpen || phonePane === 'outputs')}
			<OutputPanes
				workspace={good.workspace}
				svg={good.svg}
				fence={fenceFor(good.workspace)}
				{nets}
				followed={net?.key ?? ''}
				bind:hovered={hoveredNet}
				onfollow={follow}
				older={!!result.error}
				json={data.capabilities.json.installed}
				bind:lines={outputLines}
			>
				{#snippet checks()}{@render drawingChecks()}{/snippet}
			</OutputPanes>
		{:else if phonePane === 'outputs'}
			<p class="blank">{t('Outputs appear when the source compiles.')}</p>
		{/if}
	{/snippet}

	{#snippet cables()}
		{#if board && !maximized && !narrow}
			<Cables root={board} {nets} shown={shownNets} active={activeNets} lines={cableLines} />
		{/if}
	{/snippet}

	{#snippet status()}
		<button
			type="button"
			class="status-action outputs-toggle"
			aria-expanded={outputsOpen}
			onclick={() => {
				outputsOpen = !outputsOpen;
				maximized = false;
			}}
		>
			{outputsOpen ? t('Hide outputs') : t('Show outputs')}
		</button>
		<dl class="title-cells">
			{#each titleBlock as cell (cell.label)}
				<div data-tone={cell.tone}>
					<dt>{t(cell.label)}</dt>
					<dd>{t(cell.value)}</dd>
				</div>
			{/each}
		</dl>
		<div class="status-extra">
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
		</div>
	{/snippet}
</Board>

{#snippet drawingChecks()}
	{#if result.analysis}
		{@const problems = result.analysis.diagnostics}
		{@const overlaps = result.analysis.labelOverlaps.length}
		<p>
			{t(
				'The compiler read every line, placed each part and connected each wire to a named pin. It does not simulate the circuit or check its ratings.'
			)}
		</p>
		<ul>
			{#if problems.length}
				{#each problems as issue, index (index)}
					<li>{t(issue.severity)}: {issue.message}</li>
				{/each}
			{:else}
				<li>{t('No compiler warnings.')}</li>
			{/if}
			<li>
				{overlaps ? t('{0} labels overlap.', [overlaps]) : t('No labels overlap.')}
			</li>
			<li>
				{t('Routing attempts')}: {result.evidence?.attempts ?? 0}, {t('Rerouted wires')}: {result
					.evidence?.rippedUp.length ?? 0}, {t('Wire bridges')}: {result.evidence?.wires.reduce(
					(sum, wire) => sum + (wire.d.match(/ A /g)?.length ?? 0),
					0
				) ?? 0}
			</li>
			<li>
				{t('SVG size')}: {result.metrics?.svgBytes} B{#if gzipBytes !== undefined}, gzip {gzipBytes}
					B{/if}
			</li>
		</ul>
		<fieldset class="overlays">
			<legend>{t('Show on the drawing')}</legend>
			<label>
				<input type="checkbox" bind:checked={routingLayer} />
				{t('Show routing congestion and clearance')}
			</label>
			<label>
				<input type="checkbox" bind:checked={showFloating} />
				{t('Highlight unconnected pins')}
			</label>
			<label>
				<input type="checkbox" bind:checked={collisions} />
				{t('Show label collisions')} ({overlaps})
			</label>
		</fieldset>
	{:else}
		<p>{t('Checks appear when the source compiles.')}</p>
	{/if}
{/snippet}

{#if Palette}<Palette commands={ideCommands} onready={paletteReady} />{/if}
<p class="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
	{t(compileAnnouncement)}
</p>
<div class="workspace-notice" aria-live="polite" aria-atomic="true">{t(notice)}</div>

<style>
	.editor-toolbar,
	.drawing-toolbar,
	.canvas-foot,
	.net-bar {
		flex: none;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 4px 8px;
		min-block-size: 40px;
	}
	.command-trigger {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin-inline-start: auto;
		min-block-size: 32px;
		padding: 2px 8px;
		border-radius: 4px;
		color: var(--ink-mute);
		font-size: 0.8125rem;
	}
	.command-trigger:hover {
		background: var(--line);
		color: var(--ink);
	}
	/* Truth in labelling: the preview is always the installed engine's output,
	   even when the address names a historical version. */
	.engine-note {
		padding: 1px 8px;
		border-radius: 4px;
		background: var(--warn-bg);
		font-size: 0.8125rem;
		cursor: help;
	}
	.seg button {
		min-block-size: 30px;
		padding: 2px 9px;
		font-size: 0.8125rem;
		font-weight: 600;
	}
	.seg button:is([aria-checked='true'], [aria-pressed='true']) {
		background: var(--accent);
		color: var(--accent-ink);
	}
	:global(.board .source > .editor),
	:global(.board .source > .json-studio),
	:global(.board .source > .ctkz-studio) {
		flex: 1 1 0;
		min-block-size: 0;
		block-size: auto;
	}
	:global(.board .source > :is(.json-studio, .ctkz-studio)) {
		overflow: auto;
	}
	.source-links {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		padding: 8px 12px;
		font-size: 0.8125rem;
	}
	.undo {
		flex: none;
		min-block-size: 32px;
		margin: 6px 8px;
		border-radius: 4px;
		background: var(--mark);
		color: var(--mark-ink);
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.diagnostic-panel {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 8px;
		max-block-size: 30dvh;
		overflow: auto;
		padding: 8px 12px;
		background: color-mix(in srgb, var(--danger) 9%, var(--bg-raised));
		font-size: 0.8125rem;
	}
	.diagnostic-panel p {
		flex: 1 1 100%;
		min-inline-size: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}
	.diagnostic-panel button {
		min-block-size: 30px;
		padding: 3px 9px;
		border-radius: 4px;
		background: var(--bg);
		color: var(--danger);
		font-size: 0.8125rem;
		font-weight: 600;
	}
	.diagnostic-panel button:hover {
		background: var(--danger);
		color: var(--bg);
	}
	.diagnostic-severity {
		font-weight: 700;
		color: var(--danger);
	}
	.source-foot {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		max-block-size: 60%;
		overflow: auto;
	}
	.source-foot > :global(.compiler-row) {
		flex: 1;
		flex-wrap: nowrap;
		border: 0;
		padding-inline: 8px;
		white-space: nowrap;
	}
	.workbench {
		padding: 8px 12px;
		font-size: 0.8125rem;
	}
	.workbench[open] {
		flex: 1 0 100%;
		min-inline-size: 0;
	}
	.workbench-summary {
		cursor: pointer;
		font-weight: 600;
	}

	.tool-group {
		display: flex;
		gap: 2px;
	}
	.drawing-toolbar button,
	.canvas-foot button,
	.net-bar button {
		min-block-size: 32px;
		padding: 2px 9px;
		border-radius: 4px;
		font-size: 0.8125rem;
		font-weight: 600;
	}
	.drawing-toolbar button:hover,
	.canvas-foot button:hover:not(:disabled),
	.net-bar button:hover:not(:disabled) {
		background: var(--line);
	}
	.toolstrip button {
		display: grid;
		place-items: center;
		min-inline-size: 32px;
		padding: 0;
		color: var(--ink-mute);
	}
	.drawing-toolbar button:is([aria-pressed='true'], [aria-expanded='true'], [aria-checked='true']),
	.canvas-foot button[aria-pressed='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.cable-modes {
		margin-inline-start: auto;
	}

	.net-bar {
		overflow: hidden;
		font-size: 0.8125rem;
		white-space: nowrap;
	}
	.net-bar p {
		margin: 0;
		white-space: normal;
	}
	.net-bar output {
		flex: 1;
		min-inline-size: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font-family: var(--font-mono);
		color: var(--ink-mute);
	}
	.net-bar select {
		min-inline-size: 0;
		min-block-size: 32px;
		padding: 2px 6px;
		border: 1px solid var(--line-strong);
		border-radius: 4px;
		background: var(--bg);
		color: var(--ink);
	}
	.net-bar button {
		flex: none;
	}
	.swatch {
		display: inline-block;
		flex: none;
		inline-size: 22px;
		block-size: 8px;
		margin-inline-end: 4px;
		border-radius: 1px;
		background: var(--net);
	}
	.drawing-foot {
		flex: none;
		display: flex;
		flex-wrap: wrap;
	}
	.drawing-foot .net-bar {
		flex: 1;
		min-inline-size: 0;
	}
	.drawing-foot .net-bar.wide {
		flex: 1 0 100%;
		flex-wrap: wrap;
		padding-block-end: 0;
	}
	.canvas-foot {
		margin-inline-start: auto;
		color: var(--ink-mute);
	}
	.plotter-actions,
	.zoom {
		display: flex;
		gap: 2px;
	}
	.zoom button:nth-child(2) {
		min-inline-size: 50px;
	}
	button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.sheet-host {
		flex: 1;
		min-block-size: 0;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 14px;
		background: var(--bg);
	}
	.sheet-host.exploded {
		display: block;
	}
	.sheet-host :global(.sheet) {
		margin-block: auto;
		flex: none;
	}
	.preview-stage {
		--schematic-surface: transparent;
		margin: auto;
		padding: 0;
		overflow: visible;
		border: 0;
		background-color: var(--bg);
		box-shadow: none;
		touch-action: none;
	}
	.preview-stage :global(:is(.schematic-grid, figcaption)) {
		display: none;
	}
	.preview-stage :global(.schematic-surface) {
		fill: transparent;
	}
	.preview-stage :global([data-node-id]) {
		cursor: grab;
	}
	.preview-stage.is-dragging,
	.preview-stage.is-dragging :global([data-node-id]) {
		cursor: grabbing;
	}
	.preview-stage.active-tool,
	.preview-stage.active-tool :global([data-node-id]) {
		cursor: crosshair;
	}
	.preview-stage.stale {
		opacity: 0.85;
	}
	.preview-geometry {
		--rule: color-mix(in srgb, var(--line) 60%, transparent);
		background-image:
			linear-gradient(to right, var(--rule) 1px, transparent 1px),
			linear-gradient(to bottom, var(--rule) 1px, transparent 1px),
			linear-gradient(to right, var(--line) 1px, transparent 1px),
			linear-gradient(to bottom, var(--line) 1px, transparent 1px);
		background-size:
			20px 20px,
			20px 20px,
			100px 100px,
			100px 100px;
	}
	.overflow-note,
	.blank {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin: 0;
		padding: 8px 12px;
		border-radius: 4px;
		background: var(--warn-bg);
		font-size: 0.875rem;
		font-weight: 600;
	}
	.overflow-note button {
		flex: none;
		min-block-size: 30px;
		padding: 3px 10px;
		border-radius: 4px;
		background: var(--accent);
		color: var(--accent-ink);
	}
	.drag-note {
		margin: 0;
		padding: 4px 12px;
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}

	.panel {
		position: absolute;
		inset-block: 48px 92px;
		inset-inline-start: 8px;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		grid-template-columns: minmax(0, 1fr);
		inline-size: min(300px, calc(100% - 16px));
		overflow: hidden;
		border-radius: 6px;
		background: var(--bg-raised);
		box-shadow:
			0 0 0 1px var(--line),
			var(--shadow-overlay);
		font-size: var(--text-sm);
	}
	.panel header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 6px 8px 6px 14px;
	}
	.panel header > button {
		min-block-size: 30px;
		padding: 2px 9px;
		border-radius: 4px;
		font-size: 0.8125rem;
		font-weight: 600;
	}
	.panel header > button:hover {
		background: var(--wash);
	}
	.overlays {
		display: grid;
		gap: 6px;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.overlays legend {
		margin-block-end: 6px;
		font-weight: 600;
	}

	.title-cells {
		display: flex;
		gap: var(--space-4);
		min-inline-size: 0;
		margin: 0;
		overflow: hidden;
	}
	.title-cells div {
		display: flex;
		gap: var(--space-1);
		white-space: nowrap;
	}
	.title-cells dt {
		color: var(--ink-mute);
	}
	.title-cells dd {
		margin: 0;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.title-cells [data-tone='danger'] dd {
		color: var(--danger);
	}
	.title-cells [data-tone='ok'] dd {
		color: var(--ok);
	}
	.status-extra {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-inline-start: auto;
		flex: none;
	}
	.status-action {
		flex: none;
		min-block-size: 32px;
		padding: 2px 11px;
		border-radius: 4px;
		background: var(--bg-panel);
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.status-action:hover:not(:disabled) {
		background: var(--bg);
	}
	.export-btn {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.export-btn:hover:not(:disabled) {
		background: var(--ink);
		color: var(--bg);
	}
	.draft-status {
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}
	.draft-status[data-state='unavailable'] {
		color: var(--danger);
	}

	.export-menu {
		inset: auto var(--space-4) calc(var(--statusbar-h) + var(--space-2)) auto;
		margin: 0;
		min-inline-size: 13rem;
		max-block-size: 80dvh;
		overflow: auto;
		padding: var(--space-2);
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		box-shadow: var(--shadow-overlay);
	}
	.export-menu:popover-open {
		display: grid;
	}
	.export-menu :is(button, a),
	.export-colors {
		padding: 0.45rem 0.75rem;
		border-radius: 4px;
		text-align: start;
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.export-menu button:hover:not(:disabled) {
		background: var(--wash);
	}
	.export-colors summary {
		cursor: pointer;
	}
	.export-colors label {
		display: flex;
		gap: 0.65rem;
		align-items: center;
		margin-block-start: 0.4rem;
	}
	.export-colors input {
		inline-size: 36px;
		padding: 0;
		border: 1px solid var(--line);
		cursor: pointer;
	}
	.workspace-notice {
		position: fixed;
		inset-inline-start: 50%;
		inset-block-end: calc(var(--statusbar-h) + var(--space-3));
		z-index: 80;
		max-inline-size: min(32rem, calc(100vw - 2rem));
		padding: 10px 16px;
		transform: translateX(-50%);
		border-radius: 6px;
		background: var(--ink);
		color: var(--bg);
		font-size: var(--text-sm);
	}
	.workspace-notice:empty {
		display: none;
	}

	@media (max-width: 1240px) {
		.drawing-toolbar {
			flex-wrap: wrap;
		}
	}
	@media (max-width: 860px) {
		.panel-toggles,
		.outputs-toggle,
		.maximize {
			display: none;
		}
		.command-name {
			position: absolute;
			clip-path: inset(100%);
		}
		.panel {
			position: static;
			inline-size: auto;
			block-size: clamp(320px, 60dvh, 560px);
			margin: 0 var(--space-3) var(--space-3);
			box-shadow: none;
		}
		.title-cells {
			flex: 1 1 100%;
			flex-wrap: wrap;
			gap: 4px var(--space-4);
		}
		.status-extra {
			flex: 1 1 100%;
			flex-wrap: wrap;
		}
		.draft-status {
			flex: 1;
		}
		.seg button,
		.toolstrip button,
		.canvas-foot button,
		.net-bar button,
		.status-action {
			min-block-size: 40px;
		}
		.toolstrip button {
			min-inline-size: 40px;
		}
		.drawing-foot .net-bar {
			flex: 1 0 100%;
		}
		.canvas-foot {
			margin-inline-start: 0;
			flex: 1;
			justify-content: space-between;
			padding-block-start: 0;
		}
		.title-cells div:nth-child(n + 4) {
			display: none;
		}
	}
</style>
