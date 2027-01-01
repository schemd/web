# schemd web

The Svelte 5 and SvelteKit 3 documentation site, IDE, and simulation laboratory for
[`@schemd/core`](https://github.com/schemd/core). Schemd is pronounced _“skemd”_
(`/skɛmd/`).

The site serves fifteen documentation lines (`0.2` through `1.7`), a native-textarea browser IDE, an ecosystem package hub for `@schemd/*`, release and coverage
reports, and eighteen laboratories covering digital, analog, quantum, power and
control systems. English, Spanish, German, and French interfaces share the same routes; localized URLs begin with `/es`, `/de`, and `/fr`.

## Run it

Requirements: Node.js 24 or newer and Bun.

```sh
bun install --frozen-lockfile
bun run dev
```

The production target is a long-running adapter-bun process:

```sh
bun run build
HOST=0.0.0.0 PORT=3000 bun run start
```

The Bun adapter assumes HTTPS behind a proxy. Set `SCHEMD_ORIGIN` when building for a known
public origin. For a local production preview with working form submissions:

```sh
SCHEMD_ORIGIN=http://127.0.0.1:4173 bun run build
bun run start:test
```

Playwright applies that local build origin automatically. Only trust proxy headers that your
reverse proxy overwrites; the adapter also supports `PROTOCOL_HEADER`, `HOST_HEADER`,
`ADDRESS_HEADER`, `XFF_DEPTH`, `BODY_SIZE_LIMIT` and `SHUTDOWN_TIMEOUT`.

## Architecture

- Svelte 5 runes, strict TypeScript, native CSS, and `@sveltejs/adapter-bun`
- `@schemd/core` 1.7 (with `@schemd/layout` and `@schemd/json` installed), plus independently versioned documentation from 0.2 through 1.7 (Spanish for 1.2–1.7; German and French from 1.7)
- a native-textarea IDE with syntax paint, completion, diagnostics, find/replace, keyboard editing,
  command palette, shareable URLs, and crash-safe local drafts—no editor framework
- eighteen labs that run from their own schemd source (`src/lib/labs`): one page component and one
  worker with four engines (circuit, logic, quantum and state machine), described below
- KaTeX formulas rendered on the server, with accessible MathML
- bounded, isolated server compilation with host-supplied compiler limits, a wall-clock worker
  deadline, a finite queue, rate limiting, and a byte-bounded LRU
- registry and documentation caches with finite keys, stale fallback, single-flight refresh, and
  abort deadlines

The playground, live editors, inspector and viewer use a lazy compiler worker. The core compiler stays out of the eager client graph.

## Playground

Opening an example from the docs preserves its fence title, bounds, symbol standard (`ieee` or `iec`) and label mode. Historical docs open the current playground. The toolbar identifies the installed compiler even on a link to an older release. A shared URL with source alone uses measured bounds. Explicit dimensions stay fixed until the author changes them.

[Playground screenshot](docs/playground.png) · [Playground on a phone](docs/playground-mobile.png) · [Example gallery on mobile](docs/examples-mobile.png)

- The drawing is the largest pane. Source sits on its left, and **Outputs** opens two forms of the circuit underneath: JSON, a SPICE netlist, a KiCad netlist, the SVG source, a Markdown fence, a description in words, a measurement, nets or checks. Panes resize by drag or arrow keys, and **Maximize** gives the drawing the whole workspace. A phone shows Drawing, Source, Outputs or Inspect, one at a time.
- Choose the circuit's title to rename it, open an example, open a file or start again. The file type is read from the name and the contents.
- Choose a net in the list, on a wire or in any text pane to follow it everywhere. It keeps its colour and pins when lines move or names change. If an edit splits, joins or removes it, the page says so and asks which net to follow. **Focus** draws a path for that net, **Continuity** for every net and **Clean** for none.
- The source pane has five forms: schemd, CircuiTikZ, JSON, SPICE and KiCad. JSON and SPICE are views of your source until you edit them. CircuiTikZ and KiCad schematics are read only as input. An edit in any of them starts a draft that lists what it would change. **Apply to source** replaces the source and can be undone, **Cancel draft** discards it and **Open as copy** puts it in a new tab. If the source changed after the draft began, review the draft again before applying it.
- **Undo** and **Redo** step through every change made to the source by a button, a drag or a draft. Command/Control + Z does the same when the cursor is outside a text field. Inside the editor it undoes typing.
- **Add part** inserts a declaration at the cursor. A blank line takes the new declaration. At the start of a statement, the part goes above it. Inside a statement, it goes below to keep the statement intact.
- **Inspect** edits the label, options and colour of one part and lists the net on each of its pins. **Arrange** places every part again with `@schemd/layout`. **Versions** keeps up to eight copies in this page session, draws one over the current circuit and restores it.
- Click a diagnostic or press Command/Control + . to reach repairs. The last drawing that compiled stays on screen while the source has an error. If a fixed sheet is too small, the dashed box marks its original edges. The repair packet copies source and diagnostics to the clipboard. No AI service receives it automatically.
- Select **Connect pins** to drag a wire or choose its two endpoints. Shift-drag a positioned part to snap it relative to a neighbour. Select a rotatable part and press R to rotate it.
- Use **Probe net** to trace a connection. The **Checks** output says what the compiler checked and what it did not, and marks routing, clearance, unconnected pins and label collisions on the drawing.
- **Export** includes a read-only interactive viewer at `/viewer/<release>`, a printable drawing, CSP-safe standalone SVG (`standalone: true` with explicit palette and `<desc>`), SVG and PNG colour settings, SPICE and KiCad netlists, and pasteable Markdown and publishing snippets. Shared links and embeds contain encoded source that anyone with the URL can read.
- Your circuit stays in this browser. The page saves it to local storage and never writes it to the address bar, so **Copy link** is the only thing that puts it in a URL. An opened link stays as it arrived until your first edit. Every format is converted in a worker in the page. A browser that cannot start one uses the site's own `/api` routes instead.

## Companion packages

`/packages` lists every package, npm and Rust, by the job it does. Each one has a page at `/packages/<slug>` with its functions running on a real circuit, what it reads and writes, what it refuses and its reference. Entries live in `src/lib/packages/catalog.ts` and the calls behind them in `src/lib/packages/run.ts`, so a new package is one entry and one branch. The npm guides stay in `src/routes/packages/guides.server.ts`. The MCP server's own code answers the tool calls in the page. No model takes part.

`/packages/pipeline` sends one circuit through several packages and `/showcase` shows circuits that arrived in one format and left in another.

### SPICE and KiCad

`schemd-spice` and `schemd-kicad` run in the browser from one WebAssembly module, `src/lib/convert/convert.wasm`, built from the published crates. The page checks its SHA-256 and byte count against `src/lib/convert/module.json` before it starts, and the module may import nothing. No simulator and no KiCad runs here: a measurement is an estimate by the small solver in `src/lib/packages/measure.ts`, and the page says so.

Building the site needs no Rust. To take a newer crate, change its version in `integrations/convert/Cargo.toml`, install the `wasm32-unknown-unknown` target and run `bun scripts/build-convert.ts`. Commit the module and the manifest together. `bun scripts/record-rust.ts` records the Rust compiler's SVG hashes that the showcase compares.

`GET /api/ecosystem` reports published versions, installed versions and available updates. It starts from the bundled snapshot and refreshes from npm in the background on requests at most once every ten minutes. Set `SCHEMD_REGISTRY_OFFLINE=1` to use only the snapshot and local installations.

The development server also recognizes built siblings at `../layout/dist/index.js`, `../json/dist/index.js` and `../circuitikz/dist/index.js`. Restart after building a new sibling. Production loads installed dependencies only. The endpoints serve other programs; the pages convert in the browser. A missing companion returns HTTP 501 with its availability.

Run `bun scripts/sync-ecosystem.ts --check --json` for a read-only check of npm and crates.io and `bun test scripts/sync-ecosystem.test.ts` to verify adoption rules offline. The scheduled GitHub Actions workflow checks twice daily and proposes a reviewed dependency update for compatible stable releases of layout, JSON and CircuiTikZ. It tracks MCP and newly discovered packages without installing them. The repository must allow Actions to open pull requests. Merging and deploying a verified update enables the corresponding service.

## Verify it

```sh
bun run format:check
bun run lint
bun run check
bun run test:unit
bun run test:e2e
bun run test:a11y
bun run test:budget
# or run the complete sequence:
bun run release:check
```

`release:check` starts with a frozen install. It rejects a dependency manifest and lockfile that
disagree instead of silently validating whichever local link happens to be present.

The suites compile every fence in every documentation line, run every lab as it comes, after each
change that its lesson offers and with each fault, exercise editor operations and persistence as pure
functions, run the production Bun bundle in Chromium, scan public routes with axe, assert accessible
reduced-motion behavior, check mobile containment, and gate eager/lazy JavaScript, fonts,
the lab worker, and total client output.

## Labs

A lab has two files. `src/lib/labs/sources/<id>.schemd` is the circuit, and the worker compiles and runs exactly this text. `src/lib/server/labs/{digital,analogue,quantum}.ts` holds the lesson: its steps, the changes they offer, the faults and the readings. A value is a label (`"10 kΩ"`), and these comments configure the run. A number has a unit and no separators, as in `4700 Ω`, `4.7 kΩ` or `4.7e3 Ω`. A value that cannot be read stops the run and names its line.

The tests in `src/lib/labs/engine/forms.test.ts` read the generated SPICE, Verilog and OpenQASM back and compare them with the run.

The comments are:

| Comment                    | Meaning                                           |
| -------------------------- | ------------------------------------------------- |
| `//! run 5 ms step 5 us`   | length of the run and its smallest step           |
| `//! start C1 5 V`         | charge a capacitor before the run                 |
| `//! gate 10 ns`           | delay of each gate                                |
| `//! bus SUM S2 S1 S0`     | read several nets as one number                   |
| `//! events button at 3 s` | send an event to a state machine                  |
| `//# Loss`                 | name the parts below, as a section of the drawing |

To add a lab, add its id to `src/lib/labs/ids.ts` in teaching order, write the two files, and run `bun run test:unit`. The test opens the lab in every language and applies each change. Lesson text is translated on the server, one paragraph per message. The browser receives the lab in one language only.

## Content and routes

Documentation lives under `src/lib/content/schemd/<major.minor>/`; never backfill newer syntax into a
historical line. Adding a documented line means adding a folder; the manifest, search index, version
selector, sitemap, and fence compiler discover it.

- `/docs/1.7/[slug]` — current documentation (including `/docs/1.7/overview#iec-and-csp`, `/docs/1.7/output-modes#standalone-csp`, and `/docs/1.7/machine-interfaces`)
- `/packages` and `/packages/[pkg]` — unified `@schemd/*` ecosystem directory, stack builder, package datasheets, interactive pipeline, compatibility checker, and release comparison
- `/playground/1.7.0` — dependency-free source/vector IDE with IEEE/IEC standard switching and CSP standalone SVG export
- `/embed/1.7.0` — standalone compiled SVG (supports `?s=iec`, `?csp=1`, and `?desc=...`)
- `/simulations/1.12.0`, `/simulations/1.12.0/[lab]` and `/simulations/1.12.0/new`: the list of labs, one lab, and an empty lab for your own circuit
- `/inspector/1.7.0` and `/diff/1.7.0` — eight-stage compiler inspector (with structured diagnostics, label-overlap auditing and canonical formatting) and topology review
- `/grammar` — live explorer for `@schemd/core/grammar` (EBNF, GBNF, JSON IR Schema and 96 math commands)
- `/llms.txt`, `/llms-full.txt`, and `/SKILL.md` — generated agent discovery and skill documents
- `/examples`, `/coverage`, `/conformance`, `/downloads`, and `/changelog` — compiled corpus, vocabulary coverage, design-rule audit, live install telemetry, and revision ledger
- `/api/compile`, `/api/verify`, `/api/format`, and `/api/grammar` — bounded compile fallback, structured verification, formatting/patching, and raw grammar exports
- `/sitemap.xml` — sitemap index for packages, documentation, components and other pages. Submit the index to Search Console. Each child map can be checked separately. Only the release ledger uses npm publication dates. The clean current editor and inspector are public, while shared workspaces are excluded.
- `/guides` — runnable circuit examples. Add a task in `src/lib/server/recipes.ts` and reuse a circuit from the gallery. The index, package links, home page and sitemap share that list.

Do not derive the engine version from editorial release notes. Server routes read the installed
`@schemd/core` package manifest; documentation versions are discovered separately from content
folders.

## Interface languages

`src/lib/server/messages.{es,de,fr}.json` map English source messages to formal Spanish, German, and French. Components use
`useLanguage()` for messages and links; the root layout provides a separate context per request.
The native language selector lists the autonyms configured in `src/lib/i18n/locales.ts` and marks
the current language. Add future languages to that registry once their translations are available.
`/locale` validates choices against the same registry, stores the preference in a cookie and preserves
the current query and hash. The form includes a submit fallback when JavaScript is disabled.

The build collects English messages with `scripts/collect-messages.ts`, checks compact-key collisions,
and replaces static message literals with compact references. Catalogs remain server data and are
selected by language and site section. After changing interface copy, update every translation catalog
and run `bun scripts/collect-messages.ts`. Mathematical notation and compiler source are preserved.

Localized documentation lives in `src/lib/content/schemd/es/{1.2..1.7}/`, `de/1.7/`, and `fr/1.7/`. Older lines retain their English
content with a localized notice. `test:docs` compiles every language and rejects mismatched file sets,
metadata IDs/order, section IDs or code fences. Language links, metadata and sitemap alternates refer
to the same translated pages.

`/templates` contains eight compiler-verified starting points. Each opens the playground with source,
canvas bounds, title and output mode encoded in its URL. The component index and every datasheet
are also included in the sitemap for every supported language.

## Community

[Contributing](./CONTRIBUTING.md) · [Support](./SUPPORT.md) · [Security](./SECURITY.md) ·
[Code of Conduct](./CODE_OF_CONDUCT.md) · [Maintainers](./MAINTAINERS.md)

### Package tools

- `/packages/pipeline` runs the selected example on opening. Edits stay local until Run or Ctrl/⌘+Enter. The existing same-origin services convert JSON and lay out the drawing. The browser compiler produces the final SVG. Until the full CircuiTikZ converter is installed, the local reader accepts only supported coordinate paths.
- `/packages/compatibility?pkg=mcp` resolves required peers, checks optional peers when selected and generates exact install commands. A link such as `?core=1.7.0&json=0.1.1` restores a selection. Peer metadata describes declared compatibility. The deployment still runs its installed compiler.
- `/packages/releases?pkg=core&from=1.3.0&to=1.7.0` lists the releases after the baseline through the target. Download trends cover the whole package. Companion notes come from the matching `## [x.y.z]` section of `CHANGELOG.md` at tag `vx.y.z`. The Rust crates are read from crates.io, with notes from their changelogs on the `main` branch of `schemd/core-rs`. Rerun the ecosystem sync to pick up notes if the tag arrives after npm publication.

### Registering a Rust or Go compiler

`GET /api/conformance/v1` serves the installed compiler version and the current documentation cases. A port's CI should fetch the suite, compile each `source` with its `fence`, then compare the UTF-8 SHA-256 digests of its canonical `snapshotSchematic` text and complete `compileSchematic(...).svg` figure against `geometry` and `svg`. Use the default output mode and the indicated snapshot format. Preserve newlines. In the supplied order concatenate one line per case, `id + " " + geometry + " " + svg + "\n"`, using the port's own lowercase hex results. Hash that UTF-8 text with SHA-256 to get `digest`.

Use the `schemd-core` topic on a public, non-fork repository in the schemd organization. Include `schemd-core.json` at the root of its stable `vX.Y.Z` tag and mark it as the latest GitHub release. For example, a Rust manifest has this shape. Substitute the actual name, tested reference version and computed digest.

```json
{
	"schema": 1,
	"language": "Rust",
	"name": "schemd-core",
	"core": "1.7.0",
	"digest": "<64 lowercase hex digits>"
}
```

Use `"language": "Go"` and the module path `github.com/schemd/<repository>` (with `/vN` for major versions 2 and up). Rust crates must identify the same repository. The twice-daily workflow runs `bun scripts/sync-ports.ts`, checks crates.io or the Go proxy, and includes the metadata in the ecosystem review. The site executes no port code. It shows a reported match and install command only while both the tested core version and digest match the local reference. Changes to drawings or output invalidate a previous match. This covers the published examples and makes no claim about untested inputs.
