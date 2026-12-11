import type { PageServerLoad } from './$types';
import { compileSchematic, parseSchematicFence } from '@schemd/core';
import { fencedDiagrams } from '#lib/schemd-fence.ts';
import { renderReleaseNotes, stripReleaseMarkdown } from '#lib/server/markdown.ts';
import { getRegistry, WEBSITE_CORE_VERSION, type SchemdRelease } from '#lib/server/registry.ts';
import { describedDiagram } from '#lib/server/schemd-figure.ts';
import { versionedRawSources } from '#lib/server/versions.ts';

/** Reference workload used for the installed-version benchmark. */
const BENCH_SOURCE = `port:P0 "in" at (60, 100) #blue
resistor:R1 "R" at (200, 100) #amber
capacitor:C1 "C" at (340, 100) #cyan
nand:N1 "N" at (480, 160) #purple
ground:G1 "gnd" at (340, 220) #slate
port:P1 "out" at (600, 160) #emerald
P0.out -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
C1.out -> N1.in1 #cyan [ortho]
C1.out -> G1.in #slate [ortho]
N1.out -> P1.in #purple [ortho arrow]`;

/** Releases displayed per paginated ledger sheet (keeps >= 10 substantial notes on sheet 1). */
const PAGE_SIZE = 12;

export interface Benchmark {
	readonly version: string;
	readonly minMs: number;
	readonly medianMs: number;
	readonly maxMs: number;
	readonly timings: readonly number[];
	readonly svgBytes: number;
	readonly svg: string;
	readonly width: number;
	readonly height: number;
}

export interface ReleaseSpecimen {
	readonly title: string;
	readonly doc: string;
	readonly svg: string;
	readonly width: number;
	readonly height: number;
}

export type ReleaseKind = 'major' | 'minor' | 'patch' | 'noop';
export type CorpusStatus = 'identical' | 'changed' | 'noop' | 'initial' | 'legacy';
export type FilterMode = 'all' | 'minor' | 'changed';

/** Lightweight per-release row carried for all versions (chart, pickers, counts). */
export interface ReleaseIndexItem {
	readonly version: string;
	readonly publishedAt: string;
	readonly unpackedSize: number | undefined;
	readonly fileCount: number | undefined;
	readonly kind: ReleaseKind;
	readonly line: string;
	readonly corpus: CorpusStatus;
	readonly sizeDelta: number | undefined;
	readonly fileDelta: number | undefined;
	readonly released: boolean;
}

/** Fully rendered ledger row sent only for the active page slice. */
export interface RenderedRelease extends ReleaseIndexItem {
	readonly gitHead: string | undefined;
	readonly lead: string | undefined;
	readonly notesHtml: string | undefined;
	readonly hasMoreNotes: boolean;
	readonly specimen: ReleaseSpecimen | undefined;
}

export interface UpgradeRangeSummary {
	readonly from: string;
	readonly to: string;
	readonly count: number;
	readonly drawingChanges: readonly string[];
	readonly sizeDelta: number | undefined;
	readonly fileDelta: number | undefined;
}

export interface PaginationState {
	readonly page: number;
	readonly pageSize: number;
	readonly totalPages: number;
	readonly totalFiltered: number;
	readonly start: number;
	readonly end: number;
	readonly showAll: boolean;
	readonly tokens: readonly (number | 'gap')[];
}

interface CompiledNotes {
	readonly source: string;
	readonly lead: string;
	readonly hasMore: boolean;
	readonly html: string;
}

/** Releases that altered emitted SVG bytes for existing valid documents. */
const DRAWING_CHANGE_RELEASES = new Set(['1.3.1', '1.0.0', '0.4.0', '0.3.3', '0.3.0']);

/** Releases recorded as byte-identical across existing documents when new syntax is omitted. */
const BYTE_IDENTICAL_RELEASES = new Set([
	'1.6.1',
	'1.6.0',
	'1.5.1',
	'1.5.0',
	'1.4.0',
	'1.3.0',
	'1.2.0',
	'1.1.0',
	'1.0.2',
	'0.8.0',
	'0.7.0',
	'0.6.0',
	'0.5.0',
	'0.3.8',
	'0.3.7',
	'0.3.6',
	'0.3.5',
	'0.3.4'
]);

/** Preferred documentation slug and 1-based fence index for each minor line's specimen. */
const SPECIMEN_PICK: Readonly<Record<string, { readonly slug: string; readonly ordinal: number }>> =
	{
		'1.6': { slug: 'overview', ordinal: 5 },
		'1.5': { slug: 'overview', ordinal: 4 },
		'1.4': { slug: 'overview', ordinal: 3 },
		'1.3': { slug: 'overview', ordinal: 2 },
		'1.2': { slug: 'overview', ordinal: 2 },
		'1.1': { slug: 'fit', ordinal: 1 },
		'1.0': { slug: 'nets', ordinal: 1 },
		'0.8': { slug: 'subcircuits', ordinal: 1 },
		'0.7': { slug: 'grammar', ordinal: 2 },
		'0.6': { slug: 'reading-back', ordinal: 1 },
		'0.5': { slug: 'placement', ordinal: 1 },
		'0.4': { slug: 'overview', ordinal: 1 },
		'0.3': { slug: 'grammar', ordinal: 1 },
		'0.2': { slug: 'overview', ordinal: 1 }
	};

let benchmarkCache: Benchmark | undefined;
let specimenCache: ReadonlyMap<string, ReleaseSpecimen> | undefined;
const compiledNotesCache = new Map<string, CompiledNotes>();

const roundMs = (value: number): number => Math.round(value * 1000) / 1000;

/** Median-of-nine timing for the installed compiler; retains the compiled SVG. */
function runBenchmark(installedVersion: string): Benchmark {
	if (benchmarkCache && benchmarkCache.version === installedVersion) return benchmarkCache;
	const fence = parseSchematicFence('schemd bounds="680x340" title="Benchmark workload"');
	if (!fence) throw new Error('Unreachable: canonical benchmark fence.');
	const timings: number[] = [];
	let svgBytes = 0;
	let svg = '';
	let width = 680;
	let height = 340;
	for (let run = 0; run < 9; run += 1) {
		const startedAt = performance.now();
		const compiled = compileSchematic(BENCH_SOURCE, {
			...fence,
			mode: 'default',
			idPrefix: `bench${run}`
		});
		timings.push(roundMs(performance.now() - startedAt));
		if (run === 0) {
			svgBytes = compiled.metrics.svgBytes;
			svg = describedDiagram(compiled);
			width = compiled.sheet.width;
			height = compiled.sheet.height;
		}
	}
	timings.sort((a, b) => a - b);
	benchmarkCache = {
		version: installedVersion,
		minMs: timings[0]!,
		medianMs: timings[4]!,
		maxMs: timings[8]!,
		timings,
		svgBytes,
		svg,
		width,
		height
	};
	return benchmarkCache;
}

/** Compile one live SVG specimen per documented minor line, cached once per process. */
function loadSpecimens(): ReadonlyMap<string, ReleaseSpecimen> {
	if (specimenCache) return specimenCache;
	const out = new Map<string, ReleaseSpecimen>();
	for (const [line, pick] of Object.entries(SPECIMEN_PICK)) {
		const sources = versionedRawSources(line);
		if (!sources) continue;
		const entry = Object.entries(sources).find(([path]) => path.endsWith(`/${pick.slug}.md`));
		if (!entry) continue;
		const diagrams = [...fencedDiagrams(entry[1])];
		const chosen = diagrams[pick.ordinal - 1] ?? diagrams[0];
		if (!chosen) continue;
		const fence = parseSchematicFence(chosen.spec);
		if (!fence) continue;
		try {
			const compiled = compileSchematic(chosen.source, {
				...fence,
				mode: 'default',
				idPrefix: `cl-${line.replace('.', '-')}`
			});
			out.set(line, {
				title: fence.title,
				doc: pick.slug,
				svg: describedDiagram(compiled),
				width: compiled.sheet.width,
				height: compiled.sheet.height
			});
		} catch {
			/* Skip a specimen that fails under an unexpected compiler build. */
		}
	}
	specimenCache = out;
	return out;
}

function classifyKind(version: string): ReleaseKind {
	if (version === '1.0.1') return 'noop';
	const [major = 0, minor = 0, patch = 0] = version.split('-')[0]!.split('.').map(Number);
	if (minor === 0 && patch === 0 && major > 0) return 'major';
	if (patch === 0) return 'minor';
	return 'patch';
}

function classifyCorpus(version: string): CorpusStatus {
	if (version === '1.0.1') return 'noop';
	if (version === '0.1.0') return 'initial';
	if (DRAWING_CHANGE_RELEASES.has(version)) return 'changed';
	if (BYTE_IDENTICAL_RELEASES.has(version)) return 'identical';
	return 'legacy';
}

/** Split the first complete sentence without cutting mid-word or on dotted versions. */
function firstSentence(plain: string): { readonly lead: string; readonly hasMore: boolean } {
	const cleaned = plain.trim();
	const match = /^[^]*?(?<!\b\d)\.(?:\s+|$)/.exec(cleaned);
	if (!match) return { lead: cleaned, hasMore: false };
	const lead = match[0].trim();
	return { lead, hasMore: cleaned.length > lead.length };
}

function hasRichMarkdown(source: string): boolean {
	for (const line of source.split('\n')) {
		const trimmed = line.trimStart();
		if (
			/^#{1,6}\s/.test(trimmed) ||
			/^(?:[-*+]|\d+\.)\s/.test(trimmed) ||
			trimmed.startsWith('```') ||
			trimmed.startsWith('~~~') ||
			trimmed.startsWith('>')
		) {
			return true;
		}
	}
	return source.includes('`') || source.includes('**') || source.includes('](');
}

/** Compile and cache Markdown notes once per release version / body revision. */
function compileNotes(version: string, raw: string | undefined): CompiledNotes | undefined {
	if (!raw || !raw.trim()) return undefined;
	const cached = compiledNotesCache.get(version);
	if (cached && cached.source === raw) return cached;
	const plain = stripReleaseMarkdown(raw);
	const split = firstSentence(plain);
	const html = renderReleaseNotes(raw);
	const entry: CompiledNotes = {
		source: raw,
		lead: split.lead,
		hasMore: split.hasMore || hasRichMarkdown(raw),
		html
	};
	compiledNotesCache.set(version, entry);
	return entry;
}

interface InternalRelease {
	readonly raw: SchemdRelease;
	readonly index: ReleaseIndexItem;
	readonly attachLineSpecimen: boolean;
}

function indexReleases(releases: readonly SchemdRelease[]): readonly InternalRelease[] {
	/* Walk oldest-first to compute signed size and file deltas against the prior known release. */
	const chronological = [...releases].reverse();
	let prevSize: number | undefined;
	let prevFiles: number | undefined;
	const seenLines = new Set<string>();
	const indexedChrono: InternalRelease[] = chronological.map((release) => {
		const [major = '0', minor = '0', patchRaw = '0'] = release.version.split('.');
		const line = `${major}.${minor}`;
		const patch = patchRaw.split('-')[0];
		const sizeDelta =
			release.unpackedSize !== undefined && prevSize !== undefined
				? release.unpackedSize - prevSize
				: undefined;
		const fileDelta =
			release.fileCount !== undefined && prevFiles !== undefined
				? release.fileCount - prevFiles
				: undefined;
		if (release.unpackedSize !== undefined) prevSize = release.unpackedSize;
		if (release.fileCount !== undefined) prevFiles = release.fileCount;
		const attachLineSpecimen = patch === '0' && !seenLines.has(line);
		if (attachLineSpecimen) seenLines.add(line);
		return {
			raw: release,
			attachLineSpecimen,
			index: {
				version: release.version,
				publishedAt: release.publishedAt,
				unpackedSize: release.unpackedSize,
				fileCount: release.fileCount,
				kind: classifyKind(release.version),
				line,
				corpus: classifyCorpus(release.version),
				sizeDelta,
				fileDelta,
				released: release.released
			}
		};
	});
	return indexedChrono.reverse();
}

function parseFilter(raw: string | null): FilterMode {
	if (raw === 'minor' || raw === 'changed') return raw;
	return 'all';
}

function buildPageTokens(current: number, total: number): readonly (number | 'gap')[] {
	if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
	const wanted = new Set([1, total, current - 1, current, current + 1]);
	const sorted = [...wanted].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
	const tokens: (number | 'gap')[] = [];
	for (const num of sorted) {
		const prev = tokens.at(-1);
		if (typeof prev === 'number' && num - prev > 1) tokens.push('gap');
		tokens.push(num);
	}
	return tokens;
}

export const load: PageServerLoad = async ({ url }) => {
	const registry = await getRegistry();
	const all = indexReleases(registry.releases);
	const versions = new Set(all.map((entry) => entry.index.version));

	const filter = parseFilter(url.searchParams.get('filter'));
	const fromParam = url.searchParams.get('from');
	const toParam = url.searchParams.get('to');
	const selectedFrom = fromParam && versions.has(fromParam) ? fromParam : '';
	const selectedTo = toParam && versions.has(toParam) ? toParam : '';

	/* Compute optional upgrade range oldest -> newest. */
	const chronological = [...all].reverse();
	let upgradeRange: UpgradeRangeSummary | null = null;
	let rangeVersions: Set<string> | null = null;
	if (selectedFrom && selectedTo && selectedFrom !== selectedTo) {
		const a = chronological.findIndex((entry) => entry.index.version === selectedFrom);
		const b = chronological.findIndex((entry) => entry.index.version === selectedTo);
		if (a >= 0 && b >= 0) {
			const lo = Math.min(a, b);
			const hi = Math.max(a, b);
			const older = chronological[lo]!.index;
			const newer = chronological[hi]!.index;
			const span = chronological.slice(lo + 1, hi + 1);
			rangeVersions = new Set(chronological.slice(lo, hi + 1).map((entry) => entry.index.version));
			upgradeRange = {
				from: older.version,
				to: newer.version,
				count: span.length,
				drawingChanges: span
					.filter((entry) => entry.index.corpus === 'changed')
					.map((entry) => entry.index.version),
				sizeDelta:
					older.unpackedSize !== undefined && newer.unpackedSize !== undefined
						? newer.unpackedSize - older.unpackedSize
						: undefined,
				fileDelta:
					older.fileCount !== undefined && newer.fileCount !== undefined
						? newer.fileCount - older.fileCount
						: undefined
			};
		}
	}

	const counts = {
		all: all.length,
		minor: all.filter((entry) => entry.index.kind === 'major' || entry.index.kind === 'minor')
			.length,
		changed: all.filter((entry) => entry.index.corpus === 'changed').length
	};

	const filtered = all.filter((entry) => {
		if (rangeVersions && !rangeVersions.has(entry.index.version)) return false;
		if (filter === 'minor') return entry.index.kind === 'major' || entry.index.kind === 'minor';
		if (filter === 'changed') return entry.index.corpus === 'changed';
		return true;
	});

	const pageParam = url.searchParams.get('page');
	const showAll = pageParam === 'all';
	const totalFiltered = filtered.length;
	const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
	const parsedPage = Number.parseInt(pageParam ?? '1', 10);
	const page = showAll
		? 1
		: Number.isFinite(parsedPage)
			? Math.min(totalPages, Math.max(1, parsedPage))
			: 1;
	const startIndex = showAll ? 0 : (page - 1) * PAGE_SIZE;
	const slice = showAll ? filtered : filtered.slice(startIndex, startIndex + PAGE_SIZE);

	const specimens = loadSpecimens();
	const pageReleases: RenderedRelease[] = slice.map((entry) => {
		const compiled = compileNotes(entry.index.version, entry.raw.notes);
		return {
			...entry.index,
			gitHead: entry.raw.gitHead,
			lead: compiled?.lead || undefined,
			notesHtml: compiled?.html || undefined,
			hasMoreNotes: compiled?.hasMore ?? false,
			specimen: entry.attachLineSpecimen ? specimens.get(entry.index.line) : undefined
		};
	});

	const pagination: PaginationState = {
		page,
		pageSize: PAGE_SIZE,
		totalPages,
		totalFiltered,
		start: totalFiltered === 0 ? 0 : startIndex + 1,
		end: startIndex + pageReleases.length,
		showAll,
		tokens: buildPageTokens(page, totalPages)
	};

	return {
		index: all.map((entry) => entry.index),
		pageReleases,
		counts,
		filter,
		selectedFrom,
		selectedTo,
		upgradeRange,
		pagination,
		latest: registry.latest,
		live: registry.live,
		syncedAt: registry.syncedAt,
		benchmark: runBenchmark(WEBSITE_CORE_VERSION)
	};
};
