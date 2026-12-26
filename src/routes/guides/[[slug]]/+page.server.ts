import { compileSchematic } from '@schemd/core';
import { renderScript } from './render-script.server';
import { error } from '@sveltejs/kit';
import { circuit } from '#lib/circuits.ts';
import { packageEntry } from '#lib/packages/catalog.ts';
import { playgroundHref } from '#lib/state-uri.ts';
import { specimen, specimenView } from '#lib/server/packages.ts';
import { getRegistry } from '#lib/server/registry.ts';
import { guideLinks, recipes } from '#lib/server/recipes.ts';
import { libraryAt } from '#lib/server/library-docs.ts';
import { LATEST_DOCUMENTED_VERSION } from '#lib/server/versions.ts';
import { rust } from '#lib/server/rust-guide.ts';
import { rustProject } from '#lib/compilers/rust.ts';
import type { SourceLanguage } from '#lib/source-tokens.ts';
import type { PageServerLoad } from './$types';
import { installCommand } from '../../packages/install';

interface File {
	name: string;
	language: SourceLanguage;
	text: string;
}

export const load: PageServerLoad = async ({ params }) => {
	if (!params.slug) return { guides: guideLinks() };
	const recipe = recipes.find((r) => r.slug === params.slug);
	if (!recipe) error(404, 'Unknown guide');
	const entry = packageEntry(recipe.pkg)!;
	const item = circuit(recipe.example)!;
	const [{ latest }, { prepared }] = await Promise.all([getRegistry(), specimen(item)]);
	const files: File[] = [{ name: 'diagram.' + item.from, language: item.from, text: item.text }];
	let command: string;
	let extra: File | undefined;
	if (recipe.pkg === 'core-rs') {
		const project = rustProject({ source: prepared.source, ...prepared.fence }, rust.version);
		files.push({ name: 'src/main.rs', language: 'rust', text: project['src/main.rs']! });
		command = installCommand(entry.slug, entry.name, rust.version, 'npm') + '\ncargo run';
	} else if (recipe.pkg === 'spice') {
		command =
			'cargo install schemd-spice --features cli\nschemd-spice export diagram.schemd --strict -o diagram.cir';
		const deck = await specimenView(item, 'spice');
		if (deck.refused) error(500, 'Invalid SPICE example');
		extra = { name: 'diagram.cir', language: 'spice', text: deck.text };
	} else {
		files.push({ name: 'render.mts', language: 'ts', text: renderScript(item.from, item.title) });
		command = installCommand(entry.slug, entry.name, undefined, 'npm') + '\nnode render.mts';
		if (recipe.topic === 'markdown-adapters')
			extra = {
				name: 'README.md',
				language: 'text',
				text: '![Half adder with XOR sum and AND carry outputs](./diagram.svg)'
			};
		if (recipe.topic === 'framework-adapters')
			extra = {
				name: 'HTML / JSX',
				language: 'html',
				text: '<img src="/diagram.svg" alt="Voltage divider with a 3 V output" />'
			};
		if (recipe.slug === 'circuit-diagrams-ci')
			extra = {
				name: 'CI',
				language: 'shell',
				text: 'npm ci && node render.mts && git diff --exit-code -- diagram.svg'
			};
	}
	return {
		guide: {
			...recipe,
			files,
			command,
			extra,
			svg: compileSchematic(prepared.source, {
				...prepared.fence,
				mode: 'embedded-css',
				standalone: true
			}).svg,
			caption: item.title,
			name: entry.name,
			playground: playgroundHref(latest, { source: prepared.source, ...prepared.fence }),
			// A topic is a page of the compiler's guides, or a package, `latest` and one of its pages.
			docs:
				'/docs/' +
				(recipe.topic.includes('/')
					? recipe.topic.replace(
							/^(\w+)\/latest/,
							(_, library: string) => library + '/' + libraryAt(library)!.latest
						)
					: LATEST_DOCUMENTED_VERSION + '/' + recipe.topic)
		}
	};
};
