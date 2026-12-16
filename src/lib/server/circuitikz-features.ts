import { convertCircuitikz } from '@schemd/circuitikz';
import { CIRCUITIKZ_PRESETS } from '../circuitikz-presets';

// Probe the installed converter once per server process. Registry releases can
// arrive independently of each other and of the next deployment.
export function detectCircuitikzFeatures(convert: typeof convertCircuitikz) {
	const tex = (feature: 'labels' | 'switches') =>
		CIRCUITIKZ_PRESETS.find((p) => p.requires === feature)!.tex;
	const switches = convert(tex('switches'), { strict: true }).ok;
	try {
		const options = { strict: true, labels: 'value' } as const;
		const result = convert(tex('labels'), options);
		return {
			switches,
			labels:
				result.ok && result.fence?.labels === 'value' && !!result.source?.includes('label-pos=top')
		};
	} catch (error) {
		// 0.1 rejects unknown host options.
		if (!(error instanceof TypeError)) throw error;
		return { switches, labels: false };
	}
}

export const circuitikzFeatures = detectCircuitikzFeatures(convertCircuitikz);
