/** Compile and run a lab away from the page, so that a long run never blocks typing. */
import { isWhole } from './engine/run.ts';
import { openLab } from './open.ts';
import { read, type Reading } from './readings.ts';

export interface LabRequest {
	readonly id: number;
	readonly source: string;
	readonly title: string;
	/** Return only this reading, for one point of a sweep. */
	readonly reading?: Reading;
}

const core = import('@schemd/core');

globalThis.onmessage = async ({ data }: MessageEvent<LabRequest>): Promise<void> => {
	const loaded = await core;
	let result: unknown;
	try {
		const lab = openLab(loaded, data.source, data.title);
		if (!data.reading) result = lab;
		else if (lab.ok && isWhole(lab.run))
			result = read(lab.run, data.reading, new Map(lab.buses.map((bus) => [bus.name, bus.nets])));
	} catch {
		/* The page says that the run did not finish. */
	}
	globalThis.postMessage({ id: data.id, result });
};
