# Continuity

One circuit is written, drawn and exported in several forms. The design keeps them visibly the same circuit. Follow a net and its lines, wires and pins carry the same colour in every form.

Three rules decide what the interface may do:

1. **Looking never edits.** Opening another format cannot change the source. A change made there is a draft with its own Apply, Cancel and Open as copy. A draft older than the source has to be reviewed first.
2. **A net keeps its identity.** Its key and colour survive reordered lines, moved parts, new names and a reload. When an edit splits, joins or removes it, say so and ask. Do not pick a replacement.
3. **A check says what it checked.** Write "Connections checked: 3 nets", not "Verified". Say what was not checked when a reader could assume it was.

The home page opens with one circuit in source, drawing and netlist, live and editable, before anything else. Motion starts on request.

## Color and hierarchy

Use the tokens in [src/app.css](src/app.css) in both themes. The page is a grey desk. Panels are a lighter grey and hold controls. Paper is near white and holds only drawings and text to read or edit. Those three surfaces do the work of borders, so panels have none.

| Role           | Tokens                                                 | Use                                                            |
| -------------- | ------------------------------------------------------ | -------------------------------------------------------------- |
| Text and rules | `--ink`, `--ink-mute`, `--line`                        | Headings, reading text, secondary details and separators       |
| Action         | `--accent`, `--accent-ink`                             | Primary buttons, links, keyboard focus and the active tab rule |
| Selection      | `--mark`, `--mark-ink`                                 | Selected rows, highlighted text and traced elements            |
| State          | `--ok`, `--warn`, `--danger`                           | Status with a label, including compile results and diagnostics |
| Net            | `--net-0` to `--net-9`, `--net-stripe`, `--net-dash-*` | A net's lines, wires, pins and path. Nothing else uses these   |
| Diagram        | `--schematic-color-*`                                  | Circuit elements and corresponding source tokens               |

Keep the surface quiet. In the workspace a vivid colour means a net or a problem. After ten nets the colours repeat with a stripe, so colour is never the only difference, and every relation a path shows is also in the net list and the marked lines.

Use an underline, shape or label to distinguish states without relying on hue. Check text against the surface directly behind it, including tinted selection backgrounds. Check the [mark and wordmark](src/lib/assets/brand/README.md) at favicon size.

Use Sofia Sans for reading and controls, its semi-condensed cut for headings, and Red Hat Mono for code and identifiers only. Long labels in translated views can wrap. On phones the home page shows the drawing before the source, so readers can see the result without scrolling past a full listing.

## Navigation and examples

Give the most common destinations a direct link in the header. Keep secondary tools together and preserve every destination in search when moving links. The footer groups reading, tools, packages and release information. Keep its registry status visible even when npm is offline.

Examples and Templates share a gallery. Clicking a drawing opens the playground. The expand button opens a preview, where the arrow keys follow the current filters and Escape returns to the button. Leave the arrow keys to the editor when its source has focus.

## Playground

The drawing comes first and takes whatever space is left. Source sits beside it and the net list stands between them. Outputs stay folded until asked for. Add part, Inspect, Sheet and Versions float over the drawing's edge, one at a time. Pane sizes are remembered in the browser.

Net paths have three settings. Focus is the default and draws the followed net. Continuity draws every net, up to twelve. Clean draws none and restores the colours the author wrote. Names and marked lines remain in all three.

The sheet shows at its actual aspect ratio, and 100% fits it to the pane. Zoom changes the view only. A dashed red rectangle identifies an invalid fixed sheet, and the author chooses a repair before the source or dimensions change.

Below 860 px the workspace shows one pane at a time: Drawing, Source, Outputs or Inspect. The command palette, terminal selectors, numeric size fields and export menu keep pointer gestures optional. See [the playground guide](README.md#playground) for the interactions.

Drafts stay in local storage. Sharing is an explicit action, and the address bar never holds a circuit the visitor did not open from a link.

## Packages

The [package directory](src/routes/packages) starts from what a person wants to do and names the package that does it. npm packages and Rust crates share one page layout: a real call, its input and answer, what it reads, writes and refuses, then the reference. Say which parts run on the page and which do not.

Keep examples editable in the same source view as the playground. Use the package’s supported formats and preserve the source and sheet options when handing off an example. **Use my circuit** brings in a copy of the visitor's own drawing where the package can read it.

## Documentation

A quickstart opens with one complete file to run and the drawing it makes. Release notes fold up at the end of the page, newest first, and a link to one opens it.

## Labs

A lab puts the source, the nets and the drawing side by side, and no control hides one of them. A net keeps one colour in the text, on the wires and in the traces, and a line joins the three when a reader follows it. The nets with a trace choose their colours first, because colours repeat after eight nets.

The drawing opens at the section that the step teaches, so a circuit of 80 parts is read a few parts at a time. Values stand beside the source line that they belong to. A change in a lesson is always shown as the lines that it replaces.

Text in a drawing is never made smaller than 8 px to fit a circuit into the pane. A dense circuit opens at the first part that the step names, or at the followed net, with a small map in the corner. It moves by drag, finger or arrow key. The reader can still ask for the whole circuit.

Every number belongs to one source. While an edit does not run, the page marks the older drawing and does not keep its readings. A lesson step changes the reader's own source and can be taken back, and a fault runs as an example beside it.

On a phone the lesson, the source and the circuit are three panes, and the nets stay above the drawing. Motion starts only when a reader presses Play.

## Review

Check the homepage, documentation, package directory, playground and a simulation in both themes. Verify keyboard focus, reduced motion, translated controls and narrow screens. Run `bun run test:e2e` for browser and accessibility coverage and `bun run test:budget` for the production size limits.

<details>
<summary>Archived design notes for earlier versions</summary>

## Unified multi-package ecosystem (v1.7)

Rather than treating companion packages as a disconnected `/packages` appendix, every package under `@schemd/*` (`core`, `layout`, `json`, `mcp`, `circuitikz`, and future auto-discovered releases) is integrated into the same drafting-table system:

1. **Global `@schemd` scope switcher (`PackageSwitcher.svelte`):** Replaces a standalone top-bar `Packages` link by sitting immediately beside the `schemd` wordmark in the sticky bar. It reflects the current package scope (`@schemd/core` on the main site, or `@schemd/<pkg>` inside a companion datasheet) and opens an architectural sheet listing every auto-discovered package with its live/npm/preview badge plus direct jumps to the directory, interactive pipeline, compatibility matrix, and release ledger. Selecting `@schemd/core` returns directly to the main web app (`/`) rather than a duplicate package page (`/packages/core` permanently redirects with HTTP `308` to `/`).
2. **Wired topology & Composable Stack Builder (`/packages`):** The package directory replaces isolated cards with an interactive schematic-bus graph showing how `json`, `circuitikz`, `layout`, and `mcp` wire into `@schemd/core`. Hovering or focusing any node highlights its upstream/downstream flow. Below it, a recipe-driven Stack Builder (`Compiler only`, `Auto-layout`, `LLM & JSON IR`, `AI Agent (MCP)`, `Full suite`) resolves transitive peer dependencies automatically, lets visitors toggle packages or pin exact versions, reports combined unpacked footprint, and generates a single install command.
3. **Interactive companion datasheets (`/packages/[pkg]`):** Each companion package guide pairs a horizontal switcher rail (with `core` pointing straight back to `/`) with server-compiled example variant tabs (`Auto-layout` / `IEC standard` for `layout`; `JSON → schemd` / `IEC fence IR` for `json`) and a tabbed MCP Capabilities Explorer (`10 Tools` / `5 Resources` / `3 Prompts`) for `mcp`.
4. **Contextual bridges across existing surfaces:** Home introduces the companion packages below the hero; Docs appends an `Ecosystem packages` group inside the sticky contents sidebar; Playground surfaces live companion availability badges beside `Compare and import`; Changelog and Downloads expose a package scope bar so every package's release history and telemetry are one click away; and Footer organizes the ecosystem in its own `Ecosystem` directory column.

## Previous design notes

# Design: The Plotter Sheet (v1.6)

`schemd`'s site is a calibrated drafting sheet on a mechanical XY plotter bed. Fine 20 px and 100 px drafting hairlines ground the table; crisp architectural corners (`4px`/`6px`), corner registration crosshairs (`┌ 000 · ORIGIN` / `REV 1.6.1 ┐`), a full-width calibrated top edge ruler with live pointer coordinates, and a ruled draftsman's title block frame every surface. On `/changelog`, the release history adopts the same drafting discipline as a single ruled revision ledger with an orthogonal schematic-bus spine, byte-identity compatibility seals, interactive `From → To` upgrade range inspection, shared `TimeSeries` footprint/file plots, and SSR-compiled minor-line specimens alongside the live benchmark circuit.

This evolves the earlier **Vellum** design onto an archival cotton-rag drafting paper (`#FBFAF7` / `#E9E6DF`, `#18181B` India ink, `#1D4ED8` drafting cobalt, `#F5C842` amber-gold trace highlight) paired with a matte graphite studio dark mode (`#14171D` / `#0D0F12`), Atkinson Hyperlegible Next + Mono typography, the shared `CodeEditor` IDE across every `schemd` authoring surface (Playground, Home `Edit live`, and Docs `Edit here`), and four physics-driven motion instruments (`PlotterBed.svelte` + `plotter-layers.ts`):

1. **XY Pen-Plotter Carriage (`Plot` vs. real `0.11 ms` flash):** Orthogonal rails track real routed `.schematic-trace` paths via `getPointAtLength()`, highlighting each declaring source line as it draws.
2. **4-Stage Compiler Vernier Scrubber (`1 · Source → 2 · Draft → 3 · Route → 4 · Ink`):** Scrubs live compiled SVGs from margin-stacked parts through BFS draft placement, Manhattan routing, and final typography.
3. **Exploded 4-Plate Stack (`Explode`):** Each plate draws one thing the compiler did, read from its own record (`plotter-evidence.ts`) rather than from the pixels: `01 · Sheet & keep-outs` (the fixed or measured sheet with its 24u margin, and each part's router keep-out at 12u clearance), `02 · Draft` (pinned parts, relative arrows with their relation, drafted parts numbered in placement order), `03 · Route` (copper over the router's 64u congestion cells, ripped-up wires marked) and `04 · Ink` (parts and text in their own colours, with source-line callouts). Vias rise from each wire end on Plate 03 to its pin on Plate 04; hovering a wire lights its whole net, its vias and the parts it joins. The stage scrubber lifts the plate for the current stage and fades the ones not made yet. `Plan`, `Angle` and `Section` views, arrow keys and a sideways drag turn the stack. On Home, Playground and Docs.
4. **Live Signal Propagation (`Pulse`):** Fires luminous signal packets along routed copper paths (flat, or on Plate 03 when exploded) with junction ripple rings.

---

# Prior design notes: vellum

schemd's site is a drafting table. Each page is a sheet of vellum lying on it: matte, slightly translucent, with the sheet underneath showing faintly through. Engineers have always worked this way: a tracing laid over a drawing, a checker's copy laid over the original. schemd does the same thing in software, since the text a person writes is traced into a drawing, so the metaphor carries real meaning rather than decoration.

The previous design, "Datasheet" (October 2026), read as distinctive but dated. This one keeps its discipline (plain words, no template chrome, colour with a meaning) and adds depth, softness and motion that answers the reader.

## Subject, audience, job

- **Subject:** a compiler that turns lines of text into schematic drawings (electrical, digital, quantum, UML).
- **Audience:** engineers writing documentation, educators and students, and technical writers who already work in Markdown.
- **Primary job:** show that a line of text becomes a clean drawing, let a visitor try it at once, and answer exactly what each part accepts.

## Tokens

### Colour

| Token             | Day       | Light table | Use                                                                    |
| ----------------- | --------- | ----------- | ---------------------------------------------------------------------- |
| `--table`         | `#DCE2E9` | `#1A2230`   | the drafting table behind every sheet                                  |
| `--bg` vellum     | `#F6F8FB` | `#252F3D`   | the sheet; opaque inset matching the 88 % vellum sheet                 |
| `--ink`           | `#14213D` | `#E6ECF4`   | drafting ink: text and the drawings' own fallback colour               |
| `--ink-mute`      | `#55606F` | `#A9B4C3`   | graphite: secondary text, captions                                     |
| `--line`          | `#CDD5DF` | `#3A4659`   | the edge of a sheet, rules inside it                                   |
| `--accent` pencil | `#2348C8` | `#8FB0FF`   | links and the focus ring: the blue pencil a checker writes with        |
| `--mark`          | `#FFE45C` | `#E8C93A`   | the checker's highlighter: the current page, a traced net, a selection |

Ink is a deep navy, never black, and the table is a cool grey-blue, never cream. The highlighter is the one loud colour; it appears only where something is being checked or is current, which is how a checker uses it on a drawing ("yellow-lining" a net once it has been traced). Drawings keep schemd's own net colours.

### Type

One family in two cuts: **Atkinson Hyperlegible Next** for everything and **Atkinson Hyperlegible Mono** for source. They share their skeleton, so source sits naturally in prose, yet the mono is plainly different. Both were drawn for legibility, which suits a site that teaches.

| Role                    | Face                                | Size / leading                   |
| ----------------------- | ----------------------------------- | -------------------------------- |
| Display (home title)    | Next, weight 800, tracking −0.025em | clamp(44px, 6vw, 76px) / 1.0     |
| Page title              | Next, weight 750, tracking −0.02em  | 44 px / 1.1                      |
| Section heading         | Next, weight 700, tracking −0.01em  | 26 px / 1.2                      |
| Body                    | Next, weight 400                    | 17 px / 1.6, measure under 72 ch |
| Small text, tables, nav | Next, weight 500, tabular figures   | 14 px / 1.45                     |
| Source                  | Mono, weights 400 and 700           | 14.5 px / 1.65                   |

The scale is Bringhurst's: 14, 17, 21, 26, 36, 44, and the display size above it. Sentence case everywhere.

### Depth

Depth is the design. There are four levels, and each has one radius and one shadow, so the hierarchy reads from the shape alone:

| Level     | What                                    | Radius | Shadow                                         |
| --------- | --------------------------------------- | ------ | ---------------------------------------------- |
| 0 table   | the background                          | none   | none                                           |
| 1 sheet   | a page, the navigation bar, a pane      | 18 px  | `0 1px 0 ink/6%, 0 12px 32px -12px ink/22%`    |
| 2 inset   | figures, source listings inside a sheet | 12 px  | none; a slightly darker vellum and a 1 px edge |
| 3 overlay | the command palette, a menu, a drawer   | 18 px  | `0 24px 64px -16px ink/38%`                    |

Controls (buttons, inputs) have an 8 px radius. Nothing else is rounded, and no two levels share a shadow. A sheet's edge is a hairline in ink at 10 %, never a white glass highlight, and there are no gradients: vellum is matte.

### Layout

```
 table ─────────────────────────────────────────────────────────────
 ╭──────────────────────────────────────────────────────────────╮   level 1, sticky
 │ schemd   Docs Playground Components Templates Labs    ⌘K  ◐  │   navigation sheet
 ╰──────────────────────────────────────────────────────────────╯
 ╭──────────────────────────────────────────────────────────────╮╮  the page sheet,
 │ Schematics from                ╭─ drawing (inset) ─────────╮ ││  with the sheet
 │ plain text                     │   ─┬─/\/\─┬──▷            │ ││  beneath peeking
 │                                │ ╭─ source vellum ───────╮ │ ││  out at the right
 │ Write one part or wire per     │ │ resistor:R1 "10 kΩ" … │ │ ││  and bottom
 │ line. schemd places, routes    │ │ R1.out -> C1.in   ▒▒▒ │ │ ││
 │ and draws it.                  │ ╰───────────────────────╯ │ ││
 │ [npm i @schemd/core] [Open]    ╰───────────────────────────╯ ││
 ╰──────────────────────────────────────────────────────────────╯│
  ╰──────────────────────────────────────────────────────────────╯
```

Content is left aligned inside its sheet. The page sheet is 1,240 px at most with 48 px of inner padding (20 px on a phone, where the sheet runs nearly edge to edge with an 8 px margin of table showing).

### Principles

1. **One bold element: the traced figure.** On the front page the source is printed on a sheet of vellum laid over its own drawing. Hovering or focusing a line marks its wire beneath with the highlighter. On load, and only then, the source sheet slides into place once.
2. **Layers mean something.** A new sheet appears only when the reader opens something (the palette, a menu, the docs contents on a phone) and slides on top of the page. The release diff keeps its two revisions side by side so both remain readable.
3. **Yellow means checked or current.** The current page in the navigation, a traced net, a search match and text selection. Nothing else is yellow.
4. **Motion answers actions.** Sheets slide when opened, the drawing redraws when the source changes. No scroll-triggered entrances.
5. **Words name what a user does.** "Open the playground", "Copy SVG". Errors say what to change.

### Mark

The mark is one net routed as a lowercase s, with a terminal at each end and its middle run yellow-lined: the letter, a wire and the checker's highlighter in one drawing. It sits on a sheet-coloured tile with the sheet radius. Two other concepts were drawn and set aside, a junction on a stack of two sheets and a bare junction circled in highlighter, because both read as the letter T at 16 px. The files, colours and rules are in `src/lib/assets/brand/README.md`; the site draws the mark with its own tokens in `src/lib/components/Mark.svelte`.

## Review against the generic defaults

Checked against the frontend-design skill's list:

- _Cream with a serif and a clay accent_: not used; the table is cool grey-blue and the type is a sans.
- _Near-black with one acid accent_: the Light table mode is a slate navy (#1A2230), not near-black, and its yellow is a highlighter with a single meaning.
- _Broadsheet hairlines, zero radius, dense columns_: replaced by sheets with depth and generous padding. The datasheet's ruled tables become quiet tables inside a sheet.
- _SaaS card kit_: the real risk for a layered design. Avoided by keeping sheets few and large (one page sheet, never a grid of identical cards), by giving each level its own radius and shadow, and by never chopping lists into cards. Lists stay lists and tables.
- _Glassmorphism_: frosted glass is a 2021 trend. Vellum is matte: high opacity (88 %), a light 14 px blur, no white edge highlight, no gradient, no glow.
- _Template chrome_: no all-caps eyebrows, no dot-joined meta strings, no monospace small labels (the mono is only for source), no arrows appended to links, no section numbers where the content is not a sequence.

First draft changes after this review: the first plan used a frosted white glass with a 1 px white top highlight and 40 px blur; that is the glassmorphism default, so the sheet became a matte, mostly opaque vellum. It also numbered home-page sections; they are not a sequence, so the numbers were dropped.

## Notes for later passes

- A superimposed release diff is an experiment for a later change, outside this PR. The existing side-by-side comparison remains available.
- The source sheet may overlap the drawing inset, but must leave the full SVG unobstructed. Its horizontal layout is checked at 1,440 px and 1,024 px; phones stack source above drawing.

- Tried and rejected: "The Sheet" (graphite, copper, zone rulers), 2026-10-17; "Datasheet" (white, black, red, Archivo), 2026-10-25, which the owner judged distinctive but old-looking.

</details>
