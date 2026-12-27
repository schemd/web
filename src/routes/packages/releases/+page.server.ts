import type { PageServerLoad } from './$types';
import { catalog } from '../catalog.server';
import { packageHistory } from '#lib/server/downloads.ts';
import { crateHistory } from '#lib/server/crates.ts';
import { classifyCorpus } from '#lib/server/corpus.ts';
import { compileNotes } from '#lib/server/release-notes.ts';
import { error } from '@sveltejs/kit';
export const load: PageServerLoad = async ({ url }) => {
	const packages = await catalog();
	const query = url.searchParams;
	const pkg = packages.find((p) => p.slug === (query.get('pkg') ?? 'core'));
	if (!pkg) error(404, 'Unknown package');
	const releases = pkg.releases;
	const end = Math.max(
		0,
		releases.findIndex((r) => r.version === (query.get('to') ?? pkg.latest))
	);
	const start = releases.findIndex((r) => r.version === query.get('from'));
	const base = start > end ? start : end + 1;
	const target = releases[end],
		previous = releases[base];
	const span = releases.slice(end, base);
	const drawingChanges =
		pkg.slug === 'core'
			? span.filter((r) => classifyCorpus(r.version) === 'changed').map((r) => r.version)
			: [];
	const peerNames = new Set(
		[...(target?.peers ?? []), ...(previous?.peers ?? [])].map((p) => p.name)
	);
	const peers = [...peerNames].map((name) => ({
		name,
		from: previous?.peers.find((p) => p.name === name),
		to: target?.peers.find((p) => p.name === name)
	}));
	const days = !target
		? []
		: pkg.registry === 'npm'
			? await packageHistory(pkg.name)
			: await crateHistory(pkg.name);
	/* npm reports the unpacked size, crates.io the size of the download. */
	const size = (release: typeof target) => release?.unpackedSize ?? release?.downloadSize;
	const sizes = [size(target), size(previous)];
	return {
		packages: packages.map(({ slug, name }) => ({ slug, name })),
		name: pkg.name,
		slug: pkg.slug,
		registry: pkg.registry,
		source: pkg.repoUrl + '/tree/' + pkg.tag,
		repo: pkg.repoUrl,
		installed: pkg.installedVersion,
		versions: releases.map((r) => r.version),
		target: target?.version,
		previous: previous?.version,
		peers,
		drawingChanges,
		rust: { from: previous?.rust, to: target?.rust },
		sizeDelta: sizes[0] && sizes[1] ? sizes[0] - sizes[1] : undefined,
		notes: span.map((r) => {
			const note = compileNotes(pkg.name + '@' + r.version, r.notes);
			return {
				version: r.version,
				date: r.publishedAt?.slice(0, 10),
				summary: note?.lead,
				html: note?.hasMore ? note.html : undefined
			};
		}),
		points: days.map((d) => ({ label: d.day, value: d.downloads })),
		total: days.reduce((n, d) => n + d.downloads, 0)
	};
};
