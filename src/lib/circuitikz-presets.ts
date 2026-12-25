export interface CircuitikzPreset {
	readonly id: string;
	readonly label: string;
	readonly title: string;
	readonly strict?: boolean;
	readonly tex: string;
}

/** Curated, topology-verified CircuiTikZ examples shared between /packages/circuitikz and the Playground. */
export const CIRCUITIKZ_PRESETS: readonly CircuitikzPreset[] = [
	{
		id: 'series',
		label: 'Series battery',
		title: 'Series battery loop',
		tex: String.raw`\begin{circuitikz}
\draw (0,0) to[battery1] (0,2)
  to[R=100] (2,2)
  to[R=200] (4,2)
  -- (4,0) -- (0,0);
\end{circuitikz}`
	},
	{
		id: 'sources',
		label: 'AC and DC sources',
		title: 'Source polarity',
		tex: String.raw`\begin{circuitikz}
\draw (0,0) to[V=$E$] (0,2) to[R=$R_1$] (2,2) to[I=$J$] (4,2)
  to[battery1=$B$] (4,0) to[sV] (2,0) to[sI] (0,0);
\end{circuitikz}`
	},
	{
		id: 'meters',
		label: 'Lamp and meters',
		title: 'Protected lamp circuit',
		tex: String.raw`\begin{circuitikz}
\draw (0,0) to[battery1, l=$9\,V$] (0,3) to[fuse] (2,3)
  to[rmeter, t=A] (4,3) to[lamp, l=$L_1$] (4,0) -- (0,0);
\draw (4,3) -- (6,3) to[voltmeter] (6,0) -- (4,0);
\end{circuitikz}`
	},
	{
		id: 'resistors',
		label: 'Resistor styles',
		title: 'European and American resistors',
		tex: String.raw`\begin{circuitikz}[european resistors]
\draw (0,0) to[V] (0,2) to[R=100] (2,2)
  to[american resistor=200] (4,2) -- (4,0) -- (0,0);
\end{circuitikz}`
	},
	{
		id: 'inductors',
		label: 'Inductor styles',
		title: 'European and American inductors',
		tex: String.raw`\begin{circuitikz}[european inductors]
\draw (0,0) to[sV] (0,2) to[L=$L_1$] (2,2)
  to[american inductor=$L_2$] (4,2) -- (4,0) -- (0,0);
\end{circuitikz}`
	},
	{
		id: 'open',
		label: 'Open circuit',
		title: 'Signal and chassis grounds',
		tex: String.raw`\begin{circuitikz}
\draw (0,0) node[sground]{} to[battery1] (0,2) to[R=$R_1$] (2,2)
  to[open] (4,2) to[C=$C_1$] (4,0) node[cground]{};
\end{circuitikz}`
	},
	{
		id: 'zener',
		label: 'Zener regulator',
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
		tex: String.raw`\begin{circuitikz}
\draw (0,0) to[ncs] (0,2) to[nopb] (2,2)
  to[ncpb] (2,0) to[R] (0,0);
\end{circuitikz}`
	},
	{
		id: 'diagnostics',
		label: 'Strict warnings',
		title: 'Presentation key warnings',
		tex: String.raw`\begin{circuitikz}[thick]
\draw (0,0) to[battery, l=9 V] (0,2)
  to[R, l=330, color=blue] (2,2)
  to[leD] (2,0) -- (0,0);
\end{circuitikz}`
	}
];

// Only edit the environment header. Ignore commented examples and leave
// resistor styles, presentation keys and the entire circuit body intact.
const environment = /^([ \t]*\\begin\s*\{circuitikz\})(?:\s*\[([^\]]*)\])?/m;
const voltage = /^voltage dir\s*=\s*(RP|EF|old|noold)$/;
export const VOLTAGE_DIRECTIONS = ['RP', 'EF', 'old', 'noold'] as const;
export function voltageDirection(tex: string) {
	return (
		environment
			.exec(tex)?.[2]
			?.split(',')
			.map((key) => key.trim().match(voltage)?.[1])
			.filter(Boolean)
			.at(-1) ?? ''
	);
}
export function setVoltageDirection(tex: string, direction: string) {
	if (direction && !VOLTAGE_DIRECTIONS.some((key) => key === direction)) return tex;
	return tex.replace(environment, (_: string, header: string, options?: string) => {
		const keys = options?.split(',').filter((key) => !voltage.test(key.trim())) ?? [];
		if (direction) keys.push('voltage dir=' + direction);
		return header + (keys.length ? '[' + keys.join(',') + ']' : '');
	});
}
