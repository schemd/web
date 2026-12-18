export interface CircuitikzPreset {
	readonly id: string;
	readonly label: string;
	readonly summary: string;
	readonly title: string;
	readonly strict?: boolean;
	readonly tex: string;
}

/** Curated, topology-verified CircuiTikZ examples shared between /packages/circuitikz and the Playground. */
export const CIRCUITIKZ_PRESETS: readonly CircuitikzPreset[] = [
	{
		id: 'series',
		label: 'Series battery',
		summary: 'Two series resistors driven by battery1 — the canonical README example.',
		title: 'Series battery loop',
		tex: String.raw`\begin{circuitikz}
\draw (0,0) to[battery1] (0,2)
  to[R=100] (2,2)
  to[R=200] (4,2)
  -- (4,0) -- (0,0);
\end{circuitikz}`
	},
	{
		id: 'zener',
		label: 'Zener regulator',
		summary: 'Inverted battery and reverse-biased Zener diode feeding a load across two junctions.',
		title: 'Zener regulator',
		tex: String.raw`\begin{circuitikz}
\draw (0,0) to[battery1, invert] (0,3)
  to[R=470] (3,3)
  to[R=1k] (5,3) -- (5,0) -- (3,0) -- (0,0);
\draw (3,3) to[zD, invert] (3,0);
\end{circuitikz}`
	},
	{
		id: 'rc-ground',
		label: 'Switch & ground',
		summary: 'Open switch charging an RC network terminated with earth grounds via node[ground]{}.',
		title: 'Switched RC stage',
		tex: String.raw`\begin{circuitikz}
\draw (0,0) node[ground]{} to[battery1, invert] (0,2)
  to[ospst] (2,2)
  to[R={$1\,\mathrm{k}\Omega$}] (4,2)
  to[C={$10\,\mu\mathrm{F}$}] (4,0) node[ground]{};
\end{circuitikz}`
	},
	{
		id: 'exelearning',
		label: 'Math & voltage dir',
		summary:
			'Uses [voltage dir=RP] with battery2 and eXeLearning normalized math labels (°, τ, √, Ω).',
		title: 'Phase & temperature stage',
		tex: String.raw`\begin{circuitikz}[voltage dir=RP]
\draw (0,0) to[battery2, l={$5\,\mathrm{V}$}] (0,2)
  to[R, l=Phase 45\ensuremath{^\circ} at 25 \ensuremath{^\circ}C] (4,2)
  to[L, l={$\tau \approx \surd 2\,\mathrm{ms}$}] (4,0)
  -- (0,0);
\end{circuitikz}`
	},
	{
		id: 'label-sides',
		label: 'Label placement',
		title: 'Series RC labels',
		summary: 'Place the resistor value above the path and the capacitor value below.',
		strict: true,
		tex: String.raw`\begin{circuitikz}
\draw (0,0) to[battery1] (0,2)
  to[R, l^={$1\,\mathrm{k}\Omega$}] (2,2)
  to[C, a_={$10\,\mu\mathrm{F}$}] (4,2)
  -- (4,0) -- (0,0);
\end{circuitikz}`
	},
	{
		id: 'buttons',
		label: 'Switches & buttons',
		title: 'Switch contacts',
		summary: 'Compare the resting contacts of a closed switch and two push buttons.',
		tex: String.raw`\begin{circuitikz}
\draw (0,0) to[ncs] (0,2) to[nopb] (2,2)
  to[ncpb] (2,0) to[R] (0,0);
\end{circuitikz}`
	},
	{
		id: 'diagnostics',
		label: 'Strict warnings',
		summary:
			'Includes presentation keys (thick, color=blue) — emits warnings, or errors in strict mode.',
		title: 'Presentation key warnings',
		tex: String.raw`\begin{circuitikz}[thick]
\draw (0,0) to[battery, l=9 V] (0,2)
  to[R, l=330, color=blue] (2,2)
  to[leD] (2,0) -- (0,0);
\end{circuitikz}`
	}
];

// Only change the environment options. Other keys and the circuit body
// must survive toggling the battery convention.
const environment = /\\begin\s*\{circuitikz\}(?:\s*\[([^\]]*)\])?/;
const voltage = /^voltage dir\s*=\s*(RP|EF|old|noold)$/;
export function voltageRP(tex: string) {
	return (
		environment
			.exec(tex)?.[1]
			?.split(',')
			.map((k) => k.trim())
			.filter((k) => voltage.test(k))
			.at(-1)
			?.match(voltage)?.[1] === 'RP'
	);
}
export function toggleVoltageRP(tex: string) {
	return tex.replace(environment, (header: string, options?: string) => {
		const keys = options?.split(',').filter((key) => !voltage.test(key.trim())) ?? [];
		if (!voltageRP(header)) keys.push('voltage dir=RP');
		return header.split('[')[0]!.trimEnd() + (keys.length ? '[' + keys.join(',') + ']' : '');
	});
}

/** Only pair exact fixtures with their typeset reference. Never run arbitrary TeX. */
export function referenceImage(tex: string): string {
	for (const preset of CIRCUITIKZ_PRESETS) {
		if (preset.tex === tex || toggleVoltageRP(preset.tex) === tex)
			return (
				'/circuitikz/' +
				preset.id +
				(preset.id !== 'buttons' && voltageRP(tex) ? '-rp' : '') +
				'.png'
			);
	}
	return '';
}

/** The converter emits canonical source declarations, one per line. */
export function changedSources(before: string, after: string) {
	const directions = (source: string) =>
		new Map(
			Array.from(source.matchAll(/^source:(\S+) (.*)$/gm), (m) => [
				m[1]!,
				/\borientation=(up|down|left|right)\b/.exec(m[2]!)?.[1] ?? 'right'
			])
		);
	const original = directions(before);
	return [...directions(after)]
		.filter(([id, side]) => original.has(id) && original.get(id) !== side)
		.map(([id]) => id);
}
