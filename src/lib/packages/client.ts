/** One lazy worker that runs the packages. A circuit sent to it stays in the page. */
import type { CircuitikzConversion, ConvertCircuitikzOptions } from '@schemd/circuitikz';
import type { Circuit } from '../circuits.ts';
import type { PipelineRequest, PipelineResult } from './pipeline.ts';
import type { Part, PartRequest } from '../specimen.ts';
import type { RememberedNet } from '../continuity/nets.ts';
import type {
	Answer,
	Drawing,
	Fence,
	Imported,
	LayoutChoices,
	Prepared,
	View,
	ViewId
} from './run.ts';

import type { Runnable } from './runnable.ts';

interface Shared {
	readonly circuit: Circuit;
	/** Set for schemd the reader wrote, so their own sheet settings are used. */
	readonly fence?: Fence;
}
export type PackageRequest =
	| (Shared & {
			readonly action: 'run';
			readonly slug: string;
			readonly functionId: string;
			readonly layout?: Partial<LayoutChoices>;
			readonly idPrefix?: string;
			readonly previous?: readonly RememberedNet[];
	  })
	| (Shared & { readonly action: 'both' })
	| {
			readonly action: 'import';
			readonly from: 'spice' | 'kicad';
			readonly text: string;
			readonly title: string;
	  }
	| {
			readonly action: 'tex';
			readonly text: string;
			readonly options: ConvertCircuitikzOptions;
	  }
	| {
			readonly action: 'file';
			readonly slug: string;
			readonly functionId: string;
			readonly prepared: Prepared;
			readonly layout?: Partial<LayoutChoices>;
	  }
	| { readonly action: 'part'; readonly part: PartRequest }
	| { readonly action: 'pipeline'; readonly pipeline: PipelineRequest }
	| (Shared & {
			readonly action: 'draw';
			readonly idPrefix?: string;
			readonly previous?: readonly RememberedNet[];
			readonly views?: readonly ViewId[];
	  });

export interface Drawn {
	readonly prepared: Prepared;
	readonly drawing: Drawing;
	readonly views: Partial<Record<ViewId, View>>;
}

/** An error in the circuit itself, with the line it is on when the package gives one. */
export class CircuitError extends Error {
	constructor(
		message: string,
		readonly line?: number
	) {
		super(message);
	}
}

const DEADLINE_MS = 15_000;
let worker: Worker | undefined;
let sequence = 0;

function send<T>(request: PackageRequest): Promise<T> {
	const id = ++sequence;
	return new Promise((resolve, reject) => {
		worker ??= new Worker(new URL('./packages.worker.ts', import.meta.url), {
			type: 'module',
			name: 'schemd-packages'
		});
		const current = worker;
		const finish = (reset: boolean): void => {
			clearTimeout(timer);
			current.removeEventListener('message', receive);
			current.removeEventListener('error', broken);
			if (!reset) return;
			current.terminate();
			if (worker === current) worker = undefined;
		};
		const broken = (): void => {
			finish(true);
			reject(new Error('The packages could not start in this browser.'));
		};
		const receive = ({
			data
		}: MessageEvent<{ id: number; result?: T; error?: string; line?: number }>) => {
			if (data.id !== id) return;
			finish(false);
			if (data.result) resolve(data.result);
			else reject(new CircuitError(data.error ?? 'Something went wrong', data.line));
		};
		const timer = setTimeout(() => {
			finish(true);
			reject(new Error('This took too long. Try a smaller circuit.'));
		}, DEADLINE_MS);
		current.addEventListener('message', receive);
		current.addEventListener('error', broken);
		/* Reactive objects cannot be cloned into a worker; every request is plain data. */
		current.postMessage({ id, request: JSON.parse(JSON.stringify(request)) });
	});
}

export interface Ran {
	readonly prepared: Prepared;
	readonly answer: Answer;
	readonly drawing: Drawing;
}
export const runPackage = (request: Omit<Extract<PackageRequest, { action: 'run' }>, 'action'>) =>
	send<Ran>({ ...request, action: 'run' });

export const drawCircuit = (request: Omit<Extract<PackageRequest, { action: 'draw' }>, 'action'>) =>
	send<Drawn>({ ...request, action: 'draw' });

/** Read a SPICE netlist or a KiCad sheet as schemd. */
export const importCircuit = (from: 'spice' | 'kicad', text: string, title: string) =>
	send<Imported>({ action: 'import', from, text, title });

/** Read CircuiTikZ, with its diagnostics and where each generated line came from. */
export const importTex = (text: string, options: ConvertCircuitikzOptions) =>
	send<CircuitikzConversion>({ action: 'tex', text, options });

/** One file that makes the same call outside this site. */
export const exampleFile = (request: Omit<Extract<PackageRequest, { action: 'file' }>, 'action'>) =>
	send<Runnable>({ ...request, action: 'file' });

/** Compile with both compilers and return the two files. */
export const compileTwice = (request: Shared) =>
	send<{ typescript: string; rust: string }>({ ...request, action: 'both' });

export const runPipeline = (pipeline: PipelineRequest) =>
	send<PipelineResult>({ action: 'pipeline', pipeline });

export const drawPart = (part: PartRequest) => send<Part>({ action: 'part', part });
