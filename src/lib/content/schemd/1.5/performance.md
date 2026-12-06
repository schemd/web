<!-- schemd-doc: id=performance; label=Performance; title=Measure scaling and bound every host; summary=Separate compiler throughput, bundle cost, response amplification, and the limits a public service must add.; category=Operate safely; order=100 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- These examples measure geometry throughput, not connectivity. -->

<!-- schemd-section: id=budgets; eyebrow=01 / Compiler; title=Read scaling and size as separate budgets; example-title=A bounded route around a bracket -->

Since 0.4 there is no default count of components or connections. That is a capability of the compiler, and it gives no public endpoint permission to accept arbitrary work. The two are easy to confuse, and confusing them is expensive. Whenever the source comes from elsewhere, `components`, `connections`, `sourceCharacters`, `wireCrossings` and `svgOutputBytes` should be set through the per-compilation [`limits`](/docs/1.5/limits) option.

A wall-clock deadline is still required on top of that. Every one of those fields bounds a size, and none of them bounds time. A small document with awkward geometry can be expensive to route, and no count of output bytes will catch it.

```schemd bounds="800x360" title="A bounded route around a bracket"
port:PI "P" at (70, 100) #rose
inductor:LI "L" at (330, 100) #purple [orientation=down]
component:BRK "bracket" at (330, 250) #slate [width=150 height=70]
port:QI "Q" at (700, 100) #emerald

PI.out -> LI.in #violet [ortho]
LI.out -> QI.in #emerald [ortho]
```

The release gate measures two client costs, each in gzip and in brotli-11. In 1.5.0, a host that imports only `compileSchematic` and tree-shakes the rest must stay below 47 KiB gzip and 41 KiB brotli-11 (up 1 KiB from 1.4.0 for declarative label control and 73 newly added math commands). The complete public entry, which includes exports a given host may never call, must stay below 50 KiB gzip and 43.5 KiB brotli-11. For 1.5.0, the compiler bundle measures 126,832 bytes minified (−576 bytes vs 1.4.0), 41,773 bytes brotli-11 and 47,795 bytes gzip (333 bytes under budget). The complete package bundle measures 135,604 bytes minified (−395 bytes vs 1.4.0), 44,483 bytes brotli-11 and 50,992 bytes gzip (208 bytes under budget). Its shipped `dist/` directory prunes unreachable internal declaration files (from 27 to 20, 44 to 37 files total) and drops from 209,354 bytes in 1.4.0 to 202,278 bytes (−7,076 bytes, −3.4%). Both figures are budgets for the bundled code. They say nothing about the size of the TypeScript declarations, the npm tarball, the installed files or a website route. `bun run size` on the exact release commit gives the real measurement, and a registry screenshot does not.

1.3 added the component schema as a separate entry, `@schemd/core/schema`, which started at 16,465 bytes gzip in 1.3.0 because `describeComponentPorts` pulled in the symbol registry. In 1.4.0, `describeComponentPorts` derived the canonical ports and validated options on its own, dropping the entry by 75.5% to 4,059 bytes gzip under a 4.5 KiB gzip budget. In 1.5.0, adding `labels` and `label-pos` across non-UML schemas keeps it at 10,914 bytes minified, 3,691 bytes brotli-11 and 4,127 bytes gzip (481 bytes under the unchanged 4.5 KiB budget). A host that only compiles never loads it. Before that, optional labels cost 35 bytes on the compile path in 1.2, which fitted inside the budgets 1.1 set. 1.1 had added 1.8 KiB: about 1.4 KiB of code for [fitting](/docs/1.5/fit), terminal alignment and two layout fixes, and 0.4 KiB for the seven diagnostics that say which terminal cannot line up and which height would let it. `fit` is an option that every kind's parser reads, so it cannot be tree-shaken out.

Before that, 1.0 grew the compile path by about 4.5 KiB over 0.8, and the reason deserves a plain statement. The rebuild deleted the old router with its reordering and rip-up rescue, bundle nudging, and the parallel switches per kind. The space went to routing by net with negotiated congestion, a spatial index that keeps compilation linear, exact integer geometry, measured text, and the diagnostics model behind `diagnoseSchematic`. The routing stack holds most of the bytes, and it is code, which compresses worse than the templates it replaced. One lever remains, moving the diagnostic prose behind codes, and this project does not use it. A diagnostic that does not say how to fix the diagram is itself the defect.

Scaling is gated separately, and compilation stays linear. A uniform-grid index over obstacles, wires and labels means that a search reads only its own window, and 10,000 components compile in well under a quarter of a second.

1.5.0 removes quadratic and cubic bottlenecks on large single-net circuits as well. Tree routing uses dense integer vertex IDs, adjacency lists, a binary-searched descending frontier and axis-indexed meeting terminals. Loop-wire routing (`copperPaths`) runs O(E log E) graph construction and binary min-heap Dijkstra with reused typed arrays. `facing()` accepts omnidirectional `junction` endpoints with shrunk interior checks, avoiding A* window searches on straight combs. Same-net T-junction joins and foreign-net crossings share one binary-search sweep over sorted horizontals, and bridge-clearance checks scan sorted verticals in O(C log V). Strict parsing caches up to 128 non-IC, non-UML declarations, `Buckets` uses 31-bit SMI keys, and the renderer tracks UTF-8 byte lengths per dynamic string while skipping unused label width measurement (`measure = false`).

In interleaved warm head-to-head runs on `darwin-arm64` (Node `v26.13.1`) against 1.4.0, every benchmark compiles faster with byte-identical SVG and routing reports: a 512-drop comb (`comb512`) falls from 291.28 ms to 11.64 ms (25.0×), an offset 512-drop comb forcing A* on every wire (`bentComb512`) falls from 324.66 ms to 16.09 ms (20.2×), a 16×16 single-net mesh (`mesh16`) falls from 47.01 ms to 5.19 ms (9.1×), a 512-component sheet drops from 1.03 ms to 0.73 ms (1.41×), dense 16×16 routing drops from 2.83 ms to 2.37 ms (1.19×), a contended twelve-wire reversal bus drops from 0.79 ms to 0.74 ms (1.08×), and a simple RC document drops from 0.12 ms to 0.11 ms (1.09×). Earlier in 1.4.0, those standard cases had already dropped 2× to 5× from 1.3.1 (bus 1.68 ms to 0.87 ms, dense 16.15 ms to 3.19 ms, 512 parts 3.11 ms to 1.13 ms).

These are warm medians from one machine. The lasting claim is the guarded slope, and the absolute millisecond values are not. `bun run benchmark` gives the figures for other hardware, and it should be run before any of them is quoted.

<!-- /schemd-section -->

<!-- schemd-section: id=server-cache; eyebrow=02 / Host; title=Isolate deadlines and cap amplification; example-title=Cache-key reference -->

The official compile endpoint applies limits stricter than the library defaults. It rejects oversized request bodies before any JSON is allocated, limits the request rate per client, and runs each compilation outside the request thread. A deadline can terminate that worker, whereas `Promise.race` around a synchronous compilation cannot. Concurrency and queue depth are finite, and a full queue returns a capacity error that may be retried, so memory never multiplies by the burst the rate limit allows.

```schemd bounds="720x300" title="Cache-key reference"
clock:CKV "CLK" at (90, 120) #purple
flipflop:FJ "JK" at (340, 120) #cyan [type=jk]
port:QV "Q" at (620, 120) #emerald

CKV.out -> FJ.clock #amber [digital ortho]
FJ.q -> QV.in #emerald [digital ortho]
```

Successful compilations and failed ones with line numbers share an LRU cache keyed by SHA-256, capped at 64 entries and 16 MiB. The key covers the mode, bounds, label visibility mode, title and source, and a hit refreshes the entry's recency. Registry data uses one immutable snapshot that is revalidated while stale, with a single refresh in flight. The documentation and simulation caches are keyed by finite registries, never by user input.

The browser editor compiles locally, in a native worker that holds `@schemd/core` and starts only when needed. It falls back to the endpoint when the worker is unavailable. Normal typing therefore costs no network round trip and no server work, and the worker boundary lets a deadline stop a pathological local compile. The compiler also stays off the critical paths of the documentation, catalogue and simulation pages. The website's build budget checks both facts from Vite's manifest.

Performance work is not finished when one benchmark turns green. `bun run benchmark` should be repeated on the target hardware, and p95 and p99 under concurrent load matter more than a warm median. The serialized response should be measured as well as parser time before any budget on a public host is raised.

<!-- /schemd-section -->
