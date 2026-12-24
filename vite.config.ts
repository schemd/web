import { compactMessages } from './scripts/compact-messages.ts';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-bun';
import { sveltekit } from '@sveltejs/kit/vite';
import { katexModernFonts } from './src/lib/server/katex-css.ts';

/*
 * SvelteKit 3 takes its configuration here, through the plugin; a
 * `svelte.config.js` is an error. What used to sit under `kit` is top-level.
 */
export default defineConfig({
	/* The package worker loads each package only when it is asked for. */
	worker: { format: 'es' },
	plugins: [
		compactMessages(),
		katexModernFonts(),
		sveltekit({
			paths: { origin: process.env.SCHEMD_ORIGIN },
			adapter: adapter({
				out: 'build',
				precompress: true
			}),
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'base-uri': ['self'],
					'connect-src': ['self'],
					/* Full-mode schematics carry their deterministic subset font as a
					 * data URL so exported SVG remains self-contained. */
					'font-src': ['self', 'data:'],
					'form-action': ['self'],
					'frame-ancestors': ['self'],
					'img-src': ['self', 'data:', 'blob:'],
					'manifest-src': ['self'],
					'object-src': ['none'],
					'script-src': ['self'],
					/* Svelte transitions and compiler-generated SVG inject dynamic styles.
					 * Script execution remains nonce-protected and is the XSS boundary. */
					'style-src': ['self', 'unsafe-inline'],
					'style-src-attr': ['unsafe-inline']
				}
			},
			inlineStyleThreshold: 15_000,
			experimental: {
				remoteFunctions: true
			},
			compilerOptions: {
				// Retain Svelte's full scope hash. The prefix repeats on every scoped element and selector.
				cssHash: (input) =>
					's-' +
					input.hash(input.filename && input.filename !== '(unknown)' ? input.filename : input.css),
				runes: true,
				experimental: {
					async: true
				}
			}
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
