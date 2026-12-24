/** Pages that look things up or compare them, in the order `/tools` lists them. */
export interface ToolLink {
	readonly title: string;
	readonly href: string;
	readonly what: string;
	readonly group: 'Check a circuit' | 'Look something up' | 'Follow the releases';
}

export const toolLinks = (latest: string): readonly ToolLink[] => [
	{
		title: 'Inspector',
		href: `/inspector/${latest}`,
		group: 'Check a circuit',
		what: 'Open one circuit and read every part, port, route and timing the compiler reports.'
	},
	{
		title: 'Compare two drawings',
		href: `/diff/${latest}`,
		group: 'Check a circuit',
		what: 'Two versions of a circuit, compared by what connects to what.'
	},
	{
		title: 'Pipeline',
		href: '/packages/pipeline',
		group: 'Check a circuit',
		what: 'Send one circuit through layout, JSON, compile and decompile, one step at a time.'
	},
	{
		title: 'Starter templates',
		href: '/templates',
		group: 'Look something up',
		what: 'Editable starting points. Each one opens in the playground.'
	},
	{
		title: 'Machine grammar',
		href: '/grammar',
		group: 'Look something up',
		what: 'The EBNF, JSON Schema, GBNF and Lark forms of the language.'
	},
	{
		title: 'Language coverage',
		href: '/coverage',
		group: 'Look something up',
		what: 'Which parts and options the documentation shows in a compiled example.'
	},
	{
		title: 'Conformance',
		href: '/conformance',
		group: 'Look something up',
		what: 'Every diagram in the documentation, checked against the design rules.'
	},
	{
		title: 'Compatibility',
		href: '/packages/compatibility',
		group: 'Follow the releases',
		what: 'Which package versions work together.'
	},
	{
		title: 'Changelog',
		href: '/changelog',
		group: 'Follow the releases',
		what: 'What each release of the language and its compiler changed.'
	},
	{
		title: 'Package releases',
		href: '/packages/releases',
		group: 'Follow the releases',
		what: 'Pick two versions of a package to see what changed and what to check before upgrading.'
	},
	{
		title: 'Downloads',
		href: '/downloads',
		group: 'Follow the releases',
		what: 'How often @schemd/core is installed from npm.'
	}
];
