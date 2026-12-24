import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { PACKAGES, packageEntry } from '#lib/packages/catalog.ts';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { demonstration } from '#lib/server/packages.ts';
import { reference } from '../guides.server';

export const load: PageServerLoad = async ({ params, url }) => {
	const { packages } = await getEcosystem();
	const published = packages.map(
		({ slug, name, npmUrl, repoUrl, unpackedSize, peerCoreRange, published, description }) => ({
			slug,
			name,
			npmUrl,
			repoUrl,
			unpackedSize,
			peerCoreRange,
			published,
			description
		})
	);
	if (!params.pkg) {
		const chosen = packageEntry(url.searchParams.get('tool')) ?? PACKAGES[0]!;
		const { answer } = await demonstration(chosen.slug, null, url.searchParams.get('example'));
		return {
			published,
			chosen: chosen.slug,
			call: { text: answer.call, language: answer.callLanguage }
		};
	}
	const found = published.find((item) => item.slug === params.pkg);
	const entry = packageEntry(params.pkg);
	if (!entry && !found) error(404, 'Unknown package');
	return {
		published,
		found,
		slug: params.pkg,
		demo: entry
			? await demonstration(entry.slug, url.searchParams.get('fn'), url.searchParams.get('example'))
			: undefined,
		reference: reference(params.pkg)
	};
};
