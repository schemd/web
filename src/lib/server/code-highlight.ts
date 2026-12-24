/** The language names a fence may use, mapped to the ones `source-tokens.ts` can read. */
import type { SourceLanguage } from '../source-tokens.ts';

const FENCES: Readonly<Record<string, SourceLanguage>> = {
	schemd: 'schemd',
	latex: 'tex',
	tex: 'tex',
	circuitikz: 'tex',
	json: 'json',
	spice: 'spice',
	kicad: 'kicad',
	ts: 'ts',
	typescript: 'ts',
	mts: 'ts',
	cts: 'ts',
	js: 'js',
	javascript: 'js',
	mjs: 'js',
	cjs: 'js',
	rust: 'rust',
	rs: 'rust',
	toml: 'toml',
	css: 'css',
	python: 'python',
	py: 'python',
	sh: 'shell',
	bash: 'shell',
	shell: 'shell',
	html: 'html',
	xml: 'html',
	svg: 'html',
	svelte: 'html',
	ebnf: 'grammar',
	gbnf: 'grammar',
	lark: 'grammar',
	text: 'text'
};

/** `text` when nothing better is known, so every block still gets rows and numbers. */
export function fenceLanguage(lang?: string): SourceLanguage {
	const key = lang?.trim().split(/\s+/, 1)[0]?.toLowerCase() ?? '';
	return Object.hasOwn(FENCES, key) ? FENCES[key]! : 'text';
}
export const knownFence = (lang: string): boolean => Object.hasOwn(FENCES, lang.toLowerCase());
