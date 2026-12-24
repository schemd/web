/** Compile and run a lab away from the page, so that a long run never blocks typing. */
import { read, type Reading } from './readings.ts';
import { openLab } from './open.ts';

export type LabRequest =
	| { readonly id: number; readonly source: string; readonly title: string }
	/** Run many versions of a source and return only one reading from each. */
	| { readonly id: number; readonly sources: readonly string[]; readonly reading: Reading };

const core = import('@schemd/core');

globalThis.onmessage = async ({ data }: MessageEvent<LabRequest>): Promise<void> => {
	const loaded = await core;
	try {
		if ('sources' in data) {
			const result = data.sources.map((source) => {
				const lab = openLab(loaded, source, 'sweep');
				return lab.ok ? read(lab.run, data.reading) : undefined;
			});
			return globalThis.postMessage({ id: data.id, result });
		}
		globalThis.postMessage({ id: data.id, result: openLab(loaded, data.source, data.title) });
	} catch {
		globalThis.postMessage({ id: data.id, result: undefined });
	}
};
