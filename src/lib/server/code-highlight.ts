// Shared by Markdown, release notes and package guides. Script examples use
// our own scanner. Only shell, CSS and Python need the server's Shiki grammars.
import { highlightScript } from './script-highlight';
import { createHighlighterCoreSync, type HighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';

import css from 'shiki/langs/css.mjs';
import bash from 'shiki/langs/bash.mjs';
import python from 'shiki/langs/python.mjs';

import vitesseDark from 'shiki/themes/vitesse-dark.mjs';
import vitesseLight from 'shiki/themes/vitesse-light.mjs';

/**
 * Supported script aliases and remaining server grammars.
 *
 * `text` is deliberately absent. A plain-text fence has nothing to tokenize,
 * and running it through a highlighter would wrap every line in spans that
 * carry no meaning.
 */
const scriptAliases = new Map([
	['ts', 'ts'],
	['typescript', 'ts'],
	['mts', 'ts'],
	['cts', 'ts'],
	['js', 'js'],
	['javascript', 'js'],
	['mjs', 'js'],
	['cjs', 'js']
]);

export function fenceLanguage(lang?: string): string {
	const key = lang?.trim().split(/\s+/, 1)[0]?.toLowerCase() ?? '';
	if (key === 'latex' || key === 'circuitikz') return 'tex';
	return scriptAliases.get(key) ?? key;
}

const GRAMMARS: Readonly<Record<string, string>> = {
	sh: 'bash',
	bash: 'bash',
	shell: 'bash',
	css: 'css',
	python: 'python',
	py: 'python'
};

/**
 * One theme per blueprint mode, keyed by the mode's own name.
 *
 * `defaultColor: false` makes Shiki emit a CSS custom property per theme
 * instead of baking one colour in, so a single rendering serves both modes
 * and the toggle stays instant — no re-highlight, no second copy of the markup.
 * `app.css` maps `--shiki-paper` and `--shiki-negative` per mode. The keys are
 * the mode names from `BLUEPRINT_MODES`, not descriptions of them: naming a
 * variable `light` once produced a rule that matched nothing while looking
 * correct.
 */
const THEMES = { paper: 'vitesse-light', negative: 'vitesse-dark' } as const;

/** Languages a fence may use and expect to be highlighted. */
export const HIGHLIGHTED_LANGUAGES: readonly string[] = Object.freeze([
	...scriptAliases.keys(),
	...Object.keys(GRAMMARS)
]);

let highlighter: HighlighterCore | undefined;

/** Build the highlighter once per process, on first use. */
function get(): HighlighterCore {
	highlighter ??= createHighlighterCoreSync({
		themes: [vitesseDark, vitesseLight],
		langs: [bash, css, python],
		engine: createJavaScriptRegexEngine()
	});
	return highlighter;
}

/** Shiki wraps its output in its own `<pre><code>`; we want only the tokens. */
const INNER = /<code[^>]*>([\s\S]*)<\/code>/;

/**
 * Highlight one fence, or return `undefined` when the language has no grammar.
 *
 * Returning `undefined` rather than throwing keeps an unknown language a
 * cosmetic outcome: the caller falls back to escaped text, which is exactly
 * what every fence rendered before this module existed.
 */
export function highlightCodeHtml(text: string, lang: string | undefined): string | undefined {
	const key = fenceLanguage(lang);
	if (key === 'js' || key === 'ts') return highlightScript(text);
	const grammar = Object.hasOwn(GRAMMARS, key) && GRAMMARS[key];
	if (!grammar) return undefined;

	try {
		const html = get().codeToHtml(text, {
			lang: grammar,
			themes: THEMES,
			defaultColor: false
		});
		return INNER.exec(html)?.[1];
	} catch {
		/* A grammar that fails on an edge case must not take the page down; the
		   fence renders as plain escaped text, which is still readable. */
		return undefined;
	}
}
