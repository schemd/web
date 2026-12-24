import type { CompileRequest, DrawingAnalysis } from '#lib/compile-contract.ts';

export interface Version {
	readonly id: number;
	readonly at: number;
	/** True for the drawing this tab started from. */
	readonly opened?: boolean;
	readonly settings: CompileRequest;
	readonly analysis: DrawingAnalysis;
	readonly svg: string;
}
export const MAX_VERSIONS = 8;
