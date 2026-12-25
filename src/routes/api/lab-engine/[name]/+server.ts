import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import circuit from '#lib/labs/engine/circuit.ts?raw';
import logic from '#lib/labs/engine/logic.ts?raw';
import quantum from '#lib/labs/engine/quantum.ts?raw';
import states from '#lib/labs/engine/states.ts?raw';

const ENGINES: Readonly<Record<string, string>> = { circuit, logic, quantum, states };

export const GET: RequestHandler = ({ params }) => {
	const text = ENGINES[params.name];
	if (text === undefined) error(404, 'Unknown lab engine.');
	return new Response(text, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
};
