# Browser compilers

The source format and the rendering engine are independent. JSON and CircuiTikZ first produce a schemd workspace. The selected compiler receives the same normalized request as the editor. The default TypeScript session requests no Wasm.

The browser runs an optional port in a dedicated worker. It verifies the pinned SHA-256 and byte count before instantiation, requires zero host imports and checks the ABI version. A failed native compile never falls through to the TypeScript server endpoint. The TypeScript worker supplies editor tooling and comparison data. Its geometry-dependent tools require matching document JSON and snapshot. Formatting, fixes, inspection, strict CSP exports and read-only embeds still use the installed TypeScript implementation. The Rust project download preserves the source separately from the builder, which resolves relative placement.

## Adding a compiler

1. Publish a stable registry version and matching GitHub release from a public schemd organization repository with the `schemd-core` topic. See [the Rust contract](https://github.com/schemd/core-rs/blob/main/schemd-core.json). Go modules use the canonical GitHub module path with a major suffix when applicable.
2. Advertise `browser: { "abi": 1, "manifest": "browser.json" }` in the tagged manifest. Attach `browser.json` and `schemd_browser.wasm` using the [language-independent ABI](https://github.com/schemd/core-rs/tree/main/integrations/web). A Go port needs a compatible import-free adapter. The loader does not execute foreign JavaScript glue.
3. Run `bun scripts/sync-ports.ts` or wait for ecosystem sync. Review the registry pins, browser manifest and binary together. The worker and comparison UI discover ports from the reviewed snapshot. Runtime-specific project templates remain separate.
4. Run `bun run test:unit`, `bun run test:budget` and `bun run test:e2e`. The ABI test exercises each actual binary on every current reference drawing. The size checks limit each optional module to 600 KiB raw and 220 KiB gzip.
