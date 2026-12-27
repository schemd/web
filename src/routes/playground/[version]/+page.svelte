<script lang="ts">
	import type { SchematicSourceEdit } from '@schemd/core/format';
	import { partDeclaration } from '#lib/editor-operations.ts';
	let PartsLibrary = $state<typeof import('./PartsLibrary.svelte').default>();
	let partsError = $state(false);
	$effect(() => {
		if (panelShown === 'parts' && !PartsLibrary)
			void import('./PartsLibrary.svelte')
				.then((m) => (PartsLibrary = m.default))
				.catch(() => (partsError = true));
	});
	import type JsonStudioView from '#lib/components/JsonStudio.svelte';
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
		type DraftKind,
		type EditorMode
	} from '#lib/playground-view.ts';
	import type Outputs from './Outputs.svelte';
	import type DraftBar from './DraftBar.svelte';
	import type SheetPanelView from './SheetPanel.svelte';
	import SheetFrame from '#lib/components/SheetFrame.svelte';
	import CodeEditor, { type CodeEditorApi } from '#lib/components/CodeEditor.svelte';

	import type { ClassifiedSchematicDiagnostic } from '@schemd/core/diagnostics';
	import type CircuitikzStudioView from '#lib/components/CircuitikzStudio.svelte';
	import { CIRCUITS, NOTATIONS, NOTATION_FILES, type Circuit } from '#lib/circuits.ts';
	import { arrivalLines, type ArrivalSpan } from '#lib/packages/arrival.ts';
	import { fenceOf } from './fence.ts';
	import type { OutputId } from './outputs.ts';
	import { MAX_VERSIONS, type Version } from './versions.ts';
	import type ConvertStudioView from './ConvertStudio.svelte';
	import TitleRow from './TitleRow.svelte';
	import type InspectPanelView from './InspectPanel.svelte';
	import type VersionsPanelView from './VersionsPanel.svelte';
	import type IdeCommandPalette from './IdeCommandPalette.svelte';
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
	import { setAudio, ui } from '#lib/ui.svelte.ts';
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
	/** Text a link carries in a format other than schemd or CircuiTikZ. */
	const initialDrafts = Object.fromEntries(
		(['json', 'spice', 'kicad'] as const).flatMap((kind) => {
			const text = params.has(kind) ? decodeWorkspaceState(params.get(kind)!) : undefined;
			return text === undefined ? [] : [[kind, text]];
		})
	) as Partial<Record<'json' | 'spice' | 'kicad', string>>;
	/** Opened from a link and not edited yet. The first edit makes it this tab's own document. */
	let fromShare = $state(
		shared !== null || initialSharedTex !== undefined || Object.keys(initialDrafts).length > 0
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
	const STARTER_TITLE = untrack(() => data.starterTitle);
	let source = $state(initialSource());
	let mode = $state(workspaceOutputMode(params?.get('m')));
	/* Bounds and title follow a shared/opened example so it renders as authored. */
	let boundsWidth = $state(initialBound('w', 760));
	let boundsHeight = $state(initialBound('h', 440));
	let title = $state(
		(params?.get('t') ?? STARTER_TITLE).slice(0, COMPILE_LIMITS.maxTitleCharacters)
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
					drafts = {
						json: data.capabilities.json.installed ? saved.json : undefined,
						spice: saved.spice,
						kicad: saved.kicad
					};
					fileTitles = saved.titles ?? {};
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
			const arrived = editorMode === 'schemd' ? undefined : editorMode;
			if (arrived) bases = { [arrived]: JSON.stringify(workspace) };
		}
		opened = snapshot;
		settled = workspace;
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
	let autoBounds = $state(params.get('w') === 'auto' || (!params.has('w') && !params.has('h')));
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
	const formats = $derived<{ id: EditorMode; label: string }[]>([
		{ id: 'schemd', label: NOTATIONS.schemd },
		...(data.capabilities.circuitikz.installed
			? [{ id: 'circuitikz' as const, label: NOTATIONS.tex }]
			: []),
		...(data.capabilities.json.installed ? [{ id: 'json' as const, label: NOTATIONS.json }] : []),
		{ id: 'spice', label: NOTATIONS.spice },
		{ id: 'kicad', label: NOTATIONS.kicad }
	]);
	function initialEditorMode(): EditorMode {
		if (initialDrafts.json !== undefined && data.capabilities.json.installed) return 'json';
		if (initialDrafts.spice !== undefined) return 'spice';
		if (initialDrafts.kicad !== undefined) return 'kicad';
		return initialSharedTex !== undefined && data.capabilities.circuitikz.installed
			? 'circuitikz'
			: 'schemd';
	}
	let editorMode = $state<EditorMode>(initialEditorMode());
	let drafts = $state(initialDrafts);
	/** Names for circuits whose file carries no title of its own. */
	let fileTitles = $state<Partial<Record<'spice' | 'kicad', string>>>(
		initialStudioTitle ? { spice: initialStudioTitle, kicad: initialStudioTitle } : {}
	);
	let texDraft = $state({
		tex: initialSharedTex,
		title: initialStudioTitle,
		strict: initialStudioStrict,
		labels: workspaceLabelMode(params.get('l'))
	});
	let studioPreview = $state<Partial<typeof workspace> & { source: string }>();
	/** Where each generated line came from, when CircuiTikZ was read. */
	let texSpans = $state.raw<readonly ArrivalSpan[]>([]);
	/**
	 * Looking at another format is not editing in it. JSON and SPICE show the source and follow it
	 * until someone types there. CircuiTikZ and KiCad schematics cannot be written from schemd, so
	 * those are always documents of their own.
	 */
	const studio = $derived(
		editorMode === 'circuitikz' || (editorMode !== 'schemd' && drafts[editorMode] !== undefined)
	);
	let bases = $state<Partial<Record<DraftKind, string>>>({});
	const draftKind = $derived<DraftKind>(editorMode === 'schemd' ? 'json' : editorMode);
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
	}
	/** The sample the CircuiTikZ editor opens with is not an edit, so it does not detach a link. */
	function keepTex(draft: typeof texDraft, edited: boolean) {
		const untouched = snapshot === opened;
		texDraft = draft;
		if (!edited && untouched) opened = snapshot;
	}
	/** Open text of another format beside the source, which stays as it is. */
	function openDraft(kind: DraftKind, text: string, name: string) {
		if (text.length > COMPILE_LIMITS.maxSourceCharacters)
			return showNotice('File exceeds the playground limit.');
		if (kind === 'circuitikz') texDraft = { tex: text, title: name, strict: false, labels };
		else drafts = { ...drafts, [kind]: text };
		if (kind === 'spice' || kind === 'kicad') fileTitles = { ...fileTitles, [kind]: name };
		bases = { ...bases, [kind]: JSON.stringify(workspace) };
		changeMode(kind);
		phonePane = 'drawing';
		maximized = false;
	}
	/** Another circuit may reuse a part's name, so its nets start afresh. */
	function forgetNets(next: string) {
		if (next === source) return;
		sourceNets = [];
		followed = '';
		chosen = false;
		lost = undefined;
	}
	function openCircuit({ from, text, title: name }: Circuit) {
		if (from !== 'schemd') return openDraft(from === 'tex' ? 'circuitikz' : from, text, name);
		changeMode('schemd');
		forgetNets(text);
		applyEdit({ source: text, title: name, autoBounds: true, labels: 'both', standard: 'ieee' });
	}

	/* ---------- Files, drops and pastes ---------- */
	let picker = $state<HTMLInputElement>();
	const EVERY_FILE = [...new Set(Object.values(NOTATION_FILES).join(',').split(','))].join(',');
	function openFile(accept = EVERY_FILE) {
		if (!picker) return;
		picker.accept = accept + ',.md';
		picker.click();
	}
	function formatOf(text: string, extension = ''): EditorMode | undefined {
		if (extension === 'kicad_sch' || /^\s*\(kicad_sch/.test(text)) return 'kicad';
		if (extension === 'json' || /^\s*\{[\s\S]*"components"\s*:/.test(text)) return 'json';
		if (['tex', 'tikz'].includes(extension) || /\\begin\s*\{circuitikz\}/.test(text))
			return 'circuitikz';
		if (['cir', 'net', 'sp', 'spice'].includes(extension) || /^\s*\.end\s*$/im.test(text))
			return 'spice';
		return extension ? 'schemd' : undefined;
	}
	/** Open text from anywhere in the tab for its format. False when it is ordinary source. */
	function take(text: string, name = ''): boolean {
		const dot = name.lastIndexOf('.');
		const kind = formatOf(text, dot < 0 ? '' : name.slice(dot + 1).toLowerCase());
		if (!kind) return false;
		const called = (dot > 0 ? name.slice(0, dot) : name) || title;
		if (kind !== 'schemd') openDraft(kind, text, called);
		else {
			changeMode('schemd');
			forgetNets(text);
			applyEdit({ source: text, title: called });
		}
		return true;
	}
	async function readFile(file: File | undefined) {
		if (!file) return;
		if (file.size > 4 * COMPILE_LIMITS.maxSourceCharacters)
			return showNotice('File exceeds the playground limit.');
		try {
			take(await file.text(), file.name);
		} catch {
			showNotice('Could not read file.');
		}
	}
	/** A draft that ended leaves nothing behind: its text would return without the source it was made for. */
	function endDraft() {
		const untouched = snapshot === opened;
		bases = { ...bases, [draftKind]: undefined };
		if (editorMode === 'circuitikz')
			texDraft = { tex: undefined, title: undefined, strict: false, labels };
		if (editorMode !== 'schemd' && editorMode !== 'circuitikz')
			drafts = { ...drafts, [editorMode]: undefined };
		/* Leaving a sample nobody edited is not an edit either, so a link stays a link. */
		if (untouched) opened = snapshot;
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
	const snapshot = $derived(JSON.stringify([workspace, drafts, texDraft]));
	let opened = $state('');
	let geometryOverlay = $state(false);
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
	const PANELS = [
		{ id: 'parts', label: 'Add part' },
		{ id: 'inspect', label: 'Inspect' },
		{ id: 'sheet', label: 'Sheet' },
		{ id: 'versions', label: 'Versions' }
	] as const;
	type PanelId = (typeof PANELS)[number]['id'];
	let panelOpen = $state<PanelId>();
	/** The panel a phone shows under Inspect, where one is always open. */
	let lastPanel = $state<PanelId>('inspect');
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
	const panelShown = $derived(
		panelOpen ?? (narrow && phonePane === 'inspect' ? lastPanel : undefined)
	);
	let InspectPanel = $state<typeof InspectPanelView>();
	let VersionsPanel = $state<typeof VersionsPanelView>();
	$effect(() => {
		if (panelShown === 'inspect' && !InspectPanel)
			void import('./InspectPanel.svelte').then((module) => (InspectPanel = module.default));
		if (panelShown === 'versions' && !VersionsPanel)
			void import('./VersionsPanel.svelte').then((module) => (VersionsPanel = module.default));
	});
	let SheetPanel = $state<typeof SheetPanelView>();
	$effect(() => {
		if (panelShown === 'sheet' && !SheetPanel)
			void import('./SheetPanel.svelte').then((module) => (SheetPanel = module.default));
	});
	let outputsOpen = $state(false);
	let maximized = $state(false);
	function togglePanel(id: PanelId) {
		panelOpen = panelOpen === id ? undefined : id;
		lastPanel = id;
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

	/* ---------- Undo ----------
	 * One history for everything that changes the source: typing, dragging, panels and drafts.
	 * Typing is grouped into one step per pause. The text box keeps its own finer undo.
	 */
	type Workspace = typeof workspace;
	let settled = $state.raw<Workspace>(untrack(() => workspace));
	let past = $state.raw<readonly Workspace[]>([]);
	let future = $state.raw<readonly Workspace[]>([]);
	const changedSince = (state: Workspace) => JSON.stringify(state) !== JSON.stringify(workspace);
	function settle() {
		if (!changedSince(settled)) return;
		past = [...past.slice(-99), settled];
		future = [];
		settled = workspace;
	}
	$effect(() => {
		void workspace;
		if (!draftReady || drag) return;
		const timer = setTimeout(settle, 500);
		return () => clearTimeout(timer);
	});
	function write(state: Partial<Workspace>) {
		if (state.source !== undefined) source = state.source;
		if (state.width !== undefined) boundsWidth = state.width;
		if (state.height !== undefined) boundsHeight = state.height;
		if (state.autoBounds !== undefined) autoBounds = state.autoBounds;
		if (state.labels !== undefined) labels = state.labels;
		if (state.standard !== undefined) standard = state.standard;
		if (state.title !== undefined) title = state.title.slice(0, COMPILE_LIMITS.maxTitleCharacters);
		if (state.mode !== undefined) mode = state.mode;
	}
	function applyEdit(patch: Partial<Workspace>) {
		if ((patch.source?.length ?? 0) > COMPILE_LIMITS.maxSourceCharacters) {
			showNotice('File exceeds the playground limit.');
			return;
		}
		settle();
		write(patch);
		settle();
	}
	function undo() {
		settle();
		const before = past.at(-1);
		if (!before) return;
		future = [settled, ...future];
		past = past.slice(0, -1);
		settled = before;
		write(before);
	}
	function redo() {
		settle();
		const [next, ...rest] = future;
		if (!next) return;
		past = [...past, settled];
		future = rest;
		settled = next;
		write(next);
	}
	const canUndo = $derived(!studio && (past.length > 0 || changedSince(settled)));
	const canRedo = $derived(!studio && future.length > 0 && !changedSince(settled));

	let arranging = $state(false);
	async function arrange() {
		if (studio || !current || arranging) return;
		const before = workspace;
		arranging = true;
		try {
			const { runPackage } = await import('#lib/packages/client.ts');
			const { answer } = await runPackage({
				slug: 'layout',
				functionId: 'layout',
				circuit: { id: 'mine', from: 'schemd', title: before.title, text: before.source },
				fence: fenceOf(before)
			});
			if (before !== workspace) return;
			if (answer.draws) {
				applyEdit({ source: answer.draws, autoBounds: true });
				showNotice('Parts arranged. Undo puts them back.');
			}
		} catch (error) {
			showNotice(error instanceof Error ? error.message : 'Could not arrange the parts.');
		} finally {
			arranging = false;
		}
	}

	/* ---------- Versions kept in this tab ---------- */
	let versions = $state.raw<readonly Version[]>([]);
	let versionId = 0;
	function keepVersion(opened = false) {
		if (studio || !current || !result.analysis) return;
		versions = [
			...versions.slice(1 - MAX_VERSIONS),
			{
				id: ++versionId,
				at: Date.now(),
				opened,
				settings: workspace,
				analysis: result.analysis,
				svg: result.svg
			}
		];
	}
	$effect(() => {
		if (!versionId && current && !studio && result.analysis) untrack(() => keepVersion(true));
	});
	function restoreVersion(version: Version) {
		applyEdit(version.settings);
		showNotice('Version restored. Undo brings back what you had.');
	}
	async function copyPacket() {
		const kinds = new Set(
			workspace.source.split('\n').map((line) => /^\s*([\w-]+):/.exec(line)?.[1])
		);
		await copyText(
			JSON.stringify(
				{
					engine: selectedPort ? engineName : data.engineVersion,
					fence: fenceMarkdown,
					source: workspace.source,
					diagnostics: result.failure?.issues ?? result.analysis?.diagnostics ?? [],
					ports: data.reference
						.filter((entry) => kinds.has(entry.kind))
						.map(({ kind, pins }) => ({ kind, pins }))
				},
				null,
				2
			),
			'packet'
		);
	}
	let compiling = $state(false);
	/** Set once the reader is in the text; until then no wire is singled out. */
	let caretLine = $state(-1);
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
					...drafts,
					titles: fileTitles,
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
		changeMode('schemd');
		forgetNets(data.sample);
		applyEdit({
			source: data.sample,
			autoBounds: true,
			labels: 'both',
			standard: 'ieee',
			width: 760,
			height: 440,
			title: STARTER_TITLE,
			mode: 'full'
		});
		showNotice('Started again. Undo brings back what you had.');
		queueMicrotask(() => editorApi?.focus());
	}

	/* ---------- Source ↔ vector mapping (driven by the compiler source map) ---------- */

	/**
	 * 0-based caret line → the node, wire or reference declared there, resolved through the
	 * compiler's own source map rather than re-parsing the DSL in the browser.
	 */
	function lineTarget(
		line: number
	):
		| { node?: string; wire?: { source: string; target: string }; references?: readonly number[] }
		| undefined {
		const map = result.sourceMap;
		if (!map) return undefined;
		const oneBased = line + 1;
		const node = map.nodes.find((entry) => entry.line === oneBased);
		if (node) return { node: node.id };
		const wire = map.wires.find((entry) => entry.line === oneBased);
		if (wire) return { wire: { source: wire.source, target: wire.target } };
		const marks = map.annotations?.filter((entry) => entry.line === oneBased);
		if (marks?.length) return { references: marks.map((entry) => entry.index) };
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
		} else if (target.references) {
			for (const index of target.references) {
				host.querySelector(`[data-annotation-index="${index}"]`)?.classList.add('is-selected');
			}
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

	let zoom = $state(1);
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
	async function editPart(edit: SchematicSourceEdit) {
		if (!current || studio) return;
		const before = workspace;
		try {
			const changed =
				(await formatInBrowser('patch', before, edit)) ??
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
							edits: [edit]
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
	const canRotate = $derived(
		Boolean(selectedSchema?.options.some((option) => option.name === 'orientation'))
	);
	function rotatePart() {
		if (!selected || !canRotate) return;
		const turns = ['right', 'down', 'left', 'up'];
		const angle = result.analysis?.orientations[selected.id] ?? 'right';
		const value = turns[(turns.indexOf(angle) + 1) % 4]!;
		void editPart({ op: 'set-option', id: selected.id, key: 'orientation', value });
	}
	const selectedLine = $derived(result.sourceMap?.nodes.find((node) => node.id === activeId)?.line);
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
		const outcome = followed ? followNet(followed, before, next) : undefined;
		/* While the reader has a choice to make, later edits are still compared with the nets from
		 * before it. The branch that kept the old key would otherwise pass for the net they chose. */
		const asking = chosen && outcome !== undefined && outcome.state !== 'kept';
		if (!draft && !asking) sourceNets = next;
		if (!chosen) {
			lost = undefined;
			if (outcome?.state !== 'kept') followed = firstNet(next)?.key ?? '';
		} else if (outcome) lost = outcome.state === 'kept' ? undefined : outcome;
		else if (next.some((item) => item.key === followed)) lost = undefined;
	}
	function follow(key: string) {
		/* Choosing a branch, another net or none ends the question. */
		if (lost && !result.draft) sourceNets = nets;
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
		const sheet = result.sheet ?? (result.error ? good?.sheet : undefined);
		if (!sheet || !hostWidth || !hostHeight) return 0;
		return Math.max(
			160,
			Math.min(hostWidth - 28, ((hostHeight - 30) * sheet.width) / sheet.height)
		);
	});
	const net = $derived(lost ? undefined : nets.find((item) => item.key === followed));
	const netAtLine = (line: number) => nets.find((item) => item.lines.includes(line))?.key ?? '';

	/** What the editor of another format shows, whether or not it has been edited. */
	let editorText = $state('');
	let deckNodes = $state.raw<readonly (readonly [string, string])[]>([]);
	const sourceLines = $derived.by(() => {
		if (editorMode === 'schemd') return linesByNet(source, nets);
		const from = editorMode === 'circuitikz' ? 'tex' : editorMode;
		const text = from === 'tex' ? (texDraft.tex ?? '') : editorText;
		return studio && from !== 'json'
			? arrivalLines(from, text, studioPreview?.source ?? '', nets, texSpans)
			: linesByNet(text, nets, new Map(deckNodes));
	});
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
	const activeNets = $derived([
		...new Set([net?.key, hoveredNet].filter((key): key is string => Boolean(key)))
	]);
	/** The followed net, as the output panes read and change it. */
	const following = {
		get followed() {
			return net?.key ?? '';
		},
		get hovered() {
			return hoveredNet;
		},
		set hovered(key: string) {
			hoveredNet = key;
		},
		get active() {
			return activeNets;
		},
		toggle: (key: string) => follow(key === net?.key ? '' : key)
	};
	let outputPicks = $state<readonly OutputId[]>(['json', 'spice']);
	function showOutput(id: OutputId) {
		if (!outputPicks.includes(id)) outputPicks = [id, outputPicks[1]!];
		outputsOpen = true;
		maximized = false;
		phonePane = 'outputs';
	}

	$effect(() => {
		const svg = previewHost?.querySelector('svg');
		void canvasSvg;
		if (!svg || !result.evidence || result.error) return;
		return paintNets(
			svg,
			nets,
			shownNets,
			activeNets,
			result.evidence.wires,
			cableMode !== 'clean'
		);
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

	/* ---------- Editors for the other formats, loaded when one is opened ---------- */
	let JsonStudio = $state<typeof JsonStudioView>();
	let CircuitikzStudio = $state<typeof CircuitikzStudioView>();
	let ConvertStudio = $state<typeof ConvertStudioView>();
	$effect(() => {
		if (editorMode === 'json' && !JsonStudio)
			void import('#lib/components/JsonStudio.svelte').then((made) => (JsonStudio = made.default));
		if (editorMode === 'circuitikz' && !CircuitikzStudio)
			void import('#lib/components/CircuitikzStudio.svelte').then(
				(made) => (CircuitikzStudio = made.default)
			);
		if ((editorMode === 'spice' || editorMode === 'kicad') && !ConvertStudio)
			void import('./ConvertStudio.svelte').then((made) => (ConvertStudio = made.default));
	});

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
		svg: string;
	}>();
	$effect(() => {
		if (!result.draft && result.analysis && result.input)
			sourceSide = { input: result.input, analysis: result.analysis, svg: result.svg };
	});
	let review = $state.raw<readonly ReviewRow[]>();
	$effect(() => {
		review = undefined;
		if (!studio || !current || !result.analysis) return;
		const after = { settings: activeWorkspace, analysis: result.analysis, svg: result.svg };
		const settings = workspace;
		const input = JSON.stringify(settings);
		const known = sourceSide?.input === input ? sourceSide : undefined;
		let live = true;
		void (async () => {
			const compiled = known ? undefined : await compileInBrowser(settings);
			const { analysis, svg } = known ?? (compiled?.ok ? compiled : {});
			if (!live || !analysis || svg === undefined) return;
			const { reviewDocuments } = await import('#lib/continuity/review.ts');
			if (live) review = reviewDocuments({ settings, analysis, svg }, after);
		})();
		return () => (live = false);
	});

	/** The last drawing that compiled, so outputs outlive a typing mistake. */
	let good = $state.raw<{
		workspace: typeof workspace;
		svg: string;
		sheet: CompileState['sheet'];
	}>();
	$effect(() => {
		if (current && result.svg && !result.error)
			good = { workspace: activeWorkspace, svg: result.svg, sheet: result.sheet };
	});
	/** The text has moved on from that drawing: it is being converted, or it cannot be. */
	const behind = $derived(
		!good || JSON.stringify(good.workspace) !== JSON.stringify(activeWorkspace)
	);

	const canvasSvg = $derived.by(() => {
		if (result.failure?.ghost) return result.failure.ghost;
		if (result.error) return good?.svg ?? '';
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
		const moved = dragStart !== undefined;
		dragStart = undefined;
		cancelGesture();
		if (moved) settle();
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
	const inSource = (event: Event) =>
		Boolean((event.target as Element)?.closest?.('.pane.source .editor'));
	function onImportPaste(event: ClipboardEvent) {
		if (studio || !inSource(event)) return;
		if (take(event.clipboardData?.getData('text') ?? '')) event.preventDefault();
	}
	const carriesFile = (event: DragEvent) =>
		Boolean(
			(event.target as Element)?.closest?.('.board') && event.dataTransfer?.types.includes('Files')
		);
	function dragImport(event: DragEvent) {
		if (carriesFile(event)) event.preventDefault();
	}
	function dropImport(event: DragEvent) {
		if (!carriesFile(event)) return;
		event.preventDefault();
		void readFile(event.dataTransfer?.files[0]);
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
		settle();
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
				editorMode === 'json'
					? { json: drafts.json }
					: editorMode === 'spice'
						? { spice: drafts.spice }
						: editorMode === 'kicad'
							? { kicad: drafts.kicad }
							: texDraft,
				mode
			);
		return shareableWorkspaceUrl(
			new URL(href(`/playground/${data.version}`), location.origin),
			workspace
		)?.href;
	});

	const shareUrl = $derived(shareEngine(sourceUrl, engine, compare));
	type CopyAction =
		'copy_share' | 'copy_source' | 'copy_fence' | 'copy_embed' | 'snippet' | 'packet';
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
		else if (action === 'packet') showNotice('Copied. Paste it to a model with the error.');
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
			editorMode === 'schemd'
				? source
				: editorMode === 'circuitikz'
					? (texDraft.tex ?? '')
					: editorText,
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

	/** Save the drawing as a netlist for another program. */
	async function downloadNetlist(format: 'spice' | 'kicad') {
		if (!current || result.error) return;
		const state = activeWorkspace;
		try {
			const { drawCircuit } = await import('#lib/packages/client.ts');
			const { views } = await drawCircuit({
				circuit: { id: 'mine', from: 'schemd', title: state.title, text: state.source },
				fence: fenceOf(state),
				views: [format]
			});
			const made = views[format];
			if (!made?.text) return showNotice(made?.refused ?? 'Conversion failed');
			downloadBlob(
				new Blob([made.text + '\n'], { type: 'text/plain' }),
				safeFilename() + (format === 'spice' ? '.cir' : '.net')
			);
		} catch (error) {
			showNotice(error instanceof Error ? error.message : 'Conversion failed');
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
				detail: 'SPICE, KiCad, JSON, SVG source, nets and checks',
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
			{ id: 'undo', label: 'Undo', detail: 'Go back one change to the source', run: undo },
			{ id: 'redo', label: 'Redo', detail: 'Repeat the change you undid', run: redo },
			{
				id: 'arrange',
				label: 'Arrange',
				detail: 'Place every part again with @schemd/layout',
				run: () => void arrange()
			},
			{
				id: 'keep-version',
				label: 'Keep this version',
				detail: 'Compare with it or go back to it later',
				run: () => {
					keepVersion();
					panelOpen = lastPanel = 'versions';
				}
			},
			{
				id: 'sounds',
				label: ui.audio ? 'Turn sounds off' : 'Turn sounds on',
				detail: 'A short tone when a check passes or fails',
				run: () => setAudio(!ui.audio)
			},
			{
				id: 'repair-packet',
				label: 'Copy for a model to repair',
				detail: 'The source, its errors and the pins each part has',
				run: () => void copyPacket()
			},
			{
				id: 'open-file',
				label: 'Open a file',
				detail: 'schemd, CircuiTikZ, JSON, SPICE or a KiCad schematic',
				run: () => openFile()
			},
			{
				id: 'download-spice',
				label: 'Download SPICE netlist',
				detail: 'For ngspice, with model cards',
				run: () => void downloadNetlist('spice')
			},
			{
				id: 'download-kicad',
				label: 'Download KiCad netlist',
				detail: 'For a KiCad board',
				run: () => void downloadNetlist('kicad')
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
				label: panelOpen === 'parts' ? 'Hide parts' : 'Show parts',
				detail: 'Search every part and its pins',
				run: () => {
					togglePanel('parts');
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
				detail: 'Undo brings back what you had',
				run: resetWorkspace
			}
		];
		for (const { id, label } of [...formats].reverse())
			if (id !== editorMode)
				commands.unshift({
					id: 'format-' + id,
					label: 'Edit as ' + label,
					detail:
						id === 'schemd'
							? 'Back to your source'
							: id === 'kicad'
								? 'Open a KiCad schematic'
								: 'Your source stays as it is until you apply a change',
					run: () => changeMode(id)
				});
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
					...formats.map((format) => 'format-' + format.id),
					'open-file',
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
					[
						'copy-fence',
						'download-source',
						'download-svg',
						'download-png',
						'download-spice',
						'download-kicad'
					].includes(id))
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
				const toggle = panelOpen + '-toggle';
				panelOpen = undefined;
				document.getElementById(toggle)?.focus();
			} else if (maximized) maximized = false;
		}
		if (studio) return;
		const target = event.target;
		if (
			target instanceof Element &&
			!target.closest('textarea,input,select,[contenteditable="true"]') &&
			!event.altKey
		) {
			const key = event.key.toLowerCase();
			const command = event.metaKey || event.ctrlKey;
			if (command && key === 'z') {
				event.preventDefault();
				return event.shiftKey ? redo() : undo();
			}
			if (key === 'r' && !command && !event.repeat && canRotate && current && selected) {
				event.preventDefault();
				return rotatePart();
			}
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

	const editing = $derived(
		editorMode === 'schemd'
			? source
			: editorMode === 'circuitikz'
				? (texDraft.tex ?? '')
				: editorText
	);
	const lineCount = $derived(editing.trim() ? editing.trimEnd().split('\n').length : 0);
	const facts = $derived(
		result.error
			? result.error.line
				? t('Error on line {0}', [result.error.line])
				: t('Error')
			: result.metrics
				? t('{0} parts, {1} nets, {2} ms', [
						result.metrics.components,
						nets.length,
						!result.ms || result.ms < 1 ? '<1' : Math.round(result.ms)
					])
				: compiling
					? t('Compiling…')
					: ''
	);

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
	title={t('Online circuit diagram editor · schemd v{0}', [data.version])}
	description={t(
		'Compile schemd source to SVG live: three output modes, a raw markup view, and shareable workspace links.'
	)}
	canonicalPath={`/playground/${data.latest}`}
	stateKeys={[...WORKSPACE_QUERY_KEYS, 'copy']}
/>

<div class="desk">
	<input
		type="file"
		class="visually-hidden"
		tabindex="-1"
		aria-label={t('Open a file')}
		bind:this={picker}
		onchange={(event) => {
			const input = event.currentTarget;
			void readFile(input.files?.[0]).then(() => (input.value = ''));
		}}
	/>
	<TitleRow
		title={activeWorkspace.title}
		circuits={CIRCUITS}
		format={formats.find((format) => format.id === editorMode)!.label}
		lines={lineCount}
		saved={draftState === 'dirty'
			? t('Saving…')
			: draftState === 'unavailable'
				? t('This browser cannot save it.')
				: draftState === 'shared'
					? t('Opened from a link. Your first change saves a copy here.')
					: t('Saved in this browser only.')}
		status={draftState}
		{canUndo}
		{canRedo}
		canArrange={!studio && current && !result.error && !arranging}
		onopen={openCircuit}
		onfile={() => openFile()}
		onrename={(next) => {
			if (editorMode === 'spice' || editorMode === 'kicad')
				fileTitles = { ...fileTitles, [editorMode]: next };
			else if (editorMode === 'circuitikz') texDraft = { ...texDraft, title: next };
			if (!studio) applyEdit({ title: next });
		}}
		onreset={resetWorkspace}
		onundo={undo}
		onredo={redo}
		onarrange={() => void arrange()}
		oncommands={() => void openPalette()}
	>
		{#snippet actions()}
			<button
				type="button"
				class="btn"
				onclick={copyShare}
				aria-live="polite"
				disabled={shareUrl === undefined}
				title={shareUrl === undefined
					? t('This document is too large for a reliable share link')
					: t('Copies a link that opens this document')}
			>
				{copied === 'copy_share' ? t('Link copied') : t('Copy link')}
			</button>
			<!-- Exports open as a small sheet above the strip; the native popover
		     gives Escape, outside-click dismissal and focus return for free. -->
			<button
				type="button"
				class="btn primary export-btn"
				disabled={studio && (!current || !!result.error)}
				popovertarget="export-menu"
			>
				{t('Export')}
			</button>
			<div id="export-menu" class="export-menu" popover>
				<div role="group" aria-labelledby="export-save">
					<p id="export-save">{t('Save a file')}</p>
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
					<button
						type="button"
						disabled={!current || !result.svg}
						onclick={() => void downloadNetlist('spice')}
					>
						{t('Download SPICE netlist')}
					</button>
					<button
						type="button"
						disabled={!current || !result.svg}
						onclick={() => void downloadNetlist('kicad')}
					>
						{t('Download KiCad netlist')}
					</button>
					<button type="button" onclick={downloadSource}>
						{t('Download source')}
					</button>
					{#if viewerUrl}<a href={viewerUrl} target="_blank" rel="noreferrer">
							{t('Print or save PDF')}
						</a>{/if}
				</div>
				<div role="group" aria-labelledby="export-copy">
					<p id="export-copy">{t('Copy')}</p>
					<button type="button" onclick={copySource}>
						{copied === 'copy_source' ? t('Source copied') : t('Copy source')}
					</button>
					<button type="button" onclick={copyFence}>
						{copied === 'copy_fence' ? t('Fence copied') : t('Copy fence')}
					</button>
					<button
						type="button"
						disabled={embedUrl === undefined}
						onclick={copyEmbed}
						aria-live="polite"
						title={embedUrl === undefined
							? t('This document is too large for a reliable embed address')
							: t('Copies an iframe you can paste into a page')}
					>
						{copied === 'copy_embed' ? t('Embed code copied') : t('Copy embed code')}
					</button>
					<button type="button" disabled={!viewerUrl} onclick={() => copyExport('viewer')}>
						{t('Copy interactive iframe')}
					</button>
					<button type="button" disabled={!embedUrl} onclick={() => copyExport('picture')}>
						{t('Copy GitHub picture')}
					</button>
					<button type="button" onclick={() => copyExport('typst')}>
						{t('Copy Typst include')}
					</button>
					<button type="button" onclick={() => copyExport('latex')}>
						{t('Copy LaTeX include')}
					</button>
				</div>
				<div role="group" aria-labelledby="export-source">
					<p id="export-source">{t('Tidy the source')}</p>
					<button type="button" disabled={studio} onclick={() => void runFormat('canonical')}>
						{t('Format source')}
					</button>
					<button type="button" disabled={studio} onclick={() => void runFormat('materialize')}>
						{t('Freeze coordinates')}
					</button>
				</div>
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
			</div>
		{/snippet}
	</TitleRow>
	<Board bind:root={board} bind:pane={phonePane} bind:outputsOpen mode={cableMode} {maximized}>
		{#snippet sourcePane()}
			<div class="editor-toolbar">
				<div class="seg formats" role="radiogroup" aria-label={t('Source mode')}>
					{#each formats as { id, label } (id)}
						<button
							type="button"
							role="radio"
							aria-checked={editorMode === id}
							onclick={() => changeMode(id)}
						>
							{label}
						</button>
					{/each}
				</div>
				<span class="visually-hidden">
					{t('Source, compiled by release')}
					{engineName}
				</span>
				{#if editorMode === 'schemd'}
					<button
						type="button"
						class="find"
						title={t('Find and replace')}
						onclick={() => editorApi?.openFind(true)}
					>
						{t('Find')}
					</button>
				{/if}
			</div>
			{#if !selectedPort && data.version !== data.engineVersion}
				<p class="engine-note">
					{t('These docs are for {0}. The playground compiles with {1}.', [
						data.version,
						data.engineVersion
					])}
				</p>
			{/if}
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
				{#if JsonStudio}
					<JsonStudio
						bind:draft={drafts.json}
						bind:text={editorText}
						seed={workspace}
						onpreview={(patch) => (studioPreview = patch)}
						lineNets={sourceMarks}
						ontrace={(line) => (hoveredNet = netInSource(line))}
						onpick={followLine}
					/>
				{/if}
			{:else if editorMode === 'circuitikz' && data.capabilities.circuitikz.installed}
				{#if CircuitikzStudio}
					<CircuitikzStudio
						draft={texDraft}
						onDraft={keepTex}
						onPreview={(preview) => {
							texSpans = preview?.spans ?? [];
							studioPreview = preview
								? {
										source: preview.source,
										title: preview.title,
										labels: preview.labels,
										standard: 'ieee',
										autoBounds: true
									}
								: undefined;
						}}
						lineNets={sourceMarks}
						ontrace={(line) => (hoveredNet = netInSource(line))}
						onpick={followLine}
						onHighlightLine={(line) => {
							caretLine = line;
						}}
					/>
				{/if}
			{:else if editorMode === 'spice' || editorMode === 'kicad'}
				{@const format = editorMode}
				{#if ConvertStudio}{#key format}
						<ConvertStudio
							{format}
							bind:draft={drafts[format]}
							bind:text={editorText}
							bind:nodes={deckNodes}
							title={fileTitles[format] || title}
							seed={workspace}
							nets={sourceNets}
							onpreview={(patch) => (studioPreview = patch)}
							lineNets={sourceMarks}
							ontrace={(line) => (hoveredNet = netInSource(line))}
							onpick={followLine}
							onfile={() => openFile(NOTATION_FILES[format])}
							onexample={() => openCircuit(CIRCUITS.find((circuit) => circuit.from === format)!)}
							onnetlist={() => showOutput('kicad')}
							onjson={() => changeMode('json')}
							onback={() => changeMode('schemd')}
						/>
					{/key}{/if}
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
					oncaretline={(line) => {
						if (document.activeElement?.closest('.pane.source')) caretLine = line;
					}}
					oncompile={requestCompile}
					maxLength={COMPILE_LIMITS.maxSourceCharacters}
				/>
			{/if}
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
						<button type="button" onclick={() => void copyPacket()}>
							{t('Copy for a model to repair')}
						</button>
					{/if}
				</section>
			{/if}
			<div class="source-foot">
				<p class="facts-line" class:failed={!!result.error} role="status">{facts}</p>
				<EnginePicker
					bind:engine
					bind:compare
					version={data.engineVersion}
					ready={current && !!result.svg && !compiling}
					workspace={activeWorkspace}
					colors={exportColors}
					{report}
				/>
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
					{#each PANELS as { id, label } (id)}
						<button
							type="button"
							id={id + '-toggle'}
							disabled={studio}
							aria-expanded={!studio && panelShown === id}
							aria-controls="parts-panel"
							onclick={() => togglePanel(id)}
						>
							{t(label)}
						</button>
					{/each}
				</div>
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
			</div>

			<div class="canvas">
				<div class="sheet-host" bind:clientWidth={hostWidth} bind:clientHeight={hostHeight}>
					{#if studio && !studioPreview}
						<p class="blank">{t('The drawing appears when the source is valid.')}</p>
					{:else}
						{#if result.error && !result.failure?.ghost}
							<p class="blank">
								{good
									? t('This is the last drawing that compiled. Fix the source to update it.')
									: t('Fix the highlighted source to see the drawing.')}
							</p>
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
				</div>
				{#if !studio}
					<div class="tool-group toolstrip" role="group" aria-label={t('Drawing controls')}>
						{#each tools as tool (tool.id)}
							<button
								type="button"
								title={t(tool.name)}
								aria-label={t(tool.name)}
								aria-pressed={canvasTool === tool.id}
								onclick={() => (canvasTool = tool.id)}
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
				<div class="tool-group zoom" role="group" aria-label={t('Size of the drawing')}>
					<button
						type="button"
						aria-label={t('Zoom out')}
						disabled={zoom <= 0.5}
						onclick={() => (zoom -= 0.25)}
					>
						−
					</button>
					<button
						type="button"
						aria-label={t('Zoom in')}
						disabled={zoom >= 4}
						onclick={() => (zoom += 0.25)}
					>
						+
					</button>
					<button type="button" onclick={() => (zoom = 1)}>{t('Fit')}</button>
					<button
						type="button"
						class="maximize"
						aria-pressed={maximized}
						onclick={() => (maximized = !maximized)}
					>
						{maximized ? t('Restore') : t('Maximize')}
					</button>
				</div>
			</div>
			{#if dragNote}
				<p class="drag-note" aria-live="polite">{t(dragNote)}</p>
			{/if}

			<div class="drawing-foot">
				<div
					class="net-bar"
					class:wide={lost !== undefined || (!studio && canvasTool !== 'move')}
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
						<button type="button" onclick={() => follow('')}>{t('Unpin')}</button>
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
								<button type="button" onclick={showNetInSource}>{t('Show in text')}</button>
							{/if}
							<button type="button" onclick={() => follow('')}>{t('Unpin')}</button>
						{:else}
							<span>{t('Choose a net or a wire to follow it through every pane.')}</span>
						{/if}
					{/if}
				</div>
			</div>
		{/snippet}

		{#snippet panel()}
			{#if panelShown && !studio}
				<aside
					id="parts-panel"
					class="panel"
					aria-label={t(PANELS.find((item) => item.id === panelShown)!.label)}
				>
					<header>
						{#if narrow}
							<div class="seg" role="group" aria-label={t('Panels')}>
								{#each PANELS as { id, label } (id)}
									<button
										type="button"
										aria-pressed={panelShown === id}
										onclick={() => {
											lastPanel = id;
											if (panelOpen) panelOpen = id;
										}}
									>
										{t(label)}
									</button>
								{/each}
							</div>
						{:else}
							<strong>{t(PANELS.find((item) => item.id === panelShown)!.label)}</strong>
							<button type="button" onclick={() => (panelOpen = undefined)}>{t('Close')}</button>
						{/if}
					</header>
					{#if panelShown === 'sheet' && SheetPanel}
						<SheetPanel
							bind:title
							bind:width={boundsWidth}
							bind:height={boundsHeight}
							bind:standard
							bind:labels
							bind:mode
							bind:grid={geometryOverlay}
							modes={MODES}
							{autoBounds}
							sheet={result.sheet}
							colors={data.colors}
							placements={result.placements ?? []}
							onauto={() => applyEdit({ autoBounds: !autoBounds })}
							onpin={pinPlacement}
							onpinall={freezePlacements}
						/>
					{:else if panelShown === 'inspect' && InspectPanel}
						<InspectPanel
							nodes={result.analysis?.netlist.nodes ?? []}
							bind:selected={activeId}
							declaration={selectedLine ? (source.split('\n')[selectedLine - 1] ?? '') : ''}
							line={selectedLine}
							options={selectedSchema?.options ?? []}
							colors={data.colors}
							{nets}
							followed={net?.key ?? ''}
							disabled={!current}
							onfollow={follow}
							onedit={(edit) => void editPart(edit)}
							oncolor={colorPart}
							onrotate={rotatePart}
						/>
					{:else if panelShown === 'versions' && VersionsPanel}
						<VersionsPanel
							{versions}
							analysis={current ? result.analysis : undefined}
							{workspace}
							disabled={!current || !result.analysis}
							onkeep={() => keepVersion()}
							onrestore={restoreVersion}
						/>
					{:else if panelShown === 'parts' && PartsLibrary}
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
					follow={following}
					{behind}
					error={!!result.error}
					bind:picked={outputPicks}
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
				class="outputs-toggle"
				aria-expanded={outputsOpen}
				onclick={() => {
					outputsOpen = !outputsOpen;
					maximized = false;
				}}
			>
				<svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
					<path d="m4.5 2 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.4" />
				</svg>
				{t('Outputs')}
			</button>
		{/snippet}
	</Board>
</div>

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
				{t('Mark unconnected pins')}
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
	.desk {
		display: flex;
		flex-direction: column;
		block-size: calc(100dvh - var(--header-h));
		min-block-size: 540px;
	}
	.editor-toolbar,
	.drawing-toolbar,
	.net-bar {
		flex: none;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 8px;
		min-block-size: 44px;
	}

	.engine-note {
		flex: none;
		margin: 0;
		padding: 6px 12px;
		background: var(--warn-bg);
		font-size: 0.8125rem;
	}

	.seg button {
		min-block-size: 32px;
		padding: 2px 9px;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.formats {
		flex: 1;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.formats button {
		flex: none;
	}
	.find {
		flex: none;
		min-block-size: 32px;
		padding: 2px 9px;
		border-radius: 4px;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.find:hover {
		background: var(--control);
	}
	:global(.board .source > .editor),
	:global(.board .source > :is(.json-studio, .ctkz-studio, .studio)) {
		flex: 1 1 0;
		min-block-size: 0;
		block-size: auto;
	}
	:global(.board .source > :is(.json-studio, .ctkz-studio)) {
		overflow: auto;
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
		justify-content: space-between;
		gap: 0 12px;
		min-block-size: 44px;
		padding: 4px 12px;
	}
	.facts-line {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}
	.facts-line.failed {
		font-weight: 600;
		color: var(--danger);
	}

	.tool-group {
		display: flex;
		gap: 2px;
	}
	.panel-toggles button,
	.net-bar button {
		min-block-size: 32px;
		padding: 2px 9px;
		border-radius: 4px;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.panel-toggles button:hover:not(:disabled, [aria-expanded='true']) {
		background: var(--control);
	}
	.panel-toggles button[aria-expanded='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.net-bar button {
		background: var(--control);
	}
	.net-bar button:hover:not(:disabled) {
		background: var(--control-hover);
	}
	/* Controls that float over the drawing, clear of its corners. */
	.canvas {
		position: relative;
		flex: 1;
		display: flex;
		min-block-size: 0;
	}
	.canvas > .tool-group {
		position: absolute;
		inset-block-end: 10px;
		z-index: 2;
	}
	.zoom {
		inset-inline-start: 10px;
	}
	.toolstrip {
		inset-inline-end: 10px;
	}
	.canvas > .tool-group button {
		display: grid;
		place-items: center;
		min-block-size: 32px;
		min-inline-size: 32px;
		padding: 2px 9px;
		border-radius: 4px;
		background: var(--bg-panel);
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.canvas > .toolstrip button {
		padding: 0;
	}
	.canvas > .tool-group button:hover:not(:disabled, [aria-pressed='true']) {
		background: var(--control);
	}
	.canvas > .tool-group button[aria-pressed='true'] {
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
		padding: 14px 14px 50px;
		background: var(--bg);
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
		inset-block: 52px 54px;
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

	.outputs-toggle {
		display: inline-flex;
		align-items: center;
		gap: 9px;
		min-block-size: 36px;
		padding: 2px 10px;
		border-radius: 4px;
		font-size: var(--text-base);
		font-weight: 700;
	}
	.outputs-toggle:hover {
		background: var(--control);
	}
	.outputs-toggle[aria-expanded='true'] svg {
		transform: rotate(90deg);
	}

	.export-menu {
		inset: calc(var(--header-h) + 50px) 20px auto auto;
		margin: 0;
		inline-size: min(460px, calc(100vw - 24px));
		max-block-size: calc(100dvh - var(--header-h) - 70px);
		overflow: auto;
		padding: var(--space-2);
		border: 0;
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		box-shadow: var(--shadow-overlay);
	}
	.export-menu:popover-open {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px 14px;
	}
	.export-menu > div {
		display: grid;
		align-content: start;
	}
	.export-menu > div:nth-child(1) {
		grid-row: span 2;
	}
	.export-menu p {
		margin: 0;
		padding: 6px 12px 4px;
		font-weight: 700;
	}
	.export-colors {
		grid-column: 1 / -1;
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
		.desk {
			min-block-size: 620px;
		}
		.panel-toggles,
		.outputs-toggle,
		.canvas > .tool-group .maximize {
			display: none;
		}
		.panel {
			position: static;
			inline-size: auto;
			block-size: clamp(320px, 60dvh, 560px);
			margin: 0 var(--space-3) var(--space-3);
			box-shadow: none;
		}
		.panel header .seg {
			flex: 1;
			overflow-x: auto;
		}
		.seg button,
		.find,
		.net-bar button,
		.canvas > .tool-group button {
			min-block-size: 40px;
		}
		.canvas > .tool-group button {
			min-inline-size: 40px;
		}
		.drawing-foot .net-bar {
			flex: 1 0 100%;
		}
		.cable-modes {
			flex: 1;
		}
		.export-menu {
			inset: calc(var(--header-h) + 60px) 12px auto auto;
		}
	}
</style>
