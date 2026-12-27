import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

interface ManifestEntry {
	readonly file: string;
	readonly name?: string;
	readonly src?: string;
	readonly imports?: readonly string[];
	readonly dynamicImports?: readonly string[];
	readonly isDynamicEntry?: boolean;
}

const CLIENT_ROOT = join(process.cwd(), '.svelte-kit/output/client');
const MANIFEST_PATH = join(CLIENT_ROOT, '.vite/manifest.json');
/*
 * Raised from 22 KiB to 25 for Svelte 5.60.2 / SvelteKit 3.5.0 / Vite 8.4.1:
 * Svelte's shared `index-client` runtime chunk grew from 19.9 KiB (53.24 kB raw)
 * under Svelte 5.57.2 to 24.09 KiB gzip (24,671 B, 64.39 kB raw) with no added
 * application code.
 */
/* Raised to 25.5 KiB for the Continuity redesign: the page's extra bindings keep 0.17 KiB
 * more of that same Svelte chunk, measured 25.07 KiB. The playground's own chunk is 24.1. */
/* Raised to 28.5 KiB for the full playground, measured 27.9: five source formats, undo history,
 * file opening and netlist export share one page state. Its panels, outputs and the editors for
 * the other formats are separate chunks that load when opened. */
const MAX_SINGLE_JS_GZIP = 28.5 * 1024;
/*
 * The compiler is the one chunk allowed to be large, because it is the one
 * chunk nobody downloads unless they start an authoring surface. It runs in a
 * native worker so a legal worst-case compile cannot block the document thread.
 * Keep it emitted once, referenced only by the tiny compiler facade, and out of
 * Vite's document module graph.
 */
const COMPILER_MODULE = 'node_modules/@schemd/core/dist/index.js';
const COMPILER_WORKER = /\/workers\/compile-browser\.worker-[^/]+\.js$/;
/*
 * Worker isolation adds a small message/validation boundary to the compiler's
 * public entry. Budget it separately instead of concealing it inside an
 * inflated application allowance. The combined ceiling is exactly the sum.
 *
 * Raised from 36 KiB for `@schemd/core` 0.5, which added relative placement.
 * That is a language feature, so it cannot tree-shake out of anything that
 * parses — the compiler's own package budget went 35 → 37 KiB in the same
 * release and this ceiling was simply never moved to match. Recorded here
 * rather than absorbed.
 *
 * Importing the five symbols the worker actually uses through their subpaths
 * was measured first and rejected: it saved 0.4 KiB, which is not enough to
 * stay under 36 KiB, and it would leave nothing importing `index.js` — which
 * is the module the leak assertion below keys on, so the guard would quietly
 * become vacuous. A smaller number is not worth a weaker check.
 *
 * Raised again from 38 KiB for `@schemd/core` 0.7, which measured 38.4 KiB
 * here. Three items in that release account for it: the `ByteWriter`, the
 * router arena, and bundle nudging — roughly 0.94 KiB between them against
 * 0.6, and the compiler's own tree-shaken budget moved 34 → 35 KiB in the same
 * release for the same reason. None of it tree-shakes out of a worker that
 * compiles: nudging is reached from the router, so every document that routes
 * carries it. Recorded against the capability rather than absorbed, on the
 * same terms as the 0.5 rise above.
 *
 * Raised again from 39 KiB to 43 for `@schemd/core` 0.8, which measured
 * 41.7 KiB here — 3.3 KiB over 0.7, the same rise the compiler's own budgets
 * recorded (35 → 38 KiB tree-shaken, 37 → 41 KiB for the whole entry). Trunk
 * branches and sub-circuits are both syntax, so neither tree-shakes out of a
 * worker that parses; about a third of each is diagnostic text the compiler
 * keeps on purpose. The edge-price cache is 127 B of it. Headroom is left at
 * roughly what 0.7 left, not widened.
 *
 * Raised again from 43 KiB to 48 for `@schemd/core` 1.0, which measured
 * 46.7 KiB here — about 5 KiB over 0.8, the rise the compiler's own budgets
 * recorded for the rebuild (40 → 42 KiB tree-shaken, 43 → 45 KiB for the whole
 * entry, on top of the 0.8 figures): routing by net with negotiated
 * congestion, exact integer geometry, measured text, and the diagnostics
 * model behind `diagnoseSchematic`. Headroom stays near what 0.8 left.
 *
 * Raised again from 48 KiB to 50 for `@schemd/core` 1.1, which measured
 * 48.6 KiB here — the 1.8 KiB the compiler's own budgets recorded for
 * `fit=wires`, terminal alignment and their diagnostics (42.7 → 44.6 KiB
 * gzip tree-shaken). It stays in the lazy worker, off every document's path.
 *
 * Raised from 50 KiB to 52 for `@schemd/core` 1.4.0, which measured 50.4 KiB
 * here — the ~1.8 KiB added by measured sheets (`bounds="auto"`) and draft
 * placement for unplaced declarations (`draft.ts`), matching the compiler's own
 * +2 KiB ceiling move (44 → 46 KiB tree-shaken, 47 → 49 KiB whole entry).
 *
 * Raised from 52 KiB to 54 for `@schemd/core` 1.5.0, which measured 53.04 KiB
 * (54,309 B) here — reflecting the +1.5 KiB gzip added to the full package entry
 * (49,493 → 50,992 B) by declarative label control, 73 new math commands and the
 * O(E log E) routing/join indexes, on top of the Explode evidence boundary added
 * in #41. Stays in the lazy worker, off every document's path.
 */
// The worker now includes structured diagnostics, design-rule inspection and source formatting.
// Measured 62.95 KiB gzip on 1.6.1; raised to 66 KiB for `@schemd/core` 1.7.0 (measured 64.9 KiB
// gzip), reflecting IEC 60617 drafting standards, switch glyphs, standalone/palette CSP rendering
// and the `export-csp` worker action. Stays off every document's eager path.
// Optional geometry snapshots for cross-compiler comparison measured 66.1 KiB.
// Raised to 72 KiB, measured 71.0: the worker now also reads and writes `@schemd/json`,
// so a private circuit viewed as JSON is converted in the browser instead of on the server.
// Raised to 76 KiB, measured 74.1: the worker now loads its JSON and diagnostics code as chunks
// of its own, which compress less well apart. The figure covers the worker and those chunks.
// Raised to 80 KiB for `@schemd/core` 1.10.0, measured 78.3: the voltage and current references,
// and the search for a clear place for each, are in the compiler and in its diagnostics.
const MAX_COMPILER_JS_GZIP = 80 * 1024;
/*
 * The second worker runs every companion package (layout, JSON, CircuiTikZ, MCP) beside its own
 * copy of the compiler. A page starts it only when a visitor runs a package, opens another format
 * or asks for an output, so it is budgeted apart from the documents. Measured 104.7 KiB.
 * Raised to 114 KiB for `@schemd/core` 1.10.0, measured 111.9.
 */
const PACKAGES_WORKER = /\/workers\/packages\.worker-[^/]+\.js$/;
const MAX_PACKAGES_JS_GZIP = 114 * 1024;
/*
 * The third worker holds the four engines of the labs beside the compiler that reads their source.
 * Only a lab page starts it. Raised from 72 to 74 KiB (measured 72.8 KiB): convergence checks,
 * t=0 initial-condition solving, conflicting supply checks, quantum branch/register guards,
 * 3-valued flip-flop propagation, SPICE switching TMAX, and compound value rejection.
 * Raised to 77 KiB for `@schemd/core` 1.10.0, measured 75.7.
 */
const LAB_WORKER = /\/workers\/lab\.worker-[^/]+\.js$/;
const MAX_LAB_WORKER_JS_GZIP = 77 * 1024;
/*
 * Raised from 146/182 KiB in 0.4. The laboratory grew from five environments
 * to thirteen, and each one ships its own lazily loaded chunk plus its share
 * of the shared instrument shell; the document budget had been exceeded on
 * `main` since that landed. These ceilings are set just above the measured
 * cost of the current catalogue, so the next unaccounted regression still
 * fails here rather than reaching a visitor.
 *
 * Raised again for the live install-telemetry page: `query.live` ships a
 * streaming client runtime that static pages do not, and it is loaded by the
 * route that needs it.
 *
 * Raised from 162/198 KiB for three additions: the compiler inspector, which is
 * a whole route and the largest of the three; the guided diagram tour; and
 * drag-to-edit in the playground. All three are real client surfaces, so their
 * cost belongs here rather than being hidden. Verified first that none of it is
 * accidental — no `#lib/server` module reaches the client, and the tour's only
 * import from one is a type, which is erased.
 *
 * Raised from 168 KiB for the site footer and the two shared chart components.
 * Measured against the same build with only those changes removed: 166.1 →
 * 170.6 KiB, so **4.5 KiB, none of it the compiler** — the worker chunk is
 * byte-identical across both builds, and its own rise in the ceiling above is a
 * separate matter with a separate cause. The footer lands in the shared entry
 * because it is mounted in the layout; `TimeSeries` and `BarSeries` are shared
 * by the downloads, coverage, and conformance routes, and they carry the
 * crosshair, the keyboard stepping, and the table view that the hand-rolled
 * per-page SVG they replaced had none of. That last part is why this is worth
 * 4.5 KiB rather than a saving: the retired chart's only readout was a native
 * `<title>` tooltip, which no keyboard reaches.
 *
 * Lowered from 172 KiB to 164 after retiring the Chua and PLL laboratories:
 * measured 161.5 KiB. A ceiling left ten kilobytes above the artefact stops
 * being a gate, so it comes back down whenever the catalogue shrinks — the same
 * reason it goes up when the catalogue grows.
 *
 * Back to 172 for `adder and other simulations`, measured 169.2 KiB. That
 * commit reinstated `AdderSim` and `BellSim` as bespoke components and added
 * `SimulationWorkbench` beside them — roughly 1,500 lines of client code that
 * the manifest migration had removed, which is what the 164 figure had been
 * calibrated against. Recorded against the change that caused it rather than
 * absorbed, and verified by measuring the same build with it stashed.
 *
 * Explicitly *not* the documentation highlighter: Shiki runs only in
 * `#lib/server`, and the same build measures 169.2 KiB with and without it.
 */
/*
 * Raised to 174 for the sheet migration of the instruments and evidence pages,
 * measured 173.0 KiB: `SheetFrame` now frames eight more route mastheads and
 * the playground canvas, and the workspace shell carries a title block, about
 * 1 KiB between them.
 *
 * Raised to 176 for SvelteKit 3 and Svelte 5.57, measured 174.7 KiB against
 * 173.5 before. The build of the previous main, measured beside this one,
 * shows the growth entirely in the shared chunks the framework runtime lives
 * in (101.8 to 104.2 KiB gzip across all of them); the route nodes, which
 * hold the site's own code, shrank from 68.6 to 67.9. No application code
 * changed beyond import specifiers.
 *
 * Raised to 182 for the v2 laboratory bench, measured 180.1 KiB: on-part
 * controls, probe clips, a canvas oscilloscope, and current flow, shared by the
 * labs that move onto it (RC and buck first). It is one lazy chunk of 4.9 KiB
 * that loads only with a lab, never with a document. As the remaining labs move
 * over, the components the bench replaces (LabShell, SimulationWorkbench,
 * Oscilloscope, ProbeHud) lose their last importer and come out, which should
 * bring this back down.
 *
 * Lowered to 180 with every lab on the bench and those four components
 * removed, measured 179.6 KiB: the bench is shared by eleven labs now, so it
 * costs its 4.9 KiB once.
 *
 * Raised to 210 for seven new laboratories (transmission line, PLL, class-D,
 * PID, sigma-delta, UART, phase kickback), measured 208.4 KiB. This ceiling
 * sums every emitted chunk, and 21.3 KiB of the rise is the seven lab chunks
 * themselves (2.7–3.4 KiB each), each loaded only when its lab opens; most of
 * the rest is their models and the shared dock plot. The models live in one
 * module per lab, re-exported from `simulation-models.ts`, so opening an
 * existing lab downloads none of the new physics.
 */
/* English/Spanish UI, locale routing and the template gallery add 8.8 KiB
 * to the 209.4 KiB English-only redesign. Static message references are
 * compacted and catalogs are scoped by locale and section, reducing the first
 * localization build from 224.8 to 218.2 KiB. The compiler stays in its worker
 * under its separate, unchanged 50 KiB ceiling. */
/* Raised from 226 to 234 KiB for the Plotter Sheet redesign, measured 231.0 KiB
 * (+8.4 KiB gzip across PlotterBed's XY pen-plotter carriage, 4-stage compiler
 * scrubber, 4-plate 3D optical Explode stack with CTM-transformed footprints,
 * source-map callouts, drag-to-orbit slant controls, live signal pulse engine,
 * calibrated ruler chrome, and shared compact CodeEditor wiring). The compiler
 * remains strictly in its lazy worker (50.4 KiB / 52.0 KiB). */
/* Raised from 234 to 235 KiB for the evidence-drawn Explode plates. They
 * first measured 234.9 KiB; dropping the pixel-measured fallback overlays and
 * the HUD's source quote brought them to 234.0 KiB (44 bytes under), too
 * close to hold across Bun releases. The new plates add keep-out, draft,
 * congestion, via and net-isolation overlays, scrubber-synced plates, and
 * keyboard and preset views; the compiler stays in its worker. */
/* Raised from 235 to 240 KiB for Svelte 5.60.2 / SvelteKit 3.5.0 / Vite 8.4.1,
 * measured 238.45 KiB (+4.45 KiB gzip against the identical 1.5.0 source tree
 * built under Svelte 5.57.2; 4.19 KiB of the rise is `index-client`).
 * Raised from 240 to 245 KiB for the /changelog revision-ledger redesign and
 * shared TimeSeries milestone/range/select props, measured 242.9 KiB (+4.45 KiB
 * gzip across route-scoped /changelog JS, shared TimeSeries options, and
 * derived state replacing cascading $effect resets on /docs).
 * Raised from 245 to 250 KiB for the `@schemd/core` 1.6.0 web surfaces: the
 * new server-loaded `/grammar` explorer route, `/inspector`'s 8th Format stage,
 * structured diagnostic sub-codes/hints and label-overlap repair table, and
 * Playground's `Format source` / `Freeze coordinates` actions (calling
 * `POST /api/format`), measured 247.98 KiB (+5.1 KiB gzip total). All three new
 * `@schemd/core/{grammar,diagnostics,format}` subpaths stay strictly server-side
 * and the lazy compiler worker remains unchanged at 53.08 KiB gzip. */
// The comparison editor, local TeX reader, canvas controls and read-only viewer
// bring the measured total across all document chunks to about 266 KiB.
// Package directory and shared guide route bring the aggregate to 269.4 KiB.
// Shared package navigation and three lazy tool routes add about 12 KiB across all routes.
// Raised to 294 KiB for `@schemd/core` 1.7.0 controls (IEEE/IEC standard + CSP standalone export)
// and the unified multi-package UI (global PackageSwitcher, interactive Stack Builder + topology,
// datasheet variant tabs, MCP capabilities tabs, and Home/Docs/Changelog/Downloads ecosystem bridges),
// measured 291.6 KiB gzip across all routes combined.
// Raised to 306 KiB for the `@schemd/circuitikz` 0.1.0 web experience: the interactive
// `/packages/circuitikz` studio, structured API reference cards, filterable supported-subset
// explorer, diagnostics reference, and lazy-loaded Playground CircuiTikZ Studio, measured
// 303.3 KiB gzip across all routes combined. `@schemd/circuitikz` itself stays strictly on
// the server (`POST /api/circuitikz`), leaving the compiler worker untouched under 66 KiB.
// Two Rust routes share one project reader. 309.9 KiB total across all routes,
// including the on-demand ZIP writer. Per-chunk and compiler limits are unchanged.
// Includes native-worker glue, selection, local Cargo generation and the lazy
// comparison dialog across all routes. No WebAssembly is bundled into JS.
// Package directory, linked circuit inspector and SPICE reader. The optional
// local adapter stays in a worker. Keep the single-chunk limit unchanged.
// Raised to 350 KiB for the Continuity redesign, measured 347.5 across all routes combined:
// net identity and paths, drafts with a review, the outputs pane and the home page's
// followed net. Outputs, Parts, Sheet, the draft bar and the command palette load on demand.
// Lowered to 280 when the eighteen lab components gave way to one page and raw engine files moved
// to /api/lab-engine; measured 266.3.
const MAX_DOCUMENT_JS_GZIP = 280 * 1024;
/* Exactly the sum of the four ceilings above, as the compiler note says. */
const MAX_ALL_JS_GZIP =
	MAX_DOCUMENT_JS_GZIP + MAX_COMPILER_JS_GZIP + MAX_PACKAGES_JS_GZIP + MAX_LAB_WORKER_JS_GZIP;
/* One page component runs all the labs. The engines and the lesson text must stay out of it. */
// Raised to 68 KiB, measured 66.2: panning by finger and key, the small map of a dense drawing, and
// changes that can be taken back without losing the reader's own edits.
// Raised to 72 KiB, measured 69.9: each lab is stored apart and tabs hear of each other, a change is
// placed by its own line, a step opens at the parts that its text names, and bench.ts validates
// compound expressions and readings windows.
const MAX_LAB_PAGE_RAW = 72 * 1024;
const MAX_MODERN_MATH_FONTS = 320 * 1024;
/*
 * Raw bytes of everything shipped, fonts and CSS included. Raised from 1,100
 * KiB alongside the JavaScript ceilings above and for the same three features;
 * a new route brings its own stylesheet as well as its script.
 *
 * Raised from 1,136 KiB for the footer and the chart components, measured the
 * same way as the document ceiling above: 1,131.6 → 1,149.2 KiB with only
 * those changes removed. Raw grows faster than gzip here because most of the
 * addition is CSS — three components' worth of scoped styles, which compress
 * well and so barely move the gzip figure while still being shipped.
 *
 * Lowered from 1,160 KiB to 1,124 with the two retired laboratories; measured
 * 1,116.7 KiB.
 *
 * Raised to 1,168 for `adder and other simulations`, measured 1,159.0 KiB —
 * the same reinstated components as the document ceiling above, plus their
 * scoped styles, which land here but barely move gzip. About 1.5 KiB of the
 * rise is the documentation highlighter's stylesheet; none of it is highlighter
 * JavaScript, which never leaves the server.
 *
 * Raised to 1,180 for `@schemd/core` 0.8, measured 1,168.8 KiB: the worker's
 * compiler grew about 9 KiB minified for trunk branches and sub-circuits (the
 * 3.3 KiB gzip rise recorded on the compiler ceiling above), plus the editor
 * tokenizer learning `subcircuit`, `expose` and instance lines.
 *
 * Raised to 1,290 for the sheet redesign with `@schemd/core` 1.0, measured
 * 1,275.4 KiB. 82.9 KiB of the rise is the three self-hosted typefaces —
 * Latin subset of the weight axis only, cut from about 540 KiB the font
 * packages would have shipped — and the rest is the 1.0 compiler in the
 * worker (the gzip rise recorded on the compiler ceiling above) and the
 * sheet's frame, title block and landing styles.
 */
/* Briefly 1,305 while the v2 bench lived beside the components it replaces;
   back to 1,290 (measured 1,289.9 KiB) once all eleven labs moved onto it and
   LabShell, SimulationWorkbench, Oscilloscope and ProbeHud came out. */
/* Raised to 1,292 for the curriculum map on the catalogue, measured 1,290.2 KiB:
   its link layer and objective cards, net of the boot log and the per-lab mini
   icons it replaced. */
/* Raised to 1,380 for the seven new laboratories, measured 1,377.2 KiB: their
   chunks raw (about 10 KiB each before gzip) and their scoped stylesheets, all
   loaded only with their own lab. */
/* Raised to 1,386 for `@schemd/core` 1.1, measured 1,382.3 KiB: the worker's
   compiler grew about 5 KiB unminified for fitting and terminal alignment. */
/* Raised to 1,470 for the datasheet redesign, measured 1,466.5 KiB. The
   typefaces account for more than all of it: Archivo's width axis and Commit
   Mono in two weights are 185.5 KB, replacing 82.9 KB of the sheet's three
   faces, a net 100.3 KiB. Everything else came out 16.1 KiB smaller, mostly
   the zone rulers, glow styles and front-page prose the datasheet dropped. */
/* Bilingual message calls, locale hooks and the gallery increase emitted files
   from 1,466.5 to 1,493.2 KiB; the catalogs themselves remain server data. */
/* Lowered to 1,365 for the vellum redesign, measured 1,361.0 KiB. Atkinson
   Hyperlegible Next and Mono, both variable on weight, are 51.7 KB against the
   datasheet's 185.5 KB of Archivo and Commit Mono. */
/* Lowered to 1,355 for the vellum brand set, measured 1,351.2 KiB. The icons
   are flat drawings now and shrink from 68.0 KB to 20.2 KB; the social card,
   a real compiled figure, grows from 62.9 KB to 97.3 KB. */
/* Raised from 1,378 to 1,416 KiB for the Plotter Sheet redesign, measured
   1,408.6 KiB (+35.2 KiB raw JS + scoped CSS for PlotterBed's 4-plate optical
   stack with measured footprints & source-map callouts, 3D pulse/flash/hover
   interactivity, home plotter sheet workspace, calibrated top ruler, and
   shared compact CodeEditor; compiler worker stays under its separate 52 KiB gz
   budget). */
/* Raised from 1,416 to 1,424 KiB for the evidence-drawn Explode plates,
   measured 1,422.7 KiB (+7 KiB raw: the four plates' keep-out, draft,
   congestion, via and net overlays with their scoped CSS, and the evidence
   pass in the compiler worker). */
/* Raised from 1,424 to 1,440 KiB for Svelte 5.60.2 / SvelteKit 3.5.0 / Vite 8.4.1,
 * measured 1,434.33 KiB (+11.53 KiB raw against 1,422.8 KiB before the framework
 * upgrade; 11.15 kB of the rise is Svelte's `index-client` runtime chunk).
 * Raised from 1,440 to 1,468 KiB for the /changelog revision-ledger route JS
 * and scoped stylesheet (including sheet pagination controls and compiled
 * Markdown `.notes` prose styles), shared TimeSeries annotations/band, and
 * /examples doc link styles, measured 1,462.8 KiB; compiler worker stays in
 * its separate 54 KiB gzip ceiling and `marked` runs strictly on the server.
 * Raised from 1,468 to 1,484 KiB for the 1.6.0 `/grammar` route chunk/CSS,
 * `/inspector` Format stage + structured diagnostics/label-overlap UI, and
 * Playground format/materialize calls, measured 1,479.08 KiB; `llms.txt`,
 * `llms-full.txt`, `SKILL.md` and `@schemd/core/{grammar,diagnostics,format}`
 * stay strictly on the server (+0.0 KiB client output). */
// Additional editor controls, worker analyses, translations and the embeddable viewer.
// Measured 1,572 KiB including the Vite manifest and all lazy route styles.
// Package navigation, the lazy directory and guide styles measure 1,589.3 KiB overall.
// Includes the package tools, shared SVG export, compatibility matrix/import, MCP presets and release risk strip.
// Raised to 1,692 KiB for `@schemd/core` 1.7.0 and the unified multi-package UI + scoped styles
// (PackageSwitcher, Stack Builder, wired topology, datasheet variants/MCP tabs, and cross-route
// ecosystem bridges), measured 1,678.7 KiB raw client output.
// Raised to 1,745 KiB for the `@schemd/circuitikz` 0.1.0 package studio, structured API/subset
// datasheet sections, and lazy-loaded Playground CircuiTikZ Studio (JS + scoped CSS), measured
// 1,733.3 KiB raw client output.
// Shared Rust guide and project reader measured at 1,746.3 KiB total.
// Compiler comparison and downloads measured 1,773 KiB excluding
// content-addressed Wasm modules, which have separate bounds below.
// Includes the styles and lazy chunks for the package guides and trace controls.
// Raised to 1,880 KiB for the Continuity redesign, measured 1,870.6: the JSON reader in the
// worker, the lazy playground panes and their scoped styles.
// Raised to 2,040 KiB for the full redesign, measured 2,025.6: the packages worker and its chunks
// (every companion package) are the rise. No page loads them until a package runs.
// Kept at 2,040 KiB, measured 2,008.1: moving the raw engine TypeScript sources to /api/lab-engine
// freed ~64 KiB of client output, keeping total client output below main's ceiling.
// Raised to 2,064 KiB for `@schemd/core` 1.10.0, measured 2,052.5: each of the three workers holds
// its own copy of the compiler.
const MAX_CLIENT_OUTPUT = 2_064 * 1024;
function assertBudget(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(`Build budget failed: ${message}`);
}

function kib(bytes: number): string {
	return `${(bytes / 1024).toFixed(1)} KiB`;
}

async function filesBelow(root: string): Promise<readonly string[]> {
	const entries = await readdir(root, { withFileTypes: true });
	const nested = await Promise.all(
		entries.map((entry) => {
			const path = join(root, entry.name);
			return entry.isDirectory() ? filesBelow(path) : Promise.resolve([path]);
		})
	);
	return nested.flat();
}

const manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8')) as Record<string, ManifestEntry>;
const clientFiles = await filesBelow(CLIENT_ROOT);
const javascript = clientFiles.filter((file) => file.endsWith('.js'));
const compilerWorkers = javascript.filter((file) =>
	COMPILER_WORKER.test(`/${relative(CLIENT_ROOT, file).replaceAll('\\', '/')}`)
);
assertBudget(
	compilerWorkers.length === 1,
	`expected one compiler worker, emitted ${compilerWorkers.length}: ${compilerWorkers.join(', ')}`
);
const compilerWorker = compilerWorkers[0]!;
const compilerWorkerName = relative(CLIENT_ROOT, compilerWorker).replaceAll('\\', '/');
/** A worker and every chunk it can load, found by following the names inside each file. */
async function workerGraph(entry: string): Promise<ReadonlySet<string>> {
	const chunks = javascript.filter((file) =>
		file.replaceAll('\\', '/').includes('/workers/chunks/')
	);
	const found = new Set([entry]);
	for (const file of found) {
		const source = await readFile(file, 'utf8');
		for (const chunk of chunks)
			if (source.includes(chunk.replaceAll('\\', '/').split('/').at(-1)!)) found.add(chunk);
	}
	return found;
}
const packagesWorkers = javascript.filter((file) =>
	PACKAGES_WORKER.test(`/${relative(CLIENT_ROOT, file).replaceAll('\\', '/')}`)
);
assertBudget(packagesWorkers.length === 1, 'expected one packages worker');
const labWorkers = javascript.filter((file) =>
	LAB_WORKER.test(`/${relative(CLIENT_ROOT, file).replaceAll('\\', '/')}`)
);
assertBudget(labWorkers.length === 1, 'expected one lab worker');
const compilerGraph = await workerGraph(compilerWorker);
const packagesGraph = await workerGraph(packagesWorkers[0]!);
const labGraph = await workerGraph(labWorkers[0]!);
assertBudget(
	![...packagesGraph].some((file) => compilerGraph.has(file)),
	'the two workers share a chunk, so starting one would load part of the other'
);
assertBudget(
	![...labGraph].some((file) => compilerGraph.has(file) || packagesGraph.has(file)),
	'the lab worker shares a chunk with another worker'
);
const compilerFacade = Object.values(manifest).find((entry) => entry.name === 'compile-client');
assertBudget(compilerFacade, 'the compiler worker facade is missing from the client manifest');
assertBudget(
	manifest[COMPILER_MODULE] === undefined,
	'the schemd compiler leaked into the document module graph instead of its worker'
);
for (const subpath of ['grammar.js', 'diagnostics.js', 'format.js']) {
	assertBudget(
		manifest[`node_modules/@schemd/core/dist/${subpath}`] === undefined,
		`@schemd/core/${subpath.replace('.js', '')} leaked into the client module graph`
	);
}

let allJavascriptGzip = 0;
let documentJavascriptGzip = 0;
let compilerGzip = 0;
let packagesGzip = 0;
let labWorkerGzip = 0;
let largestDocumentJavascript = { file: '', gzip: 0 };
const compilerReferences: string[] = [];
for (const file of javascript) {
	const source = await readFile(file);
	const emittedName = relative(CLIENT_ROOT, file).replaceAll('\\', '/');
	const compressed = gzipSync(source).byteLength;
	allJavascriptGzip += compressed;
	if (compilerGraph.has(file)) {
		compilerGzip += compressed;
		continue;
	}
	if (labGraph.has(file)) {
		labWorkerGzip += compressed;
		continue;
	}
	if (packagesGraph.has(file)) {
		packagesGzip += compressed;
		if (source.includes(compilerWorkerName.split('/').at(-1)!))
			compilerReferences.push(emittedName);
		continue;
	}
	documentJavascriptGzip += compressed;
	if (source.includes(compilerWorkerName.split('/').at(-1)!)) {
		compilerReferences.push(emittedName);
	}
	if (compressed > largestDocumentJavascript.gzip) {
		largestDocumentJavascript = { file: emittedName, gzip: compressed };
	}
}
assertBudget(
	compilerReferences.length === 1 && compilerReferences[0] === compilerFacade.file,
	`compiler worker is referenced outside its facade: ${compilerReferences.join(', ')}`
);
assertBudget(
	largestDocumentJavascript.gzip <= MAX_SINGLE_JS_GZIP,
	`${largestDocumentJavascript.file} is ${kib(largestDocumentJavascript.gzip)} gzip; limit ${kib(MAX_SINGLE_JS_GZIP)}`
);
assertBudget(
	compilerGzip <= MAX_COMPILER_JS_GZIP,
	`the lazily loaded compiler chunk is ${kib(compilerGzip)} gzip; limit ${kib(MAX_COMPILER_JS_GZIP)}`
);
assertBudget(
	packagesGzip <= MAX_PACKAGES_JS_GZIP,
	`the lazily loaded packages worker is ${kib(packagesGzip)} gzip; limit ${kib(MAX_PACKAGES_JS_GZIP)}`
);
assertBudget(
	labWorkerGzip <= MAX_LAB_WORKER_JS_GZIP,
	`the lab worker is ${kib(labWorkerGzip)} gzip; limit ${kib(MAX_LAB_WORKER_JS_GZIP)}`
);
assertBudget(
	documentJavascriptGzip <= MAX_DOCUMENT_JS_GZIP,
	`document JavaScript is ${kib(documentJavascriptGzip)} gzip; limit ${kib(MAX_DOCUMENT_JS_GZIP)}`
);
assertBudget(
	allJavascriptGzip <= MAX_ALL_JS_GZIP,
	`all client JavaScript is ${kib(allJavascriptGzip)} gzip; limit ${kib(MAX_ALL_JS_GZIP)}`
);

/* Each lab is text on the server and one shared page here, so opening a lab costs this once. The
   engines run in the worker, and their source is fetched when a reader asks to see it. */
const labPage = Object.values(manifest).find((entry) => entry.name === 'Lab');
assertBudget(labPage, 'the shared lab page is missing from the client manifest');
const labPageRaw = (await stat(join(CLIENT_ROOT, labPage.file))).size;
assertBudget(
	labPageRaw <= MAX_LAB_PAGE_RAW,
	`the shared lab page is ${kib(labPageRaw)} raw; limit ${kib(MAX_LAB_PAGE_RAW)}`
);
for (const engine of ['circuit', 'logic', 'quantum', 'states'])
	assertBudget(
		!Object.keys(manifest).includes(`src/lib/labs/engine/${engine}.ts?raw`),
		`the raw source of the ${engine} engine leaked into the client bundle instead of /api/lab-engine`
	);

const legacyMathFonts = clientFiles.filter((file) => /KaTeX_.+\.(?:woff|ttf)$/.test(file));
assertBudget(
	legacyMathFonts.length === 0,
	`legacy KaTeX fonts emitted: ${legacyMathFonts.join(', ')}`
);
const modernMathFonts = clientFiles.filter((file) => /KaTeX_.+\.woff2$/.test(file));
const modernMathFontBytes = (
	await Promise.all(modernMathFonts.map(async (file) => (await stat(file)).size))
).reduce((total, bytes) => total + bytes, 0);
assertBudget(
	modernMathFontBytes <= MAX_MODERN_MATH_FONTS,
	`KaTeX WOFF2 assets are ${kib(modernMathFontBytes)}; limit ${kib(MAX_MODERN_MATH_FONTS)}`
);

const MAX_OPTIONAL_WASM_BYTES = 620 * 1024;
// schemd-spice 0.2.0 sits around 219-221 KiB gzip depending on the runtime's zlib implementation.
const MAX_OPTIONAL_WASM_GZIP_BYTES = 240 * 1024;

const modules = clientFiles.filter((file) => file.endsWith('.wasm'));
for (const file of modules) {
	const bytes = await readFile(file);
	const gzipBytes = gzipSync(bytes).length;
	assertBudget(
		/\/(?:compilers\/(?:local\/)?[a-f0-9]{64}|assets\/convert[.-][\w-]+)\.wasm$/.test(
			file.replaceAll('\\', '/')
		) &&
			bytes.length < MAX_OPTIONAL_WASM_BYTES &&
			gzipBytes < MAX_OPTIONAL_WASM_GZIP_BYTES,
		`Unexpected or oversized Wasm module: ${file} (${kib(bytes.length)} raw, ${kib(gzipBytes)} gzip)`
	);
}
const clientBytes = (
	await Promise.all(
		clientFiles
			.filter((file) => !modules.includes(file))
			.map(async (file) => (await stat(file)).size)
	)
).reduce((total, bytes) => total + bytes, 0);
assertBudget(
	clientBytes <= MAX_CLIENT_OUTPUT,
	`client output is ${kib(clientBytes)}; limit ${kib(MAX_CLIENT_OUTPUT)}`
);

console.info(
	[
		`Build budgets passed: ${kib(clientBytes)} client output plus ${modules.length} optional Wasm module(s)`,
		`${kib(allJavascriptGzip)} total JS gzip`,
		`${kib(documentJavascriptGzip)} document JS gzip`,
		`${kib(largestDocumentJavascript.gzip)} largest document JS chunk`,
		`${kib(compilerGzip)} lazy compiler worker`,
		`${kib(packagesGzip)} lazy packages worker`,
		`${kib(labWorkerGzip)} lazy lab worker, ${kib(labPageRaw)} raw lab page`,
		`${kib(modernMathFontBytes)} WOFF2 math fonts`
	].join(' · ')
);
