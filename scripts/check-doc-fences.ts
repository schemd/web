/**
 * Compile every `schemd` fence in every supported documentation language.
 *
 * The docs pipeline compiles fences at request time, so a broken example is a
 * 500 for one page rather than a failed build. This walks the whole corpus and
 * reports every fence that does not compile, with its file, its title, and the
 * compiler's own one-based line number. Translations must keep the source's
 * complete fenced code, page identity, ordering and section anchors intact.
 *
 * The guides for the other packages follow the same rules, in every language, and
 * `scripts/check-guides.ts` runs their other examples.
 *
 *   bun scripts/check-doc-fences.ts [0.4 json/0.1 …]
 */
import {
	playgroundHref,
	decodeWorkspaceState,
	workspaceLabelMode,
	workspaceStandard
} from '../src/lib/state-uri.ts';
import { normalizeCompileRequest, HOST_COMPILER_LIMITS } from '../src/lib/compile-contract.ts';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compileSchematic, parseSchematicFence } from '@schemd/core';

import {
	LOCALIZED_DOC_LINES,
	type Locale,
	type TranslatedLocale
} from '../src/lib/i18n/locales.ts';

const ROOT = join(process.cwd(), 'src/lib/content/schemd');
const FENCE = /^```(schemd[^\n]*)\n([\s\S]*?)^```$/gm;
const CODE_FENCE = /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[\t ]*(?:\r?\n|$)/gm;
const TRANSLATED_LOCALES = Object.keys(LOCALIZED_DOC_LINES) as TranslatedLocale[];

const PACKAGES_ROOT = join(process.cwd(), 'src/lib/content/packages');
const packageLines = (
	await Promise.all(
		(await readdir(PACKAGES_ROOT))
			.filter((name) => !/^(?:es|de|fr|\..*)$/.test(name))
			.map(async (name) =>
				(await readdir(join(PACKAGES_ROOT, name))).map((line) => `${name}/${line}`)
			)
	)
).flat();

const requested = process.argv.slice(2);
const documentedLines = (await readdir(ROOT, { withFileTypes: true }))
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name)
	.filter((line) => /^\d+\.\d+$/.test(line))
	.sort();
const lines = documentedLines.filter((line) => requested.length === 0 || requested.includes(line));
const translatedLinesByLocale = new Map<TranslatedLocale, Set<string>>();
for (const locale of TRANSLATED_LOCALES) {
	const discovered = (await readdir(join(ROOT, locale), { withFileTypes: true }).catch(() => []))
		.filter((entry) => entry.isDirectory() && /^\d+\.\d+$/.test(entry.name))
		.map((entry) => entry.name);
	translatedLinesByLocale.set(locale, new Set([...LOCALIZED_DOC_LINES[locale], ...discovered]));
}

const counts: Record<Locale, number> = { en: 0, es: 0, de: 0, fr: 0 };
let translatedPages = 0;
let preservedFences = 0;
const failures: string[] = [];
/*
 * Each documented line must teach with its own examples. The 0.3 and 0.4
 * corpora were once byte-identical, which made the version switcher look like
 * it did nothing — so an example body reused across lines is an error, not a
 * saving. Reuse *within* one line is fine: a reference page may legitimately
 * revisit a specimen.
 */
const bodiesByLine = new Map<string, string>();

for (const line of requested) {
	if (!lines.includes(line) && !packageLines.includes(line))
		failures.push(`Unknown documentation line: ${line}`);
}
for (const [locale, translatedLines] of translatedLinesByLocale) {
	for (const line of translatedLines) {
		if (!documentedLines.includes(line) && (requested.length === 0 || requested.includes(line))) {
			failures.push(`${locale}/${line}: no matching English documentation line`);
		}
	}
}

function compileFences(markdown: string, where: string, line: string, locale: Locale): void {
	for (const [, info, body] of markdown.matchAll(FENCE)) {
		counts[locale] += 1;
		const fence = parseSchematicFence(info!);
		if (!fence) {
			failures.push(`${where}: unparseable fence header \`${info}\``);
			continue;
		}
		/* A translation repeats its own line's examples by design. Only the
		 * English corpus establishes whether an example was reused across lines. */
		if (locale === 'en' && !line.includes('/')) {
			const normalized = body!.trim();
			const seenIn = bodiesByLine.get(normalized);
			if (seenIn !== undefined && seenIn !== line) {
				failures.push(
					`${where} · ${fence.title}: identical example already used in ${seenIn}; give each line its own`
				);
			}
			bodiesByLine.set(normalized, line);
		}

		try {
			const result = compileSchematic(body!, fence);
			// Exercise the same URL codec and host limits as a docs-to-playground handoff.
			const source = body!.trim();
			const query = new URL(playgroundHref('latest', { source, ...fence }), 'https://schemd.test')
				.searchParams;
			const autoBounds = query.get('w') === 'auto';
			const request = normalizeCompileRequest({
				source: decodeWorkspaceState(query.get('code')!),
				title: query.get('t'),
				mode: 'full',
				labels: workspaceLabelMode(query.get('l')),
				standard: workspaceStandard(query.get('s')),
				autoBounds,
				width: autoBounds ? 760 : Number(query.get('w')),
				height: autoBounds ? 440 : Number(query.get('h'))
			});
			if (
				!request ||
				request.source !== source ||
				request.title !== fence.title ||
				(request.labels ?? 'both') !== (fence.labels ?? 'both') ||
				(request.standard ?? 'ieee') !== (fence.standard ?? 'ieee')
			)
				throw Error('Playground link changed the source, title, labels or standard.');
			const reopened = compileSchematic(request.source, {
				bounds: autoBounds ? 'auto' : { width: request.width, height: request.height },
				title: request.title,
				labels: request.labels,
				standard: request.standard,
				mode: request.mode,
				limits: HOST_COMPILER_LIMITS
			});
			if (JSON.stringify(reopened.sheet) !== JSON.stringify(result.sheet))
				throw Error('Playground link changed sheet geometry.');
			if (result.metrics.components === 0) {
				failures.push(`${where} · ${fence.title}: fence declares no components`);
			}
		} catch (error) {
			failures.push(`${where} · ${fence.title}: ${(error as Error).message}`);
		}
	}
}

function fields(directive: string): ReadonlyMap<string, string> {
	return new Map(
		directive.split(';').flatMap((entry) => {
			const equals = entry.indexOf('=');
			return equals < 0 ? [] : [[entry.slice(0, equals).trim(), entry.slice(equals + 1).trim()]];
		})
	);
}

function pageMeta(markdown: string, where: string): ReadonlyMap<string, string> | undefined {
	const directives = [...markdown.matchAll(/<!--\s*schemd-doc:\s*([\s\S]*?)-->/g)];
	if (directives.length !== 1) {
		failures.push(
			`${where}: expected one schemd-doc metadata directive, found ${directives.length}`
		);
		return undefined;
	}
	const meta = fields(directives[0]![1]!);
	for (const key of ['id', 'label', 'title', 'summary', 'category', 'order']) {
		if (!meta.get(key)) failures.push(`${where}: schemd-doc metadata is missing ${key}`);
	}
	return meta;
}

function checkTranslation(
	english: string,
	translated: string,
	where: string,
	locale: TranslatedLocale
): void {
	const original = pageMeta(english, where.replace(new RegExp(`^${locale}/`), ''));
	const translation = pageMeta(translated, where);
	for (const key of ['id', 'order']) {
		if (original?.get(key) !== translation?.get(key)) {
			failures.push(`${where}: schemd-doc ${key} must match its English source`);
		}
	}
	const sectionIds = (markdown: string) =>
		[...markdown.matchAll(/<!--\s*schemd-section:\s*([\s\S]*?)-->/g)].map((match) =>
			fields(match[1]!).get('id')
		);
	if (JSON.stringify(sectionIds(english)) !== JSON.stringify(sectionIds(translated))) {
		failures.push(`${where}: section IDs and their order must match its English source`);
	}
	const originalFences = [...english.matchAll(CODE_FENCE)].map((match) => match[0]);
	const translatedFences = [...translated.matchAll(CODE_FENCE)].map((match) => match[0]);
	if (originalFences.length !== translatedFences.length) {
		failures.push(
			`${where}: expected ${originalFences.length} complete code fences, found ${translatedFences.length}`
		);
	}
	for (let index = 0; index < originalFences.length; index += 1) {
		if (originalFences[index] !== translatedFences[index]) {
			failures.push(
				`${where}: code fence ${index + 1} must be byte-identical to its English source`
			);
		} else {
			preservedFences += 1;
		}
	}
	translatedPages += 1;
}

const corpora = [
	...lines.map((line) => ({ root: ROOT, line })),
	...packageLines
		.filter((line) => requested.length === 0 || requested.includes(line))
		.map((line) => ({ root: PACKAGES_ROOT, line }))
];
for (const { root, line } of corpora) {
	const directory = join(root, line);
	const files = (await readdir(directory)).filter((name) => name.endsWith('.md')).sort();
	const englishByFile = new Map<string, string>();
	for (const file of files) {
		const markdown = await readFile(join(directory, file), 'utf8');
		englishByFile.set(file, markdown);
		compileFences(markdown, `${line}/${file}`, line, 'en');
	}
	for (const locale of TRANSLATED_LOCALES) {
		if (root === ROOT && !translatedLinesByLocale.get(locale)?.has(line)) continue;

		const localizedDirectory = join(root, locale, line);
		let localizedFiles: string[];
		try {
			localizedFiles = (await readdir(localizedDirectory))
				.filter((name) => name.endsWith('.md'))
				.sort();
		} catch (error) {
			failures.push(
				`${locale}/${line}: could not read required ${locale} corpus: ${(error as Error).message}`
			);
			continue;
		}
		for (const file of files) {
			if (!localizedFiles.includes(file))
				failures.push(`${locale}/${line}/${file}: missing ${locale} translation`);
		}
		for (const file of localizedFiles) {
			const markdown = await readFile(join(localizedDirectory, file), 'utf8');
			const where = `${locale}/${line}/${file}`;
			compileFences(markdown, where, line, locale);
			const english = englishByFile.get(file);
			if (english === undefined) {
				failures.push(`${where}: no matching English source file`);
				continue;
			}
			checkTranslation(english, markdown, where, locale);
		}
	}
}

const totalFences = counts.en + counts.es + counts.de + counts.fr;
if (failures.length > 0) {
	console.error(
		`${failures.length} documentation checks failed across ${totalFences} schematic fences:\n`
	);
	for (const failure of failures) console.error(`  ✗ ${failure}`);
	process.exit(1);
}
console.info(
	`All ${totalFences} documentation schematic fences compile and reopen with matching sheets (English: ${counts.en}; Spanish: ${counts.es}; German: ${counts.de}; French: ${counts.fr}) across ${corpora.map(({ line }) => line).join(', ')}. No English example is shared between lines.`
);
console.info(
	`Translation parity: ${translatedPages} pages, ${preservedFences} byte-identical code fences, matching file sets, metadata IDs/order and section IDs.`
);
