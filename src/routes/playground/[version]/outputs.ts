/** What an output pane can show. Each is made from the drawing, never typed in. */
export const OUTPUTS = [
	{ id: 'json', label: 'JSON' },
	{ id: 'spice', label: 'SPICE netlist' },
	{ id: 'kicad', label: 'KiCad netlist' },
	{ id: 'svg', label: 'SVG source' },
	{ id: 'fence', label: 'Markdown fence' },
	{ id: 'words', label: 'Description' },
	{ id: 'measure', label: 'Measurement' },
	{ id: 'nets', label: 'Nets' },
	{ id: 'checks', label: 'Checks' }
] as const;
export type OutputId = (typeof OUTPUTS)[number]['id'];
